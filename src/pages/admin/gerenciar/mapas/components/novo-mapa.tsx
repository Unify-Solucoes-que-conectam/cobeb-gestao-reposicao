import { DatePicker } from "@/components/custom/date-picker"
import { Option, Select } from "@/components/custom/select"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Field, FieldGroup } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useAuth } from "@/hooks/use-auth"
import { useDebounce } from "@/hooks/use-debounce"
import dayjs from "@/lib/dayjs"
import { clienteService, mapaService, motoristaService } from "@/services/api.service"
import { Cliente, Filial, Motorista } from "@/types/consults"
import { ChevronLeftIcon, ChevronRightIcon, LoaderCircleIcon, PlusIcon, SearchIcon } from "lucide-react"
import { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"

interface NovoMapaProps {
  /** filiais para o tenant "Geral"; numa filial o mapa é sempre da filial conectada */
  filiais: Filial[]
  onCreated: () => void
}

type ClienteMapa = Pick<Cliente, "id" | "codigo" | "nome_fantasia" | "razao_social">

const SEM_SELECAO: string[] = []
/** clientes por página (a filtragem e a paginação são feitas pela API) */
const CLIENTES_POR_PAGINA = 50
const Obrigatorio = () => <span className="text-destructive">*</span>

/**
 * Cadastro manual de mapa (rota), para não depender somente da importação.
 * Mesmas regras da importação: código único por filial; motorista e clientes da filial do mapa.
 * O motorista é opcional e, se informado, a designação vale somente hoje.
 */
export default function NovoMapa({ filiais, onCreated }: NovoMapaProps) {

  const { tenant, can } = useAuth()
  const geral = !tenant || tenant.geral
  const podeDesignar = can('mapas.designar_motorista')
  const hoje = useMemo(() => dayjs().startOf('day').toDate(), [])

  // =============== STATES ===============
  const [open, setOpen] = useState(false)
  const [codigo, setCodigo] = useState('')
  const [filialId, setFilialId] = useState<string | undefined>(geral ? undefined : tenant?.id)
  const [dataEntrega, setDataEntrega] = useState<Date | undefined>(hoje)
  const [placa, setPlaca] = useState('')
  const [motoristaId, setMotoristaId] = useState<string>()
  const [motoristas, setMotoristas] = useState<Motorista[]>([])
  // página de clientes da filial (filtrada e paginada pela API) e os marcados para o mapa
  const [paginaClientes, setPaginaClientes] = useState<{ itens: ClienteMapa[]; total: number; ultimaPagina: number }>({ itens: [], total: 0, ultimaPagina: 1 })
  const [carregandoClientes, setCarregandoClientes] = useState(false)
  const [selecionados, setSelecionados] = useState<Set<string>>(() => new Set())
  const [filtroClientes, setFiltroClientes] = useState('')
  const [termoClientes, setTermoClientes] = useState('')
  const [pagina, setPagina] = useState(1)

  // o texto digitado só vai para a API depois de uma pausa na digitação
  const aplicarFiltro = useDebounce((termo: string) => {
    setTermoClientes(termo.trim())
    setPagina(1)
  }, 400)
  const [salvando, setSalvando] = useState(false)

  const resetar = () => {
    setCodigo('')
    setFilialId(geral ? undefined : tenant?.id)
    setDataEntrega(hoje)
    setPlaca('')
    setMotoristaId(undefined)
    setSelecionados(new Set())
    setFiltroClientes('')
    setTermoClientes('')
    setPagina(1)
  }

  // clientes da filial escolhida: carregados assim que a filial é selecionada,
  // filtrados e paginados pela API (filiais têm milhares de clientes)
  useEffect(() => {
    if (!open || !filialId) {
      setPaginaClientes({ itens: [], total: 0, ultimaPagina: 1 })
      return
    }

    const controller = new AbortController()
    setCarregandoClientes(true)
    clienteService.read({ filial: filialId, search: termoClientes || undefined, page: pagina, per_page: CLIENTES_POR_PAGINA }, controller.signal)
      .then((response) => {
        if (response.success) {
          setPaginaClientes({
            itens: response.data,
            total: response.pagination?.total ?? response.data.length,
            ultimaPagina: response.pagination?.last_page ?? 1,
          })
        } else {
          toast.error(response.message || 'Erro ao consultar clientes')
        }
      })
      .catch(() => { if (!controller.signal.aborted) toast.error('Erro ao consultar clientes') })
      .finally(() => { if (!controller.signal.aborted) setCarregandoClientes(false) })

    return () => controller.abort()
  }, [open, filialId, termoClientes, pagina])

  // motoristas ativos da filial escolhida
  useEffect(() => {
    if (!open || !filialId || !podeDesignar) {
      setMotoristas([])
      return
    }

    const controller = new AbortController()
    motoristaService.read({ filial: filialId, status: 'ativo' }, controller.signal)
      .then((response) => { if (response.success) setMotoristas(response.data) })
      .catch(() => { if (!controller.signal.aborted) toast.error('Erro ao consultar motoristas') })
      
    return () => controller.abort()
  }, [open, filialId, podeDesignar])

  // =============== OPÇÕES ===============
  const opcoesFiliais = useMemo<Option[]>(() => filiais.map((f) => ({ value: f.id, label: f.descricao })), [filiais])
  const opcoesMotoristas = useMemo<Option[]>(() => motoristas.map((m) => ({ value: m.id, label: `[${m.codigo}] ${m.nome}` })), [motoristas])
  const valorFilial = useMemo(() => (filialId ? [filialId] : SEM_SELECAO), [filialId])
  const valorMotorista = useMemo(() => (motoristaId ? [motoristaId] : SEM_SELECAO), [motoristaId])

  // =============== HANDLERS ===============
  const selecionarFilial = (ids: string[]) => {
    setFilialId(ids[0])
    // motorista e clientes precisam ser da filial do mapa
    setMotoristaId(undefined)
    setSelecionados(new Set())
    setFiltroClientes('')
    setTermoClientes('')
    setPagina(1)
  }

  const clientesPagina = paginaClientes.itens
  const paginaToda = clientesPagina.length > 0 && clientesPagina.every((c) => selecionados.has(c.id))

  const alternarCliente = (id: string, marcado: boolean) => {
    setSelecionados((prev) => {
      const novo = new Set(prev)
      if (marcado) novo.add(id)
      else novo.delete(id)
      return novo
    })
  }

  const alternarPagina = (marcado: boolean) => {
    setSelecionados((prev) => {
      const novo = new Set(prev)
      clientesPagina.forEach((c) => (marcado ? novo.add(c.id) : novo.delete(c.id)))
      return novo
    })
  }

  const handleSubmit = async () => {
    if (!codigo.trim() || !filialId || !dataEntrega || !placa.trim()) {
      toast.error('Informe o código, a filial, a data de entrega e a placa.')
      return
    }

    setSalvando(true)
    try {
      const response = await mapaService.criar({
        codigo: codigo.trim(),
        filial_id: filialId,
        data_entrega: dayjs(dataEntrega).format('YYYY-MM-DD'),
        placa: placa.trim().toUpperCase(),
        motorista_id: motoristaId ?? null,
        clientes: Array.from(selecionados),
      })

      if (response.success) {
        toast.success(response.message || 'Mapa cadastrado com sucesso')
        resetar()
        setOpen(false)
        onCreated()
      } else {
        toast.error(response.message || 'Erro ao cadastrar o mapa')
      }
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Erro ao cadastrar o mapa')
    } finally {
      setSalvando(false)
    }
  }

  const valido = !!codigo.trim() && !!filialId && !!dataEntrega && !!placa.trim()

  return (
    <Dialog open={open} onOpenChange={(aberto) => { if (!aberto) resetar(); setOpen(aberto) }}>
      <DialogTrigger asChild>
        <Button>
          <PlusIcon /> Novo mapa
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg" onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>Cadastrar Mapa</DialogTitle>
          <DialogDescription>
            Cadastre uma nova rota sem precisar importar a planilha. O motorista pode ser designado agora ou depois.
          </DialogDescription>
        </DialogHeader>

        <FieldGroup>
          <div className="grid grid-cols-2 gap-3">
            <Field>
              <Label htmlFor="mapa-codigo">Código do mapa <Obrigatorio /></Label>
              <Input id="mapa-codigo" value={codigo} onChange={(e) => setCodigo(e.target.value)} placeholder="Ex.: 12345" disabled={salvando} />
            </Field>
            <Field>
              <Label htmlFor="mapa-placa">Placa <Obrigatorio /></Label>
              <Input id="mapa-placa" value={placa} maxLength={10} onChange={(e) => setPlaca(e.target.value.toUpperCase())} placeholder="ABC1D23" disabled={salvando} />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {geral && (
              <Field>
                <Label>Filial <Obrigatorio /></Label>
                <Select options={opcoesFiliais} value={valorFilial} onChange={selecionarFilial} disabled={salvando} placeholder="Selecione a filial" />
              </Field>
            )}
            <Field>
              <Label>Data de entrega <Obrigatorio /></Label>
              <DatePicker className="w-full" date={dataEntrega} minDate={hoje} onSelect={setDataEntrega} placeholder="Selecione a data" />
            </Field>
          </div>

          {podeDesignar && (
            <Field>
              <Label>Motorista (opcional)</Label>
              <Select
                key={`motorista-${filialId ?? ''}`}
                options={opcoesMotoristas}
                value={valorMotorista}
                onChange={(ids) => setMotoristaId(ids[0])}
                disabled={!filialId || salvando}
                clearable
                placeholder={filialId ? 'Selecione o motorista' : 'Selecione a filial primeiro'}
                emptyMessage="Nenhum motorista ativo nesta filial."
              />
              {motoristaId && dataEntrega && !dayjs(dataEntrega).isSame(dayjs(), 'day') && (
                <p className="text-xs text-amber-700 dark:text-amber-400">
                  A designação vale somente hoje: como a entrega não é hoje, a rota não ficará em andamento para o motorista. Prefira designar no dia da entrega.
                </p>
              )}
            </Field>
          )}

          <Field>
            <div className="flex items-center justify-between gap-2">
              <Label>Clientes ({selecionados.size} selecionado{selecionados.size === 1 ? '' : 's'})</Label>
              {clientesPagina.length > 0 && (
                <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                  <Checkbox
                    checked={paginaToda}
                    onCheckedChange={(v) => alternarPagina(v === true)}
                    disabled={salvando || carregandoClientes}
                  />
                  Marcar esta página
                </label>
              )}
            </div>

            <div className="relative">
              <SearchIcon className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={filtroClientes}
                onChange={(e) => { setFiltroClientes(e.target.value); aplicarFiltro(e.target.value) }}
                placeholder={filialId ? 'Pesquisar pelo código, nome fantasia ou razão social' : 'Selecione a filial primeiro'}
                className="pl-8"
                disabled={!filialId || salvando}
              />
            </div>

            <div className="relative max-h-60 min-h-24 divide-y overflow-y-auto rounded-md border">
              {!filialId ? (
                <p className="p-3 text-sm italic text-muted-foreground">Selecione a filial para carregar os clientes.</p>
              ) : clientesPagina.length === 0 ? (
                carregandoClientes
                  ? <p className="flex items-center gap-2 p-3 text-sm text-muted-foreground"><LoaderCircleIcon className="size-4 animate-spin" /> Carregando clientes da filial...</p>
                  : <p className="p-3 text-sm italic text-muted-foreground">Nenhum cliente encontrado nesta filial.</p>
              ) : (
                clientesPagina.map((c) => (
                  <label key={c.id} className={`flex cursor-pointer items-center gap-2 px-3 py-2 text-sm hover:bg-muted/50 ${carregandoClientes ? 'opacity-50' : ''}`}>
                    <Checkbox
                      checked={selecionados.has(c.id)}
                      onCheckedChange={(v) => alternarCliente(c.id, v === true)}
                      disabled={salvando}
                    />
                    <span className="truncate" title={c.razao_social}>
                      <span className="mr-1 text-muted-foreground">[{c.codigo}]</span>
                      {c.nome_fantasia}
                    </span>
                  </label>
                ))
              )}
            </div>

            {filialId && paginaClientes.total > 0 && (
              <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>{paginaClientes.total} cliente{paginaClientes.total === 1 ? '' : 's'} • página {pagina} de {paginaClientes.ultimaPagina}</span>
                <div className="flex gap-1">
                  <Button variant="outline" size="icon" className="size-7" aria-label="Página anterior" onClick={() => setPagina((p) => p - 1)} disabled={pagina <= 1 || carregandoClientes}>
                    <ChevronLeftIcon />
                  </Button>
                  <Button variant="outline" size="icon" className="size-7" aria-label="Próxima página" onClick={() => setPagina((p) => p + 1)} disabled={pagina >= paginaClientes.ultimaPagina || carregandoClientes}>
                    <ChevronRightIcon />
                  </Button>
                </div>
              </div>
            )}
          </Field>
        </FieldGroup>

        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline" disabled={salvando}>Cancelar</Button>
          </DialogClose>
          <Button onClick={handleSubmit} className="bg-emerald-500 hover:bg-emerald-500" disabled={!valido || salvando} loading={salvando}>
            {salvando ? 'Cadastrando...' : 'Cadastrar mapa'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

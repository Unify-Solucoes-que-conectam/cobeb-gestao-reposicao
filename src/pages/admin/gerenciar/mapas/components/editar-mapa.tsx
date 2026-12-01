import { DatePicker } from "@/components/custom/date-picker"
import { Option, Select } from "@/components/custom/select"
import { Button } from "@/components/ui/button"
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
import { Tooltip } from "@/components/ui/tooltip"
import { useAuth } from "@/hooks/use-auth"
import dayjs from "@/lib/dayjs"
import { mapaService, motoristaService } from "@/services/api.service"
import { Filial, Mapa, Motorista } from "@/types/consults"
import { PencilIcon } from "lucide-react"
import { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"

interface EditarMapaProps {
  mapa: Mapa
  /** filiais para o tenant "Geral"; numa filial a filial do mapa não pode ser trocada */
  filiais: Filial[]
  reload: () => void
  /** motivo pelo qual a ação está indisponível (o botão aparece desabilitado) */
  bloqueio?: string
}

const SEM_SELECAO: string[] = []
const Obrigatorio = () => <span className="text-destructive">*</span>

/** Status que o mapa terá com a data de entrega e o motorista informados (mesma regra da API). */
function statusPrevisto(dataEntrega: Date | undefined, motoristaId: string | undefined) {
  if (!dataEntrega) return undefined
  const data = dayjs(dataEntrega)
  if (data.isBefore(dayjs(), 'day')) return { label: 'Encerrado', className: 'text-muted-foreground' }
  if (!motoristaId) return { label: 'Aguardando motorista', className: 'text-amber-700 dark:text-amber-400' }
  if (data.isToday()) return { label: 'Em andamento', className: 'text-emerald-700 dark:text-emerald-400' }
  return { label: 'Agendado', className: 'text-sky-700 dark:text-sky-400' }
}

/**
 * Edição do mapa: somente filial, data de entrega, placa e motorista.
 * O status é recalculado automaticamente pela data de entrega.
 */
export default function EditarMapa({ mapa, filiais, reload, bloqueio }: EditarMapaProps) {

  const { tenant, can } = useAuth()
  const geral = !tenant || tenant.geral
  const podeDesignar = can('mapas.designar_motorista')
  const hoje = useMemo(() => dayjs().startOf('day').toDate(), [])
  const dataOriginal = useMemo(() => dayjs(mapa.data_entrega).startOf('day').toDate(), [mapa.data_entrega])

  // =============== STATES ===============
  const [open, setOpen] = useState(false)
  const [filialId, setFilialId] = useState<string | undefined>(mapa.filial?.id)
  const [dataEntrega, setDataEntrega] = useState<Date | undefined>(dataOriginal)
  const [placa, setPlaca] = useState(mapa.placa ?? '')
  const [motoristaId, setMotoristaId] = useState<string | undefined>(mapa.motorista?.id)
  const [motoristas, setMotoristas] = useState<Motorista[]>([])
  const [carregandoMotoristas, setCarregandoMotoristas] = useState(false)
  const [salvando, setSalvando] = useState(false)

  // ao abrir, parte dos dados atuais do mapa
  useEffect(() => {
    if (!open) return
    setFilialId(mapa.filial?.id)
    setDataEntrega(dataOriginal)
    setPlaca(mapa.placa ?? '')
    setMotoristaId(mapa.motorista?.id)
  }, [open, mapa, dataOriginal])

  // motoristas ativos da filial escolhida
  useEffect(() => {
    if (!open || !filialId || !podeDesignar) {
      setMotoristas([])
      return
    }

    const controller = new AbortController()
    setCarregandoMotoristas(true)
    motoristaService.read({ filial: filialId, status: 'ativo' }, controller.signal)
      .then((response) => { if (response.success) setMotoristas(response.data) })
      .catch(() => { if (!controller.signal.aborted) toast.error('Erro ao consultar motoristas') })
      .finally(() => { if (!controller.signal.aborted) setCarregandoMotoristas(false) })

    return () => controller.abort()
  }, [open, filialId, podeDesignar])

  // =============== OPÇÕES ===============
  const trocouFilial = !!filialId && filialId !== mapa.filial?.id
  const motoristaAtual = mapa.motorista && !trocouFilial ? mapa.motorista : null

  const opcoesFiliais = useMemo<Option[]>(() => {
    const lista = filiais.map((f) => ({ value: f.id, label: f.descricao }))
    // garante a filial atual na lista mesmo que as filiais ainda não tenham carregado
    if (mapa.filial && !lista.some((f) => f.value === mapa.filial.id)) {
      lista.unshift({ value: mapa.filial.id, label: mapa.filial.descricao })
    }
    return lista
  }, [filiais, mapa.filial])

  // o motorista atual aparece na lista mesmo se estiver inativo
  const opcoesMotoristas = useMemo<Option[]>(() => [
    ...(motoristaAtual && !motoristas.some((m) => m.id === motoristaAtual.id) ? [motoristaAtual] : []),
    ...motoristas,
  ].map((m) => ({
    value: m.id,
    label: `[${m.codigo}] ${m.nome}${m.id === mapa.motorista?.id ? ' (atual)' : ''}`,
  })), [motoristas, motoristaAtual, mapa.motorista?.id])

  const valorFilial = useMemo(() => (filialId ? [filialId] : SEM_SELECAO), [filialId])
  const valorMotorista = useMemo(() => (motoristaId ? [motoristaId] : SEM_SELECAO), [motoristaId])

  // =============== HANDLERS ===============
  const selecionarFilial = (ids: string[]) => {
    const nova = ids[0]
    setFilialId(nova)
    // o motorista precisa ser da filial do mapa
    setMotoristaId(nova === mapa.filial?.id ? mapa.motorista?.id : undefined)
  }

  const dataStr = dataEntrega ? dayjs(dataEntrega).format('YYYY-MM-DD') : ''
  const alterado = filialId !== mapa.filial?.id
    || dataStr !== dayjs(mapa.data_entrega).format('YYYY-MM-DD')
    || placa.trim().toUpperCase() !== (mapa.placa ?? '').toUpperCase()
    || (motoristaId ?? null) !== (mapa.motorista?.id ?? null)
  const valido = !!filialId && !!dataEntrega && !!placa.trim()
  const previsto = statusPrevisto(dataEntrega, motoristaId)

  const handleSubmit = async () => {
    if (!valido || !filialId) {
      toast.error('Informe a filial, a data de entrega e a placa.')
      return
    }

    setSalvando(true)
    try {
      const response = await mapaService.editar(mapa.id, {
        filial_id: filialId,
        data_entrega: dataStr,
        placa: placa.trim().toUpperCase(),
        motorista_id: motoristaId ?? null,
      })

      if (response.success) {
        toast.success(response.message || 'Mapa atualizado com sucesso')
        setOpen(false)
        reload()
      } else {
        toast.error(response.message || 'Erro ao atualizar o mapa')
      }
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Erro ao atualizar o mapa')
    } finally {
      setSalvando(false)
    }
  }

  // botão desabilitado não dispara eventos: o span mantém o tooltip com o motivo
  if (bloqueio) {
    return (
      <Tooltip content={bloqueio}>
        <span tabIndex={0} className="inline-flex">
          <Button size="icon" disabled aria-label="Editar mapa">
            <PencilIcon />
          </Button>
        </span>
      </Tooltip>
    )
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Tooltip content="Editar mapa">
        <DialogTrigger asChild>
          <Button size="icon" aria-label="Editar mapa">
            <PencilIcon />
          </Button>
        </DialogTrigger>
      </Tooltip>
      <DialogContent className="sm:max-w-lg" onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>Editar Mapa {mapa.codigo}</DialogTitle>
          <DialogDescription>
            Altere a filial, a data de entrega, a placa ou o motorista. O status é atualizado automaticamente pela data de entrega.
          </DialogDescription>
        </DialogHeader>

        <FieldGroup>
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
            <Field>
              <Label htmlFor={`mapa-placa-${mapa.id}`}>Placa <Obrigatorio /></Label>
              <Input id={`mapa-placa-${mapa.id}`} value={placa} maxLength={10} onChange={(e) => setPlaca(e.target.value.toUpperCase())} placeholder="ABC1D23" disabled={salvando} />
            </Field>
          </div>

          {trocouFilial && (mapa.clientes?.length ?? 0) > 0 && (
            <p className="text-xs text-amber-700 dark:text-amber-400">
              Ao trocar a filial, os clientes vinculados que não pertencem à nova filial serão desvinculados do mapa.
            </p>
          )}

          <Field>
            <Label>Motorista (opcional)</Label>
            <Select
              key={`motorista-${filialId ?? ''}`}
              options={opcoesMotoristas}
              value={valorMotorista}
              onChange={(ids) => setMotoristaId(ids[0])}
              disabled={!filialId || !podeDesignar || carregandoMotoristas || salvando}
              clearable
              placeholder={filialId ? 'Selecione o motorista' : 'Selecione a filial primeiro'}
              emptyMessage="Nenhum motorista ativo nesta filial."
            />
            {!podeDesignar && (
              <p className="text-xs text-muted-foreground">Seu grupo não tem permissão para designar motoristas.</p>
            )}
          </Field>

          {previsto && (
            <p className="text-sm text-muted-foreground">
              Status após salvar: <span className={`font-medium ${previsto.className}`}>{previsto.label}</span>
            </p>
          )}
        </FieldGroup>

        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline" disabled={salvando}>Cancelar</Button>
          </DialogClose>
          <Button onClick={handleSubmit} className="bg-emerald-500 hover:bg-emerald-500" disabled={!valido || !alterado || salvando} loading={salvando}>
            {salvando ? 'Salvando...' : 'Salvar alterações'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

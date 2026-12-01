import { Option, Select } from "@/components/custom/select";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useHeader } from "@/hooks/use-header";
import axios from "@/lib/axios";
import { avariaService, clienteService, motoristaService, tiposAvariaService } from "@/services/api.service";
import { ApiResponse } from "@/types/api-response";
import { Cliente, Motorista, NotaFiscal, TiposAvaria } from "@/types/consults";
import { ClipboardPlusIcon, ImagePlusIcon, InfoIcon, PlusIcon, SendIcon, Trash2Icon, XIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

type ProdutoNota = NotaFiscal['produtos'][number];

type ItemRegistro = {
  produtoId: string
  tipoAvariaId: string
  /** sempre em unidades (UN) */
  quantidade: number
}

type Foto = { id: string; nome: string; base64: string }

const SEM_SELECAO: string[] = [];
const MAX_FOTO_MB = 10;

/** Unidade do produto na nota; notas antigas não possuem (não assumimos UN). */
const unidadeNota = (produto?: ProdutoNota) => produto?.unidade_medida?.trim().toUpperCase() || null;

const lerComoBase64 = (file: File) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result));
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(file);
});

/**
 * Registro de avaria pelo painel, em nome do motorista, para quando o app não estiver
 * disponível (celular descarregado, problema no aparelho...).
 * A avaria fica no nome do motorista, com a observação de quem registrou, e já segue para aprovação.
 */
export default function AdminRegistrarAvaria() {

  // =============== HOOKS ===============
  const { setPageBreadcrumbs } = useHeader();
  const navigate = useNavigate();
  const fotoInput = useRef<HTMLInputElement>(null);

  // =============== DADOS ===============
  const [motoristas, setMotoristas] = useState<Motorista[]>([]);
  const [tiposAvaria, setTiposAvaria] = useState<TiposAvaria[]>([]);
  const [clientesEncontrados, setClientesEncontrados] = useState<Cliente[]>([]);
  const [notasEncontradas, setNotasEncontradas] = useState<NotaFiscal[]>([]);

  // =============== SELEÇÃO ===============
  const [motoristaId, setMotoristaId] = useState<string>();
  const [cliente, setCliente] = useState<Cliente>();
  const [nota, setNota] = useState<NotaFiscal>();
  const [itens, setItens] = useState<ItemRegistro[]>([]);
  const [fotos, setFotos] = useState<Foto[]>([]);
  const [observacao, setObservacao] = useState('');

  // item sendo adicionado
  const [produtoId, setProdutoId] = useState<string>();
  const [tipoAvariaId, setTipoAvariaId] = useState<string>();
  const [quantidade, setQuantidade] = useState<number | ''>('');

  const [loading, setLoading] = useState({ motoristas: false, enviando: false });

  const motorista = motoristas.find((m) => m.id === motoristaId);
  const produtoSelecionado = nota?.produtos.find((p) => p.id === produtoId);

  // =============== EFFECTS ===============
  useEffect(() => {
    setPageBreadcrumbs([
      { title: "Avarias", href: "/admin/avarias" },
      { title: "Registrar Avaria", href: "/admin/avarias/registrar" },
    ]);

    const controller = new AbortController();
    (async () => {
      setLoading((prev) => ({ ...prev, motoristas: true }));
      try {
        // no tenant "Geral" lista todas as filiais; numa filial a API já restringe
        const [resMotoristas, resTipos] = await Promise.all([
          motoristaService.read({ status: 'ativo' }, controller.signal),
          tiposAvariaService.read(),
        ]);
        if (resMotoristas.success) setMotoristas(resMotoristas.data);
        else toast.error(resMotoristas.message || 'Erro ao carregar motoristas');
        if (resTipos.success) setTiposAvaria(resTipos.data);
      } catch {
        if (!controller.signal.aborted) toast.error('Erro ao carregar motoristas e tipos de avaria');
      } finally {
        setLoading((prev) => ({ ...prev, motoristas: false }));
      }
    })();

    return () => controller.abort();
  }, []);

  // =============== OPÇÕES ===============
  const opcoesMotoristas = useMemo<Option[]>(() => motoristas.map((m) => ({
    value: m.id,
    label: `[${m.codigo}] ${m.nome}${m.filial ? ` — ${m.filial.descricao}` : ''}`,
  })), [motoristas]);

  const opcoesProdutos = useMemo<Option[]>(() => (nota?.produtos ?? []).map((p) => ({
    value: p.id,
    label: `[${p.codigo}] ${p.descricao} — ${p.quantidade} ${unidadeNota(p) ?? ''} na nota`.trim(),
  })), [nota]);

  const opcoesTipos = useMemo<Option[]>(() => tiposAvaria.map((t) => ({ value: t.id, label: t.nome })), [tiposAvaria]);

  const valorMotorista = useMemo(() => (motoristaId ? [motoristaId] : SEM_SELECAO), [motoristaId]);
  const valorCliente = useMemo(() => (cliente ? [cliente.id] : SEM_SELECAO), [cliente]);
  const valorNota = useMemo(() => (nota ? [nota.id] : SEM_SELECAO), [nota]);
  const valorProduto = useMemo(() => (produtoId ? [produtoId] : SEM_SELECAO), [produtoId]);
  const valorTipo = useMemo(() => (tipoAvariaId ? [tipoAvariaId] : SEM_SELECAO), [tipoAvariaId]);

  // =============== BUSCAS ===============
  const buscarClientes = useCallback(async (search: string): Promise<Option[]> => {
    const response = await clienteService.read({ search, filial: motorista?.filial?.id, limit: 50 });
    if (!response.success) return [];
    setClientesEncontrados(response.data);
    return response.data.map((c) => ({ value: c.id, label: `[${c.codigo}] ${c.nome_fantasia}` }));
  }, [motorista?.filial?.id]);

  const buscarNotas = useCallback(async (search: string): Promise<Option[]> => {
    if (!cliente) return [];
    // consulta direta (sem o cache offline do app do motorista)
    const { data } = await axios.get<ApiResponse<NotaFiscal | NotaFiscal[] | null>>(`/clientes/${cliente.id}/notas-fiscais`, { params: { search } });
    if (!data.success) return [];
    const lista = Array.isArray(data.data) ? data.data : data.data ? [data.data] : [];
    setNotasEncontradas(lista);
    return lista.map((n) => ({ value: n.id, label: `NF ${n.numero}${n.pedido ? ` • Pedido ${n.pedido}` : ''}` }));
  }, [cliente]);

  // =============== HANDLERS ===============
  const limparItemAtual = () => {
    setProdutoId(undefined);
    setTipoAvariaId(undefined);
    setQuantidade('');
  };

  const selecionarMotorista = (ids: string[]) => {
    setMotoristaId(ids[0]);
    // cliente e nota dependem da filial do motorista
    setCliente(undefined);
    setNota(undefined);
    setItens([]);
    limparItemAtual();
  };

  const selecionarCliente = (ids: string[]) => {
    setCliente(clientesEncontrados.find((c) => c.id === ids[0]));
    setNota(undefined);
    setItens([]);
    limparItemAtual();
  };

  const selecionarNota = (ids: string[]) => {
    setNota(notasEncontradas.find((n) => n.id === ids[0]));
    setItens([]);
    limparItemAtual();
  };

  const adicionarItem = () => {
    if (!produtoId || !tipoAvariaId || !quantidade || quantidade < 1) {
      toast.error('Selecione o produto, o tipo e informe a quantidade em unidades (UN).');
      return;
    }

    setItens((prev) => {
      const existente = prev.find((i) => i.produtoId === produtoId && i.tipoAvariaId === tipoAvariaId);
      if (existente) {
        toast.info('Produto e tipo já adicionados: a quantidade foi somada.');
        return prev.map((i) => (i === existente ? { ...i, quantidade: i.quantidade + quantidade } : i));
      }
      return [...prev, { produtoId, tipoAvariaId, quantidade }];
    });
    limparItemAtual();
  };

  const adicionarFotos = async (files: FileList | null) => {
    if (!files) return;
    const novas: Foto[] = [];
    for (const file of Array.from(files)) {
      if (!file.type.startsWith('image/')) {
        toast.error(`${file.name}: envie apenas imagens.`);
        continue;
      }
      if (file.size > MAX_FOTO_MB * 1024 * 1024) {
        toast.error(`${file.name}: a imagem deve ter no máximo ${MAX_FOTO_MB} MB.`);
        continue;
      }
      novas.push({ id: `${Date.now()}-${file.name}`, nome: file.name, base64: await lerComoBase64(file) });
    }
    setFotos((prev) => [...prev, ...novas]);
    if (fotoInput.current) fotoInput.current.value = '';
  };

  const limparTudo = () => {
    selecionarMotorista([]);
    setFotos([]);
    setObservacao('');
  };

  const handleSubmit = async () => {
    if (!motoristaId || !cliente || !nota || itens.length === 0) {
      toast.error('Informe o motorista, o cliente, a nota fiscal e pelo menos um produto.');
      return;
    }

    setLoading((prev) => ({ ...prev, enviando: true }));
    try {
      const response = await avariaService.registrarPainel({
        motorista_id: motoristaId,
        cliente_id: cliente.id,
        produtos: itens.map((i) => ({ produto_id: i.produtoId, tipo_avaria_id: i.tipoAvariaId, quantidade: i.quantidade })),
        anexos: fotos.map((f) => ({ nome: f.nome, base64: f.base64 })),
        observacao: observacao.trim() || undefined,
      });

      if (response.success) {
        toast.success(response.message || 'Avaria registrada e enviada para aprovação.');
        limparTudo();
        navigate(`/admin/avarias?avaria=${response.data.id}`);
      } else {
        toast.error(response.message || 'Erro ao registrar a avaria.');
      }
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Erro ao registrar a avaria.');
    } finally {
      setLoading((prev) => ({ ...prev, enviando: false }));
    }
  };

  const totalUnidades = itens.reduce((total, i) => total + i.quantidade, 0);
  const podeEnviar = !!motoristaId && !!cliente && !!nota && itens.length > 0 && !loading.enviando;

  return (
    <div className="flex flex-col gap-6 pb-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-2 text-2xl font-bold"><ClipboardPlusIcon /> Registrar Avaria</h1>
      </div>

      <Alert>
        <InfoIcon />
        <AlertTitle>Registro em nome do motorista</AlertTitle>
        <AlertDescription>
          Use quando o motorista não conseguir registrar pelo aplicativo (celular descarregado, problema no aparelho...).
          A avaria fica no nome do motorista, com a observação de que você fez o registro, e já segue para aprovação.
        </AlertDescription>
      </Alert>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* 1. MOTORISTA, CLIENTE E NOTA */}
        <Card>
          <CardHeader>
            <CardTitle>1. Motorista, cliente e nota fiscal</CardTitle>
            <CardDescription>O cliente e a nota são buscados na filial do motorista.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Motorista <span className="text-destructive">*</span></Label>
              <Select
                options={opcoesMotoristas}
                value={valorMotorista}
                onChange={selecionarMotorista}
                disabled={loading.motoristas || loading.enviando}
                placeholder={loading.motoristas ? 'Carregando motoristas...' : 'Selecione o motorista'}
                emptyMessage="Nenhum motorista ativo encontrado."
              />
            </div>

            <div className="space-y-2">
              <Label>Cliente <span className="text-destructive">*</span></Label>
              <Select
                key={`cliente-${motoristaId ?? ''}`}
                value={valorCliente}
                onChange={selecionarCliente}
                searchFn={buscarClientes}
                disabled={!motoristaId || loading.enviando}
                placeholder={motoristaId ? 'Pesquise pelo código ou nome do cliente' : 'Selecione o motorista primeiro'}
                emptyMessage="Nenhum cliente encontrado na filial do motorista."
              />
            </div>

            <div className="space-y-2">
              <Label>Nota fiscal <span className="text-destructive">*</span></Label>
              <Select
                key={`nota-${cliente?.id ?? ''}`}
                value={valorNota}
                onChange={selecionarNota}
                searchFn={buscarNotas}
                preload
                disabled={!cliente || loading.enviando}
                placeholder={cliente ? 'Pesquise pelo número da nota' : 'Selecione o cliente primeiro'}
                emptyMessage="Nenhuma nota fiscal encontrada para o cliente."
              />
            </div>
          </CardContent>
        </Card>

        {/* 2. PRODUTOS */}
        <Card>
          <CardHeader>
            <CardTitle>2. Produtos avariados</CardTitle>
            <CardDescription>
              A quantidade avariada é sempre em <strong>unidades (UN)</strong>, mesmo que o produto esteja na nota em CX, PCT, DZ...
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,0.6fr)]">
              <div className="space-y-2">
                <Label>Produto</Label>
                <Select
                  key={`produto-${nota?.id ?? ''}`}
                  options={opcoesProdutos}
                  value={valorProduto}
                  onChange={(ids) => setProdutoId(ids[0])}
                  disabled={!nota || loading.enviando}
                  placeholder={nota ? 'Selecione o produto' : 'Selecione a nota primeiro'}
                  emptyMessage="Nenhum produto na nota."
                />
              </div>
              <div className="space-y-2">
                <Label>Tipo</Label>
                <Select
                  options={opcoesTipos}
                  value={valorTipo}
                  onChange={(ids) => setTipoAvariaId(ids[0])}
                  disabled={!nota || loading.enviando}
                  placeholder="Selecione o tipo"
                />
              </div>
            </div>

            <div className="flex items-end gap-3">
              <div className="flex-1 space-y-2">
                <Label>Quantidade avariada (UN)</Label>
                <Input
                  type="number"
                  min={1}
                  inputMode="numeric"
                  value={quantidade}
                  placeholder="0"
                  disabled={!nota || loading.enviando}
                  onChange={(e) => setQuantidade(e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value, 10) || 0))}
                  onKeyDown={(e) => { if (e.key === 'Enter') adicionarItem(); }}
                />
              </div>
              <Button type="button" onClick={adicionarItem} disabled={!produtoId || !tipoAvariaId || !quantidade || loading.enviando}>
                <PlusIcon /> Adicionar
              </Button>
            </div>

            {produtoSelecionado && unidadeNota(produtoSelecionado) !== 'UN' && (
              <p className="text-xs text-amber-700 dark:text-amber-400">
                Este produto está na nota em <strong>{unidadeNota(produtoSelecionado) ?? 'unidade não informada'}</strong> ({produtoSelecionado.quantidade} na nota).
                Informe a quantidade avariada em <strong>unidades</strong>, não em {unidadeNota(produtoSelecionado) === 'CX' ? 'caixas' : 'embalagens'}.
              </p>
            )}

            <div className="divide-y rounded-md border">
              {itens.length === 0 ? (
                <p className="p-3 text-sm italic text-muted-foreground">Nenhum produto adicionado.</p>
              ) : itens.map((item) => {
                const produto = nota?.produtos.find((p) => p.id === item.produtoId);
                const tipo = tiposAvaria.find((t) => t.id === item.tipoAvariaId);
                return (
                  <div key={`${item.produtoId}-${item.tipoAvariaId}`} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                    <span className="min-w-0 truncate" title={produto?.descricao}>
                      <span className="mr-1 text-muted-foreground">[{produto?.codigo}]</span>
                      {produto?.descricao}
                    </span>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge variant="outline">{tipo?.nome}</Badge>
                      <Badge>{item.quantidade} UN</Badge>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7"
                        aria-label={`Remover ${produto?.descricao ?? 'produto'}`}
                        onClick={() => setItens((prev) => prev.filter((i) => i !== item))}
                        disabled={loading.enviando}
                      >
                        <XIcon size={16} />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
            {itens.length > 0 && (
              <p className="text-right text-xs text-muted-foreground">Total avariado: <strong className="text-rose-600">{totalUnidades} UN</strong></p>
            )}
          </CardContent>
        </Card>

        {/* 3. FOTOS E OBSERVAÇÃO */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>3. Fotos e observação</CardTitle>
            <CardDescription>
              Fotos são opcionais (ex.: enviadas pelo motorista por outro meio). A observação de que você registrou em nome do motorista é adicionada automaticamente.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-2">
              <Label>Fotos da avaria</Label>
              <input ref={fotoInput} type="file" accept="image/*" multiple className="hidden" onChange={(e) => adicionarFotos(e.target.files)} />
              <div className="flex flex-wrap gap-2">
                {fotos.map((foto) => (
                  <div key={foto.id} className="relative size-20 overflow-hidden rounded-md border">
                    <img src={foto.base64} alt={foto.nome} className="size-full object-cover" />
                    <button
                      type="button"
                      className="absolute right-0.5 top-0.5 rounded-full bg-black/60 p-0.5 text-white"
                      aria-label={`Remover ${foto.nome}`}
                      onClick={() => setFotos((prev) => prev.filter((f) => f.id !== foto.id))}
                      disabled={loading.enviando}
                    >
                      <XIcon size={14} />
                    </button>
                  </div>
                ))}
                <Button type="button" variant="outline" className="size-20 flex-col gap-1 text-xs" onClick={() => fotoInput.current?.click()} disabled={loading.enviando}>
                  <ImagePlusIcon /> Adicionar
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Observação (opcional)</Label>
              <Textarea
                value={observacao}
                maxLength={1000}
                rows={4}
                placeholder="Ex.: celular do motorista descarregou durante a rota."
                onChange={(e) => setObservacao(e.target.value)}
                disabled={loading.enviando}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={limparTudo} disabled={loading.enviando}>
          <Trash2Icon /> Limpar
        </Button>
        <Button onClick={handleSubmit} disabled={!podeEnviar} loading={loading.enviando} className="bg-emerald-500 hover:bg-emerald-500">
          <SendIcon /> {loading.enviando ? 'Registrando...' : 'Registrar e enviar para aprovação'}
        </Button>
      </div>
    </div>
  );
}

import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/hooks/use-auth';
import dayjs from '@/lib/dayjs';
import { cn } from '@/lib/utils';
import VisualizarAvaria from '@/pages/admin/avarias/visualizar-avaria';
import { useOutbox } from '@/hooks/use-offline';
import { getSyncState, isLocalId } from '@/lib/offline/outbox';
import { avariaService } from '@/services/api.service';
import { Avaria } from '@/types/consults';
import { formatDocumento, formatPhoneDisplay } from '@/utils/formatters';
import {
  AlertTriangleIcon,
  CalendarIcon,
  CheckIcon,
  CloudOffIcon,
  ClockIcon,
  RefreshCwIcon,
  CopyIcon,
  FileTextIcon,
  LayersIcon,
  TrashIcon,
  TruckIcon,
  UserIcon,
  SendIcon,
  XIcon
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';

interface AvariaCardProps {
  data: Avaria
  reloadData?: () => void;
}

export type Spinners = {
  enviando: boolean;
  removendo: boolean;
}

/**
 * Componente AvariaCard
 * Exibe informações de ocorrências com suporte a múltiplos produtos.
 */
export default function AvariaCard(props: AvariaCardProps) {

  // ======================= Hooks ====================
  const { user, can } = useAuth();
  // usuários do painel (administrador e monitoramento) veem os detalhes; o motorista vê o fluxo do app
  const painel = !!user && user.role !== 'motorista';
  const outbox = useOutbox();

  // ======================= States ===================
  const [spinners, setSpinners] = useState<Spinners>({
    enviando: false,
    removendo: false
  })
  const [copied, setCopied] = useState(false);
  const [whatsappPhone, setWhatsappPhone] = useState(props.data.whatsapp_notification_phone ?? '');
  const [retryingWhatsApp, setRetryingWhatsApp] = useState(false);

  useEffect(() => {
    setWhatsappPhone(props.data.whatsapp_notification_phone ?? '');
  }, [props.data.whatsapp_notification_phone]);

  // ======================= Variáveis =================
  const items = props.data.itens;

  // Só existe enquanto a avaria (ou o envio dela) ainda não chegou ao servidor
  const syncState = getSyncState(props.data, outbox);

  const statusColors = {
    pendente: 'bg-gray-100 text-gray-500 border-gray-200 hover:bg-gray-200 hover:text-gray-500',
    aguardando_aprovacao: 'bg-yellow-100 text-yellow-500 border-yellow-200 hover:bg-yellow-200 hover:text-yellow-500',
    aprovada: 'bg-green-100 text-green-500 border-green-200 hover:bg-green-200 hover:text-green-500',
    reprovada: 'bg-red-100 text-red-500 border-red-200 hover:bg-red-200 hover:text-red-500',
    trocada: 'bg-violet-100 text-violet-500 border-violet-200 hover:bg-violet-200 hover:text-blue-500'
  };

  const statusLabels = {
    pendente: 'Aguardando Envio',
    aguardando_aprovacao: 'Aguardando Aprovação',
    aprovada: 'Aprovada',
    reprovada: 'Reprovada',
    trocada: 'Trocada'
  };

  const produtoStatusColor = {
    '5': 'bg-yellow-100 text-yellow-500 border-yellow-200 hover:bg-yellow-200 hover:text-yellow-500',
    '39': 'bg-violet-100 text-violet-500 border-violet-200 hover:bg-violet-200 hover:text-blue-500',
  };

  const produtoStatusLabels = {
    '5': 'Avariado',
    '39': 'Inversão',
  };

  // Limite de produtos a serem exibidos antes do "ver mais"
  const MAX_VISIBLE_PRODUCTS = 3;
  const visibleProducts = items.map(item => item.produto).flat().slice(0, MAX_VISIBLE_PRODUCTS);
  const remainingCount = items.map(item => item.produto).flat().length - MAX_VISIBLE_PRODUCTS;

  /**
   * função para enviar a avaria
   */
  const handleEnviar = async () => {
    setSpinners(prev => ({ ...prev, enviando: true }));
    const response = await avariaService.enviar(props.data.id, {
      clienteId: props.data.cliente?.id,
      notaFiscalNumero: props.data.nota_fiscal?.numero,
    });
    if (response.success) {
      // Atualizar o status localmente ou refetch os dados
      if (response.queued) toast.warning(response.message);
      else toast.success('Avaria enviada com sucesso!');
      props.reloadData?.();
    } else {
      toast.error(response.message || 'Erro ao enviar avaria');
    }

    setSpinners(prev => ({ ...prev, enviando: false }));
  }

  /**
   * função para remover a avaria
   */
  const handleRemover = async () => {
    setSpinners(prev => ({ ...prev, removendo: true }));
    const response = await avariaService.remover(props.data.id);
    if (response.success) {
      // Atualizar o status localmente ou refetch os dados
      toast.success('Avaria removida com sucesso!');
      props.reloadData?.();
    } else {
      toast.error(response.message || 'Erro ao remover avaria');
    }

    setSpinners(prev => ({ ...prev, removendo: false }));
  }

  /**
   * Função para copiar o ID da avaria para a área de transferência
   */
  const handleCopyId = () => {
    navigator.clipboard.writeText(props.data.id.toString());
    setCopied(true);
    setTimeout(() => setCopied(false), 1000); // Reset after 2 seconds
  }

  const handleRetryWhatsApp = async () => {
    setRetryingWhatsApp(true);
    try {
      const response = await avariaService.retryWhatsApp(props.data.id, whatsappPhone);
      if (response.success) {
        toast.success(response.message);
        props.reloadData?.();
      } else {
        toast.error(response.message || 'Não foi possível reenviar a notificação.');
      }
    } finally {
      setRetryingWhatsApp(false);
    }
  }

  return (
    <Card className="w-full min-w-0 overflow-hidden">
      {/* Header do Card */}
      <CardHeader className="p-0 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className='flex-1'>
          <CardTitle className="flex items-center justify-between gap-2 border-b px-4 py-2">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <h1 className="min-w-0 text-base font-bold dark:text-slate-400 flex gap-2 items-center">
                {/* Avarias salvas offline ainda não têm ID do servidor; o badge ao lado indica o estado */}
                <span className="truncate">{isLocalId(props.data.id) ? 'Nova avaria' : `Avaria #${props.data.id}`}</span>
                {
                  isLocalId(props.data.id) ? null : copied ? (
                    <div className="flex shrink-0 items-center gap-1 text-emerald-500 text-xs">
                      <CheckIcon size={14} />
                      <p>Copiado!</p>
                    </div>
                  ) : (
                    <CopyIcon size={14} className="shrink-0" onClick={handleCopyId} />
                  )
                }
              </h1>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {props.data.registrado_por && (
                <Badge
                  variant="outline"
                  className="text-xs font-semibold rounded-md whitespace-nowrap border-sky-300 text-sky-700 dark:text-sky-400"
                  title={props.data.observacao ?? `Registrada pelo painel por ${props.data.registrado_por.nome}`}
                >
                  Registrada pelo painel
                </Badge>
              )}
              {syncState ? (
                <Badge
                  className={cn(
                    'text-xs font-semibold rounded-md gap-1 whitespace-nowrap',
                    syncState === 'sincronizando'
                      ? 'bg-blue-100 text-blue-600 border-blue-200 hover:bg-blue-100'
                      : 'bg-orange-100 text-orange-600 border-orange-200 hover:bg-orange-100'
                  )}
                >
                  {syncState === 'sincronizando' ? (
                    <RefreshCwIcon size={12} className='animate-spin' />
                  ) : (
                    <CloudOffIcon size={12} />
                  )}
                  {syncState === 'sincronizando' ? 'Sincronizando' : 'Aguardando conexão'}
                </Badge>
              ) : (
                <Badge className={`text-xs font-semibold rounded-md whitespace-nowrap ${statusColors[props.data.status]}`}>
                  {statusLabels[props.data.status]}
                </Badge>
              )}

              {
                props.data.status === 'pendente' && user?.role === 'motorista' && (
                  <AlertDialog>

                    <AlertDialogTrigger asChild>
                      <Button variant='outline' size='icon'>
                        <TrashIcon size={14} className='text-red-500' />
                      </Button>
                    </AlertDialogTrigger>

                    <AlertDialogContent className="w-[90%] max-w-95 rounded-3xl p-6 bg-white gap-6">

                      <AlertDialogHeader className="flex flex-col items-center text-center space-y-2">
                        <AlertDialogTitle className="text-lg leading-snug font-semibold text-slate-900">
                          Você tem certeza que deseja remover esta avaria?
                        </AlertDialogTitle>
                        <AlertDialogDescription className="text-xs font-medium text-slate-500">
                          Ao continuar a avaria será removida do sistema.
                        </AlertDialogDescription>
                      </AlertDialogHeader>

                      <AlertDialogFooter className="flex flex-col gap-3 sm:flex-col sm:space-x-0">

                        <AlertDialogCancel className="w-full h-11 mt-0 rounded-xl border border-slate-200 font-semibold text-slate-800 bg-white hover:bg-slate-50 shadow-sm">
                          Cancelar
                        </AlertDialogCancel>

                        <Button
                          onClick={handleRemover}
                          disabled={spinners.removendo}
                          loading={spinners.removendo}
                          className="w-full h-11 rounded-xl bg-red-500 hover:bg-red-700 text-white font-semibold shadow-sm"
                        >
                          {spinners.removendo ? 'Removendo Avaria...' : 'Remover Avaria'}
                        </Button>

                      </AlertDialogFooter>

                    </AlertDialogContent>
                  </AlertDialog>
                )
              }
            </div>
          </CardTitle>
          {
            user?.role !== 'motorista' && props.data.cliente && (
              <div className="flex items-center gap-2 border-b px-4 py-2 text-xs min-w-0">
                <UserIcon size={14} className='text-slate-300 shrink-0' />
                <span className="font-medium text-slate-600 dark:text-slate-300 truncate" title={props.data.cliente.razao_social}>
                  {props.data.cliente.codigo && (
                    <span className="text-slate-400 font-normal mr-1">[{props.data.cliente.codigo}]</span>
                  )}
                  {props.data.cliente.razao_social}
                </span>
                <span className="truncate hidden sm:inline">
                  {formatDocumento(props.data.cliente.documento)}
                  {(props.data.cliente.cidade || props.data.cliente.uf) && (
                    <> • {props.data.cliente.endereco} - {[props.data.cliente.cidade, props.data.cliente.uf].filter(Boolean).join('/')}</>
                  )}
                </span>
              </div>
            )
          }
          <CardDescription className='flex flex-wrap justify-between gap-x-4 gap-y-1 text-xs px-4 py-2'>
            <span className="flex min-w-0 gap-2">
              <FileTextIcon size={14} className='text-slate-300 shrink-0' />
              Nota Fiscal: #{props.data.nota_fiscal.numero}
            </span>

            <span className="flex min-w-0 gap-2">
              <CalendarIcon size={14} className='text-slate-300 shrink-0' />
              Registrada em: {dayjs(props.data.data_emissao).format('DD/MM/YYYY')}
            </span>
          </CardDescription>
        </div>
      </CardHeader>

      {/* Conteúdo Principal */}
      <CardContent className="px-4 py-3 grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Coluna 1: Lista de Produtos */}
        <div className="flex items-start gap-3">
          <div className="p-2 bg-blue-50 rounded-lg shrink-0">
            <LayersIcon size={18} className="text-blue-600" />
          </div>
          <div className="min-w-0 w-full">
            <p className="text-[10px] text-slate-400 uppercase font-bold mb-1.5 tracking-tight">Produtos ({items.length})</p>
            <div className="space-y-1.5">
              {visibleProducts.map((p, index) => (
                <div key={index} className="flex justify-between items-center text-sm gap-2">
                  <span className="min-w-0 flex-1 text-slate-500 truncate font-medium" title={p.descricao}>
                    <span className="text-slate-400 font-normal mr-1">[{p.codigo}]</span>
                    {p.descricao}
                  </span>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <Badge className={`text-xs font-semibold rounded-md whitespace-nowrap ${produtoStatusColor[p.tipo_avaria.codigo]}`}>
                      {produtoStatusLabels[p.tipo_avaria.codigo]}
                    </Badge>
                    <Badge className="text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 whitespace-nowrap">
                      {p.quantidade_avariada} UN
                    </Badge>
                  </div>
                </div>
              ))}
              {remainingCount > 0 && (
                <p className="text-[11px] text-blue-600 font-bold mt-1 bg-blue-50/50 inline-block px-1 rounded">
                  + {remainingCount} outros itens registrados
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Coluna 2: Informações do Motorista */}
        {
          user?.role !== 'motorista' && props.data.motorista && (
            <div className="flex items-start gap-3">
              <div className="p-2 bg-blue-50 rounded-lg shrink-0">
                <TruckIcon size={18} className="text-blue-600" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] text-slate-400 uppercase font-bold mb-1.5 tracking-tight">{props.data.motorista.cluster?.descricao ?? 'Motorista responsável'}</p>
                <p className="text-sm font-medium text-slate-500 truncate">
                  {props.data.motorista.mapa?.codigo && (
                    <span className="text-slate-400 font-normal mr-1">[{props.data.motorista.mapa.codigo}]</span>
                  )}
                  {props.data.motorista.nome}
                </p>
                <p className="text-xs text-slate-500 truncate mt-1">
                  Mapa: <span className="font-semibold">{props.data.motorista.mapa?.codigo ?? 'Não informado'}</span> • {props.data.motorista.filial?.descricao ?? 'Filial não informada'}
                </p>
              </div>
            </div>
          )
        }
      </CardContent>

      {/* Footer / Ações */}
      <CardFooter className={cn("px-4 py-3 flex flex-wrap items-center gap-2 border-t justify-end", {
        "justify-between": props.data.cliente?.contatos && painel
      })}>

        {can('avarias.reenviar_whatsapp') && props.data.whatsapp_notification_status === 'failed' && (
          <div role="alert" className="w-full rounded-md border border-red-200 bg-red-50 dark:border-slate-500 dark:bg-slate-900 p-3 text-red-700">
            <div className="mb-2 flex gap-2 text-sm font-medium">
              <AlertTriangleIcon size={16} className="mt-0.5 shrink-0" />
              <p>O envio pelo WhatsApp falhou na avaria #{props.data.id}. Informe um número válido para corrigir e reenviar.</p>
            </div>
            <p className="mb-2 text-xs">{props.data.whatsapp_notification_error}</p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input inputMode="tel" aria-label={`Novo WhatsApp da avaria ${props.data.id}`} placeholder="DDD + número" value={whatsappPhone} onChange={(event) => setWhatsappPhone(event.target.value)} />
              <Button onClick={handleRetryWhatsApp} loading={retryingWhatsApp} disabled={retryingWhatsApp || whatsappPhone.trim() === ''}>
                {!retryingWhatsApp && <SendIcon size={16} />}
                Atualizar e reenviar
              </Button>
            </div>
          </div>
        )}

        {painel && props.data.whatsapp_notification_status === 'pending' && (
          <div role="status" className="w-full rounded-md border border-blue-200 bg-blue-50 p-3 text-sm text-blue-700">
            <div className="flex items-center gap-2 font-medium">
              <SendIcon size={16} className="shrink-0" />
              <p>A notificação da avaria #{props.data.id} está sendo enviada para {props.data.whatsapp_notification_phone}.</p>
            </div>
          </div>
        )}

        {
          painel && props.data.cliente?.contatos && (
            <p className="text-sm text-muted-foreground">Notificações enviadas para o número: {formatPhoneDisplay(props.data.cliente?.contatos.find(contato => contato.isWhatsapp)?.telefone ?? '')}</p>
          )
        }

        {/* Mensagens de status (Exclusivas para Motorista) */}
        {user?.role === 'motorista' && (
          <>
            {props.data.status === 'pendente' && (
              dayjs(props.data.data_emissao).isBefore(dayjs(), 'day') && !spinners.enviando ? (
                <div className="text-sm w-full text-amber-600 flex gap-2 items-center">
                  <AlertTriangleIcon size={16} className="mr-1" />
                  <p>Envio atrasado, contate o monitoramento!</p>
                </div>
              ) : (
                <Button className="w-full" onClick={handleEnviar} disabled={spinners.enviando || dayjs(props.data.data_emissao).isBefore(dayjs(), 'day')} loading={spinners.enviando}>
                  {
                    spinners.enviando ? 'Enviando...' : 'Enviar para análise'
                  }
                </Button>
              )
            )}

            {props.data.status === 'aguardando_aprovacao' && (
              <div className="text-sm font-medium text-slate-500 flex items-center gap-2">
                <ClockIcon size={16} />
                Aguardando aprovação do monitoramento!
              </div>
            )}

            {props.data.status === 'aprovada' && (
              <div className="text-sm font-medium text-green-600 flex items-center">
                <CheckIcon size={16} className="mr-1" />
                Troca aprovada, o envio será realizado na próxima entrega!
              </div>
            )}

            {props.data.status === 'reprovada' && (
              <div className="text-sm font-medium text-red-600 flex items-center">
                <XIcon size={16} className="mr-1" />
                Troca reprovada
              </div>
            )}
          </>
        )}

        {/* Detalhes e edição da avaria (administrador e monitoramento) */}
        {painel && (
          <VisualizarAvaria avaria={props.data} reload={() => props.reloadData?.()} />
        )}
      </CardFooter>
    </Card >
  );
};

import { Base } from "./app"

export type StatusAvaria = 'pendente' | 'aguardando_aprovacao' | 'aprovada' | 'reprovada' | 'trocada'

export type Avaria = Base & {
  status: StatusAvaria
  data_emissao: string
  data_aprovacao: string | null
  motivo_reprovacao: string | null
  /** preenchidos quando a avaria foi registrada pelo painel em nome do motorista */
  observacao?: string | null
  registrado_por?: { id: string, nome: string } | null
  whatsapp_notification_status: 'pending' | 'sent' | 'failed' | null
  whatsapp_notification_phone: string | null
  whatsapp_notification_error: string | null
  whatsapp_notification_sent_at: string | null
  itens: ItemAvaria[]
  anexos: Anexo[]
  nota_fiscal: NotaFiscal

  cliente?: Cliente // para consulta no painel
  motorista?: Motorista // para consulta no painel
  aprovador?: { id: string, nome: string } | null
}

export type Produto = Base & {
  codigo: string
  descricao: string
  marca: TipoMarca
  embalagem: Embalagem
  ean: string
}

export type TipoMarca = {
  id: string
  codigo: string
  descricao: string
}

export type Embalagem = {
  id: string
  codigo: string
  descricao: string
}

export type Filial = Base & {
  codigo: string
  descricao: string
}

export type Cluster = Base & {
  codigo: string
  descricao: string
}

export type Categoria = Base & {
  descricao: string
}

export type Contato = {
  id: string
  telefone: string
  isWhatsapp: boolean
}

export type Anexo = Base & {
  path: string
}

export type Motorista = Base & {
  codigo: string
  nome: string
  cpf: string
  status: "ativo" | "inativo" | "bloqueado"
  celular_corporativo: string
  data_admissao: string
  filial: Filial
  cluster: Cluster

  mapa?: Mapa // para consulta no painel
}

export type Cliente = Base & {
  filial: Filial
  categoria: Categoria
  contatos: Contato[]
  codigo: string
  documento: string
  nome_fantasia: string
  razao_social: string
  endereco: string
  complemento: string
  bairro: string
  cidade: string
  uf: string
  cep: string
  latitude: number
  longitude: number
  status: 'ativo' | 'inativo'
  tipo_pessoa: string
  quantidade_notas: number
}

export type NotaFiscal = Base & {
  numero: string
  pedido: string
  data_emissao: string
  produtos: (ProdutoNotaFiscal & Produto)[]
}

export type Mapa = {
  id: string
  codigo: string
  data_entrega: string
  /** quando o motorista foi designado (a rota vale só neste dia) */
  designado_em?: string | null
  /** rotas são encerradas às 00h do dia seguinte à data de entrega */
  encerrado_em?: string | null
  /** calculado pela data de entrega: futura => agendado, hoje => em_andamento, passou => encerrado */
  status?: 'nao_designado' | 'agendado' | 'em_andamento' | 'encerrado'
  placa: string
  filial: Filial
  motorista: Motorista | null
  clientes: Cliente[]
}

export type TipoAvariaCodes = '5' | '39'

export type TiposAvaria = Base & {
  codigo: TipoAvariaCodes
  nome: string
  descricao: string
}

export type ProdutoNotaFiscal = Base & {
  quantidade: number
  quantidade_avariada?: number
  unidade_medida?: string | null
  valor_total: string
}

export type ItemAvaria = Base & {
  produto: {
    id: string
    codigo: string
    descricao: string
    quantidade_avariada: number
    /** quantidade do produto na nota, na unidade da nota (unidade_medida) */
    quantidade_total: number
    unidade_medida?: string | null
    /** a quantidade avariada é sempre em unidades */
    unidade_avariada?: 'UN'
    tipo_avaria: TiposAvaria
  }
  trocas?: TrocaAvaria[]
}

export type TrocaAvaria = Base & {
  quantidade: number
  quantidade_movimento: number
  operacao: '5' | '39'
  data_operacao: string
  correcoes: number
  motivo_parcial: string | null
  responsavel: { id: string, nome: string } | null
}

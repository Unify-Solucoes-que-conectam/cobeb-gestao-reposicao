/**
 * Temporadas comemorativas (Natal, etc.): durante o período, o ícone do app (PWA),
 * o favicon e as logomarcas usam as imagens da pasta `public/temporadas/<id>/`.
 * Fora do período (ou se a imagem não existir na pasta) o app usa as imagens normais.
 *
 * As datas se repetem todo ano, no formato "MM-DD" (início e fim inclusos).
 * Uma temporada pode virar o ano (ex.: 12-01 a 01-06).
 *
 * Arquivos aceitos na pasta da temporada (todos opcionais). Vale o nome curto ou o mesmo
 * nome da imagem normal; a extensão pode ser png, svg, webp, jpg ou ico:
 *   icon-192 | cobeb-192x192         ícone do app instalado, 192x192 (também usado como apple-touch-icon)
 *   icon-512 | cobeb-512x512         ícone do app instalado, 512x512
 *   favicon                          ícone da aba do navegador
 *   logo-light | cobeb-logo-light    logo clara, usada sobre fundo escuro (tema escuro e header do app do motorista)
 *   logo-dark | cobeb-logo-dark      logo escura, usada sobre fundo claro (tema claro)
 *   brand | brand-dark               marca da tela "Instalar nosso app"
 *   avatar | cobeb-profile-light     imagem do avatar no menu do usuário (painel)
 * Os ícones do app instalado (icon-192/icon-512) precisam ser .png.
 *
 * Este arquivo também é lido pelo vite.config.ts (gera um manifest por temporada):
 * não importe nada do navegador aqui.
 */
export type Temporada = {
  /** nome da pasta em public/temporadas */
  id: string
  nome: string
  /** "MM-DD" */
  inicio: string
  /** "MM-DD" */
  fim: string
}

/** Imagens que podem ser trocadas na temporada e os nomes de arquivo aceitos (sem extensão). */
export const IMAGENS_TEMPORADA = {
  'icon-192': ['icon-192', 'cobeb-192x192'],
  'icon-512': ['icon-512', 'cobeb-512x512'],
  favicon: ['favicon'],
  'logo-light': ['logo-light', 'cobeb-logo-light'],
  'logo-dark': ['logo-dark', 'cobeb-logo-dark'],
  brand: ['brand', 'brand-dark'],
  avatar: ['avatar', 'cobeb-profile-light'],
} as const

export type ImagemTemporada = keyof typeof IMAGENS_TEMPORADA

/** Arquivo da imagem entre os arquivos da pasta da temporada (o primeiro nome aceito que existir). */
export function arquivoDaImagem(nome: ImagemTemporada, arquivos: string[], extensoes?: string[]): string | undefined {
  for (const aceito of IMAGENS_TEMPORADA[nome]) {
    const arquivo = arquivos.find((a) => {
      const ponto = a.lastIndexOf('.')
      return ponto > 0 && a.slice(0, ponto) === aceito
        && (!extensoes || extensoes.includes(a.slice(ponto + 1).toLowerCase()))
    })
    if (arquivo) return arquivo
  }
  return undefined
}

export const TEMPORADAS: Temporada[] = [
  { id: 'natal', nome: 'Natal', inicio: '12-01', fim: '01-06' },
]

/** Temporada em vigor na data informada (data local do aparelho). */
export function temporadaNaData(data: Date, temporadas: Temporada[] = TEMPORADAS): Temporada | null {
  const dia = `${String(data.getMonth() + 1).padStart(2, '0')}-${String(data.getDate()).padStart(2, '0')}`

  return temporadas.find(({ inicio, fim }) => (
    inicio <= fim
      ? dia >= inicio && dia <= fim
      // vira o ano: de "inicio" até 31/12 ou de 01/01 até "fim"
      : dia >= inicio || dia <= fim
  )) ?? null
}

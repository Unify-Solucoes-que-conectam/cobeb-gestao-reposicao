import { useSyncExternalStore } from 'react'
import arquivosPorTemporada from 'virtual:temporadas'

import { runtimeConfig } from '@/config/runtime'
import { ImagemTemporada, TEMPORADAS, Temporada, arquivoDaImagem, temporadaNaData } from '@/config/temporadas'

export type { ImagemTemporada }

/**
 * Temporada em vigor. TEMPORADA (runtime-config / VITE_TEMPORADA) força uma temporada
 * pelo id, ou desliga com "nenhuma"; vazio = segue o calendário.
 */
function calcularTemporada(): Temporada | null {
  const forcada = runtimeConfig.TEMPORADA.trim().toLowerCase()
  if (forcada === 'nenhuma') return null
  if (forcada) return TEMPORADAS.find((t) => t.id === forcada) ?? null
  return temporadaNaData(new Date())
}

let atual = calcularTemporada()
const ouvintes = new Set<() => void>()

/** URL da imagem da temporada atual, ou undefined para usar a imagem normal. */
export function imagemTemporada(nome: ImagemTemporada, temporada = atual): string | undefined {
  if (!temporada) return undefined
  const arquivo = arquivoDaImagem(nome, arquivosPorTemporada[temporada.id] ?? [])
  return arquivo ? `/temporadas/${temporada.id}/${arquivo}` : undefined
}

/** Atualiza no <head> o manifest (ícone do app instalado), o favicon e o apple-touch-icon. */
function aplicarNoDocumento() {
  const link = (rel: string) => {
    let el = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`)
    if (!el) {
      el = document.createElement('link')
      el.rel = rel
      document.head.appendChild(el)
    }
    return el
  }

  // um manifest por temporada é gerado no build (vite.config.ts)
  link('manifest').href = atual ? `/manifest-${atual.id}.webmanifest` : '/manifest.webmanifest'

  const favicon = imagemTemporada('favicon')
  link('icon').href = favicon ?? '/favicon.ico'

  link('apple-touch-icon').href = imagemTemporada('icon-192') ?? '/cobeb-192x192.png'
}

function reavaliar() {
  const nova = calcularTemporada()
  if (nova?.id === atual?.id) return
  atual = nova
  aplicarNoDocumento()
  ouvintes.forEach((ouvinte) => ouvinte())
}

/**
 * Aplica a temporada ao abrir o app e reavalia na virada do dia
 * (e quando o app volta do segundo plano, já que o celular suspende timers).
 */
export function iniciarTemporada() {
  aplicarNoDocumento()

  const agendar = () => {
    const agora = new Date()
    const meiaNoite = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + 1, 0, 0, 1)
    setTimeout(() => {
      reavaliar()
      agendar()
    }, meiaNoite.getTime() - agora.getTime())
  }
  agendar()

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') reavaliar()
  })
}

/** Temporada atual; o componente é atualizado quando a temporada começa ou termina. */
export function useTemporada(): Temporada | null {
  return useSyncExternalStore(
    (ouvinte) => {
      ouvintes.add(ouvinte)
      return () => ouvintes.delete(ouvinte)
    },
    () => atual,
  )
}

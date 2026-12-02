import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react-swc'
import { existsSync, readdirSync, readFileSync } from 'fs'
import path, { resolve } from 'path'
import { defineConfig, type Plugin } from 'vite'
import svgr from 'vite-plugin-svgr'
import { VitePWA, type ManifestOptions } from 'vite-plugin-pwa'
import { TEMPORADAS, arquivoDaImagem } from './src/config/temporadas'

const packageJson = JSON.parse(readFileSync(resolve(__dirname, 'package.json'), 'utf-8'))

// Data/hora do build: identifica cada publicação mesmo sem alterar a versão do package.json
const buildDate = new Date().toISOString()

const manifest: Partial<ManifestOptions> = {
  name: 'Cobeb - Gestão de Reposição',
  short_name: 'Gestão de Reposição',
  description: 'Sistema desenvolvido para gestão de reposição de avarias.',
  theme_color: '#ffffff',
  display: 'standalone',

  start_url: '/auth/login?utm_source=pwa',
  icons: [
    { src: 'cobeb-192x192.png', sizes: '192x192', type: 'image/png' },
    { src: 'cobeb-512x512.png', sizes: '512x512', type: 'image/png' },
  ],

  screenshots: [
    {
      src: 'screenshot-mobile.png',
      sizes: '530x910',
      type: 'image/png',
      form_factor: 'narrow',
      label: 'Tela Inicial no Celular'
    },
    {
      src: 'screenshot-desktop.png',
      sizes: '1907x909',
      type: 'image/png',
      form_factor: 'wide',
      label: 'Painel no Computador'
    }
  ]
}

/**
 * Temporadas (Natal etc.): ver src/config/temporadas.ts.
 * - módulo "virtual:temporadas": quais imagens existem em public/temporadas/<id>/
 * - um manifest por temporada (/manifest-<id>.webmanifest) com o ícone da temporada;
 *   o app troca o <link rel="manifest"> conforme a data (src/lib/temporada.ts)
 */
function temporadas(): Plugin {
  const VIRTUAL = 'virtual:temporadas'
  const pasta = resolve(__dirname, 'public/temporadas')

  const arquivos = (id: string) => {
    const dir = resolve(pasta, id)
    return existsSync(dir) ? readdirSync(dir).filter((f) => !f.startsWith('.')) : []
  }

  const manifestDa = (id: string) => {
    const existentes = arquivos(id)
    const icone = (nome: 'icon-192' | 'icon-512', padrao: string) => {
      const arquivo = arquivoDaImagem(nome, existentes, ['png'])
      return arquivo ? `/temporadas/${id}/${arquivo}` : `/${padrao}`
    }
    return JSON.stringify({
      ...manifest,
      icons: [
        { src: icone('icon-192', 'cobeb-192x192.png'), sizes: '192x192', type: 'image/png' },
        { src: icone('icon-512', 'cobeb-512x512.png'), sizes: '512x512', type: 'image/png' },
      ],
      screenshots: manifest.screenshots?.map((s) => ({ ...s, src: `/${s.src}` })),
    })
  }

  return {
    name: 'cobeb-temporadas',
    resolveId: (id) => (id === VIRTUAL ? `\0${VIRTUAL}` : undefined),
    load(id) {
      if (id !== `\0${VIRTUAL}`) return
      return `export default ${JSON.stringify(Object.fromEntries(TEMPORADAS.map((t) => [t.id, arquivos(t.id)])))}`
    },
    configureServer(server) {
      // em dev, imagem adicionada/removida na pasta da temporada: refaz a lista e recarrega a página
      server.watcher.add(pasta)
      const atualizar = (arquivo: string) => {
        if (!resolve(arquivo).startsWith(pasta)) return
        const mod = server.moduleGraph.getModuleById(`\0${VIRTUAL}`)
        if (mod) server.moduleGraph.invalidateModule(mod)
        server.ws.send({ type: 'full-reload' })
      }
      server.watcher.on('add', atualizar)
      server.watcher.on('unlink', atualizar)

      server.middlewares.use((req, res, next) => {
        const id = req.url?.match(/^\/manifest-([\w-]+)\.webmanifest/)?.[1]
        if (!id || !TEMPORADAS.some((t) => t.id === id)) return next()
        res.setHeader('Content-Type', 'application/manifest+json')
        res.end(manifestDa(id))
      })
    },
    generateBundle() {
      for (const t of TEMPORADAS) {
        this.emitFile({ type: 'asset', fileName: `manifest-${t.id}.webmanifest`, source: manifestDa(t.id) })
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    svgr(),
    tailwindcss(),
    temporadas(),
    VitePWA({
      // 'prompt': a nova versão é baixada em segundo plano e o usuário recebe um aviso
      // para aplicar (src/lib/pwa-update.ts). Evita recarregar a tela no meio de um registro.
      registerType: 'prompt',
      // O registro do SW é feito manualmente em src/lib/pwa-update.ts
      injectRegister: false,
      devOptions: {
        enabled: true
      },
      manifest,
      workbox: {
        // atualizar tamanho máximo de arquivo em cache
        maximumFileSizeToCacheInBytes: 10 * 1024 * 1024, // 10 MB

        // Todo o "casco" do app é pré-cacheado: HTML, JS, CSS, imagens, fontes e sons.
        // É isso que permite abrir o app sem internet.
        globPatterns: ['**/*.{js,css,html,ico,png,svg,jpg,jpeg,webp,woff,woff2,ttf,mp3,webmanifest}'],
        // runtime-config.js é gerado quando o container inicia (docker-entrypoint.d),
        // então não pode ir para o precache com o conteúdo do build. Ver runtimeCaching.
        globIgnores: ['**/runtime-config.js'],

        // Navegação (inclusive F5 em /client/home etc.) sempre cai no index.html da SPA
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],

        cleanupOutdatedCaches: true,
        clientsClaim: true,
        // skipWaiting fica desligado: o novo SW aguarda o usuário confirmar a atualização
        skipWaiting: false,

        // Apenas recursos de terceiros. As chamadas à API NÃO passam pelo service worker:
        // os dados de consulta ficam no IndexedDB e as ações feitas offline na fila
        // (src/lib/offline), que controla ordem, erros e reenvio.
        runtimeCaching: [
          {
            // Configuração do ambiente (URL da API etc.): sempre busca a versão do servidor,
            // usando a cópia salva apenas quando estiver sem internet
            urlPattern: ({ url }) => url.pathname === '/runtime-config.js',
            handler: 'NetworkFirst',
            options: {
              cacheName: 'runtime-config',
              networkTimeoutSeconds: 3,
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // CSS das fontes do Google
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'google-fonts-stylesheets' },
          },
          {
            // arquivos das fontes
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-webfonts',
              expiration: { maxEntries: 20, maxAgeSeconds: 365 * 24 * 60 * 60 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    })
  ],
  define: {
    __APP_VERSION__: JSON.stringify(packageJson.version),
    __APP_BUILD_DATE__: JSON.stringify(buildDate),
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 3000,
    watch: {
      usePolling: true,
    },
    host: true,
    strictPort: true,
  },
  build: {
    chunkSizeWarningLimit: 10000,
  },
})

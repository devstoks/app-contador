/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { fileURLToPath, URL } from 'node:url'
import pkg from './package.json' with { type: 'json' }

/*
  Chaves do Supabase. A integração Supabase da Vercel cria as variáveis com nomes de Next.js
  (NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY…) e o Vite só enxerga as que começam
  com VITE_. Aqui copiamos SÓ a URL e a chave pública para os nomes que o app usa.
  Chaves secretas (service_role, sb_secret, JWT secret, Postgres) nunca entram no app.
*/
const env = process.env
const pick = (...names: string[]) => names.map((n) => env[n]).find((v) => v && v.trim())
env.VITE_SUPABASE_URL ||= pick('NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_URL') ?? ''
env.VITE_SUPABASE_PUBLISHABLE_KEY ||=
  pick(
    'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
    'SUPABASE_PUBLISHABLE_KEY',
    'NEXT_PUBLIC_SUPABASE_ANON_KEY',
    'SUPABASE_ANON_KEY',
  ) ?? ''
// endereço público do app, para o link de convite (a Vercel informa no build)
env.VITE_APP_URL ||= env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}/` : ''
if (env.VITE_SUPABASE_PUBLISHABLE_KEY.startsWith('sb_secret_'))
  throw new Error('A chave do app não pode ser a secret key do Supabase.')

export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        id: 'contador',
        name: 'Contador',
        short_name: 'Contador',
        description: 'Quanto pagar, até quando e quem te deve. Faturas, cartões emprestados e acertos.',
        lang: 'pt-BR',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0a0a0a',
        theme_color: '#0a0a0a',
        categories: ['finance', 'productivity'],
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Novo gasto', url: './#/?novo=gasto', icons: [{ src: 'pwa-192.png', sizes: '192x192' }] },
          { name: 'Pessoas', url: './#/pessoas', icons: [{ src: 'pwa-192.png', sizes: '192x192' }] },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // fontes de alfabetos que o português não usa ficam fora do cache offline
        globIgnores: ['**/*vietnamese*', '**/*latin-ext*', '**/*cyrillic*', '**/*greek*'],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  // o cliente do Supabase deixa o pacote principal maior; o app fica guardado offline mesmo assim
  build: {
    chunkSizeWarningLimit: 700,
    rolldownOptions: {
      output: {
        // bibliotecas grandes em arquivos separados (o navegador guarda e só baixa de novo quando mudam)
        advancedChunks: {
          groups: [
            { name: 'motion', test: /node_modules[\\/](motion|framer-motion|motion-dom|motion-utils)/ },
            { name: 'supabase', test: /node_modules[\\/]@supabase/ },
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler|react-router)[\\/]/ },
          ],
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    setupFiles: ['src/test/setup.ts'],
  },
})

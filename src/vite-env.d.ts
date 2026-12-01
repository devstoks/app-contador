/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/react" />

declare const __APP_VERSION__: string

interface ImportMetaEnv {
  /** https://<projeto>.supabase.co */
  readonly VITE_SUPABASE_URL?: string
  /** Chave pública do projeto (sb_publishable_…). Nunca coloque a service_role/secret aqui. */
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string
  /** Nome antigo da chave pública (anon). Use só se o seu projeto ainda mostra esse nome. */
  readonly VITE_SUPABASE_ANON_KEY?: string
  /** Endereço público do app (link de convite). Na Vercel é preenchido sozinho. */
  readonly VITE_APP_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

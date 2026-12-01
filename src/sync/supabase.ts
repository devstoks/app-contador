import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Remote, RemoteRecord } from './engine'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ??
  import.meta.env.VITE_SUPABASE_ANON_KEY) as string | undefined

/**
 * Cliente do Supabase. Fica `null` quando o .env não tem as chaves:
 * aí o app funciona só neste aparelho, sem conta.
 * A chave usada aqui é a pública (publishable/anon): quem protege os dados são as regras (RLS) do banco.
 */
export const supabase: SupabaseClient | null =
  url && key
    ? createClient(url, key, {
        auth: {
          flowType: 'pkce',
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          storageKey: 'contador.auth',
        },
      })
    : null

export const cloudEnabled = supabase !== null

/** Liga a sincronização à tabela `records` (veja supabase/schema.sql). */
export function supabaseRemote(client: SupabaseClient, userId: string): Remote {
  return {
    async push(rows) {
      const { error } = await client.from('records').upsert(
        rows.map((r) => ({ user_id: userId, ...r })),
        { onConflict: 'user_id,id' },
      )
      if (error) throw new Error(error.message)
    },
    async pull({ from, inclusive, limit }) {
      let q = client
        .from('records')
        .select('id,kind,data,updated_at,deleted_at,server_updated_at')
        .eq('user_id', userId)
        .order('server_updated_at', { ascending: true })
        .limit(limit)
      if (from) q = inclusive ? q.gte('server_updated_at', from) : q.gt('server_updated_at', from)
      const { data, error } = await q
      if (error) throw new Error(error.message)
      return (data ?? []) as RemoteRecord[]
    },
  }
}

/** Traduz os erros mais comuns para algo que dá para resolver. */
export function friendlyError(message: string): string {
  const m = message.toLowerCase()
  if (m.includes('failed to fetch') || m.includes('network') || m.includes('load failed'))
    return 'Sem conexão com a internet.'
  if (m.includes('records') && (m.includes('does not exist') || m.includes('schema cache')))
    return 'Falta criar a tabela no Supabase (rode o supabase/schema.sql).'
  if (m.includes('jwt') || m.includes('refresh token')) return 'Sua sessão expirou. Entre de novo.'
  if (m.includes('row-level security')) return 'O Supabase recusou: confira as regras (RLS).'
  return message
}

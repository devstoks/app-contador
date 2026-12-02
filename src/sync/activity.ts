import type { SupabaseClient } from '@supabase/supabase-js'

/*
  Tempo de uso (para o painel de admin): enquanto o app está na tela, a cada minuto
  manda quantos segundos a pessoa ficou com ele aberto. Só conta com a tela visível.
  O servidor guarda só o total do dia por pessoa (nada do que ela lança).
*/

const EVERY_MS = 60_000
/** Voltou depois desse tempo fora: conta como uma nova sessão. */
const NEW_SESSION_AFTER_MS = 30 * 60_000

let timer: ReturnType<typeof setInterval> | undefined
let client: SupabaseClient | null = null
let visibleSince: number | null = null
let pending = 0
let lastSent = 0
let newSession = true

function collect() {
  if (visibleSince !== null) {
    const now = Date.now()
    pending += (now - visibleSince) / 1000
    visibleSince = now
  }
}

async function flush(force = false) {
  collect()
  const secs = Math.round(pending)
  if (!client || (!force && secs < 5 && !newSession)) return
  pending = 0
  const send = Math.min(secs, 120)
  const session = newSession
  newSession = false
  lastSent = Date.now()
  const { error } = await client.rpc('touch_activity', { secs: send, new_session: session })
  if (error) {
    // tenta de novo no próximo minuto
    pending += send
    newSession = newSession || session
  }
}

function onVisibility() {
  if (document.visibilityState === 'visible') {
    if (Date.now() - lastSent > NEW_SESSION_AFTER_MS) newSession = true
    visibleSince = Date.now()
    void flush(true)
  } else {
    void flush(true)
    visibleSince = null
  }
}

export function startActivity(c: SupabaseClient) {
  stopActivity()
  client = c
  newSession = true
  visibleSince = document.visibilityState === 'visible' ? Date.now() : null
  document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('pagehide', onVisibility)
  void flush(true)
  timer = setInterval(() => void flush(), EVERY_MS)
}

export function stopActivity() {
  clearInterval(timer)
  timer = undefined
  if (client) void flush(true)
  client = null
  visibleSince = null
  pending = 0
  if (typeof document !== 'undefined') {
    document.removeEventListener('visibilitychange', onVisibility)
    window.removeEventListener('pagehide', onVisibility)
  }
}

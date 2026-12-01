import { useSyncExternalStore } from 'react'
import { db, onLocalWrite } from '@/db/db'
import { pendingCount, syncOnce, type Remote } from './engine'
import { friendlyError } from './supabase'

export type SyncStatus = 'off' | 'idle' | 'syncing' | 'offline' | 'error'

export interface SyncState {
  status: SyncStatus
  lastSyncAt: number | null
  error: string | null
  /** Mudanças deste aparelho que ainda não subiram. */
  pending: number
}

let state: SyncState = { status: 'off', lastSyncAt: null, error: null, pending: 0 }
const listeners = new Set<() => void>()
const set = (patch: Partial<SyncState>) => {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

export function useSyncState(): SyncState {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => state,
  )
}

/* ---------------- controle ---------------- */

let remote: Remote | null = null
let running: Promise<void> | null = null
let again = false
let debounce: ReturnType<typeof setTimeout> | undefined
let interval: ReturnType<typeof setInterval> | undefined
let stopWrites: (() => void) | undefined

const EVERY_MS = 45_000

async function refreshPending() {
  try {
    set({ pending: await pendingCount() })
  } catch {
    /* banco fechando: ignora */
  }
}

async function run(): Promise<void> {
  if (!remote) return
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    set({ status: 'offline' })
    await refreshPending()
    return
  }
  set({ status: 'syncing' })
  try {
    await syncOnce(remote)
    const now = Date.now()
    await db.meta.put({ key: 'sync.lastAt', value: now })
    set({ status: 'idle', lastSyncAt: now, error: null })
  } catch (e) {
    const msg = friendlyError(e instanceof Error ? e.message : String(e))
    set({ status: msg.startsWith('Sem conexão') ? 'offline' : 'error', error: msg })
  }
  await refreshPending()
}

/** Sincroniza agora (se já estiver rodando, roda de novo logo depois). */
export function syncNow(): Promise<void> {
  if (!remote) return Promise.resolve()
  if (running) {
    again = true
    return running
  }
  running = run().finally(() => {
    running = null
    if (again) {
      again = false
      void syncNow()
    }
  })
  return running
}

/** Pede uma sincronização daqui a pouco (junta várias edições seguidas numa só). */
export function requestSync(delay = 1200): void {
  if (!remote) return
  clearTimeout(debounce)
  debounce = setTimeout(() => void syncNow(), delay)
}

const onOnline = () => void syncNow()
const onVisible = () => {
  if (document.visibilityState === 'visible') void syncNow()
}

export async function startSync(r: Remote): Promise<void> {
  stopSync()
  remote = r
  const last = (await db.meta.get('sync.lastAt'))?.value
  set({ status: 'idle', error: null, lastSyncAt: typeof last === 'number' ? last : null })
  stopWrites = onLocalWrite(() => {
    void refreshPending()
    requestSync()
  })
  window.addEventListener('online', onOnline)
  document.addEventListener('visibilitychange', onVisible)
  interval = setInterval(() => {
    if (document.visibilityState === 'visible') void syncNow()
  }, EVERY_MS)
  void syncNow()
}

export function stopSync(): void {
  remote = null
  clearTimeout(debounce)
  clearInterval(interval)
  stopWrites?.()
  stopWrites = undefined
  if (typeof window !== 'undefined') {
    window.removeEventListener('online', onOnline)
    document.removeEventListener('visibilitychange', onVisible)
  }
  set({ status: 'off', error: null, pending: 0 })
}

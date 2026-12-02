import {
  db,
  DATA_TABLES,
  SETTINGS_ID,
  type DataTable,
  type OutboxRow,
  type SyncKind,
} from '@/db/db'
import { recordSchemas } from '@/db/backup'
import { getSettings } from '@/db/repo'
import { DEFAULT_SETTINGS, type BaseRecord } from '@/domain/types'
import { isPhoto } from '@/lib/photo'

/** Uma linha da tabela `records` no Supabase. */
export interface RemoteRecord {
  id: string
  kind: SyncKind
  data: unknown
  /** updatedAt do aparelho (ms) — a versão maior vence. */
  updated_at: number
  deleted_at: number | null
  /** Quando o servidor recebeu (serve de marcador para baixar só o que é novo). */
  server_updated_at: string
}

export type OutgoingRecord = Omit<RemoteRecord, 'server_updated_at'>

/** O que a sincronização precisa da nuvem (no app é o Supabase; nos testes, uma nuvem de mentira). */
export interface Remote {
  push(rows: OutgoingRecord[]): Promise<void>
  pull(opts: { from: string | null; inclusive: boolean; limit: number }): Promise<RemoteRecord[]>
}

const PUSH_BATCH = 200
const PULL_PAGE = 500
/** Ao continuar de onde parou, volta uns segundos para não perder nada gravado ao mesmo tempo. */
const OVERLAP_MS = 5000
const CURSOR_KEY = 'sync.cursor'

const isDataTable = (k: string): k is DataTable => (DATA_TABLES as readonly string[]).includes(k)

/** Envia a fila deste aparelho para a nuvem. */
export async function push(remote: Remote): Promise<number> {
  const entries = await db.outbox.orderBy('stamp').toArray()
  let sent = 0
  for (let i = 0; i < entries.length; i += PUSH_BATCH) {
    const chunk = entries.slice(i, i + PUSH_BATCH)
    const rows: OutgoingRecord[] = []
    const pushed = new Map<string, number>()
    const missing: OutboxRow[] = []
    for (const e of chunk) {
      if (e.kind === 'settings') {
        const s = await getSettings()
        rows.push({
          id: SETTINGS_ID,
          kind: 'settings',
          data: s,
          updated_at: s.updatedAt,
          deleted_at: null,
        })
        pushed.set(e.key, s.updatedAt)
        continue
      }
      const r = (await db.table(e.kind).get(e.id)) as BaseRecord | undefined
      if (!r) {
        missing.push(e)
        continue
      }
      rows.push({
        id: r.id,
        kind: e.kind,
        data: r,
        updated_at: r.updatedAt,
        deleted_at: r.deletedAt,
      })
      pushed.set(e.key, r.updatedAt)
    }
    if (rows.length) await remote.push(rows)
    await db.transaction('rw', db.outbox, async () => {
      for (const e of missing) await db.outbox.delete(e.key)
      for (const [key, stamp] of pushed) {
        const cur = await db.outbox.get(key)
        // se foi editado de novo durante o envio, fica na fila para a próxima vez
        if (cur && cur.stamp <= stamp) await db.outbox.delete(key)
      }
    })
    sent += rows.length
  }
  return sent
}

function overlap(cursor: string): string {
  const t = Date.parse(cursor)
  return Number.isNaN(t) ? cursor : new Date(t - OVERLAP_MS).toISOString()
}

/** Grava neste aparelho o que veio da nuvem, sem passar por cima de uma versão local mais nova. */
export async function applyRemote(page: RemoteRecord[]): Promise<number> {
  let applied = 0
  await db.transaction('rw', [...DATA_TABLES.map((t) => db.table(t)), db.meta], async () => {
    for (const rec of page) {
      if (rec.kind === 'settings') {
        const current = await getSettings()
        if (rec.updated_at > current.updatedAt && rec.data && typeof rec.data === 'object') {
          const d = rec.data as Record<string, unknown>
          await db.meta.put({
            key: 'settings',
            value: {
              ...DEFAULT_SETTINGS,
              ...current,
              myName: typeof d.myName === 'string' ? d.myName : current.myName,
              pixKey: typeof d.pixKey === 'string' ? d.pixKey : current.pixKey,
              photo: d.photo === '' || isPhoto(d.photo) ? (d.photo as string) : current.photo,
              updatedAt: rec.updated_at,
            },
          })
          applied++
        }
        continue
      }
      if (!isDataTable(rec.kind)) continue
      const parsed = recordSchemas[rec.kind].safeParse(rec.data)
      if (!parsed.success) continue
      const table = db.table(rec.kind)
      const local = (await table.get(rec.id)) as BaseRecord | undefined
      if (local && local.updatedAt >= rec.updated_at) continue
      await table.put({
        ...parsed.data,
        id: rec.id,
        updatedAt: rec.updated_at,
        deletedAt: rec.deleted_at,
      })
      applied++
    }
  })
  return applied
}

/** Baixa da nuvem o que mudou desde a última vez. */
export async function pull(remote: Remote): Promise<number> {
  const saved = (await db.meta.get(CURSOR_KEY))?.value
  let from = typeof saved === 'string' ? overlap(saved) : null
  let inclusive = true
  let applied = 0
  for (;;) {
    const page = await remote.pull({ from, inclusive, limit: PULL_PAGE })
    if (!page.length) break
    applied += await applyRemote(page)
    const last = page[page.length - 1]!.server_updated_at
    await db.meta.put({ key: CURSOR_KEY, value: last })
    if (page.length < PULL_PAGE) break
    from = last
    inclusive = false
  }
  return applied
}

/** Uma rodada completa: primeiro envia (a nuvem decide quem é mais novo), depois baixa. */
export async function syncOnce(remote: Remote): Promise<{ pushed: number; pulled: number }> {
  const pushed = await push(remote)
  const pulled = await pull(remote)
  return { pushed, pulled }
}

export const pendingCount = () => db.outbox.count()

import { z } from 'zod'
import { db, DATA_TABLES, notifyLocalWrite, type DataTable } from './db'
import { getSettings, saveSettings } from './repo'
import { sanitizeSettings } from './settings'
import type { BaseRecord, Settings } from '@/domain/types'

const BACKUP_VERSION = 1

const base = {
  id: z.string().min(1),
  createdAt: z.number(),
  updatedAt: z.number(),
  deletedAt: z.number().nullable(),
}
const month = z.string().regex(/^\d{4}-\d{2}$/)
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const cents = z.number().int()

/** Formato de cada tabela (também usado para conferir o que chega da nuvem). */
export const recordSchemas = {
  people: z.object({
    ...base,
    name: z.string(),
    phone: z.string().default(''),
    color: z.string(),
    note: z.string().default(''),
  }),
  cards: z.object({
    ...base,
    name: z.string(),
    ownerId: z.string().nullable(),
    color: z.string(),
    closingDay: z.number().int().min(1).max(31).nullable(),
    dueDay: z.number().int().min(1).max(31).nullable(),
    limit: cents.nullable(),
    archived: z.boolean().default(false),
  }),
  expenses: z.object({
    ...base,
    description: z.string(),
    category: z.string(),
    amount: cents,
    date,
    method: z.enum(['credit', 'pix', 'debit', 'cash']),
    cardId: z.string().nullable(),
    installments: z.number().int().min(1),
    firstMonth: month,
    recurring: z.boolean(),
    endMonth: month.nullable(),
    splits: z.array(z.object({ personId: z.string(), amount: cents })),
    paidInstallments: z.number().int().min(0).default(0),
    othersPayOwner: z.boolean().optional(),
    note: z.string().default(''),
  }),
  incomes: z.object({
    ...base,
    description: z.string(),
    category: z.string(),
    amount: cents,
    date,
    type: z.enum(['fixo', 'variavel']),
    recurring: z.boolean().default(false),
    endMonth: month.nullable().default(null),
    note: z.string().default(''),
    transferId: z.string().nullable().default(null),
    gross: cents.nullable().optional(),
    deductions: z.array(z.object({ label: z.string(), amount: cents })).optional(),
  }),
  transfers: z.object({
    ...base,
    personId: z.string(),
    direction: z.enum(['in', 'out']),
    amount: cents,
    date,
    note: z.string().default(''),
  }),
  invoicePayments: z.object({ ...base, cardId: z.string(), month, amount: cents, date }),
  savings: z.object({
    ...base,
    name: z.string(),
    color: z.string(),
    goal: cents.nullable().default(null),
    note: z.string().default(''),
    archived: z.boolean().default(false),
  }),
  savingsMoves: z.object({
    ...base,
    boxId: z.string(),
    amount: cents,
    date,
    note: z.string().default(''),
  }),
} satisfies Record<DataTable, z.ZodTypeAny>

const backupSchema = z.object({
  app: z.literal('contador'),
  version: z.number(),
  exportedAt: z.number(),
  settings: z.record(z.string(), z.unknown()).optional(),
  data: z.object(
    Object.fromEntries(DATA_TABLES.map((t) => [t, z.array(z.unknown()).default([])])) as Record<
      DataTable,
      z.ZodDefault<z.ZodArray<z.ZodUnknown>>
    >,
  ),
})

export type Backup = z.infer<typeof backupSchema>

export async function createBackup(): Promise<Backup> {
  const data = {} as Record<DataTable, unknown[]>
  for (const t of DATA_TABLES) data[t] = await db.table(t).toArray()
  const settings = await getSettings()
  return {
    app: 'contador',
    version: BACKUP_VERSION,
    exportedAt: Date.now(),
    settings: { ...settings },
    data,
  }
}

export function backupFileName(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `contador-backup-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.json`
}

export interface ImportResult {
  added: number
  updated: number
  skipped: number
  invalid: number
}

/**
 * Importa um backup.
 * - merge: junta com o que já existe; em conflito, fica a versão editada por último.
 *   Serve também para "sincronizar" manualmente o celular e o Mac.
 * - replace: apaga tudo e coloca o backup no lugar.
 */
export async function importBackup(raw: unknown, mode: 'merge' | 'replace'): Promise<ImportResult> {
  const parsed = backupSchema.safeParse(raw)
  if (!parsed.success) throw new Error('Esse arquivo não é um backup do Contador.')
  const backup = parsed.data
  const result: ImportResult = { added: 0, updated: 0, skipped: 0, invalid: 0 }

  const clean = {} as Record<DataTable, BaseRecord[]>
  for (const t of DATA_TABLES) {
    clean[t] = []
    for (const row of backup.data[t]) {
      const r = recordSchemas[t].safeParse(row)
      if (r.success) clean[t].push(r.data as BaseRecord)
      else result.invalid++
    }
  }

  const now = Date.now()
  await db.transaction('rw', [...DATA_TABLES.map((t) => db.table(t)), db.outbox], async () => {
    for (const t of DATA_TABLES) {
      const table = db.table(t)
      const toPut: BaseRecord[] = []
      if (mode === 'replace') {
        // "substituir" vale para todos os aparelhos: o que não está no backup é apagado
        // e o que está no backup vira a versão mais nova.
        const keep = new Set(clean[t].map((r) => r.id))
        const current = (await table.toArray()) as BaseRecord[]
        for (const r of current)
          if (!keep.has(r.id) && !r.deletedAt) toPut.push({ ...r, deletedAt: now, updatedAt: now })
        for (const r of clean[t]) toPut.push({ ...r, updatedAt: Math.max(now, r.updatedAt) })
        result.added += clean[t].length
      } else {
        const ids = clean[t].map((r) => r.id)
        const existing = (await table.bulkGet(ids)) as (BaseRecord | undefined)[]
        clean[t].forEach((incoming, i) => {
          const local = existing[i]
          if (!local) {
            toPut.push(incoming)
            result.added++
          } else if (incoming.updatedAt > local.updatedAt) {
            toPut.push(incoming)
            result.updated++
          } else result.skipped++
        })
      }
      if (toPut.length) {
        await table.bulkPut(toPut)
        await db.outbox.bulkPut(
          toPut.map((r) => ({ key: `${t}:${r.id}`, kind: t, id: r.id, stamp: r.updatedAt })),
        )
      }
    }
  })
  notifyLocalWrite()

  if (backup.settings) {
    const s = backup.settings as Partial<Settings>
    const current = await getSettings()
    const incoming = sanitizeSettings(s, current)
    await saveSettings({
      myName: current.myName || incoming.myName,
      pixKey: current.pixKey || incoming.pixKey,
      photo: current.photo || incoming.photo,
      role: current.role || incoming.role,
      pixKeys: current.pixKeys.length ? current.pixKeys : incoming.pixKeys,
    })
  }
  return result
}

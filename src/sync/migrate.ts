import Dexie from 'dexie'
import { ContadorDB, DATA_TABLES, LOCAL_DB, db, notifyLocalWrite, type DataTable } from '@/db/db'
import { getSettings, saveSettings } from '@/db/repo'
import type { BaseRecord, Settings } from '@/domain/types'

const FLAG = 'contador.legacy.migratedTo'

function flagged(): boolean {
  try {
    return !!localStorage.getItem(FLAG)
  } catch {
    return true
  }
}
function setFlag(userId: string) {
  try {
    localStorage.setItem(FLAG, userId)
  } catch {
    /* sem armazenamento: não repete porque o banco antigo some junto */
  }
}

/**
 * Na primeira vez que alguém entra numa conta neste aparelho, os dados que já estavam
 * salvos aqui (da versão sem conta) vão para essa conta — e daí para a nuvem.
 * Acontece uma vez só. O banco antigo fica guardado, sem ser apagado.
 */
export async function migrateDeviceData(userId: string, force = false): Promise<number> {
  if (!force && flagged()) return 0
  if (!(await Dexie.exists(LOCAL_DB))) {
    setFlag(userId)
    return 0
  }
  const legacy = new ContadorDB(LOCAL_DB)
  try {
    const rows = {} as Record<DataTable, BaseRecord[]>
    let total = 0
    for (const t of DATA_TABLES) {
      rows[t] = ((await legacy.table(t).toArray()) as BaseRecord[]).filter((r) => !r.deletedAt)
      total += rows[t].length
    }
    const oldSettings = (await legacy.meta.get('settings'))?.value as Partial<Settings> | undefined

    let moved = 0
    if (total) {
      await db.transaction('rw', [...DATA_TABLES.map((t) => db.table(t)), db.outbox], async () => {
        for (const t of DATA_TABLES) {
          const table = db.table(t)
          const existing = (await table.bulkGet(rows[t].map((r) => r.id))) as (
            BaseRecord | undefined
          )[]
          const toPut = rows[t].filter(
            (r, i) => !existing[i] || existing[i]!.updatedAt < r.updatedAt,
          )
          if (!toPut.length) continue
          moved += toPut.length
          await table.bulkPut(toPut)
          await db.outbox.bulkPut(
            toPut.map((r) => ({ key: `${t}:${r.id}`, kind: t, id: r.id, stamp: r.updatedAt })),
          )
        }
      })
      notifyLocalWrite()
    }
    if (oldSettings && (oldSettings.myName || oldSettings.pixKey)) {
      const current = await getSettings()
      await saveSettings({
        myName: current.myName || oldSettings.myName || '',
        pixKey: current.pixKey || oldSettings.pixKey || '',
      })
    }
    setFlag(userId)
    return moved
  } finally {
    legacy.close()
  }
}

export interface DeviceDataSummary {
  people: number
  cards: number
  expenses: number
  incomes: number
  transfers: number
  total: number
}

/** O que está salvo neste navegador da época sem conta (para a tela Perfil mostrar). */
export async function deviceDataSummary(): Promise<DeviceDataSummary> {
  const empty = { people: 0, cards: 0, expenses: 0, incomes: 0, transfers: 0, total: 0 }
  if (!(await Dexie.exists(LOCAL_DB))) return empty
  const legacy = new ContadorDB(LOCAL_DB)
  try {
    const count = async (t: DataTable) =>
      ((await legacy.table(t).toArray()) as BaseRecord[]).filter((r) => !r.deletedAt).length
    const s = {
      people: await count('people'),
      cards: await count('cards'),
      expenses: await count('expenses'),
      incomes: await count('incomes'),
      transfers: await count('transfers'),
      total: 0,
    }
    s.total =
      s.people + s.cards + s.expenses + s.incomes + s.transfers + (await count('invoicePayments'))
    return s
  } finally {
    legacy.close()
  }
}

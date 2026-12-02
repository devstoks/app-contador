import Dexie, { type EntityTable } from 'dexie'
import type {
  Card,
  Expense,
  Income,
  InvoicePayment,
  Person,
  SavingsBox,
  SavingsMove,
  Settings,
  Transfer,
} from '@/domain/types'

export interface MetaRow {
  key: string
  value: unknown
}

export const DATA_TABLES = [
  'people',
  'cards',
  'expenses',
  'incomes',
  'transfers',
  'invoicePayments',
  'savings',
  'savingsMoves',
] as const
export type DataTable = (typeof DATA_TABLES)[number]

/** O que a sincronização conhece: as tabelas de dados e os ajustes (nome, chave Pix). */
export type SyncKind = DataTable | 'settings'
export const SETTINGS_ID = 'settings'

/** Fila do que mudou neste aparelho e ainda não subiu para a nuvem. */
export interface OutboxRow {
  /** `${kind}:${id}` */
  key: string
  kind: SyncKind
  id: string
  /** updatedAt do registro quando entrou na fila (para não perder uma edição feita durante o envio). */
  stamp: number
}

/**
 * Banco local (IndexedDB): o app abre e funciona sem internet.
 * Cada conta tem o seu banco neste aparelho; a nuvem (Supabase) é a cópia que vai para os outros aparelhos.
 */
export class ContadorDB extends Dexie {
  people!: EntityTable<Person, 'id'>
  cards!: EntityTable<Card, 'id'>
  expenses!: EntityTable<Expense, 'id'>
  incomes!: EntityTable<Income, 'id'>
  transfers!: EntityTable<Transfer, 'id'>
  invoicePayments!: EntityTable<InvoicePayment, 'id'>
  savings!: EntityTable<SavingsBox, 'id'>
  savingsMoves!: EntityTable<SavingsMove, 'id'>
  meta!: EntityTable<MetaRow, 'key'>
  outbox!: EntityTable<OutboxRow, 'key'>

  constructor(name = LOCAL_DB) {
    super(name)
    this.version(1).stores({
      people: 'id, updatedAt',
      cards: 'id, ownerId, updatedAt',
      expenses: 'id, cardId, firstMonth, date, updatedAt',
      incomes: 'id, date, updatedAt',
      transfers: 'id, personId, date, updatedAt',
      invoicePayments: 'id, cardId, month, updatedAt',
      meta: 'key',
    })
    this.version(2).stores({ outbox: 'key, stamp' })
    this.version(3).stores({ savings: 'id, updatedAt', savingsMoves: 'id, boxId, date, updatedAt' })
  }
}

/** Banco usado antes das contas existirem (e no modo sem nuvem). */
export const LOCAL_DB = 'contador'
export const userDbName = (userId: string) => `contador-${userId}`

/**
 * O banco em uso. É `let` de propósito: ao entrar numa conta, `switchDatabase` troca
 * para o banco daquela conta e todos os módulos passam a enxergar o novo.
 */
export let db = new ContadorDB(LOCAL_DB)

export function switchDatabase(name: string): ContadorDB {
  if (db.name !== name) {
    db.close()
    db = new ContadorDB(name)
  }
  return db
}

/* ---------------- aviso de "algo mudou aqui" (a sincronização escuta) ---------------- */

const writeListeners = new Set<() => void>()
export function onLocalWrite(fn: () => void): () => void {
  writeListeners.add(fn)
  return () => writeListeners.delete(fn)
}
export function notifyLocalWrite(): void {
  writeListeners.forEach((fn) => fn())
}

export type { Settings }

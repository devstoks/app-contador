import { db, DATA_TABLES, SETTINGS_ID, notifyLocalWrite, type DataTable, type MetaRow } from './db'
import { uid } from '@/lib/id'
import { todayKey, type DateKey, type MonthKey } from '@/lib/dates'
import type { Cents } from '@/lib/money'
import { normalizeSplits } from '@/domain/schedule'
import {
  DEFAULT_SETTINGS,
  type AppData,
  type BaseRecord,
  type Card,
  type Expense,
  type ID,
  type Income,
  type InvoicePayment,
  type Person,
  type SavingsBox,
  type SavingsMove,
  type Settings,
  type Transfer,
} from '@/domain/types'

export type Draft<T extends BaseRecord> = Omit<T, keyof BaseRecord> & { id?: ID }

function stamp<T extends BaseRecord>(draft: Draft<T>, existing?: BaseRecord): T {
  // updatedAt sempre sobe, mesmo se o relógio do aparelho voltar no tempo
  const now = Math.max(Date.now(), (existing?.updatedAt ?? 0) + 1)
  return {
    ...draft,
    id: draft.id ?? uid(),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    deletedAt: null,
  } as T
}

const alive = <T extends BaseRecord>(r: T | undefined): r is T => !!r && !r.deletedAt

/**
 * Toda gravação passa por aqui: salva no aparelho e põe na fila de envio para a nuvem,
 * na mesma transação (se o app fechar no meio, nada fica pela metade).
 */
async function commit(table: DataTable, rows: BaseRecord[]): Promise<void> {
  if (!rows.length) return
  await db.transaction('rw', db.table(table), db.outbox, async () => {
    await db.table(table).bulkPut(rows)
    await db.outbox.bulkPut(
      rows.map((r) => ({ key: `${table}:${r.id}`, kind: table, id: r.id, stamp: r.updatedAt })),
    )
  })
  notifyLocalWrite()
}

const touch = <T extends BaseRecord>(row: T, patch: Partial<T>): T => ({
  ...row,
  ...patch,
  updatedAt: Math.max(Date.now(), row.updatedAt + 1),
})

/* ---------------- pessoas ---------------- */

export async function savePerson(draft: Draft<Person>): Promise<Person> {
  const existing = draft.id ? await db.people.get(draft.id) : undefined
  const row = stamp<Person>(
    { ...draft, name: draft.name.trim(), phone: draft.phone.replace(/[^\d+]/g, '') },
    existing,
  )
  await commit('people', [row])
  return row
}

export async function personUsage(id: ID): Promise<number> {
  const [exps, trs, cards] = await Promise.all([
    db.expenses.filter((e) => !e.deletedAt && e.splits.some((s) => s.personId === id)).count(),
    db.transfers.filter((t) => !t.deletedAt && t.personId === id).count(),
    db.cards.filter((c) => !c.deletedAt && c.ownerId === id).count(),
  ])
  return exps + trs + cards
}

/** Só apaga pessoas que não aparecem em nenhum lançamento, pagamento ou cartão. */
export async function deletePerson(id: ID): Promise<{ ok: true } | { ok: false; usage: number }> {
  const usage = await personUsage(id)
  if (usage > 0) return { ok: false, usage }
  await softDelete('people', id)
  return { ok: true }
}

/* ---------------- cartões ---------------- */

export async function saveCard(draft: Draft<Card>): Promise<Card> {
  const existing = draft.id ? await db.cards.get(draft.id) : undefined
  const row = stamp<Card>({ ...draft, name: draft.name.trim() }, existing)
  await commit('cards', [row])
  return row
}

/** Cartão com lançamentos vira "arquivado" (some das listas, mas o histórico continua certo). */
export async function deleteCard(id: ID): Promise<'deleted' | 'archived'> {
  const used = await db.expenses.filter((e) => !e.deletedAt && e.cardId === id).count()
  const paid = await db.invoicePayments.filter((p) => !p.deletedAt && p.cardId === id).count()
  if (used + paid > 0) {
    const card = await db.cards.get(id)
    if (card) await commit('cards', [touch(card, { archived: true })])
    return 'archived'
  }
  await softDelete('cards', id)
  return 'deleted'
}

/* ---------------- gastos ---------------- */

export async function saveExpense(draft: Draft<Expense>): Promise<Expense> {
  const existing = draft.id ? await db.expenses.get(draft.id) : undefined
  const credit = draft.method === 'credit'
  const row = stamp<Expense>(
    {
      ...draft,
      description: draft.description.trim(),
      cardId: credit ? draft.cardId : null,
      installments: draft.recurring || !credit ? 1 : Math.max(1, Math.floor(draft.installments)),
      paidInstallments:
        draft.recurring || !credit ? 0 : Math.max(0, Math.floor(draft.paidInstallments)),
      endMonth: draft.recurring ? draft.endMonth : null,
      splits: normalizeSplits(draft.splits),
      othersPayOwner: credit ? draft.othersPayOwner : undefined,
    },
    existing,
  )
  await commit('expenses', [row])
  return row
}

/** Encerra um recorrente a partir de um mês (ex.: cancelei a assinatura). */
export async function endRecurring(id: ID, lastMonth: MonthKey): Promise<void> {
  const e = await db.expenses.get(id)
  if (!e) return
  await commit('expenses', [touch(e, { endMonth: lastMonth })])
}

/* ---------------- entradas ---------------- */

export async function saveIncome(draft: Draft<Income>): Promise<Income> {
  const existing = draft.id ? await db.incomes.get(draft.id) : undefined
  const row = stamp<Income>(
    {
      ...draft,
      description: draft.description.trim(),
      endMonth: draft.recurring ? draft.endMonth : null,
    },
    existing,
  )
  await commit('incomes', [row])
  return row
}

/* ---------------- acertos com pessoas ---------------- */

/**
 * Registra dinheiro recebido/pago. Se `excessAsIncome` > 0, essa parte vira uma entrada
 * (ex.: a pessoa mandou R$ 150 numa parcela de R$ 120 e os R$ 30 são lucro meu).
 */
export async function saveTransfer(
  draft: Draft<Transfer>,
  excessAsIncome: Cents = 0,
): Promise<Transfer | null> {
  return db.transaction('rw', db.transfers, db.incomes, db.people, db.outbox, async () => {
    const existing = draft.id ? await db.transfers.get(draft.id) : undefined
    const excess =
      draft.direction === 'in' ? Math.max(0, Math.min(excessAsIncome, draft.amount)) : 0
    const settled = draft.amount - excess
    // se tudo é excedente, não existe acerto: vira só uma entrada
    const row =
      settled > 0 || existing ? stamp<Transfer>({ ...draft, amount: settled }, existing) : null
    if (row) await commit('transfers', [row])
    if (excess > 0) {
      const person = await db.people.get(draft.personId)
      await saveIncome({
        description: `Excedente de ${person?.name ?? 'pagamento'}`,
        category: 'Excedente',
        amount: excess,
        date: draft.date,
        type: 'variavel',
        recurring: false,
        endMonth: null,
        note: '',
        transferId: row?.id ?? null,
      })
    }
    return row
  })
}

/**
 * O que a pessoa mandou a mais vira lucro: tira o valor dos últimos pagamentos dela
 * (do mais novo para o mais antigo) e lança como entrada "Excedente".
 */
export async function creditToProfit(personId: ID, amount: Cents, date: DateKey): Promise<void> {
  if (amount <= 0) return
  await db.transaction('rw', db.transfers, db.incomes, db.people, db.outbox, async () => {
    const ins = (
      await db.transfers
        .filter((t) => !t.deletedAt && t.personId === personId && t.direction === 'in')
        .toArray()
    ).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.createdAt - a.createdAt))
    let left = amount
    const changed: Transfer[] = []
    let linkTo: ID | null = null
    for (const t of ins) {
      if (left <= 0) break
      const take = Math.min(left, t.amount)
      left -= take
      if (!linkTo) linkTo = t.id
      changed.push(
        touch(t, take === t.amount ? { deletedAt: Date.now() } : { amount: t.amount - take }),
      )
    }
    const moved = amount - left
    if (moved <= 0) return
    // pagamento que zerou some, então a entrada não fica presa a ele
    const keep = changed.find((t) => t.id === linkTo && !t.deletedAt)
    await commit('transfers', changed)
    const person = await db.people.get(personId)
    await saveIncome({
      description: `Excedente de ${person?.name ?? 'pagamento'}`,
      category: 'Excedente',
      amount: moved,
      date,
      type: 'variavel',
      recurring: false,
      endMonth: null,
      note: '',
      transferId: keep ? keep.id : null,
    })
  })
}

export async function deleteTransfer(id: ID): Promise<void> {
  await db.transaction('rw', db.transfers, db.incomes, db.outbox, async () => {
    await softDelete('transfers', id)
    const linked = await db.incomes.filter((i) => i.transferId === id && !i.deletedAt).toArray()
    for (const i of linked) await softDelete('incomes', i.id)
  })
}

/* ---------------- cofrinhos ---------------- */

export async function saveBox(draft: Draft<SavingsBox>): Promise<SavingsBox> {
  const existing = draft.id ? await db.savings.get(draft.id) : undefined
  const row = stamp<SavingsBox>({ ...draft, name: draft.name.trim() || 'Cofrinho' }, existing)
  await commit('savings', [row])
  return row
}

/** Guarda (+) ou tira (−) dinheiro de um cofrinho. */
export async function moveBox(boxId: ID, amount: Cents, date: DateKey, note = ''): Promise<void> {
  if (!amount) return
  await commit('savingsMoves', [stamp<SavingsMove>({ boxId, amount, date, note: note.trim() })])
}

/** Cofrinho com histórico vira arquivado; vazio some. */
export async function deleteBox(id: ID): Promise<void> {
  const moves = await db.savingsMoves.filter((m) => !m.deletedAt && m.boxId === id).toArray()
  const now = Date.now()
  if (moves.length)
    await commit(
      'savingsMoves',
      moves.map((m) => touch(m, { deletedAt: now })),
    )
  await softDelete('savings', id)
}

/* ---------------- faturas ---------------- */

export async function payInvoice(
  cardId: ID,
  month: MonthKey,
  amount: Cents,
  date = todayKey(),
): Promise<void> {
  if (amount <= 0) return
  await commit('invoicePayments', [stamp<InvoicePayment>({ cardId, month, amount, date })])
}

export async function unpayInvoice(cardId: ID, month: MonthKey): Promise<void> {
  const rows = await db.invoicePayments
    .filter((p) => p.cardId === cardId && p.month === month && !p.deletedAt)
    .toArray()
  const now = Date.now()
  await commit(
    'invoicePayments',
    rows.map((r) => touch(r, { deletedAt: now })),
  )
}

/* ---------------- genéricos ---------------- */

export async function softDelete(table: DataTable, id: ID): Promise<void> {
  const row = (await db.table(table).get(id)) as BaseRecord | undefined
  if (alive(row)) await commit(table, [touch(row, { deletedAt: Date.now() })])
}

export const deleteExpense = (id: ID) => softDelete('expenses', id)
export const deleteIncome = (id: ID) => softDelete('incomes', id)

/** Desfaz uma exclusão (botão "Desfazer" do aviso). */
export async function restore(table: DataTable, id: ID): Promise<void> {
  const row = (await db.table(table).get(id)) as BaseRecord | undefined
  if (row) await commit(table, [touch(row, { deletedAt: null })])
}

/** Lê tudo que não foi apagado. */
export async function readAll(): Promise<AppData> {
  const [people, cards, expenses, incomes, transfers, invoicePayments, savings, savingsMoves] =
    await Promise.all([
      db.people.filter((r) => !r.deletedAt).toArray(),
      db.cards.filter((r) => !r.deletedAt).toArray(),
      db.expenses.filter((r) => !r.deletedAt).toArray(),
      db.incomes.filter((r) => !r.deletedAt).toArray(),
      db.transfers.filter((r) => !r.deletedAt).toArray(),
      db.invoicePayments.filter((r) => !r.deletedAt).toArray(),
      db.savings.filter((r) => !r.deletedAt).toArray(),
      db.savingsMoves.filter((r) => !r.deletedAt).toArray(),
    ])
  return { people, cards, expenses, incomes, transfers, invoicePayments, savings, savingsMoves }
}

/* ---------------- ajustes ---------------- */

export async function getSettings(): Promise<Settings> {
  const row = await db.meta.get('settings')
  return { ...DEFAULT_SETTINGS, ...((row?.value as Partial<Settings>) ?? {}) }
}

export async function saveSettings(patch: Partial<Settings>): Promise<void> {
  await db.transaction('rw', db.meta, db.outbox, async () => {
    const current = await getSettings()
    const updatedAt = Math.max(Date.now(), current.updatedAt + 1)
    const row: MetaRow = { key: 'settings', value: { ...current, ...patch, updatedAt } }
    await db.meta.put(row)
    await db.outbox.put({
      key: `settings:${SETTINGS_ID}`,
      kind: 'settings',
      id: SETTINGS_ID,
      stamp: updatedAt,
    })
  })
  notifyLocalWrite()
}

/** Apaga todos os dados da conta (em todos os aparelhos, pela sincronização). */
export async function eraseEverything(): Promise<void> {
  const now = Date.now()
  for (const t of DATA_TABLES) {
    const rows = (await db.table(t).toArray()) as BaseRecord[]
    await commit(
      t,
      rows.filter((r) => !r.deletedAt).map((r) => touch(r, { deletedAt: now })),
    )
  }
}

/** Limpa o banco deste aparelho sem avisar a nuvem (usado nos testes). */
export async function wipeAll(): Promise<void> {
  await db.transaction(
    'rw',
    [...DATA_TABLES.map((t) => db.table(t)), db.meta, db.outbox],
    async () => {
      for (const t of DATA_TABLES) await db.table(t).clear()
      await db.meta.clear()
      await db.outbox.clear()
    },
  )
}

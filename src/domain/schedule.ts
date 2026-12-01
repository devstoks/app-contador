import { splitCents, sumCents, type Cents } from '@/lib/money'
import { addMonths, dayOf, monthDiff, monthOf, type DateKey, type MonthKey } from '@/lib/dates'
import type { Card, Expense, ID, Income, Split } from './types'

/** Uma cobrança de um gasto num mês específico (uma parcela, uma mensalidade ou o gasto à vista). */
export interface Occurrence {
  expense: Expense
  month: MonthKey
  /** 1, 2, 3… */
  index: number
  /** Total de parcelas (null quando é recorrente). */
  count: number | null
  amount: Cents
  mine: Cents
  shares: Split[]
  /** Parcela que já estava acertada antes do cadastro. */
  settled: boolean
}

export interface IncomeOccurrence {
  income: Income
  month: MonthKey
  amount: Cents
}

/**
 * Em que fatura cai uma compra no crédito.
 * Convenção: a "fatura de dezembro" é a que VENCE em dezembro.
 * - compra antes do dia de fechamento → fecha neste mês; depois/igual → fecha no próximo.
 * - se o vencimento é depois do fechamento, vence no mesmo mês do fechamento; senão, no mês seguinte.
 */
export function invoiceMonthFor(
  date: DateKey,
  card: Pick<Card, 'closingDay' | 'dueDay'> | null,
): MonthKey {
  const m = monthOf(date)
  if (!card || !card.closingDay) return m
  const closingMonth = dayOf(date) < card.closingDay ? m : addMonths(m, 1)
  const due = card.dueDay ?? card.closingDay
  return due > card.closingDay ? closingMonth : addMonths(closingMonth, 1)
}

/** Junta partes repetidas da mesma pessoa e remove valores zerados. */
export function normalizeSplits(splits: Split[]): Split[] {
  const map = new Map<ID, Cents>()
  for (const s of splits) {
    if (!s.personId || !(s.amount > 0)) continue
    map.set(s.personId, (map.get(s.personId) ?? 0) + Math.round(s.amount))
  }
  return [...map.entries()].map(([personId, amount]) => ({ personId, amount }))
}

export const othersTotal = (e: Pick<Expense, 'splits'>): Cents =>
  sumCents(normalizeSplits(e.splits).map((s) => s.amount))
export const myTotal = (e: Pick<Expense, 'splits' | 'amount'>): Cents =>
  Math.max(0, e.amount - othersTotal(e))

export const installmentCount = (e: Expense): number =>
  e.recurring ? 1 : e.method === 'credit' ? Math.max(1, Math.floor(e.installments || 1)) : 1

/** Último mês em que o gasto gera cobrança (null = recorrente sem fim). */
export function lastMonthOf(e: Expense): MonthKey | null {
  if (e.recurring) return e.endMonth
  return addMonths(e.firstMonth, installmentCount(e) - 1)
}

/**
 * Gera as cobranças de um gasto entre `from` e `until` (inclusive).
 * Cada participante (eu + outras pessoas) tem sua parte dividida nas parcelas,
 * então a soma das partes de cada pessoa bate centavo por centavo.
 */
export function expenseOccurrences(
  e: Expense,
  from: MonthKey | null,
  until: MonthKey,
): Occurrence[] {
  const splits = normalizeSplits(e.splits)
  const others = sumCents(splits.map((s) => s.amount))
  const mine = Math.max(0, e.amount - others)
  const out: Occurrence[] = []

  if (e.recurring) {
    const end = e.endMonth && monthDiff(e.endMonth, until) > 0 ? e.endMonth : until
    let start = e.firstMonth
    if (from && monthDiff(start, from) > 0) start = from
    const total = monthDiff(e.firstMonth, start)
    for (let m = start, i = total + 1; monthDiff(m, end) >= 0; m = addMonths(m, 1), i++) {
      out.push({
        expense: e,
        month: m,
        index: i,
        count: null,
        amount: mine + others,
        mine,
        shares: splits,
        settled: false,
      })
    }
    return out
  }

  const n = installmentCount(e)
  const mineParts = splitCents(mine, n)
  const shareParts = splits.map((s) => ({ personId: s.personId, parts: splitCents(s.amount, n) }))
  const paid = Math.max(0, Math.floor(e.paidInstallments || 0))

  for (let k = 0; k < n; k++) {
    const month = addMonths(e.firstMonth, k)
    if (from && monthDiff(month, from) > 0) continue
    if (monthDiff(month, until) < 0) break
    const shares = shareParts.map((s) => ({ personId: s.personId, amount: s.parts[k] ?? 0 }))
    const myPart = mineParts[k] ?? 0
    out.push({
      expense: e,
      month,
      index: k + 1,
      count: n,
      amount: myPart + sumCents(shares.map((s) => s.amount)),
      mine: myPart,
      shares,
      settled: k + 1 <= paid,
    })
  }
  return out
}

export function incomeOccurrences(
  inc: Income,
  from: MonthKey | null,
  until: MonthKey,
): IncomeOccurrence[] {
  const first = monthOf(inc.date)
  if (!inc.recurring) {
    const inRange = monthDiff(first, until) >= 0 && (!from || monthDiff(from, first) >= 0)
    return inRange ? [{ income: inc, month: first, amount: inc.amount }] : []
  }
  const end = inc.endMonth && monthDiff(inc.endMonth, until) > 0 ? inc.endMonth : until
  let start = first
  if (from && monthDiff(start, from) > 0) start = from
  const out: IncomeOccurrence[] = []
  for (let m = start; monthDiff(m, end) >= 0; m = addMonths(m, 1)) {
    out.push({ income: inc, month: m, amount: inc.amount })
  }
  return out
}

/** Para as listas: "parcela 3/12", "todo mês" ou "" (à vista). */
export function installmentText(o: Pick<Occurrence, 'index' | 'count'>): string {
  if (o.count === null) return 'todo mês'
  if (o.count <= 1) return ''
  return `parcela ${o.index}/${o.count}`
}

/** Texto curto da parcela: "3/12", "mensal" ou "" (à vista). */
export function installmentLabel(o: Pick<Occurrence, 'index' | 'count'>): string {
  if (o.count === null) return 'mensal'
  if (o.count <= 1) return ''
  return `${o.index}/${o.count}`
}

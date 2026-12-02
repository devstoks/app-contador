import { sumCents, type Cents } from '@/lib/money'
import {
  addMonths,
  dateInMonth,
  monthDiff,
  monthOf,
  todayKey,
  type DateKey,
  type MonthKey,
} from '@/lib/dates'
import {
  expenseOccurrences,
  incomeOccurrences,
  lastMonthOf,
  type IncomeOccurrence,
  type Occurrence,
} from './schedule'
import type { AppData, Card, Expense, ID, Person, Transfer } from './types'

/* ------------------------------------------------------------------ */
/* Índices                                                              */
/* ------------------------------------------------------------------ */

export interface Index {
  cardById: Map<ID, Card>
  personById: Map<ID, Person>
}

export function buildIndex(data: AppData): Index {
  return {
    cardById: new Map(data.cards.map((c) => [c.id, c])),
    personById: new Map(data.people.map((p) => [p.id, p])),
  }
}

/** Dono do cartão de um gasto (null = eu, ou gasto fora do cartão). */
export function cardOwnerOf(o: Occurrence, idx: Index): ID | null {
  if (o.expense.method !== 'credit' || !o.expense.cardId) return null
  return idx.cardById.get(o.expense.cardId)?.ownerId ?? null
}

/**
 * As outras pessoas da compra acertam direto com o dono do cartão?
 * Sem escolha salva: sim quando a compra é toda de outras pessoas (você não tem parte nela).
 */
export function othersPayOwnerOf(e: Expense): boolean {
  if (typeof e.othersPayOwner === 'boolean') return e.othersPayOwner
  return e.splits.length > 0 && sumCents(e.splits.map((s) => s.amount)) >= e.amount
}

/** Compra no cartão de outra pessoa em que os outros acertam direto com o dono do cartão. */
export function paysOwnerDirect(o: Occurrence, idx: Index): boolean {
  return cardOwnerOf(o, idx) !== null && othersPayOwnerOf(o.expense)
}

/** Partes de outras pessoas que voltam para mim (fica de fora quem paga direto ao dono do cartão). */
export function sharesOwedToMe(o: Occurrence, idx: Index): Cents {
  return paysOwnerDirect(o, idx) ? 0 : sumCents(o.shares.map((s) => s.amount))
}

/** Numa compra no cartão de outra pessoa: quanto disso eu acerto com o dono do cartão. */
export function owedToOwner(o: Occurrence): Cents {
  return othersPayOwnerOf(o.expense) ? o.mine : o.amount
}

/** Todas as cobranças até `until`. */
export function allOccurrences(
  data: AppData,
  until: MonthKey,
  from: MonthKey | null = null,
): Occurrence[] {
  return data.expenses.flatMap((e) => expenseOccurrences(e, from, until))
}

export function occurrencesInMonth(data: AppData, month: MonthKey): Occurrence[] {
  return allOccurrences(data, month, month)
}

export function incomesInMonth(data: AppData, month: MonthKey): IncomeOccurrence[] {
  return data.incomes.flatMap((i) => incomeOccurrences(i, month, month))
}

/* ------------------------------------------------------------------ */
/* Pessoas: quem me deve e a quem eu devo                               */
/* ------------------------------------------------------------------ */

export interface PersonLine {
  occurrence: Occurrence
  /** + a pessoa me deve | − eu devo a ela */
  value: Cents
}

/**
 * Quanto uma cobrança gera entre mim e uma pessoa.
 * Regra única:
 *  - eu sou o responsável por toda compra que lanço;
 *  - a parte de cada pessoa ela deve a mim;
 *  - se a compra foi no cartão de alguém, eu devo o valor TOTAL ao dono do cartão.
 * (Se a dona do cartão também tem parte na compra, as duas coisas se compensam sozinhas.)
 * Exceção: no cartão de alguém com `othersPayOwner`, cada um acerta a própria parte direto
 * com o dono — eu devo só a minha parte e ninguém me deve nada por essa compra.
 */
export function personValue(o: Occurrence, personId: ID, idx: Index): Cents {
  if (paysOwnerDirect(o, idx)) return cardOwnerOf(o, idx) === personId ? -o.mine : 0
  let v = 0
  for (const s of o.shares) if (s.personId === personId) v += s.amount
  if (cardOwnerOf(o, idx) === personId) v -= o.amount
  return v
}

export interface PersonSummary {
  person: Person
  /** Saldo até o mês: + me deve | − eu devo */
  balance: Cents
  /** Saldo vencido de meses anteriores ao mês escolhido. */
  overdue: Cents
  /** Saldo trazido de antes do mês, já com todos os pagamentos (+ em aberto | − crédito/pago adiantado). */
  carry: Cents
  /** Movimento só do mês escolhido (+ me deve no mês, − eu devo no mês). */
  monthNet: Cents
  monthOwesMe: Cents
  monthIOwe: Cents
  monthLines: PersonLine[]
  /** Parcelas futuras (depois do mês), sem contar recorrentes sem fim. */
  futureOwesMe: Cents
  futureIOwe: Cents
  /** Valor mensal de recorrentes ativos (assinaturas divididas etc.). */
  recurringNet: Cents
  /** Último mês com parcela futura. */
  endsIn: MonthKey | null
  received: Cents
  paid: Cents
  transfers: Transfer[]
}

const endOfMonth = (m: MonthKey): DateKey => dateInMonth(m, 31)

export function personSummary(
  data: AppData,
  personId: ID,
  month: MonthKey,
  idx = buildIndex(data),
): PersonSummary | null {
  const person = idx.personById.get(personId)
  if (!person) return null

  let dueUntilMonth = 0
  let dueUntilPrev = 0
  let monthOwesMe = 0
  let monthIOwe = 0
  let futureOwesMe = 0
  let futureIOwe = 0
  let recurringNet = 0
  let endsIn: MonthKey | null = null
  const monthLines: PersonLine[] = []

  for (const e of data.expenses) {
    const involved =
      e.splits.some((s) => s.personId === personId) ||
      (e.method === 'credit' && e.cardId && idx.cardById.get(e.cardId)?.ownerId === personId)
    if (!involved) continue

    const last = lastMonthOf(e)
    // até o mês escolhido
    for (const o of expenseOccurrences(e, null, month)) {
      const v = personValue(o, personId, idx)
      if (!v) continue
      if (o.month === month) {
        monthLines.push({ occurrence: o, value: v })
        if (!o.settled) {
          if (v > 0) monthOwesMe += v
          else monthIOwe += -v
        }
      }
      if (o.settled) continue
      dueUntilMonth += v
      if (o.month !== month) dueUntilPrev += v
    }
    // futuro
    if (e.recurring) {
      if (!e.endMonth) {
        const sample = expenseOccurrences({ ...e, endMonth: null }, null, e.firstMonth)[0]
        if (sample) recurringNet += personValue(sample, personId, idx)
        continue
      }
    }
    if (last && monthDiff(month, last) > 0) {
      for (const o of expenseOccurrences(e, addMonths(month, 1), last)) {
        const v = personValue(o, personId, idx)
        if (v > 0) futureOwesMe += v
        else futureIOwe += -v
        if (v && (!endsIn || monthDiff(endsIn, o.month) > 0)) endsIn = o.month
      }
    }
  }

  const transfers = data.transfers
    .filter((t) => t.personId === personId)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.createdAt - a.createdAt))
  const upTo = endOfMonth(month)
  let received = 0
  let paid = 0
  for (const t of transfers) {
    if (t.date > upTo) continue
    if (t.direction === 'in') received += t.amount
    else paid += t.amount
  }
  const balance = dueUntilMonth - received + paid
  // O que já devia antes deste mês e ainda não foi pago (pagamentos abatem primeiro o mais antigo).
  const prevBalance = dueUntilPrev - received + paid
  const overdue = prevBalance > 0 ? prevBalance : 0

  return {
    person,
    balance,
    overdue,
    carry: prevBalance,
    monthNet: monthOwesMe - monthIOwe,
    monthOwesMe,
    monthIOwe,
    monthLines: monthLines.sort((a, b) => b.value - a.value),
    futureOwesMe,
    futureIOwe,
    recurringNet,
    endsIn,
    received,
    paid,
    transfers,
  }
}

export function peopleSummaries(data: AppData, month: MonthKey): PersonSummary[] {
  const idx = buildIndex(data)
  return data.people
    .map((p) => personSummary(data, p.id, month, idx))
    .filter((x): x is PersonSummary => !!x)
    .sort(
      (a, b) =>
        Math.abs(b.balance) - Math.abs(a.balance) ||
        a.person.name.localeCompare(b.person.name, 'pt-BR'),
    )
}

/* ------------------------------------------------------------------ */
/* Cartões e faturas                                                    */
/* ------------------------------------------------------------------ */

export type InvoiceStatus = 'paga' | 'aberta' | 'fechada' | 'vencida' | 'vazia'

export interface Invoice {
  card: Card
  month: MonthKey
  items: Occurrence[]
  total: Cents
  mine: Cents
  /** Partes de outras pessoas nesta fatura. */
  byPerson: { personId: ID; amount: Cents }[]
  others: Cents
  paid: Cents
  open: Cents
  status: InvoiceStatus
  closingDate: DateKey | null
  dueDate: DateKey | null
}

export function invoiceDates(
  card: Card,
  month: MonthKey,
): { closingDate: DateKey | null; dueDate: DateKey | null } {
  const dueDate = card.dueDay ? dateInMonth(month, card.dueDay) : null
  if (!card.closingDay) return { closingDate: null, dueDate }
  const due = card.dueDay ?? card.closingDay
  const closingMonth = due > card.closingDay ? month : addMonths(month, -1)
  return { closingDate: dateInMonth(closingMonth, card.closingDay), dueDate }
}

export function invoiceFor(
  data: AppData,
  card: Card,
  month: MonthKey,
  today = todayKey(),
): Invoice {
  const items = data.expenses
    .filter((e) => e.method === 'credit' && e.cardId === card.id)
    .flatMap((e) => expenseOccurrences(e, month, month))
    .sort((a, b) => b.amount - a.amount)
  const total = sumCents(items.map((o) => o.amount))
  const mine = sumCents(items.map((o) => o.mine))
  const per = new Map<ID, Cents>()
  for (const o of items)
    for (const s of o.shares) per.set(s.personId, (per.get(s.personId) ?? 0) + s.amount)
  const byPerson = [...per.entries()]
    .map(([personId, amount]) => ({ personId, amount }))
    .sort((a, b) => b.amount - a.amount)
  const paid = sumCents(
    data.invoicePayments
      .filter((p) => p.cardId === card.id && p.month === month)
      .map((p) => p.amount),
  )
  // parcelas acertadas antes do cadastro contam como pagas
  const presettled = sumCents(items.filter((o) => o.settled).map((o) => o.amount))
  const open = Math.max(0, total - presettled - paid)
  const { closingDate, dueDate } = invoiceDates(card, month)

  let status: InvoiceStatus
  if (total === 0) status = 'vazia'
  else if (open === 0) status = 'paga'
  else if (dueDate && today > dueDate) status = 'vencida'
  else if (closingDate && today >= closingDate) status = 'fechada'
  else status = 'aberta'

  return {
    card,
    month,
    items,
    total,
    mine,
    byPerson,
    others: total - mine,
    paid,
    open,
    status,
    closingDate,
    dueDate,
  }
}

/** Compromisso de um cartão nos próximos meses (para ver quando as parcelas acabam). */
export function cardProjection(
  data: AppData,
  card: Card,
  from: MonthKey,
  months = 6,
): { month: MonthKey; total: Cents; mine: Cents }[] {
  const until = addMonths(from, months - 1)
  const occ = data.expenses
    .filter((e) => e.method === 'credit' && e.cardId === card.id)
    .flatMap((e) => expenseOccurrences(e, from, until))
  return Array.from({ length: months }, (_, i) => {
    const m = addMonths(from, i)
    const list = occ.filter((o) => o.month === m)
    return {
      month: m,
      total: sumCents(list.map((o) => o.amount)),
      mine: sumCents(list.map((o) => o.mine)),
    }
  })
}

/** Quanto do limite está comprometido: tudo que ainda vai cair a partir do mês (parcelas futuras + mês atual em aberto). */
export function limitUsed(data: AppData, card: Card, month: MonthKey): Cents {
  let used = 0
  for (const e of data.expenses) {
    if (e.method !== 'credit' || e.cardId !== card.id) continue
    if (e.recurring) {
      if (monthDiff(e.firstMonth, month) >= 0 && (!e.endMonth || monthDiff(month, e.endMonth) >= 0))
        used += e.amount
      continue
    }
    const last = lastMonthOf(e)
    if (!last || monthDiff(month, last) < 0) continue
    used += sumCents(expenseOccurrences(e, month, last).map((o) => o.amount))
  }
  const inv = invoiceFor(data, card, month)
  return Math.max(0, used - inv.paid)
}

/* ------------------------------------------------------------------ */
/* Resumo do mês                                                         */
/* ------------------------------------------------------------------ */

export interface MonthSummary {
  month: MonthKey
  income: Cents
  incomeFixed: Cents
  incomeVariable: Cents
  incomes: IncomeOccurrence[]
  /** O que é MEU de verdade no mês (minha parte de todos os gastos). */
  myCost: Cents
  occurrences: Occurrence[]
  byCategory: { category: string; amount: Cents }[]
  result: Cents
  /** Faturas dos meus cartões. */
  invoices: Invoice[]
  /** Saídas do bolso no mês: faturas + o que devo nos cartões dos outros + Pix/débito/dinheiro. */
  outflow: { invoices: Cents; thirdParty: Cents; direct: Cents; total: Cents }
  /** Partes de outras pessoas que caem no mês. */
  othersInMonth: Cents
}

export function monthSummary(data: AppData, month: MonthKey): MonthSummary {
  const idx = buildIndex(data)
  const occurrences = occurrencesInMonth(data, month)
  const incomes = incomesInMonth(data, month)
  const income = sumCents(incomes.map((i) => i.amount))
  const incomeFixed = sumCents(incomes.filter((i) => i.income.type === 'fixo').map((i) => i.amount))

  const cat = new Map<string, Cents>()
  for (const o of occurrences)
    if (o.mine > 0) cat.set(o.expense.category, (cat.get(o.expense.category) ?? 0) + o.mine)
  const byCategory = [...cat.entries()]
    .map(([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount)
  const myCost = sumCents(occurrences.map((o) => o.mine))

  const myCards = data.cards.filter((c) => c.ownerId === null)
  const invoices = myCards
    .map((c) => invoiceFor(data, c, month))
    .filter((inv) => inv.total > 0 || !inv.card.archived)

  let thirdParty = 0
  let direct = 0
  for (const o of occurrences) {
    if (o.expense.method === 'credit') {
      if (cardOwnerOf(o, idx) !== null) thirdParty += paysOwnerDirect(o, idx) ? o.mine : o.amount
    } else direct += o.amount
  }
  const invTotal = sumCents(invoices.map((i) => i.total))
  const othersInMonth = sumCents(occurrences.map((o) => sharesOwedToMe(o, idx)))

  return {
    month,
    income,
    incomeFixed,
    incomeVariable: income - incomeFixed,
    incomes,
    myCost,
    occurrences,
    byCategory,
    result: income - myCost,
    invoices,
    outflow: { invoices: invTotal, thirdParty, direct, total: invTotal + thirdParty + direct },
    othersInMonth,
  }
}

/** Próximos meses: quanto já está comprometido (minha parte) e quanto vão me devolver. */
export function projection(
  data: AppData,
  from: MonthKey,
  months = 6,
): { month: MonthKey; mine: Cents; others: Cents; income: Cents }[] {
  const idx = buildIndex(data)
  const until = addMonths(from, months - 1)
  const occ = allOccurrences(data, until, from)
  const inc = data.incomes.flatMap((i) => incomeOccurrences(i, from, until))
  return Array.from({ length: months }, (_, i) => {
    const m = addMonths(from, i)
    const list = occ.filter((o) => o.month === m)
    return {
      month: m,
      mine: sumCents(list.map((o) => o.mine)),
      others: sumCents(list.map((o) => sharesOwedToMe(o, idx))),
      income: sumCents(inc.filter((x) => x.month === m).map((x) => x.amount)),
    }
  })
}

/** Histórico: ganhos x minha parte dos gastos nos últimos meses. */
export function history(
  data: AppData,
  until: MonthKey,
  months = 6,
): { month: MonthKey; income: Cents; cost: Cents }[] {
  const from = addMonths(until, -(months - 1))
  const occ = allOccurrences(data, until, from)
  const inc = data.incomes.flatMap((i) => incomeOccurrences(i, from, until))
  return Array.from({ length: months }, (_, i) => {
    const m = addMonths(from, i)
    return {
      month: m,
      income: sumCents(inc.filter((x) => x.month === m).map((x) => x.amount)),
      cost: sumCents(occ.filter((o) => o.month === m).map((o) => o.mine)),
    }
  })
}

/** Quanto do pagamento recebido passa do que a pessoa deve (para virar lucro, se eu quiser). */
export function excessOf(balance: Cents, amount: Cents): Cents {
  return Math.max(0, amount - Math.max(0, balance))
}

export const monthOfDate = monthOf

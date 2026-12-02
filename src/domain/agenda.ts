import { sumCents, type Cents } from '@/lib/money'
import {
  addMonths,
  dateInMonth,
  daysBetween,
  monthDiff,
  monthOf,
  todayKey,
  type DateKey,
  type MonthKey,
} from '@/lib/dates'
import { expenseOccurrences } from './schedule'
import {
  buildIndex,
  invoiceFor,
  personSummary,
  personValue,
  type Index,
  type Invoice,
  type PersonLine,
  type PersonSummary,
} from './ledger'
import type { AppData, Card, ID, Person } from './types'

/*
  Aqui mora a resposta para "quanto eu tenho que pagar e quando".
  Não existe um "mês escolhido" no app: cada fatura tem a sua data,
  e o ciclo é o das próximas faturas a vencer.
*/

const myActiveCards = (data: AppData) => data.cards.filter((c) => c.ownerId === null)

/** A próxima fatura a vencer de um cartão (ignora as atrasadas). */
export function upcomingMonth(data: AppData, card: Card, today = todayKey()): MonthKey {
  const now = monthOf(today)
  const inv = invoiceFor(data, card, now, today)
  if (inv.status === 'paga') return addMonths(now, 1)
  if (inv.status === 'vazia') {
    const closed = inv.closingDate && today >= inv.closingDate
    const due = inv.dueDate && today > inv.dueDate
    if (closed || due) return addMonths(now, 1)
  }
  return now
}

/** A fatura "da vez": a mais antiga ainda em aberto; se não tiver, a próxima a vencer. */
export function currentInvoiceMonth(data: AppData, card: Card, today = todayKey()): MonthKey {
  const now = monthOf(today)
  for (let k = -6; k < 0; k++) {
    const m = addMonths(now, k)
    if (invoiceFor(data, card, m, today).open > 0) return m
  }
  return upcomingMonth(data, card, today)
}

/** O ciclo que a tela inicial mostra: o mês das próximas faturas a vencer. */
export function focusMonth(data: AppData, today = todayKey()): MonthKey {
  const cards = myActiveCards(data).filter((c) => !c.archived)
  if (!cards.length) return monthOf(today)
  return cards
    .map((c) => upcomingMonth(data, c, today))
    .reduce((a, b) => (monthDiff(a, b) > 0 ? b : a))
}

export interface PayItem {
  key: string
  kind: 'invoice' | 'owe'
  amount: Cents
  date: DateKey | null
  month: MonthKey
  overdue: boolean
  color: string
  card?: Card
  person?: Person
  invoice?: Invoice
  /** Cartões da pessoa que você usou (quando é um acerto). */
  ownerCards?: Card[]
}

export interface ReceiveItem {
  key: string
  person: Person
  amount: Cents
  date: DateKey | null
  /** Parte que já devia de ciclos anteriores. */
  overdue: Cents
  summary: PersonSummary
}

export interface Agenda {
  focus: MonthKey
  pay: PayItem[]
  receive: ReceiveItem[]
  totalPay: Cents
  totalReceive: Cents
  /** O que sai do seu bolso se todo mundo te pagar (pode ser negativo: sobra). */
  fromPocket: Cents
  /** Último vencimento do que você tem que pagar. */
  until: DateKey | null
  /** Primeiro e último vencimento dos cartões no ciclo. */
  dueRange: { first: DateKey; last: DateKey } | null
}

const byDate = (a: { date: DateKey | null }, b: { date: DateKey | null }) =>
  a.date === b.date ? 0 : a.date === null ? 1 : b.date === null ? -1 : a.date < b.date ? -1 : 1

export function agenda(data: AppData, today = todayKey(), idx: Index = buildIndex(data)): Agenda {
  const now = monthOf(today)
  const focus = focusMonth(data, today)
  const pay: PayItem[] = []

  // faturas dos meus cartões: atrasadas + a da vez
  for (const card of myActiveCards(data)) {
    const last = upcomingMonth(data, card, today)
    for (let m = addMonths(now, -6); monthDiff(m, last) >= 0; m = addMonths(m, 1)) {
      const inv = invoiceFor(data, card, m, today)
      if (inv.open <= 0) continue
      pay.push({
        key: `inv:${card.id}:${m}`,
        kind: 'invoice',
        amount: inv.open,
        date: inv.dueDate,
        month: m,
        overdue: inv.status === 'vencida',
        color: card.color,
        card,
        invoice: inv,
      })
    }
  }

  // acerto com cada pessoa (já descontando o que uma deve à outra)
  const receive: ReceiveItem[] = []
  const myInvoicesInFocus = myActiveCards(data).map((c) => invoiceFor(data, c, focus, today))
  for (const person of data.people) {
    const s = personSummary(data, person.id, focus, idx)
    if (!s || s.balance === 0) continue
    if (s.balance < 0) {
      const theirCards = data.cards.filter((c) => c.ownerId === person.id && c.dueDay)
      const dates = theirCards.map((c) => dateInMonth(focus, c.dueDay!)).sort()
      pay.push({
        key: `owe:${person.id}`,
        kind: 'owe',
        amount: -s.balance,
        date: dates[0] ?? null,
        month: focus,
        overdue: s.carry < 0,
        color: person.color,
        person,
        ownerCards: data.cards.filter((c) => c.ownerId === person.id),
      })
    } else {
      const dates = myInvoicesInFocus
        .filter((inv) => inv.dueDate && inv.byPerson.some((b) => b.personId === person.id))
        .map((inv) => inv.dueDate!)
        .sort()
      receive.push({
        key: `rec:${person.id}`,
        person,
        amount: s.balance,
        date: dates[0] ?? null,
        overdue: s.overdue,
        summary: s,
      })
    }
  }

  pay.sort((a, b) => Number(b.overdue) - Number(a.overdue) || byDate(a, b))
  receive.sort(
    (a, b) => Number(b.overdue > 0) - Number(a.overdue > 0) || byDate(a, b) || b.amount - a.amount,
  )

  const totalPay = sumCents(pay.map((p) => p.amount))
  const totalReceive = sumCents(receive.map((r) => r.amount))
  const dated = pay
    .map((p) => p.date)
    .filter((d): d is DateKey => !!d)
    .sort()
  const cardDues = myActiveCards(data)
    .filter((c) => !c.archived && c.dueDay)
    .map((c) => dateInMonth(focus, c.dueDay!))
    .sort()

  return {
    focus,
    pay,
    receive,
    totalPay,
    totalReceive,
    fromPocket: totalPay - totalReceive,
    until: dated[dated.length - 1] ?? null,
    dueRange: cardDues.length
      ? { first: cardDues[0]!, last: cardDues[cardDues.length - 1]! }
      : null,
  }
}

/* ------------------------------------------------------------------ */
/* Situação de uma fatura em palavras                                   */
/* ------------------------------------------------------------------ */

/** Situação curta de uma fatura, para a faixa de meses. */
export function invoiceShortStatus(
  inv: Invoice,
  upcoming: MonthKey,
): { text: string; red?: boolean; check?: boolean } {
  if (inv.status === 'paga') return { text: 'paga', check: true }
  if (inv.status === 'vencida') return { text: 'atrasada', red: true }
  if (inv.status === 'fechada') return { text: 'fechada' }
  if (inv.status === 'vazia') return { text: 'sem compras' }
  return { text: monthDiff(upcoming, inv.month) > 0 ? 'próxima' : 'aberta' }
}

export function invoiceStatusText(
  inv: Invoice,
  today = todayKey(),
): {
  text: string
  tone: 'lime' | 'orange' | 'red' | 'neutral' | 'green'
} {
  if (inv.status === 'paga') return { text: 'paga', tone: 'green' }
  if (inv.status === 'vazia') return { text: 'sem compras', tone: 'neutral' }
  if (inv.status === 'vencida' && inv.dueDate)
    return { text: `venceu há ${daysBetween(inv.dueDate, today)} dias`, tone: 'red' }
  if (inv.status === 'fechada' && inv.dueDate) {
    const n = daysBetween(today, inv.dueDate)
    return {
      text: n === 0 ? 'vence hoje' : n === 1 ? 'vence amanhã' : `vence em ${n} dias`,
      tone: n <= 3 ? 'orange' : 'neutral',
    }
  }
  if (inv.closingDate) {
    const n = daysBetween(today, inv.closingDate)
    if (n <= 0) return { text: 'fechada', tone: 'neutral' }
    if (n <= 5) return { text: n === 1 ? 'fecha amanhã' : `fecha em ${n} dias`, tone: 'orange' }
    if (monthDiff(monthOf(today), inv.month) > 1) return { text: 'futura', tone: 'neutral' }
  }
  return { text: 'aberta', tone: 'lime' }
}

/* ------------------------------------------------------------------ */
/* Uma pessoa: quanto ela te deve, quanto você deve a ela               */
/* ------------------------------------------------------------------ */

export interface PersonMonth {
  month: MonthKey
  lines: PersonLine[]
  owesMe: Cents
  iOwe: Cents
}

export interface PersonView {
  summary: PersonSummary
  /** Quanto ela te deve, já descontado o que ela pagou. */
  owesMe: Cents
  /** Quanto você deve a ela, já descontado o que você pagou. */
  iOwe: Cents
  net: Cents
  /** Quanto ela mandou a mais do que devia (vira crédito dela, ou lucro seu se você quiser). */
  overpaid: Cents
  myCardsUsed: Card[]
  theirCards: Card[]
  months: PersonMonth[]
}

export function personView(
  data: AppData,
  personId: ID,
  focus: MonthKey,
  idx: Index = buildIndex(data),
): PersonView | null {
  const summary = personSummary(data, personId, focus, idx)
  if (!summary) return null
  let dueOwesMe = 0
  let dueIOwe = 0
  const byMonth = new Map<MonthKey, PersonMonth>()
  const myCardIds = new Set<ID>()

  for (const e of data.expenses) {
    const involved =
      e.splits.some((s) => s.personId === personId) ||
      (e.method === 'credit' && e.cardId && idx.cardById.get(e.cardId)?.ownerId === personId)
    if (!involved) continue
    for (const o of expenseOccurrences(e, null, focus)) {
      const v = personValue(o, personId, idx)
      if (!v) continue
      if (
        v > 0 &&
        e.method === 'credit' &&
        e.cardId &&
        idx.cardById.get(e.cardId)?.ownerId === null
      )
        myCardIds.add(e.cardId)
      let pm = byMonth.get(o.month)
      if (!pm) byMonth.set(o.month, (pm = { month: o.month, lines: [], owesMe: 0, iOwe: 0 }))
      pm.lines.push({ occurrence: o, value: v })
      if (v > 0) pm.owesMe += v
      else pm.iOwe += -v
      if (o.settled) continue
      if (v > 0) dueOwesMe += v
      else dueIOwe += -v
    }
  }

  // pagamentos abatem do lado certo; se passar, vira crédito do outro lado
  const sent = Math.max(0, summary.received - dueOwesMe)
  let owesMe = dueOwesMe - summary.received
  let iOwe = dueIOwe - summary.paid
  if (owesMe < 0) {
    iOwe += -owesMe
    owesMe = 0
  }
  if (iOwe < 0) {
    owesMe += -iOwe
    iOwe = 0
  }
  const months = [...byMonth.values()]
    .map((m) => ({
      ...m,
      lines: m.lines.sort((a, b) =>
        a.occurrence.expense.date < b.occurrence.expense.date ? 1 : -1,
      ),
    }))
    .sort((a, b) => monthDiff(a.month, b.month))

  return {
    summary,
    owesMe,
    iOwe,
    net: owesMe - iOwe,
    overpaid: Math.min(sent, iOwe),
    myCardsUsed: [...myCardIds].map((id) => idx.cardById.get(id)!).filter(Boolean),
    theirCards: data.cards.filter((c) => c.ownerId === personId && !c.archived),
    months,
  }
}

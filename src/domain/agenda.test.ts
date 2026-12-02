import { describe, expect, it } from 'vitest'
import { agenda, currentInvoiceMonth, focusMonth, invoiceStatusText, personView } from './agenda'
import { invoiceFor } from './ledger'
import type { AppData, Card, Expense, InvoicePayment, Person, Transfer } from './types'

const base = { createdAt: 1, updatedAt: 1, deletedAt: null }
const person = (id: string, name: string): Person => ({
  ...base,
  id,
  name,
  phone: '',
  color: '#E07AA3',
  note: '',
})
const card = (
  id: string,
  name: string,
  closingDay: number,
  dueDay: number,
  ownerId: string | null = null,
): Card => ({
  ...base,
  id,
  name,
  ownerId,
  color: '#B8F36A',
  closingDay,
  dueDay,
  limit: null,
  archived: false,
})
const buy = (
  id: string,
  amount: number,
  date: string,
  firstMonth: string,
  cardId: string | null,
  splits: { personId: string; amount: number }[] = [],
): Expense => ({
  ...base,
  id,
  description: id,
  category: 'Outros',
  amount,
  date,
  method: cardId ? 'credit' : 'pix',
  cardId,
  installments: 1,
  firstMonth,
  recurring: false,
  endMonth: null,
  splits,
  paidInstallments: 0,
  note: '',
})

/** O exemplo do protótipo: hoje é 1º de dezembro. */
function sample(): AppData {
  const nubank = card('nu', 'Nubank', 3, 10)
  const inter = card('in', 'Inter', 28, 5)
  const itauMae = card('itau', 'Itaú', 20, 8, 'mae')
  return {
    people: [person('mae', 'Mãe'), person('rose', 'Tia Rose')],
    cards: [nubank, inter, itauMae],
    expenses: [
      buy('mercado', 14510, '2026-11-22', '2026-12', 'nu', [{ personId: 'mae', amount: 14510 }]),
      buy('farmacia', 8990, '2026-11-18', '2026-12', 'nu', [{ personId: 'mae', amount: 8990 }]),
      buy('tv', 35990, '2026-11-10', '2026-12', 'nu', [{ personId: 'rose', amount: 35990 }]),
      buy('meu', 49365, '2026-11-12', '2026-12', 'nu'),
      buy('inter', 40457, '2026-11-20', '2026-12', 'in'),
      buy('uber', 4600, '2026-11-25', '2026-12', 'itau'),
    ],
    incomes: [],
    transfers: [
      {
        ...base,
        id: 't1',
        personId: 'mae',
        direction: 'in',
        amount: 12000,
        date: '2026-11-28',
        note: '',
      } as Transfer,
    ],
    invoicePayments: [],
    savings: [],
    savingsMoves: [],
  }
}

const TODAY = '2026-12-01'

describe('o que pagar e receber', () => {
  it('soma as faturas da vez e diz até quando', () => {
    const a = agenda(sample(), TODAY)
    expect(a.focus).toBe('2026-12')
    const invoices = a.pay.filter((p) => p.kind === 'invoice')
    expect(invoices.map((p) => [p.card?.name, p.amount, p.date])).toEqual([
      ['Inter', 40457, '2026-12-05'],
      ['Nubank', 108855, '2026-12-10'],
    ])
    // a Mãe deve 235 − 120 (pix) = 115; eu devo 46 do Itaú dela → acerto: ela me passa 69
    // mesma data (vencimento do Nubank): quem deve mais vem primeiro
    expect(a.receive.map((r) => [r.person.name, r.amount, r.date])).toEqual([
      ['Tia Rose', 35990, '2026-12-10'],
      ['Mãe', 6900, '2026-12-10'],
    ])
    expect(a.totalPay).toBe(40457 + 108855)
    expect(a.fromPocket).toBe(40457 + 108855 - 6900 - 35990)
    expect(a.until).toBe('2026-12-10')
    expect(a.dueRange).toEqual({ first: '2026-12-05', last: '2026-12-10' })
  })

  it('depois de pagar, a fatura sai da lista e o ciclo anda', () => {
    const d = sample()
    const paid = (cardId: string, amount: number): InvoicePayment => ({
      ...base,
      id: `p-${cardId}`,
      cardId,
      month: '2026-12',
      amount,
      date: '2026-12-05',
    })
    d.invoicePayments = [paid('in', 40457)]
    expect(
      agenda(d, '2026-12-06')
        .pay.filter((p) => p.kind === 'invoice')
        .map((p) => p.card?.name),
    ).toEqual(['Nubank'])
    d.invoicePayments.push(paid('nu', 108855))
    // as duas pagas: o ciclo passa para janeiro
    expect(focusMonth(d, '2026-12-11')).toBe('2027-01')
    expect(currentInvoiceMonth(d, d.cards[0]!, '2026-12-11')).toBe('2027-01')
  })

  it('fatura não paga depois do vencimento aparece como atrasada', () => {
    const a = agenda(sample(), '2026-12-12')
    const nu = a.pay.find((p) => p.card?.name === 'Nubank')
    expect(nu?.overdue).toBe(true)
    expect(a.pay[0]?.overdue).toBe(true)
    expect(invoiceStatusText(nu!.invoice!, '2026-12-12').tone).toBe('red')
  })

  it('situação da fatura em palavras', () => {
    const d = sample()
    const nu = invoiceFor(d, d.cards[0]!, '2026-12', TODAY)
    expect(invoiceStatusText(nu, TODAY)).toEqual({ text: 'fecha em 2 dias', tone: 'orange' })
    const inter = invoiceFor(d, d.cards[1]!, '2026-12', TODAY)
    expect(invoiceStatusText(inter, TODAY)).toEqual({ text: 'vence em 4 dias', tone: 'neutral' })
  })

  it('pessoa: o que ela deve, o que eu devo e o acerto', () => {
    const v = personView(sample(), 'mae', '2026-12')!
    expect(v.owesMe).toBe(11500)
    expect(v.iOwe).toBe(4600)
    expect(v.net).toBe(6900)
    expect(v.net).toBe(v.summary.balance)
    expect(v.myCardsUsed.map((c) => c.name)).toEqual(['Nubank'])
    expect(v.theirCards.map((c) => c.name)).toEqual(['Itaú'])
    expect(v.months).toHaveLength(1)
    expect(v.months[0]?.lines).toHaveLength(3)
  })
})

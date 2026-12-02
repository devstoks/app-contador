import { sumCents, type Cents } from '@/lib/money'
import { todayKey } from '@/lib/dates'
import { currentInvoiceMonth } from './agenda'
import { invoiceFor, limitUsed, type Invoice } from './ledger'
import type { AppData, Card } from './types'

export interface CardCredit {
  card: Card
  invoice: Invoice
  used: Cents
  available: Cents | null
}

/** Limite de cada cartão seu: quanto já está comprometido (parcelas futuras incluídas) e quanto sobra. */
export function cardCredits(data: AppData, today = todayKey()): CardCredit[] {
  return data.cards
    .filter((c) => c.ownerId === null && !c.archived)
    .map((card) => {
      const month = currentInvoiceMonth(data, card, today)
      const invoice = invoiceFor(data, card, month, today)
      const used = card.limit ? limitUsed(data, card, month) : 0
      return { card, invoice, used, available: card.limit ? Math.max(0, card.limit - used) : null }
    })
}

export function creditTotals(list: CardCredit[]): { limit: Cents; used: Cents; available: Cents } {
  const withLimit = list.filter((c) => c.card.limit)
  const limit = sumCents(withLimit.map((c) => c.card.limit ?? 0))
  const used = sumCents(withLimit.map((c) => c.used))
  return { limit, used, available: Math.max(0, limit - used) }
}

import { db } from './db'
import {
  payInvoice,
  readAll,
  saveCard,
  saveExpense,
  saveIncome,
  savePerson,
  saveTransfer,
} from './repo'
import { invoiceFor } from '@/domain/ledger'
import { addMonths, currentMonth, dateInMonth, todayKey } from '@/lib/dates'
import { invoiceMonthFor } from '@/domain/schedule'
import type { Card } from '@/domain/types'

/** Dados de exemplo para explorar o app (datas relativas ao mês atual). */
export async function loadDemoData(): Promise<void> {
  const m = (offset: number) => addMonths(currentMonth(), offset)
  const d = (offset: number, day: number) => dateInMonth(m(offset), day)

  await db.transaction('rw', db.tables, async () => {
    const mae = await savePerson({ name: 'Mãe', phone: '', color: '#E07AA3', note: '' })
    const joao = await savePerson({
      name: 'João',
      phone: '',
      color: '#7CC4A8',
      note: 'Amigo da faculdade',
    })
    const tia = await savePerson({ name: 'Tia Rose', phone: '', color: '#F3B562', note: '' })

    const nubank = await saveCard({
      name: 'Nubank',
      ownerId: null,
      color: '#B8F36A',
      closingDay: 3,
      dueDay: 10,
      limit: 900000,
      archived: false,
    })
    const inter = await saveCard({
      name: 'Inter',
      ownerId: null,
      color: '#A9A6F8',
      closingDay: 25,
      dueDay: 5,
      limit: 650000,
      archived: false,
    })
    const cartaoMae = await saveCard({
      name: 'Itaú',
      ownerId: mae.id,
      color: '#7CC8F8',
      closingDay: 1,
      dueDay: 8,
      limit: null,
      archived: false,
    })

    const credit = (card: Card, date: string) => ({
      method: 'credit' as const,
      cardId: card.id,
      date,
      firstMonth: invoiceMonthFor(date, card),
    })

    await saveExpense({
      description: 'Notebook',
      category: 'Trabalho',
      amount: 480000,
      installments: 12,
      ...credit(nubank, d(-3, 12)),
      recurring: false,
      endMonth: null,
      splits: [],
      paidInstallments: 3,
      note: '',
    })
    await saveExpense({
      description: 'Celular da Mãe',
      category: 'Compras',
      amount: 120000,
      installments: 10,
      ...credit(nubank, d(-2, 15)),
      recurring: false,
      endMonth: null,
      splits: [{ personId: mae.id, amount: 120000 }],
      paidInstallments: 1,
      note: '',
    })
    await saveExpense({
      description: 'Netflix',
      category: 'Assinaturas',
      amount: 5590,
      installments: 1,
      ...credit(inter, d(-4, 5)),
      recurring: true,
      endMonth: null,
      splits: [{ personId: joao.id, amount: 2795 }],
      paidInstallments: 0,
      note: '',
    })
    await saveExpense({
      description: 'Jantar japonês',
      category: 'Alimentação',
      amount: 24000,
      installments: 1,
      ...credit(nubank, d(0, 1)),
      recurring: false,
      endMonth: null,
      splits: [
        { personId: mae.id, amount: 8000 },
        { personId: joao.id, amount: 8000 },
      ],
      paidInstallments: 0,
      note: '',
    })
    await saveExpense({
      description: 'Geladeira',
      category: 'Casa',
      amount: 359900,
      installments: 10,
      ...credit(inter, d(-1, 20)),
      recurring: false,
      endMonth: null,
      splits: [{ personId: tia.id, amount: 359900 }],
      paidInstallments: 0,
      note: 'Tia paga no dia 10',
    })
    await saveExpense({
      description: 'Ração do Thor',
      category: 'Casa',
      amount: 4600,
      installments: 1,
      ...credit(cartaoMae, d(0, 2)),
      recurring: false,
      endMonth: null,
      splits: [],
      paidInstallments: 0,
      note: 'Comprei no cartão dela',
    })
    await saveExpense({
      description: 'Farmácia',
      category: 'Saúde',
      amount: 3500,
      installments: 1,
      ...credit(nubank, d(0, 2)),
      recurring: false,
      endMonth: null,
      splits: [{ personId: mae.id, amount: 3500 }],
      paidInstallments: 0,
      note: '',
    })
    await saveExpense({
      description: 'Mercado',
      category: 'Mercado',
      amount: 31270,
      installments: 1,
      method: 'pix',
      cardId: null,
      date: d(0, 8),
      firstMonth: m(0),
      recurring: false,
      endMonth: null,
      splits: [],
      paidInstallments: 0,
      note: '',
    })
    await saveExpense({
      description: 'Uber',
      category: 'Transporte',
      amount: 2390,
      installments: 1,
      method: 'debit',
      cardId: null,
      date: d(0, 9),
      firstMonth: m(0),
      recurring: false,
      endMonth: null,
      splits: [],
      paidInstallments: 0,
      note: '',
    })
    await saveExpense({
      description: 'Domínio + hospedagem',
      category: 'Trabalho',
      amount: 29900,
      installments: 3,
      ...credit(nubank, d(-1, 28)),
      recurring: false,
      endMonth: null,
      splits: [],
      paidInstallments: 0,
      note: '',
    })

    await saveIncome({
      description: 'Landing page — Ateliê',
      category: 'Cliente',
      amount: 120000,
      date: d(0, 4),
      type: 'variavel',
      recurring: false,
      endMonth: null,
      note: '',
      transferId: null,
    })
    await saveIncome({
      description: 'Site — Autoescola',
      category: 'Cliente',
      amount: 180000,
      date: d(-1, 12),
      type: 'variavel',
      recurring: false,
      endMonth: null,
      note: '',
      transferId: null,
    })
    await saveIncome({
      description: 'Manutenção mensal',
      category: 'Cliente',
      amount: 25000,
      date: d(-2, 5),
      type: 'fixo',
      recurring: true,
      endMonth: null,
      note: '',
      transferId: null,
    })
    await saveIncome({
      description: 'Freela',
      category: 'Freela',
      amount: 60000,
      date: d(-2, 20),
      type: 'variavel',
      recurring: false,
      endMonth: null,
      note: '',
      transferId: null,
    })

    await saveTransfer({
      personId: mae.id,
      direction: 'in',
      amount: 12000,
      date: d(-1, 10),
      note: 'Pix',
    })
    await saveTransfer({
      personId: tia.id,
      direction: 'in',
      amount: 35990,
      date: d(0, 10),
      note: 'Pix',
    })
    await saveTransfer({
      personId: joao.id,
      direction: 'in',
      amount: 2795,
      date: d(-1, 6),
      note: '',
    })
  })

  // Faturas que já venceram ficam pagas
  const data = await readAll()
  const today = todayKey()
  for (const card of data.cards.filter((c) => c.ownerId === null)) {
    for (const offset of [-2, -1, 0]) {
      const inv = invoiceFor(data, card, m(offset))
      if (inv.open > 0 && inv.dueDate && inv.dueDate < today)
        await payInvoice(card.id, inv.month, inv.open, inv.dueDate)
    }
  }
}

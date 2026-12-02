import { describe, expect, it } from 'vitest'
import { parseBRL, splitCents, brl } from '@/lib/money'
import { addMonths, monthDiff } from '@/lib/dates'
import { expenseOccurrences, invoiceMonthFor, normalizeSplits } from './schedule'
import { invoiceFor, monthSummary, personSummary } from './ledger'
import { chargeMessage, whatsappNumber } from './message'
import type { AppData, Card, Expense, Person, Transfer } from './types'

const base = { createdAt: 1, updatedAt: 1, deletedAt: null }
const me = (id: string, name: string): Person => ({
  ...base,
  id,
  name,
  phone: '',
  color: '#000',
  note: '',
})
const card = (id: string, ownerId: string | null, closingDay = 3, dueDay = 10): Card => ({
  ...base,
  id,
  name: id,
  ownerId,
  color: '#000',
  closingDay,
  dueDay,
  limit: null,
  archived: false,
})
const exp = (p: Partial<Expense>): Expense => ({
  ...base,
  id: Math.random().toString(36),
  description: 'x',
  category: 'Outros',
  amount: 0,
  date: '2026-11-05',
  method: 'credit',
  cardId: 'nu',
  installments: 1,
  firstMonth: '2026-11',
  recurring: false,
  endMonth: null,
  splits: [],
  paidInstallments: 0,
  note: '',
  ...p,
})
const transfer = (p: Partial<Transfer>): Transfer => ({
  ...base,
  id: Math.random().toString(36),
  personId: 'mae',
  direction: 'in',
  amount: 0,
  date: '2026-11-10',
  note: '',
  ...p,
})
const data = (p: Partial<AppData>): AppData => ({
  people: [me('mae', 'Mãe'), me('joao', 'João')],
  cards: [card('nu', null), card('mae-card', 'mae')],
  expenses: [],
  incomes: [],
  transfers: [],
  invoicePayments: [],
  savings: [],
  savingsMoves: [],
  ...p,
})

describe('dinheiro', () => {
  it('lê valores em formato brasileiro', () => {
    expect(parseBRL('1.234,56')).toBe(123456)
    expect(parseBRL('R$ 12,5')).toBe(1250)
    expect(parseBRL('1234.56')).toBe(123456)
    expect(parseBRL('1.234')).toBe(123400)
    expect(parseBRL('35')).toBe(3500)
    expect(parseBRL('abc')).toBeNull()
  })
  it('divide centavos sem perder nada', () => {
    expect(splitCents(10000, 3)).toEqual([3334, 3333, 3333])
    expect(splitCents(5590, 1)).toEqual([5590])
    expect(splitCents(1, 3)).toEqual([1, 0, 0])
  })
  it('formata em reais', () => {
    expect(brl(123456)).toBe('R$ 1.234,56')
  })
})

describe('datas', () => {
  it('soma meses atravessando o ano', () => {
    expect(addMonths('2026-11', 3)).toBe('2027-02')
    expect(addMonths('2026-01', -1)).toBe('2025-12')
    expect(monthDiff('2026-11', '2027-02')).toBe(3)
  })
})

describe('fatura em que cai a compra', () => {
  it('antes do fechamento cai na fatura do mês (fecha 3, vence 10)', () => {
    expect(invoiceMonthFor('2026-11-01', { closingDay: 3, dueDay: 10 })).toBe('2026-11')
    expect(invoiceMonthFor('2026-11-03', { closingDay: 3, dueDay: 10 })).toBe('2026-12')
  })
  it('vencimento antes do fechamento joga para o mês seguinte (fecha 25, vence 5)', () => {
    expect(invoiceMonthFor('2026-11-10', { closingDay: 25, dueDay: 5 })).toBe('2026-12')
    expect(invoiceMonthFor('2026-11-26', { closingDay: 25, dueDay: 5 })).toBe('2027-01')
  })
  it('sem dados do cartão usa o mês da compra', () => {
    expect(invoiceMonthFor('2026-11-26', null)).toBe('2026-11')
  })
})

describe('parcelas', () => {
  it('as partes de cada pessoa somam exatamente o total e ninguém fica negativo', () => {
    const e = exp({
      amount: 10000,
      installments: 3,
      splits: [
        { personId: 'mae', amount: 5000 },
        { personId: 'joao', amount: 5000 },
      ],
    })
    const occ = expenseOccurrences(e, null, '2027-12')
    expect(occ).toHaveLength(3)
    expect(occ.reduce((s, o) => s + o.amount, 0)).toBe(10000)
    for (const o of occ) expect(o.mine).toBeGreaterThanOrEqual(0)
    expect(occ.map((o) => o.index)).toEqual([1, 2, 3])
    expect(occ.map((o) => o.month)).toEqual(['2026-11', '2026-12', '2027-01'])
  })
  it('recorrente gera uma cobrança por mês até o fim', () => {
    const e = exp({ amount: 5590, recurring: true, firstMonth: '2026-09', endMonth: '2026-12' })
    expect(expenseOccurrences(e, null, '2027-06').map((o) => o.month)).toEqual([
      '2026-09',
      '2026-10',
      '2026-11',
      '2026-12',
    ])
    expect(expenseOccurrences(e, '2026-11', '2026-11')[0]?.index).toBe(3)
  })
  it('junta partes repetidas da mesma pessoa', () => {
    expect(
      normalizeSplits([
        { personId: 'a', amount: 1 },
        { personId: 'a', amount: 2 },
        { personId: 'b', amount: 0 },
      ]),
    ).toEqual([{ personId: 'a', amount: 3 }])
  })
})

describe('pessoas', () => {
  it('parte da pessoa no meu cartão: ela me deve', () => {
    const d = data({
      expenses: [exp({ amount: 3500, splits: [{ personId: 'mae', amount: 3500 }] })],
    })
    const s = personSummary(d, 'mae', '2026-11')!
    expect(s.balance).toBe(3500)
    expect(s.monthOwesMe).toBe(3500)
  })
  it('compra minha no cartão da pessoa: eu devo a ela', () => {
    const d = data({ expenses: [exp({ amount: 4600, cardId: 'mae-card' })] })
    expect(personSummary(d, 'mae', '2026-11')!.balance).toBe(-4600)
  })
  it('as duas coisas se compensam (exemplo do app antigo: 35 − 46)', () => {
    const d = data({
      expenses: [
        exp({ amount: 3500, splits: [{ personId: 'mae', amount: 3500 }] }),
        exp({ amount: 4600, cardId: 'mae-card' }),
      ],
    })
    const s = personSummary(d, 'mae', '2026-11')!
    expect(s.balance).toBe(-1100)
    expect(s.monthOwesMe).toBe(3500)
    expect(s.monthIOwe).toBe(4600)
  })
  it('compra no cartão da Mãe dividida com o João: devo tudo à Mãe e o João me deve a parte dele', () => {
    const d = data({
      expenses: [
        exp({ amount: 10000, cardId: 'mae-card', splits: [{ personId: 'joao', amount: 5000 }] }),
      ],
    })
    expect(personSummary(d, 'mae', '2026-11')!.balance).toBe(-10000)
    expect(personSummary(d, 'joao', '2026-11')!.balance).toBe(5000)
  })
  it('pagamentos abatem o saldo e mostram atraso de meses anteriores', () => {
    const d = data({
      expenses: [
        exp({
          amount: 120000,
          installments: 12,
          firstMonth: '2026-09',
          splits: [{ personId: 'mae', amount: 120000 }],
        }),
      ],
      transfers: [transfer({ amount: 10000, date: '2026-10-05' })],
    })
    const s = personSummary(d, 'mae', '2026-11')!
    // set, out, nov = 30000 devidos, 10000 pagos
    expect(s.balance).toBe(20000)
    expect(s.overdue).toBe(10000)
    expect(s.futureOwesMe).toBe(90000)
    expect(s.endsIn).toBe('2027-08')
  })
  it('parcelas já acertadas antes do cadastro não são cobradas', () => {
    const d = data({
      expenses: [
        exp({
          amount: 120000,
          installments: 12,
          firstMonth: '2026-08',
          paidInstallments: 3,
          splits: [{ personId: 'mae', amount: 120000 }],
        }),
      ],
    })
    // ago, set, out acertadas; nov = 4ª parcela
    expect(personSummary(d, 'mae', '2026-11')!.balance).toBe(10000)
  })
  it('compra só minha não envolve ninguém', () => {
    const d = data({ expenses: [exp({ amount: 9999 })] })
    expect(personSummary(d, 'mae', '2026-11')!.balance).toBe(0)
  })
})

describe('faturas e resumo', () => {
  it('fatura separa a minha parte da dos outros e fica paga quando quitada', () => {
    const d = data({
      expenses: [
        exp({
          amount: 24000,
          splits: [
            { personId: 'mae', amount: 8000 },
            { personId: 'joao', amount: 8000 },
          ],
        }),
        exp({ amount: 4600, cardId: 'mae-card' }),
      ],
      invoicePayments: [
        { ...base, id: 'p', cardId: 'nu', month: '2026-11', amount: 24000, date: '2026-11-10' },
      ],
    })
    const inv = invoiceFor(d, d.cards[0]!, '2026-11', '2026-11-16')
    expect(inv.total).toBe(24000)
    expect(inv.mine).toBe(8000)
    expect(inv.others).toBe(16000)
    expect(inv.status).toBe('paga')
  })
  it('status da fatura segue o calendário do cartão', () => {
    const d = data({ expenses: [exp({ amount: 1000 })] })
    const c = d.cards[0]!
    expect(invoiceFor(d, c, '2026-11', '2026-11-01').status).toBe('aberta')
    expect(invoiceFor(d, c, '2026-11', '2026-11-05').status).toBe('fechada')
    expect(invoiceFor(d, c, '2026-11', '2026-11-11').status).toBe('vencida')
  })
  it('resumo do mês conta só a minha parte como custo', () => {
    const d = data({
      expenses: [
        exp({
          amount: 24000,
          category: 'Alimentação',
          splits: [{ personId: 'mae', amount: 16000 }],
        }),
        exp({ amount: 5000, method: 'pix', cardId: null, category: 'Mercado' }),
        exp({ amount: 4600, cardId: 'mae-card', category: 'Casa' }),
      ],
      incomes: [
        {
          ...base,
          id: 'i',
          description: 'Site',
          category: 'Cliente',
          amount: 150000,
          date: '2026-11-02',
          type: 'variavel',
          recurring: false,
          endMonth: null,
          note: '',
          transferId: null,
        },
      ],
    })
    const s = monthSummary(d, '2026-11')
    expect(s.myCost).toBe(8000 + 5000 + 4600)
    expect(s.income).toBe(150000)
    expect(s.outflow).toEqual({ invoices: 24000, thirdParty: 4600, direct: 5000, total: 33600 })
  })
})

describe('mensagem de cobrança', () => {
  it('monta a mensagem com itens, saldo e Pix', () => {
    const d = data({
      expenses: [
        exp({ description: 'Farmácia', amount: 3500, splits: [{ personId: 'mae', amount: 3500 }] }),
      ],
    })
    const msg = chargeMessage(personSummary(d, 'mae', '2026-11')!, '2026-11', {
      pixKey: 'chave@pix',
      myName: 'Chefe',
    })
    expect(msg).toContain('Farmácia: R$ 35,00')
    expect(msg).toContain('Total para acertar: R$ 35,00')
    expect(msg).toContain('Pix: chave@pix')
  })
  it('explica o crédito de pagamentos anteriores', () => {
    const d = data({
      expenses: [
        exp({
          description: 'Celular',
          amount: 24000,
          installments: 2,
          firstMonth: '2026-10',
          splits: [{ personId: 'mae', amount: 24000 }],
        }),
      ],
      transfers: [transfer({ amount: 20000, date: '2026-10-10' })],
    })
    const s = personSummary(d, 'mae', '2026-11')!
    expect(s.carry).toBe(-8000)
    expect(s.balance).toBe(4000)
    const msg = chargeMessage(s, '2026-11', { pixKey: '', myName: '' })
    expect(msg).toContain('Celular (2/2): R$ 120,00')
    expect(msg).toContain('Já pago / crédito: −R$ 80,00')
    expect(msg).toContain('Total para acertar: R$ 40,00')
  })
  it('normaliza telefone para o WhatsApp', () => {
    expect(whatsappNumber('(21) 99999-1234')).toBe('5521999991234')
    expect(whatsappNumber('+55 21 99999-1234')).toBe('5521999991234')
    expect(whatsappNumber('123')).toBeNull()
  })
})

describe('cartão de outra pessoa pago direto por quem usou', () => {
  const m = '2026-11'
  it('compra toda de outra pessoa no cartão da Mãe não vira dívida minha', () => {
    const d = data({
      expenses: [
        exp({ cardId: 'mae-card', amount: 56900, splits: [{ personId: 'joao', amount: 56900 }] }),
      ],
    })
    expect(personSummary(d, 'mae', m)!.balance).toBe(0)
    expect(personSummary(d, 'joao', m)!.balance).toBe(0)
    expect(monthSummary(d, m).outflow.thirdParty).toBe(0)
  })
  it('escolhendo "eu pago e cobro" volta a regra antiga', () => {
    const d = data({
      expenses: [
        exp({
          cardId: 'mae-card',
          amount: 56900,
          othersPayOwner: false,
          splits: [{ personId: 'joao', amount: 56900 }],
        }),
      ],
    })
    expect(personSummary(d, 'mae', m)!.balance).toBe(-56900)
    expect(personSummary(d, 'joao', m)!.balance).toBe(56900)
  })
  it('dividida comigo e marcada como direto: devo só a minha parte', () => {
    const d = data({
      expenses: [
        exp({
          cardId: 'mae-card',
          amount: 10000,
          othersPayOwner: true,
          splits: [{ personId: 'joao', amount: 6000 }],
        }),
      ],
    })
    expect(personSummary(d, 'mae', m)!.balance).toBe(-4000)
    expect(personSummary(d, 'joao', m)!.balance).toBe(0)
    expect(monthSummary(d, m).outflow.thirdParty).toBe(4000)
  })
  it('dividida comigo sem escolha salva: continua eu pago e cobro', () => {
    const d = data({
      expenses: [
        exp({ cardId: 'mae-card', amount: 10000, splits: [{ personId: 'joao', amount: 6000 }] }),
      ],
    })
    expect(personSummary(d, 'mae', m)!.balance).toBe(-10000)
    expect(personSummary(d, 'joao', m)!.balance).toBe(6000)
  })
})

describe('cofrinhos', () => {
  it('soma guardado e tirado por cofrinho e no total', async () => {
    const { boxViews, cashTotal } = await import('./savings')
    const box = (id: string) => ({
      ...base,
      id,
      name: id,
      color: '#000',
      goal: 100000,
      note: '',
      archived: false,
    })
    const mv = (boxId: string, amount: number) => ({
      ...base,
      id: Math.random().toString(36),
      boxId,
      amount,
      date: '2026-12-01',
      note: '',
    })
    const d = data({
      savings: [box('caixa'), box('viagem')],
      savingsMoves: [mv('caixa', 50000), mv('caixa', -10000), mv('viagem', 25000)],
    })
    const v = boxViews(d)
    expect(v.map((x) => [x.box.id, x.balance])).toEqual([
      ['caixa', 40000],
      ['viagem', 25000],
    ])
    expect(v[0]!.progress).toBe(0.4)
    expect(cashTotal(d)).toBe(65000)
  })
})

describe('ajustes que chegam da nuvem', () => {
  it('aceita chaves Pix válidas e ignora lixo campo a campo', async () => {
    const { sanitizeSettings, mainPix } = await import('@/db/settings')
    const { DEFAULT_SETTINGS } = await import('./types')
    const cur = { ...DEFAULT_SETTINGS, myName: 'Matheus' }
    const s = sanitizeSettings(
      {
        myName: 42,
        role: 'Dev',
        theme: 'neon',
        pixKeys: [{ id: 'a', bank: 'Nubank', kind: 'email', value: 'm@x.com', main: false }],
        tourSeen: 3,
      },
      cur,
    )
    expect(s.myName).toBe('Matheus')
    expect(s.role).toBe('Dev')
    expect(s.theme).toBe('dark')
    expect(s.tourSeen).toBe(3)
    expect(mainPix(s)?.value).toBe('m@x.com')
    expect(mainPix({ pixKeys: [], pixKey: 'antiga' })?.value).toBe('antiga')
  })
})

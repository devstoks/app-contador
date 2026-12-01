import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import {
  deleteCard,
  deletePerson,
  deleteTransfer,
  readAll,
  saveCard,
  saveExpense,
  savePerson,
  saveTransfer,
  wipeAll,
} from './repo'
import { createBackup, importBackup } from './backup'
import { loadDemoData } from './seed'
import { monthSummary, peopleSummaries } from '@/domain/ledger'
import { currentMonth } from '@/lib/dates'

beforeEach(async () => {
  await wipeAll()
})

describe('banco local', () => {
  it('carrega os dados de exemplo e calcula o mês', async () => {
    await loadDemoData()
    const data = await readAll()
    expect(data.people).toHaveLength(3)
    expect(data.cards).toHaveLength(3)
    const s = monthSummary(data, currentMonth())
    expect(s.myCost).toBeGreaterThan(0)
    expect(peopleSummaries(data, currentMonth()).length).toBe(3)
  })

  it('não apaga pessoa que tem lançamentos', async () => {
    const p = await savePerson({ name: 'Mãe', phone: '', color: '#000', note: '' })
    const c = await saveCard({
      name: 'Nu',
      ownerId: null,
      color: '#000',
      closingDay: 3,
      dueDay: 10,
      limit: null,
      archived: false,
    })
    await saveExpense({
      description: 'x',
      category: 'Outros',
      amount: 100,
      date: '2026-11-01',
      method: 'credit',
      cardId: c.id,
      installments: 1,
      firstMonth: '2026-11',
      recurring: false,
      endMonth: null,
      splits: [{ personId: p.id, amount: 100 }],
      paidInstallments: 0,
      note: '',
    })
    expect(await deletePerson(p.id)).toEqual({ ok: false, usage: 1 })
    expect(await deleteCard(c.id)).toBe('archived')
  })

  it('excedente de pagamento vira ganho e some junto se o pagamento for apagado', async () => {
    const p = await savePerson({ name: 'Tia', phone: '', color: '#000', note: '' })
    const t = await saveTransfer(
      { personId: p.id, direction: 'in', amount: 15000, date: '2026-11-10', note: '' },
      3000,
    )
    let data = await readAll()
    expect(data.transfers[0]!.amount).toBe(12000)
    expect(data.incomes[0]!.amount).toBe(3000)
    await deleteTransfer(t!.id)
    data = await readAll()
    expect(data.transfers).toHaveLength(0)
    expect(data.incomes).toHaveLength(0)
  })

  it('pagamento que é todo excedente vira só ganho', async () => {
    const p = await savePerson({ name: 'João', phone: '', color: '#000', note: '' })
    const t = await saveTransfer(
      { personId: p.id, direction: 'in', amount: 5000, date: '2026-11-10', note: '' },
      5000,
    )
    expect(t).toBeNull()
    const data = await readAll()
    expect(data.transfers).toHaveLength(0)
    expect(data.incomes[0]!.amount).toBe(5000)
  })

  it('backup: exporta, importa substituindo e mescla mantendo a edição mais recente', async () => {
    await loadDemoData()
    const backup = JSON.parse(JSON.stringify(await createBackup()))
    await wipeAll()
    const r = await importBackup(backup, 'replace')
    expect(r.invalid).toBe(0)
    expect((await readAll()).expenses.length).toBe(backup.data.expenses.length)

    // edição local mais nova não é sobrescrita por backup antigo
    const p = (await readAll()).people[0]!
    await new Promise((res) => setTimeout(res, 5))
    await savePerson({ ...p, name: 'Nome novo' })
    const merge = await importBackup(backup, 'merge')
    expect(merge.updated).toBe(0)
    expect((await db.people.get(p.id))!.name).toBe('Nome novo')
  })

  it('recusa arquivo que não é backup', async () => {
    await expect(importBackup({ foo: 1 }, 'merge')).rejects.toThrow('não é um backup')
  })
})

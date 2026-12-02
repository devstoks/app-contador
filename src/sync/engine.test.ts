import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, switchDatabase, LOCAL_DB, ContadorDB } from '@/db/db'
import {
  getSettings,
  readAll,
  saveExpense,
  savePerson,
  saveSettings,
  softDelete,
  wipeAll,
} from '@/db/repo'
import { pendingCount, syncOnce, type Remote, type RemoteRecord } from './engine'
import { migrateDeviceData } from './migrate'

/** Nuvem de mentira que se comporta como a tabela `records` + o gatilho do schema.sql. */
class FakeCloud {
  rows = new Map<string, RemoteRecord>()
  private clock = 0
  remote(): Remote {
    return {
      push: async (rows) => {
        for (const r of rows) {
          const old = this.rows.get(r.id)
          if (old && r.updated_at < old.updated_at) continue // versão velha não sobrescreve
          const ts = new Date(Date.UTC(2026, 0, 1) + ++this.clock * 1000).toISOString()
          this.rows.set(r.id, JSON.parse(JSON.stringify({ ...r, server_updated_at: ts })))
        }
      },
      pull: async ({ from, inclusive, limit }) =>
        [...this.rows.values()]
          .filter(
            (r) => !from || (inclusive ? r.server_updated_at >= from : r.server_updated_at > from),
          )
          .sort((a, b) => (a.server_updated_at < b.server_updated_at ? -1 : 1))
          .slice(0, limit),
    }
  }
}

const person = (name: string) => savePerson({ name, phone: '', color: '#B8F36A', note: '' })

async function onDevice<T>(name: string, fn: () => Promise<T>): Promise<T> {
  switchDatabase(name)
  return fn()
}

let n = 0
let A = ''
let B = ''
beforeEach(async () => {
  n++
  A = `aparelho-a-${n}`
  B = `aparelho-b-${n}`
})

describe('sincronização', () => {
  it('o que eu lanço no celular aparece no Mac', async () => {
    const cloud = new FakeCloud()
    await onDevice(A, async () => {
      const mae = await person('Mãe')
      await saveExpense({
        description: 'Mercado',
        category: 'Mercado',
        amount: 14510,
        date: '2026-11-22',
        method: 'pix',
        cardId: null,
        installments: 1,
        firstMonth: '2026-11',
        recurring: false,
        endMonth: null,
        splits: [{ personId: mae.id, amount: 14510 }],
        paidInstallments: 0,
        note: '',
      })
      expect(await pendingCount()).toBe(2)
      await syncOnce(cloud.remote())
      expect(await pendingCount()).toBe(0)
    })
    const data = await onDevice(B, async () => {
      await syncOnce(cloud.remote())
      return readAll()
    })
    expect(data.people.map((p) => p.name)).toEqual(['Mãe'])
    expect(data.expenses[0]?.amount).toBe(14510)
    expect(data.expenses[0]?.splits[0]?.personId).toBe(data.people[0]?.id)
  })

  it('quando os dois aparelhos editam, fica a edição mais recente', async () => {
    const cloud = new FakeCloud()
    const id = await onDevice(A, async () => {
      const p = await person('Joao')
      await syncOnce(cloud.remote())
      return p.id
    })
    await onDevice(B, () => syncOnce(cloud.remote()))

    // B edita primeiro e fica sem internet
    await onDevice(B, () =>
      savePerson({ id, name: 'João (B)', phone: '', color: '#000', note: '' }),
    )
    await new Promise((r) => setTimeout(r, 5))
    // A edita depois e sincroniza
    await onDevice(A, async () => {
      await savePerson({ id, name: 'João Pedro', phone: '', color: '#000', note: '' })
      await syncOnce(cloud.remote())
    })
    // B volta para a internet: a versão dele é mais antiga e perde
    const nameOnB = await onDevice(B, async () => {
      await syncOnce(cloud.remote())
      return (await db.people.get(id))?.name
    })
    expect(nameOnB).toBe('João Pedro')
    expect(cloud.rows.get(id)?.data).toMatchObject({ name: 'João Pedro' })
  })

  it('apagar num aparelho apaga no outro', async () => {
    const cloud = new FakeCloud()
    const id = await onDevice(A, async () => {
      const p = await person('Tia Rose')
      await syncOnce(cloud.remote())
      return p.id
    })
    await onDevice(B, () => syncOnce(cloud.remote()))
    await onDevice(A, async () => {
      await softDelete('people', id)
      await syncOnce(cloud.remote())
    })
    const people = await onDevice(B, async () => {
      await syncOnce(cloud.remote())
      return (await readAll()).people
    })
    expect(people).toHaveLength(0)
  })

  it('o nome e a chave Pix também vão para os outros aparelhos', async () => {
    const cloud = new FakeCloud()
    await onDevice(A, async () => {
      await saveSettings({
        myName: 'Chefe',
        pixKey: 'chave-pix',
        photo: 'data:image/jpeg;base64,AAAA',
      })
      await syncOnce(cloud.remote())
    })
    const s = await onDevice(B, async () => {
      await syncOnce(cloud.remote())
      return getSettings()
    })
    expect(s.myName).toBe('Chefe')
    expect(s.pixKey).toBe('chave-pix')
    expect(s.photo).toBe('data:image/jpeg;base64,AAAA')
  })

  it('ignora registros estragados que venham da nuvem', async () => {
    const cloud = new FakeCloud()
    await cloud
      .remote()
      .push([{ id: 'x', kind: 'people', data: { nada: true }, updated_at: 1, deleted_at: null }])
    const data = await onDevice(A, async () => {
      await syncOnce(cloud.remote())
      return readAll()
    })
    expect(data.people).toHaveLength(0)
  })

  it('leva para a conta os dados que já estavam neste aparelho, uma vez só', async () => {
    localStorage.clear()
    // dados da versão antiga, sem conta
    switchDatabase(LOCAL_DB)
    await wipeAll()
    await person('Mãe')
    await saveSettings({ myName: 'Chefe', pixKey: '' })

    const moved = await onDevice(A, () => migrateDeviceData('user-1'))
    expect(moved).toBe(1)
    expect((await readAll()).people.map((p) => p.name)).toEqual(['Mãe'])
    expect((await getSettings()).myName).toBe('Chefe')
    expect(await pendingCount()).toBeGreaterThan(0)

    // segunda vez não repete
    expect(await onDevice(B, () => migrateDeviceData('user-2'))).toBe(0)
    // e o banco antigo continua lá, intacto
    const legacy = new ContadorDB(LOCAL_DB)
    expect(await legacy.people.count()).toBe(1)
    legacy.close()
  })
})

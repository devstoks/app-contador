import { sumCents, type Cents } from '@/lib/money'
import type { AppData, ID, SavingsBox, SavingsMove } from './types'

export interface BoxView {
  box: SavingsBox
  balance: Cents
  moves: SavingsMove[]
  /** 0–1 da meta (null sem meta). */
  progress: number | null
}

const byNewest = (a: SavingsMove, b: SavingsMove) =>
  a.date < b.date ? 1 : a.date > b.date ? -1 : b.createdAt - a.createdAt

export function boxBalance(data: AppData, boxId: ID): Cents {
  return sumCents(data.savingsMoves.filter((m) => m.boxId === boxId).map((m) => m.amount))
}

export function boxViews(data: AppData): BoxView[] {
  return data.savings
    .filter((b) => !b.archived)
    .map((box) => {
      const moves = data.savingsMoves.filter((m) => m.boxId === box.id).sort(byNewest)
      const balance = sumCents(moves.map((m) => m.amount))
      return {
        box,
        balance,
        moves,
        progress: box.goal && box.goal > 0 ? Math.max(0, Math.min(1, balance / box.goal)) : null,
      }
    })
    .sort((a, b) => b.balance - a.balance || a.box.name.localeCompare(b.box.name, 'pt-BR'))
}

/** Todo o dinheiro guardado nos cofrinhos. */
export function cashTotal(data: AppData): Cents {
  return sumCents(boxViews(data).map((v) => v.balance))
}

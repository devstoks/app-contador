import { owedToOwner } from '@/domain/ledger'
import type { Occurrence } from '@/domain/schedule'
import type { Person } from '@/domain/types'
import { brl, sumCents, type Cents } from '@/lib/money'
import { cx } from './ui'

/** Cartão de outra pessoa: quanto do que foi usado é você quem acerta. */
export function OwnerNote({
  items,
  total,
  owner,
  paper,
}: {
  items: Occurrence[]
  total: Cents
  owner: Person
  paper?: boolean
}) {
  const mineToPay = sumCents(items.map(owedToOwner))
  const direct = total - mineToPay
  if (direct <= 0)
    return (
      <p className={cx('mt-3 text-[14px]', paper ? 'text-ink-2' : 'text-label-2')}>
        Esse valor entra no que você deve para {owner.name}.
      </p>
    )
  return (
    <p className={cx('mt-3 text-[14px]', paper ? 'text-ink-2' : 'text-label-2')}>
      Você acerta{' '}
      <b className={cx('whitespace-nowrap', paper ? 'text-ink' : 'text-label')}>{brl(mineToPay)}</b>{' '}
      com {owner.name}. Os outros <span className="whitespace-nowrap">{brl(direct)}</span> quem usou
      paga direto para {owner.name}.
    </p>
  )
}

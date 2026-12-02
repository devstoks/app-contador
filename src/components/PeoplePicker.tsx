import { useState } from 'react'
import { Check, Plus } from 'lucide-react'
import { useStore } from '@/app/store'
import { savePerson } from '@/db/repo'
import { PERSON_COLORS } from '@/domain/categories'
import type { ID } from '@/domain/types'
import { Avatar, Button, cx } from './ui'

export const ME = 'me'

/** Pessoas em fichas, com "Eu" opcional e cadastro rápido de alguém novo. */
export function PeoplePicker({
  selected,
  onToggle,
  withMe,
  myName = 'Eu',
}: {
  selected: ID[]
  onToggle: (id: ID) => void
  withMe?: boolean
  myName?: string
}) {
  const { data } = useStore()
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const add = async () => {
    const n = name.trim()
    if (!n) return
    const p = await savePerson({
      name: n,
      phone: '',
      color: PERSON_COLORS[data.people.length % PERSON_COLORS.length]!,
      note: '',
    })
    setName('')
    setAdding(false)
    onToggle(p.id)
  }
  const chip = (id: ID, label: string, avatar: React.ReactNode) => {
    const on = selected.includes(id)
    return (
      <button
        key={id}
        type="button"
        aria-pressed={on}
        onClick={() => onToggle(id)}
        className={cx(
          'flex h-11 shrink-0 items-center gap-2 rounded-full pr-4 pl-1.5 text-[15px] font-semibold transition',
          on ? 'text-ink bg-[#F5F5F7]' : 'bg-surface-2 text-[#D1D1D6] active:bg-surface-3',
        )}
      >
        {avatar}
        {label}
        {on && <Check size={16} strokeWidth={3} aria-hidden />}
      </button>
    )
  }
  return (
    <div className="flex flex-wrap gap-2">
      {withMe &&
        chip(
          ME,
          myName,
          <span
            aria-hidden
            className="bg-surface-3 text-label grid size-8 place-items-center rounded-full text-[13px] font-bold"
          >
            {(myName[0] ?? 'E').toUpperCase()}
          </span>,
        )}
      {data.people.map((p) =>
        chip(p.id, p.name, <Avatar name={p.name} color={p.color} size={32} />),
      )}
      {adding ? (
        <div className="flex w-full gap-2">
          <input
            autoFocus
            className="field h-11 min-h-11 flex-1 rounded-full"
            placeholder="Nome da pessoa"
            aria-label="Nome da nova pessoa"
            value={name}
            enterKeyHint="done"
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              // Enter aqui cadastra a pessoa (e não salva o formulário inteiro)
              if (e.key === 'Enter') {
                e.preventDefault()
                void add()
              }
              if (e.key === 'Escape') {
                e.preventDefault()
                e.stopPropagation()
                setAdding(false)
              }
            }}
          />
          <Button
            size="md"
            variant="primary"
            className="h-11 rounded-full"
            onClick={() => void add()}
          >
            Adicionar
          </Button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="text-label-2 flex h-11 items-center gap-1.5 rounded-full px-4 text-[15px] font-semibold shadow-[inset_0_0_0_1.5px_var(--surface-3)]"
        >
          <Plus size={16} aria-hidden /> Nova pessoa
        </button>
      )}
    </div>
  )
}

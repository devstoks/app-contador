import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { Search as SearchIcon } from 'lucide-react'
import { useStore } from '@/app/store'
import { brl } from '@/lib/money'
import { dateShort } from '@/lib/dates'
import { CategoryIcon } from './icons'
import { Avatar, cx } from './ui'
import { CardSwatch } from './CardFace'

type Hit =
  | {
      kind: 'expense' | 'income'
      id: string
      title: string
      sub: string
      amount: number
      category: string
    }
  | { kind: 'person'; id: string; title: string; color: string }
  | { kind: 'card'; id: string; title: string; color: string }

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

/** Busca rápida (computador): gastos, entradas, pessoas e cartões. Atalho: tecla "/". */
export function SearchBox() {
  const { data, index, openEntry } = useStore()
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const ref = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)) {
        e.preventDefault()
        ref.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const hits = useMemo<Hit[]>(() => {
    const s = norm(q.trim())
    if (s.length < 2) return []
    const out: Hit[] = []
    for (const p of data.people)
      if (norm(p.name).includes(s))
        out.push({ kind: 'person', id: p.id, title: p.name, color: p.color })
    for (const c of data.cards)
      if (norm(c.name).includes(s))
        out.push({ kind: 'card', id: c.id, title: c.name, color: c.color })
    const exps = data.expenses
      .filter((e) => norm(`${e.description} ${e.category} ${e.note}`).includes(s))
      .sort((a, b) => (a.date < b.date ? 1 : -1))
      .slice(0, 6)
    for (const e of exps) {
      const card = e.cardId ? index.cardById.get(e.cardId) : undefined
      out.push({
        kind: 'expense',
        id: e.id,
        title: e.description,
        sub: [card?.name, dateShort(e.date)].filter(Boolean).join(', '),
        amount: e.amount,
        category: e.category,
      })
    }
    for (const i of data.incomes
      .filter((i) => norm(`${i.description} ${i.category}`).includes(s))
      .slice(0, 3))
      out.push({
        kind: 'income',
        id: i.id,
        title: i.description,
        sub: dateShort(i.date),
        amount: i.amount,
        category: i.category,
      })
    return out.slice(0, 9)
  }, [q, data, index])

  const go = (h: Hit) => {
    setOpen(false)
    setQ('')
    ref.current?.blur()
    if (h.kind === 'person') navigate(`/pessoas/${h.id}`)
    else if (h.kind === 'card') navigate(`/faturas/${h.id}`)
    else openEntry({ kind: h.kind, id: h.id })
  }

  return (
    <div className="relative w-[320px]">
      <SearchIcon
        size={16}
        className="text-label-3 pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2"
        aria-hidden
      />
      <input
        ref={ref}
        type="search"
        aria-label="Buscar"
        placeholder="Buscar lançamentos"
        value={q}
        onChange={(e) => {
          setQ(e.target.value)
          setOpen(true)
          setActive(0)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            setActive((a) => Math.min(a + 1, hits.length - 1))
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setActive((a) => Math.max(a - 1, 0))
          } else if (e.key === 'Enter' && hits[active]) go(hits[active]!)
          else if (e.key === 'Escape') ref.current?.blur()
        }}
        className="bg-surface border-sep placeholder:text-label-3 h-10 w-full rounded-xl border pr-10 pl-10 text-[14px] outline-none transition focus:border-[var(--lime)]"
      />
      <kbd className="text-label-3 border-sep pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 rounded border px-1.5 text-[11px]">
        /
      </kbd>
      {open && q.trim().length >= 2 && (
        <div className="bg-surface border-sep anim-pop absolute top-12 left-0 z-50 w-[380px] overflow-hidden rounded-2xl border p-1.5 shadow-[0_24px_60px_-12px_rgb(0_0_0/0.8)]">
          {hits.length === 0 && (
            <p className="text-label-2 px-3 py-4 text-[14px]">Nada encontrado para “{q}”.</p>
          )}
          {hits.map((h, i) => (
            <button
              key={`${h.kind}${h.id}`}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => go(h)}
              onMouseEnter={() => setActive(i)}
              className={cx(
                'flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left',
                i === active && 'bg-surface-2',
              )}
            >
              {h.kind === 'person' ? (
                <Avatar name={h.title} color={h.color} size={32} />
              ) : h.kind === 'card' ? (
                <span className="bg-surface-2 grid size-8 place-items-center rounded-lg">
                  <CardSwatch color={h.color} />
                </span>
              ) : (
                <span className="bg-surface-2 grid size-8 place-items-center rounded-lg">
                  <CategoryIcon category={h.category} size={16} />
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-semibold">{h.title}</span>
                <span className="text-label-2 block truncate text-[12px]">
                  {h.kind === 'person' ? 'Pessoa' : h.kind === 'card' ? 'Cartão' : h.sub}
                </span>
              </span>
              {'amount' in h && (
                <span
                  className={cx(
                    'num text-[14px] font-semibold',
                    h.kind === 'income' && 'text-lime',
                  )}
                >
                  {h.kind === 'income' ? '+ ' : ''}
                  {brl(h.amount)}
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

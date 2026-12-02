import { useEffect, useMemo, useRef, useState } from 'react'
import { CalendarDays, Minus, Plus, X } from 'lucide-react'
import { useStore, type EntryRequest } from '@/app/store'
import {
  deleteExpense,
  deleteIncome,
  deleteTransfer,
  restore,
  saveExpense,
  saveIncome,
  saveTransfer,
} from '@/db/repo'
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from '@/domain/categories'
import { invoiceMonthFor, normalizeSplits } from '@/domain/schedule'
import { invoiceDates, personSummary } from '@/domain/ledger'
import type {
  Deduction,
  Expense,
  ID,
  Income,
  IncomeType,
  PaymentMethod,
  Transfer,
} from '@/domain/types'
import { brl, splitCents, sumCents, type Cents } from '@/lib/money'
import {
  currentMonth,
  dateShort,
  monthDiff,
  monthName,
  monthOf,
  todayKey,
  type DateKey,
  type MonthKey,
} from '@/lib/dates'
import { CategoryIcon } from './icons'
import { TourHint } from '@/tour/Tour'
import { CardSwatch } from './CardFace'
import { ME, PeoplePicker } from './PeoplePicker'
import {
  Avatar,
  Button,
  Chip,
  ErrorNote,
  Label,
  MoneyInput,
  MonthSelect,
  Segmented,
  Sheet,
  Switch,
  cx,
} from './ui'

type Tab = 'expense' | 'income' | 'transfer'

export function EntrySheet() {
  const { entry, closeEntry } = useStore()
  const title = entry?.id
    ? { expense: 'Editar gasto', income: 'Editar entrada', transfer: 'Editar acerto' }[entry.kind]
    : 'Novo lançamento'
  return (
    <Sheet open={!!entry} onClose={closeEntry} title={title} wide>
      {entry && <EntryBody key={`${entry.kind}${entry.id ?? ''}`} entry={entry} />}
    </Sheet>
  )
}

function EntryBody({ entry }: { entry: EntryRequest }) {
  const [tab, setTab] = useState<Tab>(entry.kind)
  const editing = !!entry.id
  return (
    <>
      {!editing && (
        <Segmented<Tab>
          className="mx-auto mb-5 max-w-[300px]"
          label="Tipo de lançamento"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'expense', label: 'Gasto' },
            { value: 'income', label: 'Entrada' },
            { value: 'transfer', label: 'Acerto' },
          ]}
        />
      )}
      {tab === 'expense' && (
        <ExpenseForm req={entry.kind === 'expense' ? entry : { kind: 'expense' }} />
      )}
      {tab === 'income' && (
        <IncomeForm req={entry.kind === 'income' ? entry : { kind: 'income' }} />
      )}
      {tab === 'transfer' && (
        <TransferForm req={entry.kind === 'transfer' ? entry : { kind: 'transfer' }} />
      )}
    </>
  )
}

/* ---------------- peças comuns ---------------- */

function DescriptionInput({
  value,
  onChange,
  placeholder,
  list,
}: {
  value: string
  onChange: (v: string) => void
  placeholder: string
  list?: string
}) {
  return (
    <div className="mt-2 flex justify-center">
      <input
        aria-label="Descrição"
        className="bg-surface-2 placeholder:text-label-3 h-10 w-[240px] rounded-full px-4 text-center text-[16px] outline-none focus:shadow-[0_0_0_2px_var(--lime)]"
        placeholder={placeholder}
        value={value}
        list={list}
        autoComplete="off"
        enterKeyHint="next"
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  )
}

function CategoryStrip({
  options,
  value,
  onChange,
}: {
  options: readonly string[]
  value: string
  onChange: (c: string) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  // mostra a categoria escolhida (só ao abrir)
  useEffect(() => {
    const el = ref.current
    const on = el?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (el && on) el.scrollLeft = on.offsetLeft - el.clientWidth / 2 + on.clientWidth / 2
  }, [])
  return (
    <div
      ref={ref}
      className="scroll-x -mx-5 mt-4 flex gap-2 px-5 lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0"
    >
      {options.map((c) => (
        <button
          key={c}
          type="button"
          aria-pressed={value === c}
          onClick={() => onChange(c)}
          className={cx(
            'flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-[14px] font-semibold transition',
            value === c ? 'text-ink bg-[#F5F5F7]' : 'bg-surface-2 text-label-2',
          )}
        >
          <CategoryIcon category={c} size={15} /> {c}
        </button>
      ))}
    </div>
  )
}

/** Linhas agrupadas (Data, Parcelas, Repete…). */
function Options({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-surface-2 [&>*]:border-surface-3 mt-5 overflow-hidden rounded-2xl [&>*:not(:last-child)]:border-b">
      {children}
    </div>
  )
}

function DateRow({
  label,
  value,
  onChange,
}: {
  label: string
  value: DateKey
  onChange: (d: DateKey) => void
}) {
  return (
    <label className="flex min-h-12 items-center justify-between gap-3 px-4">
      <span className="flex items-center gap-2 text-[16px]">
        <CalendarDays size={18} className="text-label-2" aria-hidden /> {label}
      </span>
      <span className="relative">
        <span className="text-label-2 text-[16px]">
          {value === todayKey() ? `Hoje, ${dateShort(value)}` : dateShort(value)}
        </span>
        <input
          type="date"
          aria-label={label}
          className="absolute inset-0 opacity-0"
          value={value}
          onChange={(e) => e.target.value && onChange(e.target.value)}
        />
      </span>
    </label>
  )
}

function Callout({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-lime-soft mt-4 flex gap-3 rounded-2xl px-4 py-3.5">
      <CalendarDays size={20} className="text-lime mt-px shrink-0" aria-hidden />
      <p className="text-[15px] leading-[21px]">{children}</p>
    </div>
  )
}

function FormFooter({
  editing,
  saveLabel,
  onDelete,
  error,
}: {
  editing: boolean
  saveLabel: string
  onDelete?: () => void
  error: string
}) {
  return (
    <div className="mt-5 space-y-3">
      <ErrorNote>{error}</ErrorNote>
      <Button type="submit" variant="primary" size="lg">
        {editing ? 'Salvar alterações' : saveLabel}
      </Button>
      {editing && onDelete && (
        <div className="flex justify-center">
          <Button variant="danger" onClick={onDelete}>
            Apagar
          </Button>
        </div>
      )}
    </div>
  )
}

/* ================================================================== */
/* Gasto                                                               */
/* ================================================================== */

function ExpenseForm({ req }: { req: Extract<EntryRequest, { kind: 'expense' }> }) {
  const { data, index, agenda, closeEntry, toast } = useStore()
  const existing = req.id ? data.expenses.find((e) => e.id === req.id) : undefined
  const activeCards = data.cards.filter((c) => !c.archived || c.id === existing?.cardId)
  const myCards = activeCards.filter((c) => c.ownerId === null)
  const otherCards = activeCards.filter((c) => c.ownerId !== null)

  const init = useMemo(() => {
    if (existing) {
      const splits = normalizeSplits(existing.splits)
      const others = sumCents(splits.map((s) => s.amount))
      const meToo = existing.amount > others
      return {
        sel: [...(meToo ? [ME] : []), ...splits.map((s) => s.personId)],
        custom:
          splits.length > 1 || (splits.length === 1 && meToo)
            ? Object.fromEntries(splits.map((s) => [s.personId, s.amount]))
            : null,
      }
    }
    return { sel: req.personId ? [req.personId] : [ME], custom: null as Record<ID, Cents> | null }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const [amount, setAmount] = useState<Cents>(existing?.amount ?? 0)
  const [description, setDescription] = useState(existing?.description ?? '')
  const [category, setCategory] = useState(existing?.category ?? 'Outros')
  const [categoryTouched, setCategoryTouched] = useState(!!existing)
  const [date, setDate] = useState<DateKey>(existing?.date ?? todayKey())
  const [payment, setPayment] = useState<string>(() => {
    if (existing)
      return existing.method === 'credit' && existing.cardId
        ? `card:${existing.cardId}`
        : existing.method
    // começa no último cartão seu que você usou
    const last = [...data.expenses]
      .filter((e) => e.method === 'credit' && myCards.some((c) => c.id === e.cardId))
      .sort((a, b) => b.createdAt - a.createdAt)[0]
    const c = req.cardId ?? last?.cardId ?? myCards[0]?.id
    return c ? `card:${c}` : 'pix'
  })
  const [installments, setInstallments] = useState(existing?.installments ?? 1)
  const [recurring, setRecurring] = useState(existing?.recurring ?? false)
  const [firstMonthOverride, setFirstMonthOverride] = useState<MonthKey | ''>(() => {
    if (!existing) return ''
    const c = existing.cardId ? (index.cardById.get(existing.cardId) ?? null) : null
    const auto =
      existing.method === 'credit' ? invoiceMonthFor(existing.date, c) : monthOf(existing.date)
    return existing.firstMonth === auto ? '' : existing.firstMonth
  })
  const [endMonth, setEndMonth] = useState<MonthKey | ''>(existing?.endMonth ?? '')
  const [sel, setSel] = useState<ID[]>(init.sel)
  const [custom, setCustom] = useState<Record<ID, Cents> | null>(init.custom)
  const [paidInput, setPaidInput] = useState<number>(existing ? existing.paidInstallments : -1)
  const [note, setNote] = useState(existing?.note ?? '')
  // cartão de outra pessoa: quem usou acerta direto com o dono? (null = escolha automática)
  const [directInput, setDirectInput] = useState<boolean | null>(
    typeof existing?.othersPayOwner === 'boolean' ? existing.othersPayOwner : null,
  )
  const [more, setMore] = useState(
    !!existing && (!!existing.note || existing.paidInstallments > 0 || !!firstMonthOverride),
  )
  const [error, setError] = useState('')

  const cardId = payment.startsWith('card:') ? payment.slice(5) : null
  const card = cardId ? (index.cardById.get(cardId) ?? null) : null
  const method: PaymentMethod = cardId ? 'credit' : (payment as PaymentMethod)
  const autoFirst = method === 'credit' ? invoiceMonthFor(date, card) : monthOf(date)
  const firstMonth = firstMonthOverride || autoFirst
  const n = method === 'credit' && !recurring ? Math.max(1, installments) : 1
  const elapsed = Math.max(0, Math.min(n, monthDiff(firstMonth, currentMonth())))
  const paidInstallments = paidInput < 0 ? elapsed : Math.min(paidInput, n)

  // sugestões de descrição a partir do que já foi lançado
  const known = useMemo(() => {
    const map = new Map<string, Expense>()
    for (const e of [...data.expenses].sort((a, b) => a.updatedAt - b.updatedAt))
      map.set(e.description.toLowerCase(), e)
    return map
  }, [data.expenses])
  const onDescription = (v: string) => {
    setDescription(v)
    const hit = known.get(v.trim().toLowerCase())
    if (hit && !existing && !categoryTouched) setCategory(hit.category)
  }

  // de quem é: "Eu" + pessoas
  const people = sel.filter((id) => id !== ME)
  const meToo = sel.includes(ME)
  const splits = (() => {
    if (!people.length) return []
    if (people.length === 1 && !meToo) return [{ personId: people[0]!, amount }]
    if (custom) return people.map((id) => ({ personId: id, amount: custom[id] ?? 0 }))
    const count = people.length + (meToo ? 1 : 0)
    const parts = splitCents(amount, count) // centavos que sobram ficam com você
    return people.map((id, i) => ({ personId: id, amount: parts[meToo ? i + 1 : i] ?? 0 }))
  })()
  const others = sumCents(splits.map((s) => s.amount))
  const mine = amount - others
  const owner =
    method === 'credit' && card?.ownerId ? index.personById.get(card.ownerId) : undefined
  const payers = owner ? splits.filter((s) => s.personId !== owner.id) : []
  const payerNames = payers.map((s) => index.personById.get(s.personId)?.name ?? '?')
  const payersText =
    payerNames.length <= 1
      ? (payerNames[0] ?? '')
      : `${payerNames.slice(0, -1).join(', ')} e ${payerNames[payerNames.length - 1]}`
  const direct = payers.length > 0 && (directInput ?? mine <= 0)
  const toggle = (id: ID) => {
    setCustom(null)
    setSel((s) => {
      // estava só "Eu" e tocou numa pessoa: o gasto é dela (para dividir, toque em "Eu" de novo)
      if (s.length === 1 && s[0] === ME && id !== ME) return [id]
      return s.includes(id) ? s.filter((x) => x !== id) : [...s, id]
    })
  }

  // o aviso de onde o gasto cai e quem passa a dever
  const callout = (() => {
    if (amount <= 0) return null
    const parts: string[] = []
    if (method === 'credit' && card) {
      const due = invoiceDates(card, firstMonth).dueDate
      const owner = card.ownerId ? index.personById.get(card.ownerId) : undefined
      const where = `na fatura de ${monthName(firstMonth)} do ${card.name}${due ? `, que vence em ${dateShort(due)}` : ''}`
      if (recurring)
        parts.push(`Todo mês no ${card.name}, a partir da fatura de ${monthName(firstMonth)}.`)
      else if (n > 1)
        parts.push(`${n}x de ${brl(Math.round(amount / n))}. A primeira entra ${where}.`)
      else parts.push(`Entra ${where}.`)
      if (owner && direct) {
        parts.push(
          mine > 0
            ? `Você acerta só a sua parte (${brl(mine)}) com ${owner.name}; ${payersText} ${payers.length > 1 ? 'pagam' : 'paga'} direto para ${owner.name}.`
            : `${payersText} ${payers.length > 1 ? 'pagam' : 'paga'} direto para ${owner.name}. Não entra no que você deve nem no que te devem.`,
        )
        return parts.join(' ')
      }
      if (owner) parts.push(`O valor entra no que você deve para ${owner.name}.`)
    } else {
      parts.push(`Conta no ciclo de ${monthName(firstMonth)}.`)
    }
    if (splits.length === 1 && !meToo) {
      const p = index.personById.get(splits[0]!.personId)
      parts.push(`${p?.name ?? 'A pessoa'} passa a te dever ${brl(amount)}.`)
    } else if (splits.length) {
      const names = splits.map((s) => index.personById.get(s.personId)?.name ?? '?')
      const who =
        names.length === 1
          ? `${names[0]} passa`
          : `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]} passam`
      parts.push(
        `${who} a te dever ${brl(others)}${meToo ? `; sua parte é ${brl(Math.max(0, mine))}` : ''}.`,
      )
    }
    return parts.join(' ')
  })()

  const submit = async () => {
    setError('')
    if (amount <= 0) return setError('Digite o valor do gasto.')
    if (!sel.length) return setError('Escolha de quem é o gasto.')
    if (mine < 0) return setError(`As partes passam do total em ${brl(-mine)}.`)
    const saved = await saveExpense({
      id: existing?.id,
      description: description.trim() || category,
      category,
      amount,
      date,
      method,
      cardId,
      installments: n,
      firstMonth,
      recurring,
      endMonth: recurring && endMonth ? endMonth : null,
      splits,
      paidInstallments,
      othersPayOwner: payers.length > 0 ? direct : undefined,
      note: note.trim(),
    })
    closeEntry()
    toast(
      existing
        ? 'Gasto atualizado'
        : method === 'credit' && saved.firstMonth !== agenda.focus
          ? `Salvo na fatura de ${monthName(saved.firstMonth)}`
          : `Gasto salvo: ${saved.description}`,
    )
  }

  const remove = async () => {
    if (!existing) return
    await deleteExpense(existing.id)
    closeEntry()
    toast('Gasto apagado', { label: 'Desfazer', run: () => void restore('expenses', existing.id) })
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
    >
      <TourHint step="expense">
        Digite o valor, escolha o cartão e, em <b>De quem é o gasto</b>, toque na pessoa. O aviso
        verde no fim mostra em qual fatura cai e quanto ela passa a te dever. Depois,{' '}
        <b>Salvar gasto</b>.
      </TourHint>
      <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-10">
        <div className="min-w-0">
          <MoneyInput
            hero
            value={amount}
            onChange={setAmount}
            autoFocus={!existing}
            ariaLabel="Valor do gasto"
          />
          <DescriptionInput
            value={description}
            onChange={onDescription}
            placeholder="Descrição"
            list="exp-known"
          />
          <datalist id="exp-known">
            {[...known.values()].slice(-60).map((e) => (
              <option key={e.id} value={e.description} />
            ))}
          </datalist>
          <CategoryStrip
            options={EXPENSE_CATEGORIES}
            value={category}
            onChange={(c) => {
              setCategory(c)
              setCategoryTouched(true)
            }}
          />

          <p className="text-label-2 mt-6 mb-2 text-[13px]">Em qual cartão</p>
          <div className="scroll-x -mx-5 flex gap-2 px-5 lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0">
            {myCards.map((c) => (
              <Chip
                key={c.id}
                active={payment === `card:${c.id}`}
                onClick={() => setPayment(`card:${c.id}`)}
              >
                <CardSwatch color={c.color} /> {c.name}
              </Chip>
            ))}
            {otherCards.map((c) => (
              <Chip
                key={c.id}
                active={payment === `card:${c.id}`}
                onClick={() => setPayment(`card:${c.id}`)}
              >
                <CardSwatch color={c.color} outline />
                {c.name}
                <span className="text-label-2 font-normal">
                  de {index.personById.get(c.ownerId!)?.name ?? '?'}
                </span>
              </Chip>
            ))}
            {(['pix', 'debit', 'cash'] as const).map((m) => (
              <Chip key={m} active={payment === m} onClick={() => setPayment(m)}>
                {{ pix: 'Pix', debit: 'Débito', cash: 'Dinheiro' }[m]}
              </Chip>
            ))}
          </div>
        </div>
        <div className="min-w-0 lg:pt-2">
          <p className="text-label-2 mt-5 mb-2 text-[13px] lg:mt-0">De quem é o gasto</p>
          <PeoplePicker selected={sel} onToggle={toggle} withMe myName="Eu" />

          {owner && payers.length > 0 && (
            <div className="mt-4">
              <p className="text-label-2 mb-2 text-[13px]">
                Quem paga {owner.name} pela parte {payers.length > 1 ? 'deles' : `de ${payersText}`}
                ?
              </p>
              <div
                className="bg-surface-2 grid grid-cols-2 gap-1 rounded-2xl p-1"
                role="radiogroup"
              >
                {[
                  {
                    v: true,
                    label: `${payers.length > 1 ? 'Eles pagam' : `${payersText} paga`} direto`,
                  },
                  { v: false, label: 'Eu pago e cobro' },
                ].map((o) => (
                  <button
                    key={String(o.v)}
                    type="button"
                    role="radio"
                    aria-checked={direct === o.v}
                    onClick={() => setDirectInput(o.v)}
                    className={cx(
                      'min-h-11 truncate rounded-xl px-3 text-[15px] font-semibold transition-colors',
                      direct === o.v ? 'bg-label text-bg' : 'text-label-2 hover:text-label',
                    )}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {splits.length > 0 && (people.length > 1 || meToo) && (
            <div className="bg-surface-2 [&>*]:border-surface-3 mt-3 overflow-hidden rounded-2xl [&>*:not(:last-child)]:border-b">
              {splits.map((s) => {
                const p = index.personById.get(s.personId)
                return (
                  <div key={s.personId} className="flex items-center gap-3 px-3 py-2">
                    <Avatar name={p?.name ?? '?'} color={p?.color ?? '#999'} size={28} />
                    <span className="min-w-0 flex-1 truncate">{p?.name}</span>
                    <div className="w-36">
                      <MoneyInput
                        ariaLabel={`Parte de ${p?.name}`}
                        value={s.amount}
                        onChange={(v) =>
                          setCustom({
                            ...Object.fromEntries(splits.map((x) => [x.personId, x.amount])),
                            [s.personId]: v,
                          })
                        }
                      />
                    </div>
                  </div>
                )
              })}
              {meToo && (
                <div className="flex items-center justify-between px-4 py-3">
                  <span className="text-label-2">Sua parte</span>
                  <span className={cx('num font-semibold', mine < 0 && 'text-red')}>
                    {mine < 0 ? `−${brl(-mine)}` : brl(mine)}
                  </span>
                </div>
              )}
              {custom && (
                <button
                  type="button"
                  className="text-lime w-full px-4 py-3 text-left text-[15px]"
                  onClick={() => setCustom(null)}
                >
                  Dividir em partes iguais de novo
                </button>
              )}
            </div>
          )}

          <Options>
            <DateRow
              label={method === 'credit' ? 'Data da compra' : 'Data'}
              value={date}
              onChange={setDate}
            />
            {method === 'credit' && !recurring && (
              <div className="flex min-h-12 items-center justify-between gap-3 px-4">
                <span className="text-[16px]">Parcelas</span>
                <span className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Menos parcelas"
                    className="bg-surface-3 grid size-8 place-items-center rounded-full"
                    onClick={() => setInstallments((x) => Math.max(1, x - 1))}
                  >
                    <Minus size={16} />
                  </button>
                  <span className="num w-16 text-center text-[16px] font-semibold">
                    {n === 1 ? 'À vista' : `${n}x`}
                  </span>
                  <button
                    type="button"
                    aria-label="Mais parcelas"
                    className="bg-surface-3 grid size-8 place-items-center rounded-full"
                    onClick={() => setInstallments((x) => Math.min(72, x + 1))}
                  >
                    <Plus size={16} />
                  </button>
                </span>
              </div>
            )}
            <div className="px-4">
              <Switch
                checked={recurring}
                onChange={setRecurring}
                label="Repete todo mês"
                hint="Assinaturas, contas fixas"
              />
            </div>
          </Options>

          {callout && <Callout>{callout}</Callout>}

          {!more ? (
            <button
              type="button"
              className="text-lime mt-4 text-[15px]"
              onClick={() => setMore(true)}
            >
              Mais opções
            </button>
          ) : (
            <div className="mt-5 space-y-4">
              <div>
                <Label htmlFor="exp-first">
                  {method === 'credit'
                    ? recurring
                      ? 'Primeira fatura'
                      : 'Fatura da 1ª parcela'
                    : 'Ciclo'}
                </Label>
                <MonthSelect
                  id="exp-first"
                  value={firstMonth}
                  onChange={(m) => setFirstMonthOverride(m === autoFirst ? '' : m)}
                />
              </div>
              {recurring && (
                <div>
                  <Label htmlFor="exp-end" hint="vazio = sem fim">
                    Último mês
                  </Label>
                  <MonthSelect
                    id="exp-end"
                    value={endMonth}
                    onChange={setEndMonth}
                    emptyLabel="Sem fim"
                    from={0}
                  />
                </div>
              )}
              {method === 'credit' && !recurring && n > 1 && (
                <div>
                  <Label htmlFor="exp-paid" hint={`de ${n}`}>
                    Parcelas já acertadas antes de cadastrar
                  </Label>
                  <input
                    id="exp-paid"
                    inputMode="numeric"
                    className="field num"
                    value={paidInstallments}
                    onChange={(e) =>
                      setPaidInput(
                        Math.max(0, parseInt(e.target.value.replace(/\D/g, '') || '0', 10)),
                      )
                    }
                  />
                </div>
              )}
              <div>
                <Label htmlFor="exp-note">Observação</Label>
                <input
                  id="exp-note"
                  className="field"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Opcional"
                />
              </div>
            </div>
          )}
          {!more && method === 'credit' && !recurring && paidInstallments > 0 && (
            <p className="text-label-2 mt-2 text-[13px]">
              Compra antiga: {paidInstallments}{' '}
              {paidInstallments === 1 ? 'parcela já foi acertada' : 'parcelas já foram acertadas'}.
              Ajuste em “Mais opções”.
            </p>
          )}

          <FormFooter
            editing={!!existing}
            saveLabel="Salvar gasto"
            onDelete={() => void remove()}
            error={error}
          />
        </div>
      </div>
    </form>
  )
}

/* ================================================================== */
/* Entrada                                                             */
/* ================================================================== */

function IncomeForm({ req }: { req: Extract<EntryRequest, { kind: 'income' }> }) {
  const { data, closeEntry, toast } = useStore()
  const existing: Income | undefined = req.id
    ? data.incomes.find((i) => i.id === req.id)
    : undefined
  const [amount, setAmount] = useState<Cents>(existing?.amount ?? 0)
  const [description, setDescription] = useState(existing?.description ?? '')
  const [category, setCategory] = useState(existing?.category ?? 'Cliente')
  const [type, setType] = useState<IncomeType>(existing?.type ?? 'variavel')
  const [date, setDate] = useState<DateKey>(existing?.date ?? todayKey())
  const [recurring, setRecurring] = useState(existing?.recurring ?? false)
  const [endMonth, setEndMonth] = useState<MonthKey | ''>(existing?.endMonth ?? '')
  const [note, setNote] = useState(existing?.note ?? '')
  const [error, setError] = useState('')
  // salário: bruto e descontos do contracheque (o valor da entrada vira o líquido)
  const [withDed, setWithDed] = useState(!!existing?.deductions?.length)
  const [gross, setGross] = useState<Cents>(existing?.gross ?? existing?.amount ?? 0)
  const [deductions, setDeductions] = useState<Deduction[]>(existing?.deductions ?? [])
  const salary = category === 'Salário'
  const useDed = salary && withDed
  const dedTotal = sumCents(deductions.map((d) => d.amount))
  const net = useDed ? gross - dedTotal : amount
  const pickCategory = (c: string) => {
    setCategory(c)
    if (c === 'Salário' && !existing) {
      setType('fixo')
      setRecurring(true)
    }
  }
  const addDeduction = (label: string) => setDeductions((d) => [...d, { label, amount: 0 }])

  const submit = async () => {
    if (useDed && gross <= 0) return setError('Digite o salário bruto.')
    if (useDed && net <= 0) return setError(`Os descontos passam do bruto em ${brl(-net)}.`)
    if (net <= 0) return setError('Digite o valor recebido.')
    const ded = useDed
      ? deductions
          .filter((d) => d.amount > 0)
          .map((d) => ({ label: d.label.trim() || 'Desconto', amount: d.amount }))
      : []
    await saveIncome({
      id: existing?.id,
      description: description.trim() || category,
      category,
      amount: net,
      date,
      type,
      recurring,
      endMonth: recurring && endMonth ? endMonth : null,
      note: note.trim(),
      transferId: existing?.transferId ?? null,
      gross: ded.length ? gross : null,
      deductions: ded,
    })
    closeEntry()
    toast(existing ? 'Entrada atualizada' : 'Entrada salva')
  }
  const remove = async () => {
    if (!existing) return
    await deleteIncome(existing.id)
    closeEntry()
    toast('Entrada apagada', { label: 'Desfazer', run: () => void restore('incomes', existing.id) })
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
    >
      <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-10">
        <div className="min-w-0">
          {useDed ? (
            <div className="text-center" aria-live="polite">
              <p className="text-label-2 text-[13px]">Líquido que cai na conta</p>
              <p
                className={cx(
                  'num text-[44px] leading-[52px] font-bold tracking-[-1px]',
                  net < 0 && 'text-red',
                )}
              >
                {net < 0 ? '−' : ''}
                {brl(Math.abs(net))}
              </p>
            </div>
          ) : (
            <MoneyInput
              hero
              value={amount}
              onChange={setAmount}
              autoFocus={!existing}
              ariaLabel="Valor recebido"
            />
          )}
          <DescriptionInput
            value={description}
            onChange={setDescription}
            placeholder="De onde veio"
          />
          <CategoryStrip options={INCOME_CATEGORIES} value={category} onChange={pickCategory} />
          <Segmented<IncomeType>
            className="mt-5"
            label="Tipo de entrada"
            value={type}
            onChange={setType}
            options={[
              { value: 'variavel', label: 'Variável' },
              { value: 'fixo', label: 'Fixa' },
            ]}
          />
          {salary && (
            <div className="mt-5">
              <div className="bg-surface-2 rounded-2xl px-4">
                <Switch
                  checked={withDed}
                  onChange={(v) => {
                    setWithDed(v)
                    if (v && !gross) setGross(amount)
                    if (v && !deductions.length) setDeductions([{ label: 'INSS', amount: 0 }])
                  }}
                  label="Tem descontos no contracheque"
                  hint="INSS, imposto de renda, vale-transporte…"
                />
              </div>
              {withDed && (
                <div className="bg-surface-2 [&>*]:border-surface-3 mt-3 overflow-hidden rounded-2xl [&>*:not(:last-child)]:border-b">
                  <div className="flex items-center gap-3 px-4 py-2">
                    <span className="flex-1 text-[15px] font-semibold">Salário bruto</span>
                    <div className="w-40">
                      <MoneyInput value={gross} onChange={setGross} ariaLabel="Salário bruto" />
                    </div>
                  </div>
                  {deductions.map((d, i) => (
                    <div key={i} className="flex items-center gap-2 px-4 py-2">
                      <input
                        aria-label="Nome do desconto"
                        className="placeholder:text-label-3 min-w-0 flex-1 bg-transparent text-[15px] outline-none"
                        value={d.label}
                        placeholder="Desconto"
                        onChange={(e) =>
                          setDeductions((all) =>
                            all.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)),
                          )
                        }
                      />
                      <span className="text-label-2" aria-hidden>
                        −
                      </span>
                      <div className="w-32">
                        <MoneyInput
                          value={d.amount}
                          onChange={(v) =>
                            setDeductions((all) =>
                              all.map((x, k) => (k === i ? { ...x, amount: v } : x)),
                            )
                          }
                          ariaLabel={`Valor de ${d.label || 'desconto'}`}
                        />
                      </div>
                      <button
                        type="button"
                        aria-label={`Tirar ${d.label || 'desconto'}`}
                        className="text-label-2 hover:text-label grid size-8 place-items-center rounded-full"
                        onClick={() => setDeductions((all) => all.filter((_, k) => k !== i))}
                      >
                        <X size={16} />
                      </button>
                    </div>
                  ))}
                  <div className="flex flex-wrap gap-2 px-4 py-3">
                    {[
                      'INSS',
                      'Imposto de renda',
                      'Vale-transporte',
                      'Plano de saúde',
                      'Vale-refeição',
                      'Outro',
                    ]
                      .filter((l) => l === 'Outro' || !deductions.some((d) => d.label === l))
                      .map((l) => (
                        <button
                          key={l}
                          type="button"
                          onClick={() => addDeduction(l === 'Outro' ? '' : l)}
                          className="bg-surface-3 text-label-2 hover:text-label flex h-8 items-center gap-1 rounded-full px-3 text-[13px] font-semibold"
                        >
                          <Plus size={13} aria-hidden /> {l}
                        </button>
                      ))}
                  </div>
                  <div className="flex items-center justify-between px-4 py-3">
                    <span className="text-label-2 text-[14px]">
                      Descontos {deductions.length ? `(${deductions.length})` : ''}
                    </span>
                    <span className="num font-semibold">− {brl(dedTotal)}</span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
        <div className="min-w-0 lg:pt-2">
          <div className="lg:-mt-5">
            <Options>
              <DateRow label="Data" value={date} onChange={setDate} />
              <div className="px-4">
                <Switch
                  checked={recurring}
                  onChange={setRecurring}
                  label="Recebo todo mês"
                  hint="Salário, mensalidade de cliente"
                />
              </div>
            </Options>
            {recurring && (
              <div className="mt-4">
                <Label htmlFor="inc-end" hint="vazio = sem fim">
                  Último mês
                </Label>
                <MonthSelect
                  id="inc-end"
                  value={endMonth}
                  onChange={setEndMonth}
                  emptyLabel="Sem fim"
                  from={0}
                />
              </div>
            )}
            <div className="mt-4">
              <Label htmlFor="inc-note">Observação</Label>
              <input
                id="inc-note"
                className="field"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Opcional"
              />
            </div>
            <FormFooter
              editing={!!existing}
              saveLabel="Salvar entrada"
              onDelete={() => void remove()}
              error={error}
            />
          </div>
        </div>
      </div>
    </form>
  )
}

/* ================================================================== */
/* Acerto (recebi / paguei)                                            */
/* ================================================================== */

function TransferForm({ req }: { req: Extract<EntryRequest, { kind: 'transfer' }> }) {
  const { data, index, agenda, closeEntry, toast } = useStore()
  const existing: Transfer | undefined = req.id
    ? data.transfers.find((t) => t.id === req.id)
    : undefined
  const [direction, setDirection] = useState<'in' | 'out'>(
    existing?.direction ?? req.direction ?? 'in',
  )
  const [personId, setPersonId] = useState<ID>(existing?.personId ?? req.personId ?? '')
  const [amount, setAmount] = useState<Cents>(existing?.amount ?? req.amount ?? 0)
  const [date, setDate] = useState<DateKey>(existing?.date ?? todayKey())
  const [note, setNote] = useState(existing?.note ?? '')
  // quem manda a mais: por padrão a sobra é lucro seu (dá para deixar de crédito para a pessoa)
  const [excessIsProfit, setExcessIsProfit] = useState(true)
  const [error, setError] = useState('')

  const summary = personId ? personSummary(data, personId, agenda.focus, index) : null
  const owed = summary ? (direction === 'in' ? summary.balance : -summary.balance) : 0
  const excess =
    !existing && direction === 'in' && amount > Math.max(0, owed) ? amount - Math.max(0, owed) : 0
  const person = personId ? index.personById.get(personId) : undefined

  const submit = async () => {
    if (!personId)
      return setError(
        direction === 'in' ? 'Escolha quem te pagou.' : 'Escolha para quem você pagou.',
      )
    if (amount <= 0) return setError('Digite o valor.')
    await saveTransfer(
      { id: existing?.id, personId, direction, amount, date, note: note.trim() },
      excessIsProfit ? excess : 0,
    )
    closeEntry()
    toast(
      direction === 'in'
        ? `Recebimento de ${person?.name} registrado`
        : `Pagamento para ${person?.name} registrado`,
    )
  }
  const remove = async () => {
    if (!existing) return
    await deleteTransfer(existing.id)
    closeEntry()
    toast('Acerto apagado', {
      label: 'Desfazer',
      run: () => void restore('transfers', existing.id),
    })
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
    >
      <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-10">
        <div className="min-w-0">
          <Segmented<'in' | 'out'>
            className="mb-4"
            label="Direção"
            value={direction}
            onChange={setDirection}
            options={[
              { value: 'in', label: 'Recebi de alguém' },
              { value: 'out', label: 'Paguei alguém' },
            ]}
          />
          <MoneyInput
            hero
            value={amount}
            onChange={setAmount}
            autoFocus={!existing && !req.amount}
            ariaLabel="Valor"
          />
          {summary && (
            <div className="mt-2 flex flex-wrap justify-center gap-2">
              {owed > 0 ? (
                amount !== owed && (
                  <Chip onClick={() => setAmount(owed)} className="h-9">
                    {direction === 'in' ? 'Tudo que deve' : 'Tudo que você deve'}:{' '}
                    <b className="num">{brl(owed)}</b>
                  </Chip>
                )
              ) : (
                <span className="text-label-2 text-[14px]">
                  {direction === 'in'
                    ? `${person?.name} não te deve nada agora.`
                    : `Você não deve nada para ${person?.name}.`}
                </span>
              )}
            </div>
          )}
        </div>
        <div className="min-w-0 lg:pt-2">
          <p className="text-label-2 mt-6 mb-2 text-[13px] lg:mt-0">
            {direction === 'in' ? 'Quem te pagou' : 'Para quem'}
          </p>
          <PeoplePicker
            selected={personId ? [personId] : []}
            onToggle={(id) => setPersonId(id === personId ? '' : id)}
          />

          {excess > 0 && personId && (
            <div className="mt-4">
              <p className="text-label-2 mb-2 text-[13px]">
                {person?.name} mandou {brl(excess)} a mais. O que é essa sobra?
              </p>
              <div
                className="bg-surface-2 grid grid-cols-2 gap-1 rounded-2xl p-1"
                role="radiogroup"
              >
                {[
                  { v: true, label: 'Lucro meu' },
                  { v: false, label: `Crédito de ${person?.name}` },
                ].map((o) => (
                  <button
                    key={String(o.v)}
                    type="button"
                    role="radio"
                    aria-checked={excessIsProfit === o.v}
                    onClick={() => setExcessIsProfit(o.v)}
                    className={cx(
                      'min-h-11 truncate rounded-xl px-3 text-[15px] font-semibold transition-colors',
                      excessIsProfit === o.v ? 'bg-label text-bg' : 'text-label-2 hover:text-label',
                    )}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
              <p className="text-label-2 mt-2 text-[13px]">
                {excessIsProfit
                  ? `Os ${brl(excess)} entram como lucro nas suas entradas.`
                  : `Fica guardado: abate do que ${person?.name} te dever nos próximos ciclos.`}
              </p>
            </div>
          )}

          <Options>
            <DateRow label="Data" value={date} onChange={setDate} />
            <label className="flex min-h-12 items-center gap-3 px-4">
              <span className="text-[16px]">Observação</span>
              <input
                className="placeholder:text-label-3 min-w-0 flex-1 bg-transparent py-3 text-right text-[16px] outline-none"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Pix, dinheiro…"
              />
            </label>
          </Options>
          <FormFooter
            editing={!!existing}
            saveLabel={direction === 'in' ? 'Registrar recebimento' : 'Registrar pagamento'}
            onDelete={() => void remove()}
            error={error}
          />
        </div>
      </div>
    </form>
  )
}

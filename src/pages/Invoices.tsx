import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { motion, useReducedMotion } from 'motion/react'
import { Check, ChevronDown, MessageCircle, Pencil, Plus } from 'lucide-react'
import { useStore } from '@/app/store'
import { useIsDesktop } from '@/app/useMedia'
import { deleteCard, payInvoice, saveCard, unpayInvoice } from '@/db/repo'
import { SWATCHES } from '@/domain/categories'
import { currentInvoiceMonth, invoiceStatusText, upcomingMonth } from '@/domain/agenda'
import {
  invoiceFor,
  limitUsed,
  othersPayOwnerOf,
  owedToOwner,
  personSummary,
  type Invoice,
} from '@/domain/ledger'
import { installmentText, type Occurrence } from '@/domain/schedule'
import type { Card, ID, Person } from '@/domain/types'
import { brl, sumCents, type Cents } from '@/lib/money'
import {
  addMonths,
  dateLong,
  dateShort,
  isValidMonth,
  monthDiff,
  monthName,
  monthOf,
  monthTitle,
  todayKey,
  type MonthKey,
} from '@/lib/dates'
import { Rise, SectionTitle } from '@/components/Shell'
import { CardSwatch } from '@/components/CardFace'
import { TourHint } from '@/tour/Tour'
import { CategoryIcon } from '@/components/icons'
import { OwnerNote } from '@/components/OwnerNote'
import {
  Avatar,
  Button,
  Chip,
  ErrorNote,
  Label,
  MoneyInput,
  Pill,
  Row,
  Sheet,
  cx,
  textOn,
} from '@/components/ui'

/* ================================================================== */
/* Faturas: todos os cartões em cima, a fatura do escolhido embaixo    */
/* ================================================================== */

/** O cartão aberto quando ninguém escolheu: o seu com fatura mais urgente. */
function defaultCard(
  cards: Card[],
  data: Parameters<typeof invoiceFor>[0],
  today: string,
): Card | undefined {
  const mine = cards.filter((c) => c.ownerId === null)
  const withOpen = mine
    .map((c) => ({ c, inv: invoiceFor(data, c, currentInvoiceMonth(data, c, today), today) }))
    .filter((x) => x.inv.open > 0)
    .sort((a, b) => ((a.inv.dueDate ?? '9') < (b.inv.dueDate ?? '9') ? -1 : 1))
  return withOpen[0]?.c ?? mine[0] ?? cards[0]
}

export default function Invoices() {
  const { id } = useParams()
  const { data, index, today, agenda } = useStore()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const desk = useIsDesktop()
  const [editing, setEditing] = useState<Card | 'new' | null>(params.get('novo') ? 'new' : null)
  const [paying, setPaying] = useState(false)
  const [showArchived, setShowArchived] = useState(false)

  const cards = data.cards
    .filter((c) => !c.archived)
    .sort((a, b) => Number(a.ownerId !== null) - Number(b.ownerId !== null))
  const archived = data.cards.filter((c) => c.archived)
  const card = (id ? index.cardById.get(id) : undefined) ?? defaultCard(cards, data, today)
  const owner = card?.ownerId ? index.personById.get(card.ownerId) : undefined
  const fromCard = card
    ? card.ownerId
      ? agenda.focus
      : currentInvoiceMonth(data, card, today)
    : agenda.focus
  const qm = params.get('m')
  const month = isValidMonth(qm) ? qm : fromCard

  const mine = cards.filter((c) => c.ownerId === null)
  const now = monthOf(today)
  // em aberto: a fatura da vez de cada cartão seu + as atrasadas
  const totalOpen = sumCents(
    mine.flatMap((c) => {
      const up = upcomingMonth(data, c, today)
      const list: number[] = []
      for (let m = addMonths(now, -6); monthDiff(m, up) >= 0; m = addMonths(m, 1))
        list.push(invoiceFor(data, c, m, today).open)
      return list
    }),
  )
  const borrowed = cards.length - mine.length

  const close = () => {
    setEditing(null)
    if (params.get('novo')) setParams({}, { replace: true })
  }
  const pick = (c: Card) => navigate(`/faturas/${c.id}`, { replace: !!id })

  return (
    <div className="px-4 pt-safe lg:px-0">
      <Rise>
        <header className="flex flex-wrap items-end justify-between gap-3 pt-4 lg:pt-4">
          <div>
            <h1 className="text-[34px] leading-[41px] font-extrabold tracking-[-0.8px]">Faturas</h1>
            <p className="text-label-2 mt-1 text-[15px]">
              {mine.length ? (
                <>
                  Em aberto nos seus cartões: <b className="num text-label">{brl(totalOpen)}</b>
                  {borrowed
                    ? `. Você também usa ${borrowed} ${borrowed === 1 ? 'cartão' : 'cartões'} de outra pessoa.`
                    : ''}
                </>
              ) : (
                'Cadastre seu cartão para ver as faturas.'
              )}
            </p>
          </div>
        </header>
      </Rise>

      <Rise i={1}>
        <CardCarousel
          cards={cards}
          selected={card?.id}
          onPick={pick}
          onAdd={() => setEditing('new')}
          desk={desk}
        />
      </Rise>

      {card && (
        <InvoicePanel
          key={card.id}
          card={card}
          owner={owner}
          month={month}
          setMonth={(m) => setParams({ m }, { replace: true })}
          onEdit={() => setEditing(card)}
          onPay={() => setPaying(true)}
          desk={desk}
        />
      )}

      {archived.length > 0 && (
        <div className="mt-8">
          <button
            type="button"
            onClick={() => setShowArchived((v) => !v)}
            className="text-label-2 flex items-center gap-1.5 px-1 text-[14px] font-semibold"
            aria-expanded={showArchived}
          >
            <ChevronDown
              size={16}
              className={cx('transition', showArchived && 'rotate-180')}
              aria-hidden
            />
            Cartões arquivados ({archived.length})
          </button>
          {showArchived && (
            <div className="bg-surface mt-2 rounded-[22px] px-4 py-1">
              {archived.map((c, i) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => pick(c)}
                  className={cx(
                    'flex w-full items-center gap-3 py-3 text-left',
                    i < archived.length - 1 && 'border-sep border-b',
                  )}
                >
                  <CardSwatch color={c.color} outline={c.ownerId !== null} />
                  <span className="flex-1">{c.name}</span>
                  <span className="text-label-2 text-[13px]">arquivado</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {card && (
        <PaySheet
          open={paying}
          onClose={() => setPaying(false)}
          invoice={invoiceFor(data, card, month, today)}
        />
      )}
      <CardSheet card={editing} onClose={close} />
    </div>
  )
}

/* ---------------- carrossel de cartões ---------------- */

function CardCarousel({
  cards,
  selected,
  onPick,
  onAdd,
  desk,
}: {
  cards: Card[]
  selected?: ID
  onPick: (c: Card) => void
  onAdd: () => void
  desk: boolean
}) {
  const { data, today, agenda, index } = useStore()
  const reduce = useReducedMotion()
  const strip = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(0)

  // mostra o cartão escolhido (no celular a faixa rola até ele)
  useEffect(() => {
    const el = strip.current
    const on = el?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (!el || !on || desk) return
    el.scrollTo({ left: on.offsetLeft - 16, behavior: reduce ? 'auto' : 'smooth' })
  }, [selected, desk, reduce])

  const onScroll = () => {
    const el = strip.current
    if (!el) return
    setActive(Math.round(el.scrollLeft / 280))
  }

  const tiles = cards.map((card) => {
    const month = card.ownerId ? agenda.focus : upcomingMonth(data, card, today)
    const inv = invoiceFor(data, card, month, today)
    const owner = card.ownerId ? index.personById.get(card.ownerId) : undefined
    return { card, inv, owner, st: invoiceStatusText(inv, today) }
  })

  return (
    <div className="mt-4">
      <div
        ref={strip}
        onScroll={onScroll}
        className={cx(
          desk
            ? 'grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-3.5'
            : 'scroll-x -mx-4 flex snap-x snap-mandatory gap-3 px-4 pt-1 pb-2',
        )}
      >
        {tiles.map((t, i) => (
          <motion.button
            key={t.card.id}
            type="button"
            aria-pressed={t.card.id === selected}
            onClick={() => onPick(t.card)}
            initial={reduce ? false : { opacity: 0, y: 14 }}
            animate={{
              opacity: 1,
              y: 0,
              scale: t.card.id === selected && !desk ? 1 : desk ? 1 : 0.97,
            }}
            transition={{ type: 'spring', stiffness: 260, damping: 26, delay: i * 0.04 }}
            whileTap={{ scale: 0.97 }}
            className={cx(
              'flex shrink-0 snap-start flex-col justify-between rounded-[26px] p-[18px] text-left',
              desk ? 'h-[150px]' : 'h-[168px] w-[268px]',
              t.owner && 'bg-surface',
              t.card.id === selected && 'shadow-[0_0_0_3px_var(--bg),0_0_0_5px_var(--label)]',
            )}
            style={
              t.owner
                ? {
                    boxShadow: `inset 0 0 0 2px ${t.card.color}${t.card.id === selected ? ', 0 0 0 3px var(--bg), 0 0 0 5px var(--label)' : ''}`,
                  }
                : { background: t.card.color, color: textOn(t.card.color) }
            }
          >
            <span className="flex w-full items-center justify-between gap-2">
              <b className="truncate text-[18px]">{t.card.name}</b>
              {t.owner ? (
                <span className="text-label-2 shrink-0 text-[13px]">de {t.owner.name}</span>
              ) : (
                <span className="shrink-0 rounded-full bg-[rgb(10_10_10/0.12)] px-2.5 py-1 text-[12px] font-bold">
                  {t.st.text}
                </span>
              )}
            </span>
            <span>
              <span className={cx('block text-[13px]', t.owner ? 'text-label-2' : 'opacity-70')}>
                {t.owner ? 'você acerta' : `Fatura de ${monthName(t.inv.month)}`}
              </span>
              <span className="num block text-[28px] leading-8 font-extrabold tracking-[-0.8px]">
                {brl(t.owner ? sumCents(t.inv.items.map(owedToOwner)) : t.inv.open || t.inv.total)}
              </span>
            </span>
            <span
              className={cx(
                'flex w-full justify-between gap-2 text-[13px]',
                t.owner && 'text-label-2',
              )}
            >
              {t.owner ? (
                <span>
                  {t.inv.dueDate
                    ? `vence ${dateShort(t.inv.dueDate)}`
                    : `ciclo de ${monthName(t.inv.month)}`}
                </span>
              ) : (
                <>
                  <span>
                    sua parte <b>{brl(t.inv.mine)}</b>
                  </span>
                  {t.inv.dueDate && <b>vence {dateShort(t.inv.dueDate)}</b>}
                </>
              )}
            </span>
          </motion.button>
        ))}
        <button
          type="button"
          data-tour="add-card"
          onClick={onAdd}
          aria-label="Adicionar cartão"
          className={cx(
            'border-surface-3 text-label-2 hover:text-label flex shrink-0 snap-start flex-col items-center justify-center gap-1.5 rounded-[26px] border-2 border-dashed text-[15px] font-semibold transition-colors',
            desk ? 'h-[150px]' : 'h-[168px] w-[120px]',
          )}
        >
          <Plus size={24} strokeWidth={2.4} aria-hidden />
          Adicionar cartão
        </button>
      </div>
      {!desk && tiles.length > 1 && (
        <div className="mt-1 flex justify-center gap-1.5" aria-hidden>
          {[...tiles, null].map((_, i) => (
            <span
              key={i}
              className={cx(
                'h-1.5 rounded-full transition-all',
                i === active ? 'bg-label w-[18px]' : 'bg-surface-3 w-1.5',
              )}
            />
          ))}
        </div>
      )}
    </div>
  )
}

/* ---------------- fatura do cartão escolhido ---------------- */

function InvoicePanel({
  card,
  owner,
  month,
  setMonth,
  onEdit,
  onPay,
  desk,
}: {
  card: Card
  owner?: Person
  month: MonthKey
  setMonth: (m: MonthKey) => void
  onEdit: () => void
  onPay: () => void
  desk: boolean
}) {
  const { data, today, index, settings, openEntry } = useStore()
  const navigate = useNavigate()
  const [showAll, setShowAll] = useState(false)
  const inv = invoiceFor(data, card, month, today)
  const st = invoiceStatusText(inv, today)
  const items = [...inv.items].sort((a, b) => (a.expense.date < b.expense.date ? 1 : -1))
  const shown = showAll ? items : items.slice(0, desk ? 8 : 4)

  const months = useMemo(() => {
    const now = monthOf(today)
    const list: MonthKey[] = []
    for (let k = -11; k <= 3; k++) {
      const m = addMonths(now, k)
      if (invoiceFor(data, card, m, today).total > 0 || (k >= -1 && k <= 1) || m === month)
        list.push(m)
    }
    return list
  }, [data, card, today, month])
  const pills = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = pills.current
    const on = el?.querySelector<HTMLElement>('[aria-selected="true"]')
    if (el && on) el.scrollLeft = on.offsetLeft - el.clientWidth / 2 + on.clientWidth / 2
  }, [month, months.length])

  const charge = () =>
    navigate(inv.byPerson.length === 1 ? `/pessoas/${inv.byPerson[0]!.personId}` : '/pessoas')

  const summary = (
    <section className="bg-surface flex flex-col gap-4 rounded-[26px] p-[18px] lg:p-[22px]">
      <div
        ref={pills}
        role="tablist"
        aria-label="Fatura"
        className="scroll-x -mx-1 flex gap-1.5 px-1"
      >
        {months.map((m) => {
          const on = m === month
          return (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setMonth(m)}
              className={cx(
                'h-10 min-w-[58px] shrink-0 rounded-[14px] px-3 text-[14px] transition-colors',
                on
                  ? 'bg-label text-bg font-bold'
                  : 'bg-surface-2 text-label-2 hover:text-label font-semibold',
              )}
            >
              {monthTitle(m).slice(0, 3)}
              {m.slice(0, 4) !== monthOf(today).slice(0, 4) ? ` ${m.slice(2, 4)}` : ''}
            </button>
          )
        })}
      </div>

      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-label-2 text-[14px]">
            {owner
              ? `Você usou na fatura de ${monthName(month)}`
              : `Fatura de ${monthName(month)} do ${card.name}`}
          </p>
          <motion.p
            key={`${card.id}${month}`}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="num text-[36px] leading-[42px] font-extrabold tracking-[-1px] lg:text-[44px] lg:leading-[50px]"
          >
            {brl(inv.total)}
          </motion.p>
          {inv.dueDate && (
            <p className="text-[14px] font-semibold">
              Vence {dateLong(inv.dueDate)}
              {owner ? ` para ${owner.name}` : ''}
            </p>
          )}
        </div>
        <span className="flex shrink-0 flex-col items-end gap-2">
          <button
            type="button"
            onClick={onEdit}
            data-tour="card-edit"
            aria-label="Editar cartão"
            className="bg-surface-2 hover:bg-surface-3 grid size-10 place-items-center rounded-full transition-colors"
          >
            <Pencil size={17} aria-hidden />
          </button>
          {!owner && <Pill tone={st.tone}>{st.text}</Pill>}
        </span>
      </div>

      {owner ? (
        <OwnerNote items={inv.items} total={inv.total} owner={owner} />
      ) : (
        inv.total > 0 && (
          <>
            {inv.open > 0 && inv.open < inv.total && (
              <p className="text-label-2 -mt-1 text-[14px]">
                {brl(inv.total - inv.open)} já {inv.paid > 0 ? 'pago' : 'acertado antes'}. Falta
                pagar <b className="text-label">{brl(inv.open)}</b>.
              </p>
            )}
            <div className="flex h-2.5 gap-[3px] overflow-hidden rounded-full" aria-hidden>
              <span className="bg-lavender" style={{ flex: Math.max(inv.mine, 0) || 0.0001 }} />
              <span className="bg-lime" style={{ flex: Math.max(inv.others, 0) || 0.0001 }} />
            </div>
            <div className="text-label-2 flex justify-between text-[13px]">
              <span className="flex items-center gap-1.5">
                <span className="bg-lavender size-2 rounded-full" /> sua parte{' '}
                <b className="text-label num">{brl(inv.mine)}</b>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="bg-lime size-2 rounded-full" /> outros{' '}
                <b className="text-label num">{brl(inv.others)}</b>
              </span>
            </div>
          </>
        )
      )}

      {!owner && card.limit ? <LimitLine card={card} month={month} /> : null}

      <div className="grid grid-cols-2 gap-2">
        {owner ? (
          <Button
            variant="primary"
            className="col-span-2"
            onClick={() => navigate(`/pessoas/${owner.id}`)}
          >
            Ver acerto com {owner.name}
          </Button>
        ) : (
          <>
            {inv.status === 'paga' ? (
              <Button onClick={() => void unpayInvoice(card.id, month)}>Desfazer pagamento</Button>
            ) : (
              <Button variant="primary" disabled={inv.open <= 0} onClick={onPay}>
                Paguei a fatura
              </Button>
            )}
            <Button disabled={inv.byPerson.length === 0} onClick={charge}>
              <MessageCircle size={17} aria-hidden />
              {inv.byPerson.length > 1 ? `Cobrar ${inv.byPerson.length}` : 'Cobrar'}
            </Button>
          </>
        )}
      </div>

      {!owner && inv.byPerson.length > 0 && (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-2">
          <WhoChip name="Você" color="#B8F36A" photo={settings.photo} amount={inv.mine} />
          {inv.byPerson.map((b) => {
            const p = index.personById.get(b.personId)
            return p ? (
              <WhoChip
                key={b.personId}
                name={p.name}
                color={p.color}
                amount={b.amount}
                to={`/pessoas/${p.id}`}
              />
            ) : null
          })}
        </div>
      )}
    </section>
  )

  const list = (
    <section className="bg-surface rounded-[26px] px-4 py-2 lg:px-[22px] lg:py-4">
      <div className="flex items-baseline justify-between py-2">
        <h2 className="text-[20px] font-bold">
          {items.length
            ? `${items.length} ${items.length === 1 ? 'compra' : 'compras'}`
            : 'Compras'}
        </h2>
        {items.length > shown.length && (
          <button
            type="button"
            onClick={() => setShowAll(true)}
            className="text-lime text-[14px] font-semibold"
          >
            Ver as {items.length}
          </button>
        )}
      </div>
      {items.length === 0 ? (
        <p className="text-label-2 py-6 text-center text-[15px]">
          {owner
            ? `Você não usou o ${card.name} de ${owner.name} em ${monthName(month)}.`
            : card.closingDay
              ? `Nada nesta fatura. Compras feitas até o dia ${card.closingDay} entram nela.`
              : 'Nada nesta fatura. Lance um gasto escolhendo este cartão.'}
        </p>
      ) : (
        shown.map((o, i) => (
          <PurchaseRow
            key={`${o.expense.id}-${o.index}`}
            o={o}
            owner={owner}
            last={i === shown.length - 1}
            onOpen={() => openEntry({ kind: 'expense', id: o.expense.id })}
          />
        ))
      )}
    </section>
  )

  return desk ? (
    <Rise i={2} className="mt-5 flex flex-wrap items-start gap-4">
      <div className="min-w-0 flex-[1_1_340px]">{summary}</div>
      <div className="min-w-0 flex-[2_1_460px]">{list}</div>
    </Rise>
  ) : (
    <Rise i={2} className="mt-4 flex flex-col gap-2.5">
      {summary}
      <SectionTitle>Compras</SectionTitle>
      {list}
    </Rise>
  )
}

function LimitLine({ card, month }: { card: Card; month: MonthKey }) {
  const { data } = useStore()
  const used = card.limit ? Math.min(card.limit, limitUsed(data, card, month)) : 0
  const available = Math.max(0, (card.limit ?? 0) - used)
  return (
    <div className="flex flex-col gap-1.5">
      <span className="bg-surface-2 block h-2 overflow-hidden rounded-full">
        <span
          className="bg-lavender block h-full rounded-full"
          style={{ width: `${(used / (card.limit || 1)) * 100}%` }}
        />
      </span>
      <span className="text-label-2 flex justify-between text-[12px]">
        <span>limite {brl(card.limit ?? 0)}</span>
        <b className="text-label">disponível {brl(available)}</b>
      </span>
    </div>
  )
}

function WhoChip({
  name,
  color,
  amount,
  photo,
  to,
}: {
  name: string
  color: string
  amount: Cents
  photo?: string
  to?: string
}) {
  const navigate = useNavigate()
  const body = (
    <>
      <Avatar name={name} color={color} size={32} photo={photo} />
      <span className="text-label-2 max-w-full truncate text-[12px]">{name}</span>
      <b className="num text-[14px]">{brl(amount)}</b>
    </>
  )
  return to ? (
    <button
      type="button"
      onClick={() => navigate(to)}
      className="bg-surface-2 hover:bg-surface-3 flex min-w-0 flex-col items-center gap-1 rounded-[18px] p-2.5 transition-colors"
    >
      {body}
    </button>
  ) : (
    <span className="bg-surface-2 flex min-w-0 flex-col items-center gap-1 rounded-[18px] p-2.5">
      {body}
    </span>
  )
}

function PurchaseRow({
  o,
  owner,
  last,
  onOpen,
}: {
  o: Occurrence
  owner?: Person
  last: boolean
  onOpen: () => void
}) {
  const { index } = useStore()
  const who = o.shares
    .map((s) => index.personById.get(s.personId)?.name)
    .filter(Boolean) as string[]
  const sub = [
    dateShort(o.expense.date),
    installmentText(o) || 'à vista',
    who.length ? (o.mine > 0 ? `você e ${who.join(', ')}` : `de ${who.join(', ')}`) : 'só você',
    owner && othersPayOwnerOf(o.expense) && who.length ? `paga direto para ${owner.name}` : '',
  ]
    .filter(Boolean)
    .join(', ')
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cx(
        'flex w-full items-center gap-3 py-3 text-left',
        !last && 'border-sep border-b',
      )}
    >
      <span className="bg-surface-2 grid size-10 shrink-0 place-items-center rounded-xl">
        <CategoryIcon category={o.expense.category} size={18} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 block text-[15px] font-semibold">
          {o.expense.description}
        </span>
        <span className="text-label-2 block truncate text-[12px]">{sub}</span>
      </span>
      <span className="text-right">
        <b className="num block text-[15px]">{brl(o.amount)}</b>
        {o.mine > 0 && o.mine < o.amount && (
          <span className="text-label-2 num block text-[12px]">sua {brl(o.mine)}</span>
        )}
      </span>
    </button>
  )
}

export function PersonShareRow({
  personId,
  amount,
  last,
}: {
  personId: ID
  amount: Cents
  last: boolean
}) {
  const { data, index, agenda } = useStore()
  const p = index.personById.get(personId)
  const s = p ? personSummary(data, personId, agenda.focus, index) : null
  if (!p) return null
  const settled = s ? s.balance <= 0 : false
  return (
    <Row
      to={`/pessoas/${p.id}`}
      leading={<Avatar name={p.name} color={p.color} size={40} />}
      title={p.name}
      subtitle={
        settled ? (
          <span className="text-green-ink flex items-center gap-1 font-semibold">
            <Check size={13} strokeWidth={3} aria-hidden /> já acertou
          </span>
        ) : s && s.balance > 0 ? (
          `falta ${brl(s.balance)} no total`
        ) : (
          'a parte nesta fatura'
        )
      }
      trailing={<span className={cx(settled && 'text-ink-2')}>{brl(amount)}</span>}
      last={last}
    />
  )
}

/* ================================================================== */
/* Pagar a fatura                                                      */
/* ================================================================== */

function PaySheet({
  open,
  onClose,
  invoice,
}: {
  open: boolean
  onClose: () => void
  invoice: Invoice
}) {
  return (
    <Sheet open={open} onClose={onClose} title="Pagar fatura">
      {open && <PayForm invoice={invoice} onClose={onClose} />}
    </Sheet>
  )
}

function PayForm({ invoice, onClose }: { invoice: Invoice; onClose: () => void }) {
  const { toast } = useStore()
  const [amount, setAmount] = useState<Cents>(invoice.open)
  const [date, setDate] = useState(todayKey())
  return (
    <form
      className="space-y-5"
      onSubmit={async (e) => {
        e.preventDefault()
        if (amount <= 0) return
        await payInvoice(invoice.card.id, invoice.month, amount, date)
        onClose()
        toast(
          amount >= invoice.open
            ? `Fatura de ${monthName(invoice.month)} do ${invoice.card.name} paga`
            : `Pagamento de ${brl(amount)} registrado`,
        )
      }}
    >
      <p className="text-label-2 text-center text-[15px]">
        {invoice.card.name}, fatura de {monthName(invoice.month)}
      </p>
      <MoneyInput hero value={amount} onChange={setAmount} ariaLabel="Valor pago" />
      {amount !== invoice.open && (
        <div className="flex justify-center">
          <Chip onClick={() => setAmount(invoice.open)}>Valor total: {brl(invoice.open)}</Chip>
        </div>
      )}
      <div>
        <Label htmlFor="pay-date">Data do pagamento</Label>
        <input
          id="pay-date"
          type="date"
          className="field"
          value={date}
          onChange={(e) => e.target.value && setDate(e.target.value)}
        />
      </div>
      {amount > 0 && amount < invoice.open && (
        <p className="text-label-2 text-[14px]">
          Pagamento parcial: a fatura continua em aberto com {brl(invoice.open - amount)}.
        </p>
      )}
      <Button type="submit" variant="primary" size="lg" disabled={amount <= 0}>
        Marcar como paga
      </Button>
    </form>
  )
}

/* ================================================================== */
/* Cadastro de cartão                                                  */
/* ================================================================== */

export function CardSheet({ card, onClose }: { card: Card | 'new' | null; onClose: () => void }) {
  const editing = card && card !== 'new' ? card : undefined
  return (
    <Sheet open={!!card} onClose={onClose} title={editing ? 'Editar cartão' : 'Novo cartão'}>
      {card && <CardForm key={editing?.id ?? 'new'} card={editing} onClose={onClose} />}
    </Sheet>
  )
}

function DayInput({
  id,
  value,
  onChange,
}: {
  id: string
  value: number | null
  onChange: (v: number | null) => void
}) {
  return (
    <input
      id={id}
      inputMode="numeric"
      className="field num"
      placeholder="dia"
      value={value ?? ''}
      onChange={(e) => {
        const n = parseInt(e.target.value.replace(/\D/g, '').slice(0, 2), 10)
        onChange(Number.isFinite(n) ? Math.min(31, Math.max(1, n)) : null)
      }}
    />
  )
}

function CardForm({ card, onClose }: { card?: Card; onClose: () => void }) {
  const { data, toast } = useStore()
  const navigate = useNavigate()
  const [name, setName] = useState(card?.name ?? '')
  const [ownerId, setOwnerId] = useState<ID | null>(card?.ownerId ?? null)
  const [color, setColor] = useState(card?.color ?? SWATCHES[data.cards.length % SWATCHES.length]!)
  const [closingDay, setClosingDay] = useState<number | null>(card?.closingDay ?? null)
  const [dueDay, setDueDay] = useState<number | null>(card?.dueDay ?? null)
  const [limit, setLimit] = useState<Cents>(card?.limit ?? 0)
  const [error, setError] = useState('')

  const submit = async () => {
    setError('')
    if (!name.trim()) return setError('Dê um nome para o cartão (ex.: Nubank).')
    if (!closingDay || !dueDay) return setError('Preencha o dia que fecha e o dia que vence.')
    const saved = await saveCard({
      id: card?.id,
      name,
      ownerId,
      color,
      closingDay,
      dueDay,
      limit: limit > 0 ? limit : null,
      archived: card?.archived ?? false,
    })
    onClose()
    toast(card ? 'Cartão atualizado' : `Cartão ${saved.name} adicionado`)
  }

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
    >
      <TourHint step="cartao">
        Nome e cor para reconhecer rápido. Preencha o <b>limite</b> (o app mostra quanto ainda dá
        para usar), o dia que <b>fecha</b> e o dia que <b>vence</b>: estão no app do seu banco.
      </TourHint>
      <div>
        <Label htmlFor="card-name">Nome</Label>
        <input
          id="card-name"
          className="field"
          placeholder="Ex.: Nubank, Inter, Mercado Pago"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoFocus={!card}
        />
      </div>

      <div>
        <Label>De quem é o cartão</Label>
        <div className="flex flex-wrap gap-2">
          <Chip active={ownerId === null} onClick={() => setOwnerId(null)}>
            Meu
          </Chip>
          {data.people.map((p) => (
            <Chip key={p.id} active={ownerId === p.id} onClick={() => setOwnerId(p.id)}>
              <Avatar name={p.name} color={p.color} size={22} /> {p.name}
            </Chip>
          ))}
        </div>
        {ownerId !== null && (
          <p className="text-label-2 mt-2 text-[13px]">
            O que você gastar nele entra no que você deve para essa pessoa.
          </p>
        )}
      </div>

      <div>
        <Label>Cor</Label>
        <div className="flex flex-wrap gap-2.5">
          {SWATCHES.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`Cor ${c}`}
              aria-pressed={color === c}
              onClick={() => setColor(c)}
              className={cx(
                'size-9 rounded-full transition',
                color === c && 'ring-label ring-2 ring-offset-2 ring-offset-[var(--surface)]',
              )}
              style={{ background: c }}
            />
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label htmlFor="card-close">Fecha no dia</Label>
          <DayInput id="card-close" value={closingDay} onChange={setClosingDay} />
        </div>
        <div>
          <Label htmlFor="card-due">Vence no dia</Label>
          <DayInput id="card-due" value={dueDay} onChange={setDueDay} />
        </div>
      </div>
      {closingDay && dueDay && (
        <p className="bg-lime-soft rounded-xl px-4 py-3 text-[14px]">
          Compras até o dia {closingDay - 1 || 31} entram na fatura que vence dia {dueDay}
          {dueDay > closingDay ? ' do mesmo mês.' : ' do mês seguinte.'}
        </p>
      )}

      {ownerId === null && (
        <div>
          <Label htmlFor="card-limit" hint="para ver quanto ainda dá para usar">
            Limite
          </Label>
          <MoneyInput id="card-limit" value={limit} onChange={setLimit} />
        </div>
      )}

      <ErrorNote>{error}</ErrorNote>

      <Button type="submit" variant="primary" size="lg">
        {card ? 'Salvar' : 'Adicionar cartão'}
      </Button>

      {card && (
        <div className="flex flex-col items-center gap-1">
          {card.archived ? (
            <Button
              variant="ghost"
              onClick={async () => {
                await saveCard({ ...card, archived: false })
                onClose()
                toast('Cartão de volta nas listas')
              }}
            >
              Tirar do arquivo
            </Button>
          ) : (
            <Button
              variant="danger"
              onClick={async () => {
                const r = await deleteCard(card.id)
                onClose()
                navigate('/faturas')
                toast(
                  r === 'archived' ? 'Cartão arquivado (ele tem lançamentos)' : 'Cartão apagado',
                )
              }}
            >
              Apagar cartão
            </Button>
          )}
        </div>
      )}
    </form>
  )
}

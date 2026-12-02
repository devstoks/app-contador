import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { Check, Ellipsis, Plus } from 'lucide-react'
import { useStore } from '@/app/store'
import { deleteCard, payInvoice, saveCard, unpayInvoice } from '@/db/repo'
import { SWATCHES } from '@/domain/categories'
import {
  currentInvoiceMonth,
  invoiceShortStatus,
  invoiceStatusText,
  upcomingMonth,
} from '@/domain/agenda'
import { invoiceFor, othersPayOwnerOf, personSummary, type Invoice } from '@/domain/ledger'
import { installmentText } from '@/domain/schedule'
import type { Card, ID } from '@/domain/types'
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
import { Page, PaperTitle } from '@/components/Shell'
import { CardFace, CardSwatch } from '@/components/CardFace'
import { TourHint } from '@/tour/Tour'
import { useIsDesktop } from '@/app/useMedia'
import { InvoiceDetailDesktop, InvoicesListDesktop } from './InvoicesDesktop'
import { CompositionBar } from '@/components/charts'
import { CategoryIcon } from '@/components/icons'
import { OwnerNote } from '@/components/OwnerNote'
import {
  Avatar,
  BackLink,
  BigAmount,
  Button,
  Chip,
  Empty,
  ErrorNote,
  IconButton,
  Label,
  MoneyInput,
  Pill,
  Row,
  RowIcon,
  Sheet,
  cx,
} from '@/components/ui'

/* ================================================================== */
/* Lista                                                               */
/* ================================================================== */

export default function Invoices() {
  const { data, today, agenda, index } = useStore()
  const [params, setParams] = useSearchParams()
  const [editing, setEditing] = useState<Card | 'new' | null>(params.get('novo') ? 'new' : null)
  const desk = useIsDesktop()

  const mine = data.cards.filter((c) => c.ownerId === null && !c.archived)
  const others = data.cards.filter((c) => c.ownerId !== null && !c.archived)
  const archived = data.cards.filter((c) => c.archived)
  const now = monthOf(today)
  const current = mine.map((c) => invoiceFor(data, c, upcomingMonth(data, c, today), today))
  // faturas antigas ainda em aberto, por cartão
  const late = new Map(
    mine.map((c) => {
      const list: Invoice[] = []
      for (let k = -6; k < 0; k++) {
        const inv = invoiceFor(data, c, addMonths(now, k), today)
        if (inv.open > 0 && monthDiff(inv.month, upcomingMonth(data, c, today)) > 0) list.push(inv)
      }
      return [c.id, list] as const
    }),
  )
  const totalOpen = sumCents([...current, ...[...late.values()].flat()].map((i) => i.open))

  const close = () => {
    setEditing(null)
    if (params.get('novo')) setParams({}, { replace: true })
  }

  if (desk)
    return (
      <>
        <InvoicesListDesktop
          mine={mine}
          others={others}
          archived={archived}
          current={current}
          late={late}
          totalOpen={totalOpen}
          onAdd={() => setEditing('new')}
          onEdit={(c) => setEditing(c)}
        />
        <CardSheet card={editing} onClose={close} />
      </>
    )

  const header = (
    <>
      <div className="flex h-12 items-center justify-between">
        <h1 className="text-[34px] leading-[41px] font-bold tracking-[-0.6px]">Faturas</h1>
        <IconButton label="Adicionar cartão" data-tour="add-card" onClick={() => setEditing('new')}>
          <Plus size={22} />
        </IconButton>
      </div>
      {mine.length > 0 && (
        <>
          <p className="text-label-2 mt-3 text-[15px]">Em aberto nos seus cartões</p>
          <BigAmount value={totalOpen} size={40} />
        </>
      )}
      {current.length > 0 && (
        <div className="scroll-x -mx-5 mt-5 flex gap-3 px-5">
          {current.map((inv) => (
            <CardFace
              key={inv.card.id}
              invoice={inv}
              today={today}
              to={`/faturas/${inv.card.id}?m=${inv.month}`}
            />
          ))}
        </div>
      )}
    </>
  )

  return (
    <Page header={header}>
      <PaperTitle>Meus cartões</PaperTitle>
      {mine.length === 0 && (
        <Empty
          title="Nenhum cartão ainda"
          action={
            <Button variant="dark" onClick={() => setEditing('new')}>
              Adicionar cartão
            </Button>
          }
        >
          Cadastre o dia que a fatura fecha e o dia que vence.
        </Empty>
      )}
      {current.map((inv, i) => {
        const st = invoiceStatusText(inv, today)
        const old = late.get(inv.card.id) ?? []
        return (
          <Row
            key={inv.card.id}
            to={`/faturas/${inv.card.id}?m=${old[0]?.month ?? inv.month}`}
            leading={
              <RowIcon>
                <CardSwatch color={inv.card.color} />
              </RowIcon>
            }
            title={inv.card.name}
            subtitle={
              old.length ? (
                <span className="text-red-ink font-semibold">
                  {brl(sumCents(old.map((o) => o.open)))} de {monthName(old[0]!.month)} atrasado
                </span>
              ) : (
                `${monthTitle(inv.month)}: ${st.text}`
              )
            }
            trailing={brl(inv.open + sumCents(old.map((o) => o.open)))}
            chevron
            last={i === current.length - 1}
          />
        )
      })}

      {others.length > 0 && (
        <>
          <div className="mt-6" />
          <PaperTitle>Cartões de outras pessoas</PaperTitle>
          {others.map((c, i) => {
            const inv = invoiceFor(data, c, agenda.focus, today)
            const owner = index.personById.get(c.ownerId!)
            return (
              <Row
                key={c.id}
                to={`/faturas/${c.id}?m=${agenda.focus}`}
                leading={
                  <RowIcon>
                    <CardSwatch color={c.color} outline />
                  </RowIcon>
                }
                title={c.name}
                subtitle={`de ${owner?.name ?? 'outra pessoa'}`}
                trailing={brl(inv.total)}
                trailingSub={<span className="text-ink-2">em {monthName(agenda.focus)}</span>}
                chevron
                last={i === others.length - 1}
              />
            )
          })}
        </>
      )}

      {archived.length > 0 && (
        <>
          <div className="mt-6" />
          <PaperTitle>Arquivados</PaperTitle>
          {archived.map((c, i) => (
            <Row
              key={c.id}
              onClick={() => setEditing(c)}
              leading={
                <RowIcon>
                  <CardSwatch color={c.color} outline={c.ownerId !== null} />
                </RowIcon>
              }
              title={<span className="text-ink-2">{c.name}</span>}
              subtitle="não aparece nas listas, o histórico continua"
              chevron
              last={i === archived.length - 1}
            />
          ))}
        </>
      )}

      {mine.length > 0 && (
        <Button variant="paper" size="lg" className="mt-6" onClick={() => setEditing('new')}>
          <Plus size={18} /> Adicionar cartão
        </Button>
      )}

      <CardSheet card={editing} onClose={close} />
    </Page>
  )
}

/* ================================================================== */
/* Fatura de um cartão                                                 */
/* ================================================================== */

export function InvoiceDetail() {
  const { id } = useParams()
  const { data, index, today, agenda, openEntry, settings } = useStore()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const [paying, setPaying] = useState(false)
  const [editing, setEditing] = useState(false)
  const [showAll, setShowAll] = useState(false)
  const desk = useIsDesktop()

  const card = id ? index.cardById.get(id) : undefined
  const fromCard = card
    ? card.ownerId
      ? agenda.focus
      : currentInvoiceMonth(data, card, today)
    : agenda.focus
  const qm = params.get('m')
  const month = isValidMonth(qm) ? qm : fromCard

  const months = useMemo(() => {
    if (!card) return []
    const now = monthOf(today)
    const list: MonthKey[] = []
    for (let k = -11; k <= 3; k++) {
      const m = addMonths(now, k)
      const inv = invoiceFor(data, card, m, today)
      if (inv.total > 0 || (k >= -1 && k <= 1) || m === month) list.push(m)
    }
    return list
  }, [data, card, today, month])

  // deixa o mês escolhido no meio da faixa (sem mexer na rolagem da página)
  const pillsRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = pillsRef.current
    const on = el?.querySelector<HTMLElement>('[aria-selected="true"]')
    if (el && on) el.scrollLeft = on.offsetLeft - el.clientWidth / 2 + on.clientWidth / 2
  }, [month, months.length])

  if (!card)
    return (
      <Page header={<BackLink to="/faturas" label="Faturas" />}>
        <Empty title="Cartão não encontrado" />
      </Page>
    )

  const inv = invoiceFor(data, card, month, today)
  const upcoming = card.ownerId ? agenda.focus : upcomingMonth(data, card, today)
  const st = invoiceStatusText(inv, today)
  const owner = card.ownerId ? index.personById.get(card.ownerId) : undefined
  const items = [...inv.items].sort((a, b) => (a.expense.date < b.expense.date ? 1 : -1))
  const shown = showAll ? items : items.slice(0, 6)
  const setMonth = (m: MonthKey) => setParams({ m }, { replace: true })
  const charge = () =>
    navigate(inv.byPerson.length === 1 ? `/pessoas/${inv.byPerson[0]!.personId}` : '/pessoas')
  const youCount = inv.items.filter((o) => o.mine > 0).length

  if (desk)
    return (
      <>
        <InvoiceDetailDesktop
          card={card}
          owner={owner}
          inv={inv}
          month={month}
          months={months}
          upcoming={upcoming}
          items={items}
          setMonth={setMonth}
          onEdit={() => setEditing(true)}
          onPay={() => setPaying(true)}
          onUnpay={() => void unpayInvoice(card.id, month)}
          onCharge={charge}
        />
        <PaySheet open={paying} onClose={() => setPaying(false)} invoice={inv} />
        <CardSheet card={editing ? card : null} onClose={() => setEditing(false)} />
      </>
    )

  const header = (
    <>
      <div className="grid h-11 grid-cols-[1fr_auto_1fr] items-center">
        <div className="justify-self-start">
          <BackLink to="/faturas" label="Faturas" />
        </div>
        <div className="flex items-center gap-2 text-[17px] font-semibold">
          <CardSwatch color={card.color} outline={!!owner} />
          {card.name}
        </div>
        <div className="justify-self-end">
          <IconButton label="Editar cartão" className="size-9" onClick={() => setEditing(true)}>
            <Ellipsis size={18} />
          </IconButton>
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Fatura"
        className="scroll-x bg-surface fade-x relative -mx-1 mt-3 flex gap-1 rounded-2xl p-1"
        ref={pillsRef}
      >
        {months.map((m) => {
          const i = invoiceFor(data, card, m, today)
          const s = owner
            ? { text: i.total > 0 ? brl(i.total).replace(/,\d\d$/, '') : '–' }
            : invoiceShortStatus(i, upcoming)
          const on = m === month
          return (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setMonth(m)}
              className={cx(
                'flex h-12 min-w-[104px] shrink-0 flex-col items-center justify-center rounded-xl px-3 transition',
                on ? 'bg-lime text-on-lime' : 'text-label active:bg-surface-2',
              )}
            >
              <span className={cx('text-[15px]', on ? 'font-bold' : 'font-semibold')}>
                {monthTitle(m)}
                {monthDiff(monthOf(today), m) > 11 || monthDiff(m, monthOf(today)) > 11
                  ? ` ${m.slice(2, 4)}`
                  : ''}
              </span>
              <span
                className={cx(
                  'flex items-center gap-1 text-[12px]',
                  on ? 'opacity-70' : 'text-label-2',
                  !on && 'red' in s && s.red && 'text-red',
                )}
              >
                {'check' in s && s.check && (
                  <Check size={12} strokeWidth={3} className={on ? '' : 'text-lime'} />
                )}
                {s.text}
              </span>
            </button>
          )
        })}
      </div>

      {owner ? (
        <>
          <p className="text-label-2 mt-6 text-[15px]">Você usou na fatura de {monthName(month)}</p>
          <BigAmount value={inv.total} size={44} />
          {inv.dueDate && (
            <p className="mt-1 text-[15px] font-semibold">
              Vence {dateLong(inv.dueDate)} para {owner.name}
            </p>
          )}
          <OwnerNote items={inv.items} total={inv.total} owner={owner} />
        </>
      ) : (
        <>
          <p className="text-label-2 mt-6 text-[15px]">Total da fatura de {monthName(month)}</p>
          <BigAmount value={inv.total} size={44} />
          <div className="mt-1 flex flex-wrap items-center gap-2">
            {inv.dueDate && (
              <span className="text-[15px] font-semibold">Vence {dateLong(inv.dueDate)}</span>
            )}
            <Pill tone={st.tone}>{st.text}</Pill>
          </div>
          {inv.open > 0 && inv.open < inv.total && (
            <p className="text-label-2 mt-2 text-[15px]">
              {brl(inv.total - inv.open)} já {inv.paid > 0 ? 'pago' : 'acertado antes'}. Falta pagar{' '}
              <b className="text-label font-semibold">{brl(inv.open)}</b>.
            </p>
          )}
          {inv.total > 0 && (
            <CompositionBar
              className="mt-5"
              showValues
              segments={[
                { key: 'mine', value: inv.mine, color: 'var(--lavender)', label: 'Sua parte' },
                { key: 'others', value: inv.others, color: 'var(--lime)', label: 'Outras pessoas' },
              ]}
            />
          )}
        </>
      )}
    </>
  )

  return (
    <Page header={header}>
      {!owner && inv.total > 0 && (
        <>
          <PaperTitle>Quem usou este cartão</PaperTitle>
          <Row
            leading={<Avatar name="Você" color="#B8F36A" size={40} photo={settings.photo} />}
            title="Você"
            subtitle={`${youCount} ${youCount === 1 ? 'compra' : 'compras'}`}
            trailing={brl(inv.mine)}
            last={inv.byPerson.length === 0}
          />
          {inv.byPerson.map((b, i) => (
            <PersonShareRow
              key={b.personId}
              personId={b.personId}
              amount={b.amount}
              last={i === inv.byPerson.length - 1}
            />
          ))}
          <div className="mt-6" />
        </>
      )}

      <PaperTitle>{items.length ? `Compras (${items.length})` : 'Compras'}</PaperTitle>
      {items.length === 0 && (
        <Empty title="Nenhuma compra nesta fatura">
          {card.closingDay
            ? `Compras feitas antes do dia ${card.closingDay} entram na fatura que vence no mês.`
            : 'Lance um gasto no crédito escolhendo este cartão.'}
        </Empty>
      )}
      {shown.map((o, i) => {
        const inst = installmentText(o)
        const who = o.shares.map((s) => index.personById.get(s.personId)?.name).filter(Boolean)
        return (
          <Row
            key={`${o.expense.id}-${o.index}`}
            onClick={() => openEntry({ kind: 'expense', id: o.expense.id })}
            leading={
              <RowIcon>
                <CategoryIcon category={o.expense.category} size={20} />
              </RowIcon>
            }
            title={o.expense.description}
            subtitle={[
              dateShort(o.expense.date),
              inst,
              who.length && `de ${who.join(', ')}`,
              owner &&
                othersPayOwnerOf(o.expense) &&
                who.length &&
                `paga direto para ${owner.name}`,
            ]
              .filter(Boolean)
              .join(', ')}
            trailing={brl(o.amount)}
            last={i === shown.length - 1}
          />
        )
      })}
      {items.length > shown.length && (
        <button
          type="button"
          onClick={() => setShowAll(true)}
          className="text-link w-full py-3 text-left text-[15px] font-semibold"
        >
          Ver as {items.length} compras
        </button>
      )}

      <div className="mt-6 grid grid-cols-[1fr_1.3fr] gap-2.5">
        {owner ? (
          <Button
            variant="dark"
            size="lg"
            className="col-span-2"
            onClick={() => navigate(`/pessoas/${owner.id}`)}
          >
            Ver acerto com {owner.name}
          </Button>
        ) : (
          <>
            <Button variant="paper" size="lg" disabled={inv.byPerson.length === 0} onClick={charge}>
              Cobrar
            </Button>
            {inv.status === 'paga' ? (
              <Button variant="paper" size="lg" onClick={() => void unpayInvoice(card.id, month)}>
                Desfazer pagamento
              </Button>
            ) : (
              <Button
                variant="dark"
                size="lg"
                disabled={inv.open <= 0}
                onClick={() => setPaying(true)}
              >
                Paguei a fatura
              </Button>
            )}
          </>
        )}
      </div>

      <PaySheet open={paying} onClose={() => setPaying(false)} invoice={inv} />
      <CardSheet card={editing ? card : null} onClose={() => setEditing(false)} />
    </Page>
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
      <TourHint step="card">
        Coloque o nome (ex.: Nubank), deixe em <b>Meu</b> e preencha o dia que fecha e o dia que
        vence. Depois toque em <b>Adicionar cartão</b>.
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
          <Label htmlFor="card-limit" hint="opcional">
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

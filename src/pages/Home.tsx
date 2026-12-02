import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { motion } from 'motion/react'
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  ChevronRight,
  MessageCircle,
  PiggyBank,
  Plus,
} from 'lucide-react'
import { useStore } from '@/app/store'
import { useIsDesktop } from '@/app/useMedia'
import { upcomingMonth, type PayItem, type ReceiveItem } from '@/domain/agenda'
import { invoiceFor, monthSummary, owedToOwner } from '@/domain/ledger'
import { boxViews } from '@/domain/savings'
import { cardCredits, creditTotals } from '@/domain/credit'
import { chargeMessage, whatsappLink } from '@/domain/message'
import type { Card } from '@/domain/types'
import { brl, sumCents, type Cents } from '@/lib/money'
import { dateShort, daysBetween, monthName } from '@/lib/dates'
import { Rise, SectionTitle, TopBar, greeting } from '@/components/Shell'
import { InstallCard } from '@/components/InstallCard'
import { BigAmount, Meter, cx, textOn } from '@/components/ui'
import { FirstSteps } from '@/tour/FirstSteps'

/** Tudo que o Início mostra, calculado uma vez. */
function useHome() {
  const { data, agenda: a, today, index, settings } = useStore()
  const s = monthSummary(data, a.focus)
  const boxes = boxViews(data)
  const credit = creditTotals(cardCredits(data, today))
  const cards = data.cards
    .filter((c) => !c.archived)
    .sort((x, y) => Number(x.ownerId !== null) - Number(y.ownerId !== null))
    .map((card) => {
      const month = card.ownerId ? a.focus : upcomingMonth(data, card, today)
      const inv = invoiceFor(data, card, month, today)
      const owner = card.ownerId ? index.personById.get(card.ownerId) : undefined
      const value = owner ? sumCents(inv.items.map(owedToOwner)) : inv.open || inv.total
      return { card, inv, owner, value }
    })
  return {
    a,
    s,
    settings,
    left: s.income - s.myCost,
    cash: sumCents(boxes.map((b) => b.balance)),
    boxes: boxes.length,
    credit,
    cards,
    receiveNames: a.receive.map((r) => r.person.name.split(' ')[0] ?? r.person.name),
    attention: attentionItems(a.pay, a.receive, today).slice(0, 2),
  }
}

type Attention = { kind: 'pay'; item: PayItem } | { kind: 'receive'; item: ReceiveItem }

/** O que precisa de atenção: atrasados primeiro, depois o que vence logo e quem te deve. */
function attentionItems(pay: PayItem[], receive: ReceiveItem[], today: string): Attention[] {
  const p = pay.filter((x) => x.overdue || (x.date && daysBetween(today, x.date) <= 7))
  const r = receive.filter((x) => x.amount > 0)
  return [
    ...p.map((item) => ({ kind: 'pay' as const, item })),
    ...r.map((item) => ({ kind: 'receive' as const, item })),
  ]
}

export default function Home() {
  return useIsDesktop() ? <HomeDesktop /> : <HomeMobile />
}

/* ------------------------------------------------------------------ */
/* Celular                                                              */
/* ------------------------------------------------------------------ */

function HomeMobile() {
  const h = useHome()
  return (
    <div>
      <Rise>
        <section
          data-tour="home-hero"
          className="pt-safe text-on-lime bg-lime flex flex-col gap-[18px] rounded-b-[34px] px-5 pb-5"
        >
          <TopBar onLime />
          <LeftNumber left={h.left} month={h.a.focus} income={h.s.income} />
          <FirstSteps variant="hero" />
        </section>
      </Rise>
      <div className="flex flex-col gap-2.5 px-4 pt-3">
        <Rise i={1}>
          <CashRow cash={h.cash} boxes={h.boxes} />
        </Rise>
        <Rise i={2}>
          <QuickActions />
        </Rise>
        <Rise i={3} className="grid grid-cols-2 gap-2.5">
          <PocketTile value={h.s.myCost} />
          <BackTile value={h.a.totalReceive} names={h.receiveNames} />
        </Rise>
        <Rise i={4}>
          <SectionTitle action={<MoreLink to="/faturas">Ver faturas</MoreLink>}>
            Seus cartões
          </SectionTitle>
          <div className="scroll-x -mx-4 flex snap-x snap-mandatory gap-2.5 px-4 pb-1">
            {h.cards.map((c, i) => (
              <MiniCard key={c.card.id} {...c} i={i} className="w-[150px] snap-start" />
            ))}
            <AddCardTile className="w-[96px] snap-start" />
          </div>
        </Rise>
        {h.attention.length > 0 && (
          <Rise i={5}>
            <SectionTitle>Precisa de atenção</SectionTitle>
            <div className="flex flex-col gap-2.5">
              {h.attention.map((x) => (
                <AttentionRow key={x.item.key} x={x} />
              ))}
            </div>
          </Rise>
        )}
        <InstallCard className="mt-4" tone="dark" />
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Computador                                                           */
/* ------------------------------------------------------------------ */

function HomeDesktop() {
  const h = useHome()
  const first = (h.settings.myName || '').split(' ')[0]
  return (
    <div className="flex flex-col gap-4 pt-4">
      <Rise>
        <h1 className="text-[30px] font-extrabold tracking-[-0.6px]">
          {greeting().replace(',', '')}
          {first ? `, ${first}` : ''}
        </h1>
      </Rise>
      <div className="flex flex-wrap gap-4">
        <Rise i={1} className="min-w-0 flex-[2_1_600px]">
          <section
            data-tour="home-hero"
            className="bg-lime text-on-lime flex h-full flex-wrap gap-6 rounded-[30px] p-7"
          >
            <div className="flex min-w-[260px] flex-1 flex-col justify-between gap-6">
              <LeftNumber left={h.left} month={h.a.focus} income={h.s.income} big />
              <div className="flex flex-wrap gap-2.5">
                <span className="rounded-full bg-[rgb(10_10_10/0.08)] px-3.5 py-2 text-[14px] font-semibold">
                  entrou {brl(h.s.income)}
                </span>
                <span className="rounded-full bg-[rgb(10_10_10/0.08)] px-3.5 py-2 text-[14px] font-semibold">
                  sua parte {brl(h.s.myCost)}
                </span>
              </div>
            </div>
            <div className="min-w-[260px] flex-1 empty:hidden">
              <FirstSteps variant="hero" />
            </div>
          </section>
        </Rise>
        <Rise i={2} className="flex min-w-0 flex-[1_1_300px] flex-col gap-3">
          <CashRow cash={h.cash} boxes={h.boxes} />
          <QuickActions grid />
        </Rise>
      </div>
      <Rise i={3} className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-4">
        <PocketTile value={h.s.myCost} />
        <BackTile value={h.a.totalReceive} names={h.receiveNames} />
        <CreditTile {...h.credit} />
      </Rise>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(420px,1fr))] gap-4">
        <Rise i={4}>
          <SectionTitle action={<MoreLink to="/faturas">Ver faturas</MoreLink>}>
            Seus cartões
          </SectionTitle>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
            {h.cards.map((c, i) => (
              <MiniCard key={c.card.id} {...c} i={i} className="h-[140px]" />
            ))}
            <AddCardTile className="h-[140px]" />
          </div>
        </Rise>
        <Rise i={5}>
          <SectionTitle>Precisa de atenção</SectionTitle>
          {h.attention.length ? (
            <div className="flex flex-col gap-2.5">
              {h.attention.map((x) => (
                <AttentionRow key={x.item.key} x={x} />
              ))}
            </div>
          ) : (
            <div className="bg-surface text-label-2 flex items-center gap-3 rounded-[22px] px-4 py-5 text-[15px]">
              <span className="bg-lime text-on-lime grid size-8 place-items-center rounded-full">
                <Check size={16} strokeWidth={3} aria-hidden />
              </span>
              Nada atrasado nem vencendo nos próximos dias.
            </div>
          )}
        </Rise>
      </div>
      <InstallCard tone="dark" />
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Peças                                                                */
/* ------------------------------------------------------------------ */

function LeftNumber({
  left,
  month,
  income,
  big,
}: {
  left: Cents
  month: string
  income: Cents
  big?: boolean
}) {
  const label =
    left >= 0 ? `Vai sobrar em ${monthName(month)}` : `Vai faltar em ${monthName(month)}`
  return (
    <div>
      <p className="text-[14px] font-semibold opacity-70">{label}</p>
      <div className="flex flex-wrap items-center gap-2.5">
        <BigAmount
          value={Math.abs(left)}
          size={big ? 64 : 46}
          className="tracking-[-1.5px]"
          centsClassName="opacity-50"
        />
        {!big && (
          <span className="rounded-full bg-[rgb(10_10_10/0.08)] px-2.5 py-1 text-[12px] font-semibold">
            entrou {brl(income)}
          </span>
        )}
      </div>
    </div>
  )
}

function CashRow({ cash, boxes }: { cash: Cents; boxes: number }) {
  return (
    <Link
      to="/carteira"
      className="bg-surface hover:bg-surface-2 flex items-center gap-3.5 rounded-[24px] p-4 transition-colors active:scale-[0.99]"
    >
      <span className="bg-surface-2 text-lime grid size-11 place-items-center rounded-full">
        <PiggyBank size={22} aria-hidden />
      </span>
      <span className="flex-1">
        <b className="block text-[17px]">Caixa</b>
        <span className="text-label-2 block text-[13px]">
          {boxes ? `${boxes} ${boxes === 1 ? 'cofrinho' : 'cofrinhos'}` : 'crie um cofrinho'}
        </span>
      </span>
      <span className="num text-[18px] font-bold">{brl(cash)}</span>
    </Link>
  )
}

function QuickActions({ grid }: { grid?: boolean }) {
  const { openEntry } = useStore()
  const navigate = useNavigate()
  const items: { label: string; icon: ReactNode; run: () => void }[] = [
    {
      label: 'Gasto',
      icon: <ArrowUpRight size={18} strokeWidth={2.4} className="text-lavender" />,
      run: () => openEntry({ kind: 'expense' }),
    },
    {
      label: 'Entrada',
      icon: <ArrowDownLeft size={18} strokeWidth={2.4} className="text-lime" />,
      run: () => openEntry({ kind: 'income' }),
    },
    {
      label: 'Acerto',
      icon: <Check size={18} strokeWidth={2.4} />,
      run: () => openEntry({ kind: 'transfer' }),
    },
    {
      label: 'Guardar',
      icon: <Plus size={18} strokeWidth={2.4} />,
      run: () => navigate('/carteira?acao=guardar'),
    },
  ]
  return (
    <div className={cx('grid gap-2', grid ? 'flex-1 grid-cols-2' : 'grid-cols-4')}>
      {items.map((it) => (
        <motion.button
          key={it.label}
          type="button"
          onClick={it.run}
          whileTap={{ scale: 0.94 }}
          className={cx(
            'bg-surface hover:bg-surface-2 flex flex-col items-center justify-center gap-2.5 rounded-[22px] text-[13px] font-semibold transition-colors',
            grid ? 'min-h-[72px] flex-row gap-2 text-[15px]' : 'h-24',
          )}
        >
          <span className="bg-surface-2 grid size-[38px] place-items-center rounded-full">
            {it.icon}
          </span>
          {it.label}
        </motion.button>
      ))}
    </div>
  )
}

function PocketTile({ value }: { value: Cents }) {
  return (
    <Link
      to="/eu"
      className="bg-lavender flex h-[150px] flex-col justify-between rounded-[24px] p-4 text-[#0a0a0a] transition active:scale-[0.98] lg:h-auto lg:gap-1 lg:p-5"
    >
      <ArrowUpRight size={22} strokeWidth={2.4} aria-hidden className="lg:hidden" />
      <span>
        <span className="block text-[14px] font-semibold">Sai do seu bolso</span>
        <BigAmount value={value} size={24} className="block" centsClassName="opacity-60" />
        <span className="block text-[12px] opacity-70">sua parte do ciclo</span>
      </span>
    </Link>
  )
}

function BackTile({ value, names }: { value: Cents; names: string[] }) {
  const who = names.length
    ? names.length <= 3
      ? names.join(', ').replace(/, ([^,]*)$/, ' e $1')
      : `${names.length} pessoas`
    : 'ninguém agora'
  return (
    <Link
      to="/pessoas"
      className="bg-tile text-on-tile flex h-[150px] flex-col justify-between rounded-[24px] p-4 transition active:scale-[0.98] lg:h-auto lg:gap-1 lg:p-5"
    >
      <ArrowDownLeft
        size={22}
        strokeWidth={2.4}
        aria-hidden
        className="text-[var(--tile-accent)] lg:hidden"
      />
      <span>
        <span className="block text-[14px] font-semibold">Vão te devolver</span>
        <BigAmount value={value} size={24} className="block" centsClassName="opacity-60" />
        <span className="block truncate text-[12px] opacity-60">{who}</span>
      </span>
    </Link>
  )
}

function CreditTile({ limit, used, available }: { limit: Cents; used: Cents; available: Cents }) {
  return (
    <Link
      to="/carteira"
      className="bg-surface hover:bg-surface-2 flex flex-col gap-2 rounded-[24px] p-5 transition-colors"
    >
      <span className="text-label-2 text-[14px]">Crédito disponível</span>
      {limit > 0 ? (
        <>
          <BigAmount value={available} size={24} className="block" />
          <Meter value={used} max={limit} color="var(--lavender)" track="var(--surface-3)" />
          <span className="text-label-2 text-[12px]">de {brl(limit)} nos seus cartões</span>
        </>
      ) : (
        <span className="text-[14px]">
          Coloque o limite nos seus cartões para ver quanto ainda dá para usar.
        </span>
      )}
    </Link>
  )
}

function MiniCard({
  card,
  owner,
  inv,
  value,
  i,
  className,
}: {
  card: Card
  owner?: { name: string }
  inv: ReturnType<typeof invoiceFor>
  value: Cents
  i: number
  className?: string
}) {
  const fg = textOn(card.color)
  return (
    <motion.div
      className={cx('shrink-0', className)}
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ type: 'spring', stiffness: 260, damping: 28, delay: 0.15 + i * 0.05 }}
    >
      <Link
        to={`/faturas/${card.id}?m=${inv.month}`}
        className={cx(
          'flex h-[116px] flex-col justify-between rounded-[22px] p-3.5 transition active:scale-[0.97] lg:h-full lg:p-4',
          owner && 'bg-surface',
        )}
        style={
          owner
            ? { boxShadow: `inset 0 0 0 2px ${card.color}` }
            : { background: card.color, color: fg }
        }
      >
        <span className="flex items-center justify-between gap-1.5">
          <b className="truncate text-[15px]">{card.name}</b>
        </span>
        <span>
          <span className="num block text-[20px] font-extrabold tracking-[-0.4px]">
            {brl(value)}
          </span>
          <span className={cx('block truncate text-[12px]', owner ? 'text-label-2' : 'opacity-75')}>
            {owner
              ? `de ${owner.name}`
              : inv.status === 'vencida'
                ? 'atrasada'
                : inv.dueDate
                  ? `vence ${dateShort(inv.dueDate)}`
                  : `fatura de ${monthName(inv.month)}`}
            {owner && inv.dueDate ? `, vence ${dateShort(inv.dueDate)}` : ''}
          </span>
        </span>
      </Link>
    </motion.div>
  )
}

function AddCardTile({ className }: { className?: string }) {
  const navigate = useNavigate()
  return (
    <button
      type="button"
      data-tour="add-card"
      onClick={() => navigate('/faturas?novo=1')}
      aria-label="Adicionar cartão"
      className={cx(
        'border-surface-3 text-label-2 hover:text-label flex h-[116px] shrink-0 flex-col items-center justify-center gap-1.5 rounded-[22px] border-2 border-dashed text-[12px] font-semibold transition-colors',
        className,
      )}
    >
      <Plus size={22} strokeWidth={2.4} aria-hidden />
      Cartão
    </button>
  )
}

function AttentionRow({ x }: { x: Attention }) {
  const { settings, agenda } = useStore()
  if (x.kind === 'pay') {
    const p = x.item
    const name = p.kind === 'invoice' ? `Fatura ${p.card!.name}` : `Você deve a ${p.person!.name}`
    const to =
      p.kind === 'invoice' ? `/faturas/${p.card!.id}?m=${p.month}` : `/pessoas/${p.person!.id}`
    const d = p.date ? new Date(`${p.date}T12:00:00`) : null
    return (
      <Link
        to={to}
        className="bg-surface hover:bg-surface-2 flex items-center gap-3.5 rounded-[22px] px-4 py-3.5 transition-colors"
      >
        <span
          className={cx(
            'flex size-11 flex-col items-center justify-center rounded-[14px] leading-[14px]',
            p.overdue ? 'bg-red-soft text-red' : 'bg-orange-soft text-orange',
          )}
        >
          <span className="text-[10px] font-bold uppercase">
            {d ? d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '') : ''}
          </span>
          <span className="text-[17px] font-extrabold">{d ? d.getDate() : '!'}</span>
        </span>
        <span className="min-w-0 flex-1">
          <b className="block truncate text-[16px] font-semibold">{name}</b>
          <span className="text-label-2 block truncate text-[13px]">
            {p.overdue ? 'atrasada' : p.date ? `vence ${dateShort(p.date)}` : ''}, {brl(p.amount)}
          </span>
        </span>
        <ChevronRight size={18} className="text-label-3" aria-hidden />
      </Link>
    )
  }
  const r = x.item
  const sum = r.summary
  return (
    <div className="bg-surface flex items-center gap-3.5 rounded-[22px] px-4 py-3.5">
      <Link to={`/pessoas/${r.person.id}`} className="flex min-w-0 flex-1 items-center gap-3.5">
        <span
          className="grid size-11 shrink-0 place-items-center rounded-full font-bold text-[#0a0a0a]"
          style={{ background: r.person.color }}
          aria-hidden
        >
          {r.person.name[0]?.toUpperCase()}
        </span>
        <span className="min-w-0">
          <b className="block truncate text-[16px] font-semibold">
            {r.person.name} te deve {brl(r.amount)}
          </b>
          <span className="text-label-2 block truncate text-[13px]">
            {r.overdue > 0
              ? `${brl(r.overdue)} em atraso`
              : r.date
                ? `até ${dateShort(r.date)}`
                : 'neste ciclo'}
          </span>
        </span>
      </Link>
      <button
        type="button"
        onClick={() =>
          window.open(
            whatsappLink(r.person.phone, chargeMessage(sum, agenda.focus, settings)),
            '_blank',
            'noopener',
          )
        }
        className="bg-lime text-on-lime flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-bold"
      >
        <MessageCircle size={14} aria-hidden /> Cobrar
      </button>
    </div>
  )
}

function MoreLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="text-lime text-[14px] font-semibold">
      {children}
    </Link>
  )
}

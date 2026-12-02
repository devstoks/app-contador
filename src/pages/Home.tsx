import { Link, useNavigate } from 'react-router'
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react'
import { useStore } from '@/app/store'
import type { PayItem, ReceiveItem } from '@/domain/agenda'
import { invoiceStatusText } from '@/domain/agenda'
import { monthSummary } from '@/domain/ledger'
import { brl } from '@/lib/money'
import {
  dateLong,
  dateShort,
  dayOf,
  monthName,
  monthOf,
  monthShort,
  relativeDays,
  weekdayShort,
} from '@/lib/dates'
import { Page, PaperLink, PaperTitle, TopBar } from '@/components/Shell'
import { CompositionBar } from '@/components/charts'
import { InstallCard } from '@/components/InstallCard'
import { useIsDesktop } from '@/app/useMedia'
import HomeDesktop from './HomeDesktop'
import { BigAmount, Button, Empty, Row, cx } from '@/components/ui'

/** Início: quanto pagar, até quando, e quem vai te pagar. */
export default function Home() {
  // no computador, o Início é um painel (mesmos dados, outra organização)
  return useIsDesktop() ? <HomeDesktop /> : <HomeMobile />
}

function HomeMobile() {
  const { agenda: a, data, today, ready } = useStore()
  const navigate = useNavigate()
  const hasCards = data.cards.length > 0

  // uma fatia por cartão (atrasada + atual juntas) e uma por pessoa
  const segments = [
    ...a.pay
      .reduce((m, p) => {
        const key = p.kind === 'invoice' ? `c:${p.card!.id}` : `p:${p.person!.id}`
        const cur = m.get(key)
        if (cur) cur.value += p.amount
        else
          m.set(key, {
            key,
            value: p.amount,
            color: p.color,
            label: p.kind === 'invoice' ? p.card!.name : `Devolver para ${p.person!.name}`,
          })
        return m
      }, new Map<string, { key: string; value: number; color: string; label: string }>())
      .values(),
  ]

  const rows: ({ t: 'pay'; item: PayItem } | { t: 'rec'; item: ReceiveItem })[] = [
    ...a.pay.map((item) => ({ t: 'pay' as const, item })),
    ...a.receive.map((item) => ({ t: 'rec' as const, item })),
  ].sort((x, y) => {
    const ox = x.t === 'pay' ? x.item.overdue : x.item.overdue > 0
    const oy = y.t === 'pay' ? y.item.overdue : y.item.overdue > 0
    if (ox !== oy) return ox ? -1 : 1
    const dx = x.item.date ?? '9999'
    const dy = y.item.date ?? '9999'
    return dx < dy ? -1 : dx > dy ? 1 : x.t === 'pay' ? -1 : 1
  })

  // mesma conta da Minha parte: só a sua parte dos gastos do ciclo
  const myCost = monthSummary(data, a.focus).myCost

  const header = (
    <>
      <TopBar />
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="bg-surface inline-flex h-8 items-center gap-2 rounded-full px-3 text-[13px]">
          <span className="font-semibold">Ciclo de {monthName(a.focus)}</span>
          {a.dueRange && (
            <span className="text-label-2">
              {a.dueRange.first === a.dueRange.last
                ? `vence ${dateShort(a.dueRange.first)}`
                : `vence de ${dayOf(a.dueRange.first)} a ${dateShort(a.dueRange.last)}`}
            </span>
          )}
        </span>
      </div>

      <div data-tour="home-hero">
        <p className="text-label-2 mt-4 text-[15px]">
          {a.totalPay > 0
            ? a.until
              ? `Para pagar até ${dateLong(a.until, false)}`
              : 'Para pagar'
            : 'Nada para pagar agora'}
        </p>
        <BigAmount value={a.totalPay} size={44} />

        <CompositionBar segments={segments} className="mt-4" />
      </div>

      <div className="mt-5 grid grid-cols-2 gap-2.5">
        <Link
          to="/pessoas"
          className="bg-lime text-on-lime flex min-h-[92px] flex-col justify-between rounded-[22px] p-4 active:scale-[0.98] transition"
        >
          <ArrowDownLeft size={20} strokeWidth={2.4} aria-hidden />
          <span>
            <span className="num block text-[20px] leading-6 font-bold tracking-[-0.4px]">
              {brl(a.totalReceive)}
            </span>
            <span className="block text-[13px] font-medium opacity-75">vão te pagar</span>
          </span>
        </Link>
        <Link
          to="/faturas"
          className="bg-lavender text-ink flex min-h-[92px] flex-col justify-between rounded-[22px] p-4 active:scale-[0.98] transition"
        >
          <ArrowUpRight size={20} strokeWidth={2.4} aria-hidden />
          <span>
            <span className="num block text-[20px] leading-6 font-bold tracking-[-0.4px]">
              {brl(myCost)}
            </span>
            <span className="block text-[13px] font-medium opacity-75">sai do seu bolso</span>
          </span>
        </Link>
      </div>
    </>
  )

  return (
    <Page header={header}>
      <InstallCard className="mb-4" />
      <PaperTitle action={hasCards && <PaperLink to="/faturas">Ver faturas</PaperLink>}>
        Próximos vencimentos
      </PaperTitle>

      {ready && !hasCards && (
        <Empty
          title="Comece pelo seu cartão"
          action={
            <Button variant="dark" data-tour="add-card" onClick={() => navigate('/faturas?novo=1')}>
              Adicionar cartão
            </Button>
          }
        >
          Com o dia que a fatura fecha e o dia que vence, o app sabe em qual fatura cai cada compra.
        </Empty>
      )}
      {ready && hasCards && rows.length === 0 && (
        <Empty title="Tudo em dia">Nenhuma fatura em aberto e ninguém te devendo.</Empty>
      )}

      <div>
        {rows.map((r, i) =>
          r.t === 'pay' ? (
            <PayRow key={r.item.key} item={r.item} today={today} last={i === rows.length - 1} />
          ) : (
            <ReceiveRow key={r.item.key} item={r.item} today={today} last={i === rows.length - 1} />
          ),
        )}
      </div>
    </Page>
  )
}

function DateBlock({ date, tone }: { date: string | null; tone?: 'red' }) {
  const { agenda } = useStore()
  // de outro mês (atrasada): mostra o mês no lugar do dia da semana
  const top = date
    ? monthOf(date) === agenda.focus
      ? weekdayShort(date)
      : monthShort(date).split('/')[0]
    : ''
  return (
    <span
      className={cx(
        'grid size-11 shrink-0 place-items-center rounded-xl text-center leading-none',
        tone === 'red' ? 'bg-[#FDE7E7] text-red-ink' : 'bg-fill text-ink',
      )}
      aria-hidden
    >
      {date ? (
        <span>
          <span className="block text-[11px] font-semibold uppercase opacity-60">{top}</span>
          <span className="num mt-0.5 block text-[18px] font-bold">{dayOf(date)}</span>
        </span>
      ) : (
        <span className="text-[18px] font-bold">–</span>
      )}
    </span>
  )
}

function PayRow({ item, today, last }: { item: PayItem; today: string; last: boolean }) {
  if (item.kind === 'invoice') {
    const inv = item.invoice!
    const st = invoiceStatusText(inv, today)
    const others = inv.others
    return (
      <Row
        to={`/faturas/${item.card!.id}?m=${item.month}`}
        leading={<DateBlock date={item.date} tone={item.overdue ? 'red' : undefined} />}
        title={`Fatura ${item.card!.name}`}
        subtitle={
          item.overdue ? (
            <span className="text-red-ink font-semibold">{st.text}</span>
          ) : others > 0 ? (
            `${brl(others)} é dos outros`
          ) : (
            st.text
          )
        }
        trailing={brl(item.amount)}
        last={last}
      />
    )
  }
  const p = item.person!
  return (
    <Row
      to={`/pessoas/${p.id}`}
      leading={<DateBlock date={item.date} tone={item.overdue ? 'red' : undefined} />}
      title={`Devolver para ${p.name}`}
      subtitle={
        item.overdue ? (
          <span className="text-red-ink font-semibold">em atraso</span>
        ) : item.ownerCards?.length ? (
          `você usou o ${item.ownerCards.map((c) => c.name).join(' e o ')}`
        ) : (
          'você deve'
        )
      }
      trailing={brl(item.amount)}
      last={last}
    />
  )
}

function ReceiveRow({ item, today, last }: { item: ReceiveItem; today: string; last: boolean }) {
  const when = item.date
    ? `até ${dateShort(item.date)}, ${relativeDays(item.date, today)}`
    : 'sem data'
  return (
    <Row
      to={`/pessoas/${item.person.id}`}
      leading={<DateBlock date={item.date} />}
      title={`${item.person.name} te paga`}
      subtitle={
        item.overdue > 0 ? (
          <span className="text-red-ink font-semibold">{brl(item.overdue)} atrasado</span>
        ) : (
          when
        )
      }
      trailing={<span className="text-green-ink">+ {brl(item.amount)}</span>}
      last={last}
    />
  )
}

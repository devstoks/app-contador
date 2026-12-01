import { Link, useNavigate } from 'react-router'
import { MessageCircle, Plus } from 'lucide-react'
import { useStore } from '@/app/store'
import { invoiceStatusText, upcomingMonth, type PayItem } from '@/domain/agenda'
import { invoiceFor, monthSummary, personSummary } from '@/domain/ledger'
import { chargeMessage, whatsappLink } from '@/domain/message'
import { brl } from '@/lib/money'
import { addMonths, dateShort, monthName, relativeDays } from '@/lib/dates'
import { CardSwatch } from '@/components/CardFace'
import { Sparkline } from '@/components/charts'
import { InstallCard } from '@/components/InstallCard'
import { Avatar, BigAmount, Button, Pill, cx, textOn } from '@/components/ui'

/** Início no computador: painel com o ciclo, os cartões, o que pagar e quem vai te pagar. */
export default function HomeDesktop() {
  const { agenda: a, data, today, settings, index, openEntry } = useStore()
  const navigate = useNavigate()
  const myCards = data.cards.filter((c) => c.ownerId === null && !c.archived)
  const s = monthSummary(data, a.focus)
  const result = s.income - s.myCost

  return (
    <div className="pb-16">
      <InstallCard tone="dark" className="mt-6" />

      {/* título + número grande */}
      <section className="mt-8 grid grid-cols-[1fr_auto] items-end gap-10" data-tour="home-hero">
        <div className="anim-rise" style={{ '--i': 0 } as React.CSSProperties}>
          <p className="text-label-2 flex items-center gap-2 text-[13px]">
            <span className="bg-lime size-2 rounded-full" aria-hidden />
            {`Ciclo de ${monthName(a.focus)}${a.until ? `, contas até ${dateShort(a.until)}` : ''}`}
          </p>
          <h1 className="mt-3 text-[52px] leading-[56px] font-bold tracking-[-1.6px]">
            Suas faturas,
            <br />
            <span className="text-label-2">e quem te deve.</span>
          </h1>
        </div>
        <div className="anim-rise" style={{ '--i': 1 } as React.CSSProperties}>
          <p className="text-label-2 text-[14px]">
            {a.fromPocket >= 0 ? 'Sai do seu bolso neste ciclo' : 'Sobra para você neste ciclo'}
          </p>
          <BigAmount value={Math.abs(a.fromPocket)} size={64} />
          <div className="mt-4 grid grid-cols-3 gap-2.5">
            {[
              { label: 'A pagar', value: a.totalPay, tone: '' },
              { label: 'A receber', value: a.totalReceive, tone: 'text-lime' },
              { label: `Resultado de ${monthName(a.focus)}`, value: result, tone: result >= 0 ? 'text-lime' : 'text-orange' },
            ].map((t) => (
              <div key={t.label} className="bg-surface border-sep min-w-[150px] rounded-2xl border px-4 py-3">
                <p className="text-label-2 truncate text-[12px]">{t.label}</p>
                <p className={cx('num mt-0.5 text-[18px] font-bold', t.tone)}>
                  {t.value < 0 ? '−' : ''}
                  {brl(Math.abs(t.value))}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* cartões */}
      <section className="mt-10 grid grid-cols-3 gap-4">
        {myCards.map((card, i) => {
          const month = upcomingMonth(data, card, today)
          const inv = invoiceFor(data, card, month, today)
          const st = invoiceStatusText(inv, today)
          const fg = textOn(card.color)
          const trend = [-5, -4, -3, -2, -1, 0].map((k) => invoiceFor(data, card, addMonths(month, k), today).total)
          return (
            <Link
              key={card.id}
              to={`/faturas/${card.id}?m=${month}`}
              className="lift anim-rise flex min-h-[196px] flex-col justify-between rounded-[22px] p-5"
              style={{ background: card.color, color: fg, '--i': i + 2 } as React.CSSProperties}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="text-[17px] font-bold">{card.name}</span>
                <span
                  className="rounded-full px-2.5 py-1 text-[12px] font-semibold"
                  style={{ background: fg === '#FFFFFF' ? 'rgb(255 255 255 / 0.18)' : 'rgb(10 10 10 / 0.1)' }}
                >
                  {st.text}
                </span>
              </span>
              <span>
                <span className="block text-[13px] opacity-70">Fatura de {monthName(month)}</span>
                <span className="num block text-[32px] leading-10 font-bold tracking-[-0.8px]">
                  {brl(inv.open || inv.total).replace(/,\d\d$/, '')}
                  <span className="text-[20px] opacity-55">{brl(inv.open || inv.total).match(/,\d\d$/)?.[0]}</span>
                </span>
              </span>
              <span className="flex items-end justify-between gap-3">
                <span className="text-[13px] leading-[18px]">
                  {inv.dueDate && <span className="block font-semibold">vence {dateShort(inv.dueDate)}</span>}
                  {inv.others > 0 && <span className="block opacity-70">{brl(inv.others)} de outras pessoas</span>}
                </span>
                <Sparkline values={trend} color={fg} />
              </span>
            </Link>
          )
        })}
        <button
          type="button"
          data-tour="add-card"
          onClick={() => navigate('/faturas?novo=1')}
          className="lift anim-rise border-sep text-label-2 hover:text-label hover:border-label-3 flex min-h-[196px] flex-col items-center justify-center gap-2 rounded-[22px] border-2 border-dashed p-6 text-center transition-colors"
          style={{ '--i': myCards.length + 2 } as React.CSSProperties}
        >
          <Plus size={26} aria-hidden />
          <span className="text-label text-[16px] font-semibold">Adicionar cartão</span>
          <span className="max-w-[30ch] text-[13px]">Com o dia que fecha e o dia que vence, o app sabe em qual fatura cai cada compra.</span>
        </button>
      </section>

      {/* o que pagar + quem vai pagar */}
      <section className="mt-6 grid grid-cols-[minmax(0,1.6fr)_minmax(320px,1fr)] items-start gap-4">
        <div className="on-paper bg-paper text-ink anim-rise rounded-[22px] p-6" style={{ '--i': 6 } as React.CSSProperties}>
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-ink-2 text-[13px]">Próximos vencimentos</p>
              <h2 className="text-[20px] font-bold">O que você precisa pagar</h2>
            </div>
            <Button variant="paper" size="sm" onClick={() => navigate('/faturas')}>
              Ver faturas
            </Button>
          </div>
          {a.pay.length === 0 ? (
            <p className="text-ink-2 py-10 text-center text-[15px]">Nada para pagar agora.</p>
          ) : (
            <table className="mt-4 w-full text-left text-[14px]">
              <thead>
                <tr className="text-ink-2 border-paper-sep border-b text-[12px]">
                  <th className="py-2.5 font-medium">Conta</th>
                  <th className="py-2.5 font-medium">Vence</th>
                  <th className="py-2.5 font-medium">Situação</th>
                  <th className="py-2.5 text-right font-medium">Valor</th>
                </tr>
              </thead>
              <tbody>
                {a.pay.map((p) => (
                  <PayRow key={p.key} p={p} today={today} onOpen={(to) => navigate(to)} />
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={3} className="text-ink-2 pt-3 text-[13px]">
                    Total
                  </td>
                  <td className="num pt-3 text-right text-[16px] font-bold">{brl(a.totalPay)}</td>
                </tr>
              </tfoot>
            </table>
          )}
        </div>

        <div className="on-paper bg-paper text-ink anim-rise rounded-[22px] p-6" style={{ '--i': 7 } as React.CSSProperties}>
          <p className="text-ink-2 text-[13px]">Vão te pagar</p>
          <h2 className="text-[20px] font-bold">
            {a.receive.length === 0
              ? 'Ninguém te devendo'
              : a.receive.length === 1
                ? '1 pessoa te deve'
                : `${a.receive.length} pessoas te devem`}
          </h2>
          <div className="mt-3">
            {a.receive.map((r) => {
              const sum = personSummary(data, r.person.id, a.focus, index)
              return (
                <div key={r.key} className="border-paper-sep flex items-center gap-3 border-b py-3 last:border-0">
                  <Link to={`/pessoas/${r.person.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                    <Avatar name={r.person.name} color={r.person.color} size={40} />
                    <span className="min-w-0">
                      <span className="block truncate text-[15px] font-semibold">
                        {r.person.name} <span className="text-green-ink num">{brl(r.amount)}</span>
                      </span>
                      <span className={cx('block text-[13px]', r.overdue > 0 ? 'text-red-ink font-semibold' : 'text-ink-2')}>
                        {r.overdue > 0 ? `${brl(r.overdue)} em atraso` : r.date ? `até ${dateShort(r.date)}, ${relativeDays(r.date, today)}` : 'sem data'}
                      </span>
                    </span>
                  </Link>
                  {sum && (
                    <Button
                      variant="paper"
                      size="sm"
                      onClick={() =>
                        window.open(whatsappLink(r.person.phone, chargeMessage(sum, a.focus, settings)), '_blank', 'noopener')
                      }
                    >
                      <MessageCircle size={15} aria-hidden /> Cobrar
                    </Button>
                  )}
                </div>
              )
            })}
            {a.receive.length === 0 && (
              <button type="button" onClick={() => openEntry({ kind: 'expense' })} className="text-link py-6 text-[15px] font-semibold">
                Lançar um gasto de alguém
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  )
}

function PayRow({ p, today, onOpen }: { p: PayItem; today: string; onOpen: (to: string) => void }) {
  const to = p.kind === 'invoice' ? `/faturas/${p.card!.id}?m=${p.month}` : `/pessoas/${p.person!.id}`
  const st = p.invoice ? invoiceStatusText(p.invoice, today) : null
  return (
    <tr onClick={() => onOpen(to)} className="border-paper-sep hover:bg-fill/70 cursor-pointer border-b transition-colors last:border-0">
      <td className="py-3 pr-3">
        <span className="flex items-center gap-3">
          {p.kind === 'invoice' ? (
            <span className="bg-fill grid size-9 place-items-center rounded-lg">
              <CardSwatch color={p.color} />
            </span>
          ) : (
            <Avatar name={p.person!.name} color={p.person!.color} size={36} />
          )}
          <span>
            <span className="block font-semibold">{p.kind === 'invoice' ? p.card!.name : `Devolver para ${p.person!.name}`}</span>
            <span className="text-ink-2 block text-[12px]">
              {p.kind === 'invoice'
                ? `Fatura de ${monthName(p.month)}`
                : p.ownerCards?.length
                  ? `uso do ${p.ownerCards.map((c) => c.name).join(' e ')}`
                  : 'você deve'}
            </span>
          </span>
        </span>
      </td>
      <td className="text-ink-2 py-3 pr-3">{p.date ? `${dateShort(p.date)}, ${relativeDays(p.date, today)}` : 'sem data'}</td>
      <td className="py-3 pr-3">
        {p.overdue ? (
          <Pill paper tone="red">
            atrasada
          </Pill>
        ) : st ? (
          <Pill paper tone={st.tone}>
            {st.text}
          </Pill>
        ) : (
          <Pill paper tone="orange">
            {p.date ? `até ${dateShort(p.date)}` : 'a combinar'}
          </Pill>
        )}
      </td>
      <td className="num py-3 text-right font-semibold">{brl(p.amount)}</td>
    </tr>
  )
}

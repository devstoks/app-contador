import { useEffect, useRef, type CSSProperties } from 'react'
import { useNavigate } from 'react-router'
import { Check, Pencil, Plus } from 'lucide-react'
import { useStore } from '@/app/store'
import { prefersReducedMotion } from '@/app/useMedia'
import { invoiceShortStatus, invoiceStatusText } from '@/domain/agenda'
import { invoiceFor, othersPayOwnerOf, type Invoice } from '@/domain/ledger'
import { installmentText, type Occurrence } from '@/domain/schedule'
import type { Card, Person } from '@/domain/types'
import { brl, sumCents } from '@/lib/money'
import {
  addMonths,
  dateLong,
  dateShort,
  monthName,
  monthOf,
  monthTitle,
  relativeDays,
  type MonthKey,
} from '@/lib/dates'
import { CardSwatch, CardTile } from '@/components/CardFace'
import { CompositionBar } from '@/components/charts'
import { CategoryIcon } from '@/components/icons'
import { Avatar, BackLink, BigAmount, Button, IconButton, Pill, cx } from '@/components/ui'
import { PersonShareRow } from './Invoices'
import { OwnerNote } from '@/components/OwnerNote'

const rise = (i: number) => ({ '--i': i }) as CSSProperties

/* ================================================================== */
/* Lista (computador)                                                  */
/* ================================================================== */

export function InvoicesListDesktop({
  mine,
  others,
  archived,
  current,
  late,
  totalOpen,
  onAdd,
  onEdit,
}: {
  mine: Card[]
  others: Card[]
  archived: Card[]
  current: Invoice[]
  late: Map<string, Invoice[]>
  totalOpen: number
  onAdd: () => void
  onEdit: (c: Card) => void
}) {
  const { data, today, agenda, index } = useStore()
  const navigate = useNavigate()
  const lateTotal = sumCents([...late.values()].flat().map((i) => i.open))
  const othersTotal = sumCents(current.map((i) => i.others))
  const nextDue = current
    .filter((i) => i.dueDate && i.open > 0)
    .sort((a, b) => (a.dueDate! < b.dueDate! ? -1 : 1))[0]

  return (
    <div className="pt-8 pb-16">
      {/* topo */}
      <section className="anim-rise flex flex-wrap items-end justify-between gap-8" style={rise(0)}>
        <div>
          <h1 className="text-[40px] leading-[46px] font-bold tracking-[-1px]">Faturas</h1>
          <p className="text-label-2 mt-1 text-[15px]">
            {mine.length
              ? `${mine.length} ${mine.length === 1 ? 'cartão seu' : 'cartões seus'}${others.length ? `, ${others.length} de outras pessoas` : ''}`
              : 'Cadastre seus cartões para acompanhar cada fatura.'}
          </p>
        </div>
        {mine.length > 0 && (
          <div className="flex flex-wrap items-end gap-6">
            <div>
              <p className="text-label-2 text-[14px]">Em aberto nos seus cartões</p>
              <BigAmount value={totalOpen} size={48} />
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <Tile
                label="Vence primeiro"
                value={nextDue ? brl(nextDue.open) : '–'}
                sub={
                  nextDue ? `${nextDue.card.name}, ${dateShort(nextDue.dueDate!)}` : 'nada a pagar'
                }
              />
              <Tile
                label="Atrasado"
                value={brl(lateTotal)}
                tone={lateTotal > 0 ? 'text-red' : ''}
                sub={lateTotal > 0 ? 'faturas antigas' : 'tudo em dia'}
              />
              <Tile
                label="De outras pessoas"
                value={brl(othersTotal)}
                tone={othersTotal > 0 ? 'text-lime' : ''}
                sub="nas faturas da vez"
              />
            </div>
          </div>
        )}
      </section>

      {/* cartões */}
      <section className="mt-8 grid grid-cols-3 gap-4">
        {current.map((inv, i) => (
          <CardTile
            key={inv.card.id}
            invoice={inv}
            today={today}
            to={`/faturas/${inv.card.id}?m=${inv.month}`}
            trend={[-5, -4, -3, -2, -1, 0].map(
              (k) => invoiceFor(data, inv.card, addMonths(inv.month, k), today).total,
            )}
            index={i + 1}
          />
        ))}
        <button
          type="button"
          data-tour="add-card"
          onClick={onAdd}
          className="lift anim-rise border-sep text-label-2 hover:text-label hover:border-label-3 flex min-h-[196px] flex-col items-center justify-center gap-2 rounded-[22px] border-2 border-dashed p-6 text-center transition-colors"
          style={rise(current.length + 1)}
        >
          <Plus size={26} aria-hidden />
          <span className="text-label text-[16px] font-semibold">Adicionar cartão</span>
          <span className="max-w-[30ch] text-[13px]">
            Seu ou de outra pessoa que você usa. Basta o dia que fecha e o dia que vence.
          </span>
        </button>
      </section>

      {/* tabela dos seus cartões */}
      {mine.length > 0 && (
        <Panel
          className="mt-6"
          i={current.length + 2}
          eyebrow="Seus cartões"
          title="Situação de cada fatura"
        >
          <table className="mt-4 w-full text-left text-[14px]">
            <thead>
              <tr className="text-ink-2 border-paper-sep border-b text-[12px]">
                <th className="py-2.5 font-medium">Cartão</th>
                <th className="hidden py-2.5 font-medium xl:table-cell">Fatura da vez</th>
                <th className="hidden py-2.5 font-medium xl:table-cell">Fecha</th>
                <th className="py-2.5 font-medium whitespace-nowrap">Vence</th>
                <th className="py-2.5 font-medium">Situação</th>
                <th className="py-2.5 text-right font-medium">Em aberto</th>
              </tr>
            </thead>
            <tbody>
              {current.map((inv) => {
                const old = late.get(inv.card.id) ?? []
                const st = invoiceStatusText(inv, today)
                const oldOpen = sumCents(old.map((o) => o.open))
                return (
                  <tr
                    key={inv.card.id}
                    onClick={() =>
                      navigate(`/faturas/${inv.card.id}?m=${old[0]?.month ?? inv.month}`)
                    }
                    className="border-paper-sep hover:bg-fill/70 cursor-pointer border-b transition-colors last:border-0"
                  >
                    <td className="py-3 pr-3">
                      <span className="flex items-center gap-3">
                        <span className="bg-fill grid size-9 place-items-center rounded-lg">
                          <CardSwatch color={inv.card.color} />
                        </span>
                        <span>
                          <span className="block font-semibold">{inv.card.name}</span>
                          {inv.card.limit ? (
                            <span className="text-ink-2 block text-[12px] whitespace-nowrap">
                              limite {brl(inv.card.limit)}
                            </span>
                          ) : null}
                        </span>
                      </span>
                    </td>
                    <td className="hidden py-3 pr-3 capitalize xl:table-cell">
                      {monthName(inv.month)}
                    </td>
                    <td className="text-ink-2 hidden py-3 pr-3 whitespace-nowrap xl:table-cell">
                      {inv.closingDate ? dateShort(inv.closingDate) : '–'}
                    </td>
                    <td className="text-ink-2 py-3 pr-3 whitespace-nowrap">
                      {inv.dueDate ? dateShort(inv.dueDate) : '–'}
                    </td>
                    <td className="py-3 pr-3">
                      <span className="flex flex-wrap gap-1.5">
                        {old.length > 0 && (
                          <Pill paper tone="red">
                            {brl(oldOpen)} de {monthName(old[0]!.month)} atrasado
                          </Pill>
                        )}
                        <Pill paper tone={st.tone}>
                          {st.text}
                        </Pill>
                      </span>
                    </td>
                    <td className="num py-3 text-right font-semibold whitespace-nowrap">
                      {brl(inv.open + oldOpen)}
                    </td>
                  </tr>
                )
              })}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={3} className="text-ink-2 pt-3 text-[13px] xl:hidden">
                  Total
                </td>
                <td colSpan={5} className="text-ink-2 hidden pt-3 text-[13px] xl:table-cell">
                  Total
                </td>
                <td className="num pt-3 text-right text-[16px] font-bold">{brl(totalOpen)}</td>
              </tr>
            </tfoot>
          </table>
        </Panel>
      )}

      {(others.length > 0 || archived.length > 0) && (
        <div
          className={cx(
            'mt-4 grid items-start gap-4',
            others.length > 0 &&
              archived.length > 0 &&
              'xl:grid-cols-[minmax(0,1.6fr)_minmax(320px,1fr)]',
          )}
        >
          {others.length > 0 && (
            <Panel
              i={current.length + 3}
              eyebrow="Cartões de outras pessoas"
              title={`O que você usou em ${monthName(agenda.focus)}`}
            >
              <table className="mt-4 w-full text-left text-[14px]">
                <thead>
                  <tr className="text-ink-2 border-paper-sep border-b text-[12px]">
                    <th className="py-2.5 font-medium">Cartão</th>
                    <th className="py-2.5 font-medium">De quem</th>
                    <th className="py-2.5 font-medium">Vence</th>
                    <th className="py-2.5 text-right font-medium">Você usou</th>
                  </tr>
                </thead>
                <tbody>
                  {others.map((c) => {
                    const inv = invoiceFor(data, c, agenda.focus, today)
                    const owner = index.personById.get(c.ownerId!)
                    return (
                      <tr
                        key={c.id}
                        onClick={() => navigate(`/faturas/${c.id}?m=${agenda.focus}`)}
                        className="border-paper-sep hover:bg-fill/70 cursor-pointer border-b transition-colors last:border-0"
                      >
                        <td className="py-3 pr-3">
                          <span className="flex items-center gap-3">
                            <span className="bg-fill grid size-9 place-items-center rounded-lg">
                              <CardSwatch color={c.color} outline />
                            </span>
                            <span className="font-semibold">{c.name}</span>
                          </span>
                        </td>
                        <td className="py-3 pr-3">
                          {owner ? (
                            <span className="flex items-center gap-2">
                              <Avatar name={owner.name} color={owner.color} size={24} />{' '}
                              {owner.name}
                            </span>
                          ) : (
                            'outra pessoa'
                          )}
                        </td>
                        <td className="text-ink-2 py-3 pr-3">
                          {inv.dueDate ? dateShort(inv.dueDate) : '–'}
                        </td>
                        <td
                          className={cx(
                            'num py-3 text-right font-semibold',
                            inv.total === 0 && 'text-ink-2',
                          )}
                        >
                          {brl(inv.total)}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </Panel>
          )}
          {archived.length > 0 && (
            <Panel i={current.length + 4} eyebrow="Arquivados" title="Fora das listas">
              <p className="text-ink-2 mt-1 text-[13px]">
                O histórico continua. Clique para editar ou tirar do arquivo.
              </p>
              <div className="mt-3">
                {archived.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onEdit(c)}
                    className="border-paper-sep hover:bg-fill/70 flex w-full items-center gap-3 rounded-lg border-b px-1 py-3 text-left transition-colors last:border-0"
                  >
                    <CardSwatch color={c.color} outline={c.ownerId !== null} />
                    <span className="text-ink-2 flex-1 font-semibold">{c.name}</span>
                    <Pencil size={15} className="text-ink-2" aria-hidden />
                  </button>
                ))}
              </div>
            </Panel>
          )}
        </div>
      )}
    </div>
  )
}

/* ================================================================== */
/* Fatura de um cartão (computador)                                    */
/* ================================================================== */

export function InvoiceDetailDesktop({
  card,
  owner,
  inv,
  month,
  months,
  upcoming,
  items,
  setMonth,
  onEdit,
  onPay,
  onUnpay,
  onCharge,
}: {
  card: Card
  owner?: Person
  inv: Invoice
  month: MonthKey
  months: MonthKey[]
  upcoming: MonthKey
  items: Occurrence[]
  setMonth: (m: MonthKey) => void
  onEdit: () => void
  onPay: () => void
  onUnpay: () => void
  onCharge: () => void
}) {
  const { data, index, today, openEntry, settings } = useStore()
  const navigate = useNavigate()
  const st = invoiceStatusText(inv, today)
  const youCount = inv.items.filter((o) => o.mine > 0).length

  return (
    <div className="pt-6 pb-16">
      {/* topo: cartão e ações */}
      <section className="anim-rise flex flex-wrap items-end justify-between gap-6" style={rise(0)}>
        <div>
          <BackLink to="/faturas" label="Faturas" />
          <div className="mt-1 flex items-center gap-3">
            <span
              className="h-[30px] w-[46px] shrink-0 rounded-[8px]"
              style={
                owner ? { boxShadow: `inset 0 0 0 2px ${card.color}` } : { background: card.color }
              }
              aria-hidden
            />
            <h1 className="text-[40px] leading-[46px] font-bold tracking-[-1px]">{card.name}</h1>
          </div>
          <p className="text-label-2 mt-1.5 text-[15px]">
            {owner ? `Cartão de ${owner.name}. ` : ''}
            {card.closingDay && card.dueDay
              ? `Fecha dia ${card.closingDay}, vence dia ${card.dueDay}.`
              : ''}
            {card.limit ? ` Limite de ${brl(card.limit)}.` : ''}
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <IconButton label="Editar cartão" onClick={onEdit}>
            <Pencil size={17} />
          </IconButton>
          {owner ? (
            <Button variant="primary" onClick={() => navigate(`/pessoas/${owner.id}`)}>
              Ver acerto com {owner.name}
            </Button>
          ) : (
            <>
              <Button variant="secondary" disabled={inv.byPerson.length === 0} onClick={onCharge}>
                Cobrar
              </Button>
              {inv.status === 'paga' ? (
                <Button variant="secondary" onClick={onUnpay}>
                  Desfazer pagamento
                </Button>
              ) : (
                <Button variant="primary" disabled={inv.open <= 0} onClick={onPay}>
                  Paguei a fatura
                </Button>
              )}
            </>
          )}
        </div>
      </section>

      {/* faturas mês a mês */}
      <MonthBars
        card={card}
        owner={owner}
        months={months}
        month={month}
        upcoming={upcoming}
        onPick={setMonth}
        values={months.map((m) => invoiceFor(data, card, m, today))}
      />

      <section className="mt-4 grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        {/* compras */}
        <Panel
          i={3}
          className="xl:order-1"
          eyebrow={`Fatura de ${monthName(month)}`}
          title={
            items.length
              ? `${items.length} ${items.length === 1 ? 'compra' : 'compras'}`
              : 'Nenhuma compra'
          }
        >
          {items.length === 0 ? (
            <p className="text-ink-2 mx-auto max-w-[44ch] py-10 text-center text-[15px]">
              {owner
                ? `Você não usou o ${card.name} de ${owner.name} na fatura de ${monthName(month)}. Lance um gasto escolhendo este cartão e ele aparece aqui.`
                : `Nada nesta fatura ainda. Lance um gasto no crédito escolhendo o ${card.name} e ele aparece aqui.`}
            </p>
          ) : (
            <table className="mt-4 w-full table-fixed text-left text-[14px]">
              <colgroup>
                <col />
                <col className="w-[32%]" />
                <col className="w-[120px]" />
              </colgroup>
              <thead>
                <tr className="text-ink-2 border-paper-sep border-b text-[12px]">
                  <th className="py-2.5 font-medium">Compra</th>
                  <th className="py-2.5 font-medium">De quem</th>
                  <th className="py-2.5 text-right font-medium">Valor</th>
                </tr>
              </thead>
              <tbody>
                {items.map((o) => {
                  const people = o.shares
                    .map((s) => index.personById.get(s.personId))
                    .filter((p): p is Person => !!p)
                  return (
                    <tr
                      key={`${o.expense.id}-${o.index}`}
                      onClick={() => openEntry({ kind: 'expense', id: o.expense.id })}
                      className="border-paper-sep hover:bg-fill/70 cursor-pointer border-b transition-colors last:border-0"
                    >
                      <td className="py-3 pr-4">
                        <span className="flex min-w-0 items-center gap-3">
                          <span className="bg-fill grid size-9 shrink-0 place-items-center rounded-lg">
                            <CategoryIcon category={o.expense.category} size={18} />
                          </span>
                          <span className="min-w-0">
                            <span
                              className="line-clamp-2 font-semibold break-words"
                              title={o.expense.description}
                            >
                              {o.expense.description}
                            </span>
                            <span className="text-ink-2 block truncate text-[13px]">
                              {dateShort(o.expense.date)}, {installmentText(o) || 'à vista'}
                            </span>
                          </span>
                        </span>
                      </td>
                      <td className="py-3 pr-4">
                        {people.length === 0 ? (
                          <span className="text-ink-2">só você</span>
                        ) : owner && othersPayOwnerOf(o.expense) ? (
                          <span className="flex min-w-0 flex-col">
                            <span className="truncate">{people.map((p) => p.name).join(', ')}</span>
                            <span className="text-ink-2 truncate text-[12px]">
                              paga direto para {owner.name}
                            </span>
                          </span>
                        ) : (
                          <span className="flex min-w-0 items-center gap-2">
                            <span className="flex shrink-0 -space-x-1.5">
                              {people.slice(0, 3).map((p) => (
                                <span key={p.id} className="rounded-full ring-2 ring-white">
                                  <Avatar name={p.name} color={p.color} size={22} />
                                </span>
                              ))}
                            </span>
                            <span className="truncate" title={people.map((p) => p.name).join(', ')}>
                              {people.map((p) => p.name).join(', ')}
                            </span>
                          </span>
                        )}
                      </td>
                      <td className="num py-3 text-right font-semibold whitespace-nowrap">
                        {brl(o.amount)}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={2} className="text-ink-2 pt-3 text-[13px]">
                    Total
                  </td>
                  <td className="num pt-3 text-right text-[16px] font-bold whitespace-nowrap">
                    {brl(inv.total)}
                  </td>
                </tr>
              </tfoot>
            </table>
          )}
        </Panel>

        <div className="order-first grid grid-cols-2 items-start gap-4 xl:order-2 xl:flex xl:flex-col">
          {/* resumo */}
          <div
            className={cx(
              'bg-surface border-sep anim-rise w-full rounded-[22px] border p-6',
              (owner || inv.total === 0) && 'col-span-2',
            )}
            style={rise(4)}
          >
            <p className="text-label-2 text-[14px]">
              {owner
                ? `Você usou na fatura de ${monthName(month)}`
                : `Total da fatura de ${monthName(month)}`}
            </p>
            <BigAmount value={inv.total} size={44} />
            {owner ? (
              <>
                {inv.dueDate && (
                  <p className="mt-1 text-[15px] font-semibold">
                    Vence {dateLong(inv.dueDate)} para {owner.name}
                  </p>
                )}
                <OwnerNote items={inv.items} total={inv.total} owner={owner} />
              </>
            ) : (
              <>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  {inv.dueDate && (
                    <span className="text-[15px] font-semibold">Vence {dateLong(inv.dueDate)}</span>
                  )}
                  <Pill tone={st.tone}>{st.text}</Pill>
                </div>
                {inv.dueDate && inv.status !== 'paga' && inv.dueDate >= today && (
                  <p className="text-label-2 mt-1 text-[13px]">
                    {relativeDays(inv.dueDate, today)}
                  </p>
                )}
                {inv.open > 0 && inv.open < inv.total && (
                  <p className="text-label-2 mt-3 text-[14px]">
                    {brl(inv.total - inv.open)} já {inv.paid > 0 ? 'pago' : 'acertado antes'}. Falta
                    pagar <b className="text-label font-semibold">{brl(inv.open)}</b>.
                  </p>
                )}
                {inv.total > 0 && (
                  <CompositionBar
                    className="mt-5"
                    showValues
                    segments={[
                      {
                        key: 'mine',
                        value: inv.mine,
                        color: 'var(--lavender)',
                        label: 'Sua parte',
                      },
                      {
                        key: 'others',
                        value: inv.others,
                        color: 'var(--lime)',
                        label: 'Outras pessoas',
                      },
                    ]}
                  />
                )}
              </>
            )}
          </div>

          {/* quem usou */}
          {!owner && inv.total > 0 && (
            <Panel
              i={5}
              className="w-full"
              eyebrow="Quem usou este cartão"
              title={inv.byPerson.length ? `Você e mais ${inv.byPerson.length}` : 'Só você'}
            >
              <div className="mt-2">
                <div className="border-paper-sep flex items-center gap-3 border-b py-3 last:border-0">
                  <Avatar name="Você" color="#B8F36A" size={40} photo={settings.photo} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold">Você</span>
                    <span className="text-ink-2 block text-[13px]">
                      {youCount} {youCount === 1 ? 'compra' : 'compras'}
                    </span>
                  </span>
                  <span className="num text-[15px] font-semibold">{brl(inv.mine)}</span>
                </div>
                {inv.byPerson.map((b, i) => (
                  <PersonShareRow
                    key={b.personId}
                    personId={b.personId}
                    amount={b.amount}
                    last={i === inv.byPerson.length - 1}
                  />
                ))}
              </div>
            </Panel>
          )}
        </div>
      </section>
    </div>
  )
}

/** Barras com o total de cada fatura; clicar escolhe o mês. */
function MonthBars({
  card,
  owner,
  months,
  month,
  upcoming,
  values,
  onPick,
}: {
  card: Card
  owner?: Person
  months: MonthKey[]
  month: MonthKey
  upcoming: MonthKey
  values: Invoice[]
  onPick: (m: MonthKey) => void
}) {
  const { today } = useStore()
  const max = Math.max(1, ...values.map((v) => v.total))
  const now = monthOf(today)
  const stripRef = useRef<HTMLDivElement>(null)

  // deixa o mês escolhido visível na faixa (sem rolar a página)
  useEffect(() => {
    const el = stripRef.current
    const on = el?.querySelector<HTMLElement>('[aria-selected="true"]')
    if (!el || !on) return
    const left = on.offsetLeft - el.clientWidth / 2 + on.clientWidth / 2
    el.scrollTo({ left, behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
  }, [month, months.length])

  return (
    <section
      className="bg-surface border-sep anim-rise mt-6 rounded-[22px] border px-5 pt-4 pb-3"
      style={rise(1)}
    >
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-[15px] font-semibold">Faturas mês a mês</h2>
        <p className="text-label-2 truncate text-[13px]">Clique num mês para ver as compras</p>
      </div>
      <div
        ref={stripRef}
        role="tablist"
        aria-label="Fatura"
        className="scroll-x mt-3 flex gap-1 pb-1 [mask-image:linear-gradient(to_right,transparent,black_16px,black_calc(100%-48px),transparent)]"
      >
        {months.map((m, i) => {
          const inv = values[i]!
          const on = m === month
          const s = invoiceShortStatus(inv, upcoming)
          const h = inv.total > 0 ? 6 + Math.round((inv.total / max) * 66) : 3
          const otherYear = m.slice(0, 4) !== now.slice(0, 4)
          return (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={on}
              title={`${monthTitle(m)}: ${brl(inv.total)}`}
              onClick={() => onPick(m)}
              className={cx(
                'group flex w-[84px] shrink-0 flex-col items-center rounded-xl px-1 pt-1.5 pb-1.5 transition-colors',
                on ? 'bg-surface-2' : 'hover:bg-surface-2/60',
              )}
            >
              <span
                className={cx(
                  'num h-4 text-[11px] whitespace-nowrap',
                  on ? 'text-label font-bold' : 'text-label-2 font-semibold',
                )}
              >
                {inv.total > 0 ? brl(inv.total).replace(/,\d\d$/, '') : ''}
              </span>
              <span className="mt-1 flex h-[72px] w-full items-end justify-center">
                <span
                  className={cx(
                    'w-[30px] rounded-t-[6px] rounded-b-[2px] transition-[height,background-color] duration-300',
                    !on && 'bg-surface-3 group-hover:bg-label-3',
                  )}
                  style={{ height: h, ...(on ? { background: card.color } : {}) }}
                  aria-hidden
                />
              </span>
              <span
                className={cx(
                  'mt-2 text-[13px] whitespace-nowrap',
                  on ? 'font-bold' : 'text-label-2 font-semibold',
                )}
              >
                {monthTitle(m).slice(0, 3)}
                {otherYear ? ` ${m.slice(2, 4)}` : ''}
              </span>
              <span
                className={cx(
                  'flex h-4 items-center gap-0.5 text-[11px] whitespace-nowrap',
                  s.red ? 'text-red' : s.check ? 'text-lime' : 'text-label-3',
                )}
              >
                {owner ? (
                  ''
                ) : (
                  <>
                    {s.check && <Check size={11} strokeWidth={3} aria-hidden />}
                    {s.text}
                  </>
                )}
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}

function Tile({
  label,
  value,
  sub,
  tone = '',
}: {
  label: string
  value: string
  sub: string
  tone?: string
}) {
  return (
    <div className="bg-surface border-sep min-w-[150px] rounded-2xl border px-4 py-3">
      <p className="text-label-2 truncate text-[12px]">{label}</p>
      <p className={cx('num mt-0.5 text-[18px] font-bold', tone)}>{value}</p>
      <p className="text-label-3 truncate text-[12px]">{sub}</p>
    </div>
  )
}

function Panel({
  eyebrow,
  title,
  children,
  className,
  i = 0,
}: {
  eyebrow: string
  title: string
  children: React.ReactNode
  className?: string
  i?: number
}) {
  return (
    <div
      className={cx('on-paper bg-paper text-ink anim-rise rounded-[22px] p-6', className)}
      style={rise(i)}
    >
      <p className="text-ink-2 text-[13px]">{eyebrow}</p>
      <h2 className="text-[20px] font-bold">{title}</h2>
      {children}
    </div>
  )
}

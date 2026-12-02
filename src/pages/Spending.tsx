import { useState } from 'react'
import { useSearchParams } from 'react-router'
import {
  ArrowDown,
  ArrowDownLeft,
  ArrowUp,
  ArrowUpRight,
  Check,
  Lightbulb,
  Plus,
} from 'lucide-react'
import { useStore } from '@/app/store'
import { history, monthSummary } from '@/domain/ledger'
import { installmentText } from '@/domain/schedule'
import { METHOD_LABEL } from '@/domain/types'
import { brl } from '@/lib/money'
import {
  addMonths,
  dateShort,
  isValidMonth,
  monthDiff,
  monthName,
  monthOf,
  monthTitle,
  type MonthKey,
} from '@/lib/dates'
import { Page, PaperTitle } from '@/components/Shell'
import { CycleBars } from '@/components/charts'
import { CategoryIcon } from '@/components/icons'
import { BackLink, BigAmount, Empty, Meter, Row, RowIcon, cx } from '@/components/ui'

type Filter = 'gastos' | 'entradas' | 'acertos'

/** Gastos: sua parte por ciclo, categorias e todos os lançamentos. */
export default function Spending() {
  const { data, agenda, index, openEntry } = useStore()
  const [params, setParams] = useSearchParams()
  const [filter, setFilter] = useState<Filter>('gastos')
  const [allCats, setAllCats] = useState(false)
  const qm = params.get('m')
  const month: MonthKey = isValidMonth(qm) ? qm : agenda.focus
  const setMonth = (m: MonthKey) => setParams(m === agenda.focus ? {} : { m }, { replace: true })

  const end = monthDiff(agenda.focus, month) > 0 ? month : agenda.focus
  const hist = history(data, end, 6)
  const s = monthSummary(data, month)
  const prevMonth = addMonths(month, -1)
  const prev = monthSummary(data, prevMonth).myCost
  const delta = s.myCost - prev
  const balance = s.income - s.myCost
  const pills = [0, 1, 2, 3].map((k) => addMonths(agenda.focus, -k))
  if (!pills.includes(month)) pills.push(month)

  const top = s.byCategory[0]
  const cats = allCats ? s.byCategory : s.byCategory.slice(0, 5)
  const maxCat = s.byCategory[0]?.amount ?? 0
  const occ = [...s.occurrences].sort((a, b) => (a.expense.date < b.expense.date ? 1 : -1))
  const incomes = [...s.incomes].sort((a, b) => (a.income.date < b.income.date ? 1 : -1))
  const transfers = data.transfers
    .filter((t) => monthOf(t.date) === month)
    .sort((a, b) => (a.date < b.date ? 1 : -1))

  const header = (
    <>
      <div className="lg:hidden">
        <BackLink to="/eu" label="Minha parte" />
      </div>
      <h1 className="mt-1 text-[34px] leading-[41px] font-bold tracking-[-0.6px] lg:mt-0">
        Gastos
      </h1>
      <div className="scroll-x -mx-5 mt-3 flex gap-2 px-5">
        {pills.map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={m === month}
            onClick={() => setMonth(m)}
            className={cx(
              'h-9 shrink-0 rounded-full px-4 text-[15px] font-semibold transition',
              m === month
                ? 'bg-lime text-on-lime'
                : 'bg-surface text-[#D1D1D6] active:bg-surface-2',
            )}
          >
            {monthTitle(m)}
          </button>
        ))}
      </div>

      <p className="text-label-2 mt-4 text-[15px]">Sua parte no ciclo de {monthName(month)}</p>
      <BigAmount value={s.myCost} size={40} />
      {prev > 0 || s.myCost > 0 ? (
        <p className="text-label-2 mt-0.5 flex items-center gap-1 text-[13px]">
          {delta < 0 ? (
            <ArrowDown size={14} strokeWidth={2.6} className="text-lime" aria-hidden />
          ) : delta > 0 ? (
            <ArrowUp size={14} strokeWidth={2.6} className="text-orange" aria-hidden />
          ) : null}
          {delta === 0
            ? `igual a ${monthName(prevMonth)}`
            : `${brl(Math.abs(delta))} ${delta < 0 ? 'a menos' : 'a mais'} que em ${monthName(prevMonth)}`}
        </p>
      ) : null}

      <div className="mt-3">
        <CycleBars
          data={hist.map((h) => ({ month: h.month, value: h.cost }))}
          selected={month}
          onSelect={setMonth}
        />
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => setFilter('entradas')}
          className="bg-surface flex h-[68px] items-center gap-2.5 rounded-[18px] px-3 text-left active:bg-surface-2"
        >
          <span className="bg-lime text-on-lime grid size-8 shrink-0 place-items-center rounded-full">
            <ArrowDownLeft size={18} strokeWidth={2.4} aria-hidden />
          </span>
          <span className="min-w-0">
            <span className="text-label-2 block text-[12px]">Entradas</span>
            <span className="num block text-[16px] font-bold whitespace-nowrap">
              {brl(s.income)}
            </span>
          </span>
        </button>
        <div className="bg-surface flex h-[68px] items-center gap-2.5 rounded-[18px] px-3">
          <span className="bg-lavender text-ink grid size-8 shrink-0 place-items-center rounded-full">
            <ArrowUpRight size={18} strokeWidth={2.4} aria-hidden />
          </span>
          <span className="min-w-0">
            <span className="text-label-2 block text-[12px]">
              {balance >= 0 ? 'Sobrou' : 'Faltou'}
            </span>
            <span className="num block text-[16px] font-bold whitespace-nowrap">
              {brl(Math.abs(balance))}
            </span>
          </span>
        </div>
      </div>
    </>
  )

  return (
    <Page header={header}>
      {top && s.myCost > 0 && (
        <div className="bg-lavender-fill mb-4 flex min-h-12 items-center gap-2.5 rounded-2xl px-3.5 py-2.5 text-[15px]">
          <Lightbulb size={18} className="text-lavender-ink shrink-0" aria-hidden />
          <span>
            {top.category} foi{' '}
            <b className="font-semibold">{Math.round((top.amount / s.myCost) * 100)}%</b> dos seus
            gastos
          </span>
        </div>
      )}

      <PaperTitle>Por categoria</PaperTitle>
      {s.byCategory.length === 0 && (
        <p className="text-ink-2 py-3 text-[15px]">Nenhum gasto seu neste ciclo.</p>
      )}
      {cats.map((c, i) => (
        <Row
          key={c.category}
          leading={
            <RowIcon>
              <CategoryIcon category={c.category} size={18} />
            </RowIcon>
          }
          title={
            <span className="block">
              <span className="block truncate">{c.category}</span>
              <span className="mt-1.5 block pr-2">
                <Meter value={c.amount} max={maxCat} />
              </span>
            </span>
          }
          trailing={brl(c.amount)}
          last={i === cats.length - 1}
        />
      ))}
      {s.byCategory.length > 5 && (
        <button
          type="button"
          onClick={() => setAllCats((v) => !v)}
          className="text-link py-3 text-[15px] font-semibold"
        >
          {allCats ? 'Mostrar menos' : `Ver as ${s.byCategory.length} categorias`}
        </button>
      )}

      <div className="mt-6 flex items-center justify-between gap-2">
        <h2 className="text-[17px] font-semibold">Lançamentos</h2>
        <button
          type="button"
          onClick={() => openEntry({ kind: 'income' })}
          className="text-link flex items-center gap-1 text-[15px] font-semibold"
        >
          <Plus size={16} aria-hidden /> Entrada
        </button>
      </div>
      <div
        role="radiogroup"
        aria-label="Tipo"
        className="bg-fill mt-2 mb-1 grid grid-cols-3 gap-0.5 rounded-[10px] p-[3px]"
      >
        {(
          [
            ['gastos', `Gastos ${occ.length || ''}`],
            ['entradas', `Entradas ${incomes.length || ''}`],
            ['acertos', `Acertos ${transfers.length || ''}`],
          ] as const
        ).map(([v, label]) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={filter === v}
            onClick={() => setFilter(v)}
            className={cx(
              'h-8 rounded-[8px] text-[14px] font-semibold transition',
              filter === v ? 'text-ink bg-white shadow-sm' : 'text-ink-2',
            )}
          >
            {label.trim()}
          </button>
        ))}
      </div>

      {filter === 'gastos' &&
        (occ.length ? (
          occ.map((o, i) => {
            const e = o.expense
            const card = e.cardId ? index.cardById.get(e.cardId) : undefined
            const where = e.method === 'credit' && card ? card.name : METHOD_LABEL[e.method]
            const inst = installmentText(o)
            const others = o.amount - o.mine
            return (
              <Row
                key={`${e.id}-${o.index}`}
                onClick={() => openEntry({ kind: 'expense', id: e.id })}
                leading={
                  <RowIcon>
                    <CategoryIcon category={e.category} size={20} />
                  </RowIcon>
                }
                title={e.description}
                subtitle={[where, dateShort(e.date), inst].filter(Boolean).join(', ')}
                trailing={brl(o.amount)}
                trailingSub={
                  others > 0 ? (
                    <span className="text-ink-2">
                      {o.mine > 0
                        ? `sua parte ${brl(o.mine)}`
                        : `de ${o.shares
                            .map((x) => index.personById.get(x.personId)?.name)
                            .filter(Boolean)
                            .join(', ')}`}
                    </span>
                  ) : undefined
                }
                last={i === occ.length - 1}
              />
            )
          })
        ) : (
          <Empty title="Nenhum gasto neste ciclo" />
        ))}

      {filter === 'entradas' &&
        (incomes.length ? (
          incomes.map((x, i) => (
            <Row
              key={`${x.income.id}-${x.month}`}
              onClick={() => openEntry({ kind: 'income', id: x.income.id })}
              leading={
                <RowIcon bg="var(--green-fill)" color="var(--green-ink)">
                  <CategoryIcon category={x.income.category} size={20} />
                </RowIcon>
              }
              title={x.income.description}
              subtitle={[
                x.income.category,
                x.income.recurring ? 'todo mês' : dateShort(x.income.date),
              ].join(', ')}
              trailing={<span className="text-green-ink">+ {brl(x.amount)}</span>}
              last={i === incomes.length - 1}
            />
          ))
        ) : (
          <Empty title="Nenhuma entrada neste ciclo">
            Freelas, salário, vendas: toque em “Entrada”.
          </Empty>
        ))}

      {filter === 'acertos' &&
        (transfers.length ? (
          transfers.map((t, i) => {
            const p = index.personById.get(t.personId)
            const received = t.direction === 'in'
            return (
              <Row
                key={t.id}
                onClick={() => openEntry({ kind: 'transfer', id: t.id })}
                leading={
                  <RowIcon
                    bg={received ? 'var(--green-fill)' : 'var(--lavender-fill)'}
                    color={received ? 'var(--green-ink)' : 'var(--lavender-ink)'}
                  >
                    {received ? <Check size={20} strokeWidth={2.4} /> : <ArrowUpRight size={20} />}
                  </RowIcon>
                }
                title={
                  received ? `${p?.name ?? 'Alguém'} te pagou` : `Você pagou ${p?.name ?? 'alguém'}`
                }
                subtitle={[dateShort(t.date), t.note].filter(Boolean).join(', ')}
                trailing={<span className={received ? 'text-green-ink' : ''}>{brl(t.amount)}</span>}
                last={i === transfers.length - 1}
              />
            )
          })
        ) : (
          <Empty title="Nenhum acerto neste mês" />
        ))}
    </Page>
  )
}

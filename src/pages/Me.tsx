import type { ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { motion } from 'motion/react'
import {
  ArrowDownLeft,
  ArrowUpRight,
  Briefcase,
  Check,
  ChevronRight,
  CreditCard,
} from 'lucide-react'
import { useStore } from '@/app/store'
import { personView } from '@/domain/agenda'
import { monthSummary } from '@/domain/ledger'
import { boxViews } from '@/domain/savings'
import { cardCredits, creditTotals } from '@/domain/credit'
import { creditToProfit } from '@/db/repo'
import { salaryIncome } from '@/onboarding/Onboarding'
import { brl, sumCents, type Cents } from '@/lib/money'
import { addMonths, isValidMonth, monthName, monthOf, monthTitle, type MonthKey } from '@/lib/dates'
import { Rise, SectionTitle, TopBar } from '@/components/Shell'
import { BigAmount, cx } from '@/components/ui'

/** Minha parte: a conta do mês, o salário e quatro blocos que abrem a lista completa. */
export default function Me() {
  const { data, agenda, index, today, toast } = useStore()
  const [params, setParams] = useSearchParams()
  const focus = agenda.focus
  const qm = params.get('m')
  const month: MonthKey = isValidMonth(qm) ? qm : focus
  const setMonth = (m: MonthKey) => setParams(m === focus ? {} : { m }, { replace: true })
  const q = month === focus ? '' : `?m=${month}`

  const s = monthSummary(data, month)
  const mineCredit = sumCents(
    s.occurrences.filter((o) => o.expense.method === 'credit').map((o) => o.mine),
  )
  const creditCards = new Set(
    s.occurrences
      .filter((o) => o.expense.method === 'credit' && o.mine > 0)
      .map((o) => o.expense.cardId),
  )
  const off = s.occurrences.filter((o) => o.expense.method !== 'credit' && o.mine > 0)
  const mineOff = sumCents(off.map((o) => o.mine))
  const back = data.transfers.filter((t) => t.direction === 'in' && monthOf(t.date) === month)
  const backTotal = sumCents(back.map((t) => t.amount))
  const profit = sumCents(
    s.incomes.filter((x) => x.income.category === 'Excedente').map((x) => x.amount),
  )
  const left = s.income - s.myCost
  const past = monthOf(today) > month && month !== focus
  const salary = salaryIncome(data.incomes)
  const overpaid = data.people
    .map((p) => ({ person: p, amount: personView(data, p.id, focus, index)?.overpaid ?? 0 }))
    .filter((x) => x.amount > 0)
  const boxes = boxViews(data)
  const cash = sumCents(boxes.map((b) => b.balance))
  const credit = creditTotals(cardCredits(data, today))
  const incomeNames = s.incomes
    .map((x) => x.income.description.split(' ')[0]?.toLowerCase())
    .filter(Boolean)

  const months = [-1, 0, 1].map((k) => addMonths(focus, k))
  if (!months.includes(month)) months.unshift(month)

  return (
    <div className="pt-safe px-4 lg:px-0">
      <div className="lg:hidden">
        <TopBar />
      </div>
      <Rise>
        <header className="flex flex-wrap items-center justify-between gap-3 pt-3 lg:pt-4">
          <h1 className="text-[34px] font-extrabold tracking-[-0.8px]">Minha parte</h1>
          <div
            className="bg-surface flex gap-0.5 rounded-full p-1"
            role="radiogroup"
            aria-label="Mês"
          >
            {months.map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={m === month}
                onClick={() => setMonth(m)}
                className={cx(
                  'relative h-8 rounded-full px-3 text-[13px] font-semibold',
                  m === month ? 'text-bg font-bold' : 'text-label-2 hover:text-label',
                )}
              >
                {m === month && (
                  <motion.span
                    layoutId="me-month"
                    className="bg-label absolute inset-0 rounded-full"
                    transition={{ type: 'spring', stiffness: 400, damping: 34 }}
                  />
                )}
                <span className="relative">{monthTitle(m).slice(0, 3)}</span>
              </button>
            ))}
          </div>
        </header>
      </Rise>

      <div className="mt-4 grid gap-2.5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-4">
        <div className="flex flex-col gap-2.5 lg:gap-4">
          {/* a conta do mês */}
          <Rise i={1}>
            <section className="bg-surface flex flex-col gap-3.5 rounded-[26px] p-5">
              <div>
                <p className="text-label-2 text-[14px]">
                  {left >= 0 ? (past ? 'Sobrou' : 'Vai sobrar') : past ? 'Faltou' : 'Vai faltar'} em{' '}
                  {monthName(month)}
                </p>
                <BigAmount
                  value={Math.abs(left)}
                  size={44}
                  className={left >= 0 ? 'text-lime' : 'text-red'}
                  centsClassName="opacity-60"
                />
              </div>
              <div className="flex h-2.5 gap-[3px] overflow-hidden rounded-full" aria-hidden>
                <span className="bg-lavender" style={{ flex: Math.max(1, s.myCost) }} />
                {left > 0 && <span className="bg-lime" style={{ flex: left }} />}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <span className="bg-surface-2 rounded-2xl px-3 py-2.5">
                  <span className="text-label-2 block text-[12px]">
                    Entrou{profit > 0 ? `, ${brl(profit)} de lucro` : ''}
                  </span>
                  <b className="num block text-[17px]">+ {brl(s.income)}</b>
                </span>
                <span className="bg-surface-2 rounded-2xl px-3 py-2.5">
                  <span className="text-label-2 block text-[12px]">Sua parte dos gastos</span>
                  <b className="num block text-[17px]">− {brl(s.myCost)}</b>
                </span>
              </div>
            </section>
          </Rise>

          {/* salário */}
          <Rise i={2}>
            <Link
              to="/eu/salario"
              className="bg-tile text-on-tile flex items-center gap-3.5 rounded-[26px] p-[18px] transition active:scale-[0.99]"
            >
              <span className="text-lime grid size-12 shrink-0 place-items-center rounded-2xl bg-[#0a0a0a]">
                <Briefcase size={22} aria-hidden className="text-[#b8f36a]" />
              </span>
              {salary ? (
                <span className="min-w-0 flex-1">
                  <span className="block text-[14px] opacity-60">
                    {salary.category === 'Salário' ? 'Meu salário' : 'Minha renda'}, cai dia{' '}
                    {Number(salary.date.slice(8, 10))}
                  </span>
                  <span className="num block text-[22px] font-extrabold">{brl(salary.amount)}</span>
                  {salary.gross && salary.deductions?.length ? (
                    <span className="block truncate text-[12px] opacity-60">
                      bruto {brl(salary.gross)}, descontos{' '}
                      {brl(sumCents(salary.deductions.map((d) => d.amount)))}
                    </span>
                  ) : null}
                </span>
              ) : (
                <span className="min-w-0 flex-1">
                  <b className="block text-[17px]">Configurar meu salário</b>
                  <span className="block text-[13px] opacity-60">
                    Bruto, descontos e o dia que cai
                  </span>
                </span>
              )}
              <ChevronRight size={18} className="shrink-0 opacity-40" aria-hidden />
            </Link>
          </Rise>

          {overpaid.length > 0 && (
            <Rise i={3}>
              <section className="bg-lime-soft rounded-[22px] px-4 py-3.5">
                <p className="text-lime text-[14px] font-semibold">Mandaram a mais</p>
                <p className="text-label-2 mt-0.5 text-[13px]">
                  Está como crédito dessas pessoas. Se a sobra é sua, conte como lucro.
                </p>
                {overpaid.map(({ person, amount }) => (
                  <div key={person.id} className="mt-2.5 flex items-center justify-between gap-3">
                    <span className="min-w-0 truncate text-[15px]">
                      <b>{person.name}</b> mandou{' '}
                      <span className="num whitespace-nowrap">{brl(amount)}</span> a mais
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        await creditToProfit(person.id, amount, today)
                        toast(`${brl(amount)} de ${person.name} contado como lucro`)
                      }}
                      className="bg-lime text-on-lime h-9 shrink-0 rounded-full px-3.5 text-[13px] font-bold"
                    >
                      Contar como lucro
                    </button>
                  </div>
                ))}
              </section>
            </Rise>
          )}
        </div>

        <div className="flex flex-col gap-2.5 lg:gap-4">
          {/* quatro blocos */}
          <Rise i={3} className="grid grid-cols-2 gap-2.5">
            <Block
              to={`/eu/cartoes${q}`}
              tone="lavender"
              icon={<CreditCard size={22} aria-hidden />}
              label="Nos cartões"
              value={mineCredit}
              sub={`${creditCards.size} ${creditCards.size === 1 ? 'cartão' : 'cartões'}`}
            />
            <Block
              to={`/eu/fora${q}`}
              icon={<ArrowUpRight size={22} className="text-lavender" aria-hidden />}
              label="Pix, débito, dinheiro"
              value={mineOff}
              sub={`${off.length} ${off.length === 1 ? 'gasto' : 'gastos'}`}
            />
            <Block
              to={`/eu/entradas${q}`}
              icon={<ArrowDownLeft size={22} className="text-lime" aria-hidden />}
              label="Entradas"
              value={s.income}
              sub={incomeNames.length ? incomeNames.slice(0, 3).join(', ') : 'nada ainda'}
            />
            <Block
              to={`/eu/devolvido${q}`}
              icon={<Check size={22} strokeWidth={2.4} aria-hidden />}
              label="Te devolveram"
              value={backTotal}
              sub={
                back.length
                  ? `${back.length} ${back.length === 1 ? 'acerto' : 'acertos'}`
                  : 'ainda nada este mês'
              }
            />
          </Rise>
          <p className="text-label-3 px-1 text-[12px]">
            Toque num bloco para ver a lista completa, com filtros.
          </p>

          {/* carteira */}
          <Rise i={4}>
            <SectionTitle
              action={
                <Link to={`/eu/saidas${q}`} className="text-lime text-[14px] font-semibold">
                  Ver saídas
                </Link>
              }
            >
              Carteira
            </SectionTitle>
            <Link
              to="/carteira"
              className="bg-surface hover:bg-surface-2 flex flex-col gap-3.5 rounded-[24px] p-4 transition-colors"
            >
              <span className="flex items-center justify-between">
                <span>
                  <span className="text-label-2 block text-[13px]">Caixa total</span>
                  <b className="num block text-[22px]">{brl(cash)}</b>
                </span>
                <span className="flex" aria-hidden>
                  {boxes.slice(0, 4).map((b, i) => (
                    <span
                      key={b.box.id}
                      className={cx(
                        'size-[30px] rounded-full shadow-[0_0_0_3px_var(--surface)]',
                        i > 0 && '-ml-2',
                      )}
                      style={{ background: b.box.color }}
                    />
                  ))}
                </span>
              </span>
              <span className="bg-sep h-px" />
              {credit.limit > 0 ? (
                <span className="flex flex-col gap-2">
                  <span className="flex justify-between text-[13px]">
                    <span className="text-label-2">Crédito disponível</span>
                    <b className="num">
                      {brl(credit.available)} de {brl(credit.limit)}
                    </b>
                  </span>
                  <span className="bg-surface-2 block h-2 overflow-hidden rounded-full">
                    <span
                      className="bg-lavender block h-full rounded-full"
                      style={{ width: `${(credit.used / credit.limit) * 100}%` }}
                    />
                  </span>
                </span>
              ) : (
                <span className="text-label-2 text-[13px]">
                  Coloque o limite nos seus cartões para ver o crédito disponível.
                </span>
              )}
            </Link>
          </Rise>
        </div>
      </div>
    </div>
  )
}

function Block({
  to,
  icon,
  label,
  value,
  sub,
  tone,
}: {
  to: string
  icon: ReactNode
  label: string
  value: Cents
  sub: string
  tone?: 'lavender'
}) {
  return (
    <Link
      to={to}
      className={cx(
        'flex h-[132px] flex-col justify-between rounded-[24px] p-4 transition active:scale-[0.98]',
        tone === 'lavender' ? 'bg-lavender text-[#0a0a0a]' : 'bg-surface hover:bg-surface-2',
      )}
    >
      {icon}
      <span className="min-w-0">
        <span className={cx('block truncate text-[13px] font-semibold', !tone && 'text-label-2')}>
          {label}
        </span>
        <b className="num block text-[20px]">{brl(value)}</b>
        <span className={cx('block truncate text-[12px]', tone ? 'opacity-70' : 'text-label-2')}>
          {sub}
        </span>
      </span>
    </Link>
  )
}

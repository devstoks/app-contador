import { useState, type CSSProperties, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { ArrowDownLeft, ArrowUpRight, Check, Clock } from 'lucide-react'
import { useStore } from '@/app/store'
import { personView } from '@/domain/agenda'
import {
  invoiceFor,
  monthSummary,
  occurrencesInMonth,
  owedToOwner,
  type Invoice,
} from '@/domain/ledger'
import { creditToProfit } from '@/db/repo'
import { installmentText } from '@/domain/schedule'
import { METHOD_LABEL, type Card, type Person } from '@/domain/types'
import { brl, sumCents, type Cents } from '@/lib/money'
import {
  addMonths,
  dateShort,
  isValidMonth,
  monthDiff,
  monthName,
  monthOf,
  monthTitle,
  type DateKey,
  type MonthKey,
} from '@/lib/dates'
import { Page, PaperLink, PaperTitle, TopBar } from '@/components/Shell'
import { CardSwatch } from '@/components/CardFace'
import { CycleBars } from '@/components/charts'
import { CategoryIcon } from '@/components/icons'
import { BigAmount, Empty, Row, RowIcon, cx, textOn } from '@/components/ui'
import { MeTabs } from '@/components/MeTabs'

type FilterKind = 'all' | 'credit' | 'pix' | 'debit' | 'cash'
type Filter = FilterKind | `card:${string}`

interface CardRow {
  card: Card
  inv: Invoice
  mine: Cents
  owner?: Person
  settle: Cents
}

interface Move {
  key: string
  date: DateKey
  title: string
  sub: string
  amount: Cents
  /** in = entrada sua | out = saiu do seu bolso | back = alguém te pagou de volta (acerto, não é entrada) */
  dir: 'in' | 'out' | 'back'
  open?: () => void
}

/** Minha parte: só o que é seu — sua parte em cada fatura, o que entrou, saiu e ainda vai sair. */
export default function Me() {
  const { data, agenda, index, openEntry, today, toast } = useStore()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [allMine, setAllMine] = useState(false)
  const [filter, setFilter] = useState<Filter>('all')
  const [moveTab, setMoveTab] = useState<'all' | 'in' | 'out' | 'back'>('all')
  const qm = params.get('m')
  const focus = agenda.focus
  const month: MonthKey = isValidMonth(qm) ? qm : focus
  const setMonth = (m: MonthKey) => setParams(m === focus ? {} : { m }, { replace: true })
  const now = monthOf(today)

  const pills = [-2, -1, 0, 1, 2].map((k) => addMonths(focus, k))
  if (!pills.includes(month)) pills.push(month)
  const bars = [-3, -2, -1, 0, 1, 2].map((k) => {
    const m = addMonths(focus, k)
    return { month: m, value: sumCents(occurrencesInMonth(data, m).map((o) => o.mine)) }
  })

  const s = monthSummary(data, month)

  // sua parte em cada fatura (seus cartões e os dos outros que você usou)
  const cardRows = data.cards
    .map((card) => {
      const inv = invoiceFor(data, card, month, today)
      const mine = sumCents(inv.items.map((o) => o.mine))
      const owner = card.ownerId ? index.personById.get(card.ownerId) : undefined
      const settle = owner ? sumCents(inv.items.filter((o) => !o.settled).map(owedToOwner)) : 0
      return { card, inv, mine, owner, settle }
    })
    .filter((r) => r.inv.items.some((o) => o.mine > 0))
    .sort((a, b) => b.mine - a.mine) as CardRow[]
  const offCard = s.occurrences.filter((o) => o.expense.method !== 'credit')

  // seus gastos: só o que tem parte sua, mostrando a sua parte
  const mineList = s.occurrences
    .filter((o) => o.mine > 0)
    .sort((a, b) =>
      a.expense.date < b.expense.date ? 1 : a.expense.date > b.expense.date ? -1 : b.mine - a.mine,
    )

  // filtro: tudo, cartões (ou um cartão), Pix, débito, dinheiro
  const filterKind: FilterKind = filter.startsWith('card:') ? 'credit' : (filter as FilterKind)
  const matches = (o: (typeof mineList)[number]) =>
    filter === 'all'
      ? true
      : filter.startsWith('card:')
        ? o.expense.method === 'credit' && o.expense.cardId === filter.slice(5)
        : o.expense.method === filter
  const list = mineList.filter(matches)
  const shownList = allMine ? list : list.slice(0, 10)
  const listTotal = sumCents(list.map((o) => o.mine))
  const methodTotal = (m: FilterKind) =>
    sumCents(mineList.filter((o) => m === 'all' || o.expense.method === m).map((o) => o.mine))
  const filters = (
    [
      { key: 'all', label: 'Tudo' },
      { key: 'credit', label: 'Cartões' },
      { key: 'pix', label: 'Pix' },
      { key: 'debit', label: 'Débito' },
      { key: 'cash', label: 'Dinheiro' },
    ] as { key: FilterKind; label: string }[]
  )
    .map((f) => ({ ...f, amount: methodTotal(f.key) }))
    .filter((f) => f.key === 'all' || f.key === 'credit' || f.amount > 0)
  const selectedCard = filter.startsWith('card:')
    ? cardRows.find((r) => r.card.id === filter.slice(5))
    : undefined
  const filterLabel = selectedCard
    ? `no ${selectedCard.card.name}`
    : (
        {
          all: 'no ciclo',
          credit: 'nos cartões',
          pix: 'no Pix',
          debit: 'no débito',
          cash: 'em dinheiro',
        } as const
      )[filterKind]

  // dinheiro que entrou e saiu no mês
  const moves: Move[] = []
  for (const x of s.incomes)
    moves.push({
      key: `inc:${x.income.id}:${x.month}`,
      date: x.income.recurring ? (`${month}-01` as DateKey) : x.income.date,
      title: x.income.description,
      sub:
        x.income.category === 'Excedente'
          ? 'lucro, mandou a mais'
          : x.income.gross && x.income.deductions?.length
            ? `bruto ${brl(x.income.gross)}, − ${brl(sumCents(x.income.deductions.map((d) => d.amount)))} de descontos`
            : x.income.recurring
              ? `${x.income.category}, todo mês`
              : x.income.category,
      amount: x.amount,
      dir: 'in',
      open: () => openEntry({ kind: 'income', id: x.income.id }),
    })
  for (const t of data.transfers) {
    if (monthOf(t.date) !== month) continue
    const p = index.personById.get(t.personId)
    moves.push({
      key: `tr:${t.id}`,
      date: t.date,
      title:
        t.direction === 'in'
          ? `${p?.name ?? 'Alguém'} te pagou`
          : `Você pagou ${p?.name ?? 'alguém'}`,
      sub:
        t.direction === 'in'
          ? t.note
            ? `acerto, ${t.note}`
            : 'acerto'
          : t.note
            ? `acerto, ${t.note}`
            : 'acerto',
      amount: t.amount,
      dir: t.direction === 'in' ? 'back' : 'out',
      open: () => openEntry({ kind: 'transfer', id: t.id }),
    })
  }
  for (const p of data.invoicePayments) {
    if (monthOf(p.date) !== month) continue
    const card = index.cardById.get(p.cardId)
    moves.push({
      key: `pay:${p.id}`,
      date: p.date,
      title: `Fatura do ${card?.name ?? 'cartão'}`,
      sub: `paga, fatura de ${monthName(p.month)}`,
      amount: p.amount,
      dir: 'out',
      open: card ? () => navigate(`/faturas/${card.id}?m=${p.month}`) : undefined,
    })
  }
  for (const o of offCard)
    moves.push({
      key: `off:${o.expense.id}:${o.index}`,
      date: o.expense.date,
      title: o.expense.description,
      sub: METHOD_LABEL[o.expense.method],
      amount: o.amount,
      dir: 'out',
      open: () => openEntry({ kind: 'expense', id: o.expense.id }),
    })
  moves.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
  const entrou = sumCents(moves.filter((m) => m.dir === 'in').map((m) => m.amount))
  const profit = sumCents(
    s.incomes.filter((x) => x.income.category === 'Excedente').map((x) => x.amount),
  )
  // quem mandou a mais e ainda está como crédito da pessoa
  const overpaid = data.people
    .map((p) => ({ person: p, amount: personView(data, p.id, focus, index)?.overpaid ?? 0 }))
    .filter((x) => x.amount > 0)
  const back = moves.filter((m) => m.dir === 'back')
  // o que sobra do mês: entradas menos a sua parte dos gastos
  const left = entrou - s.myCost
  const backTotal = sumCents(back.map((m) => m.amount))
  const saiu = sumCents(moves.filter((m) => m.dir === 'out').map((m) => m.amount))
  const moveTabs = [
    { key: 'all' as const, label: 'Tudo', total: null, count: moves.length },
    { key: 'in' as const, label: 'Entradas', total: entrou, count: 0 },
    { key: 'out' as const, label: 'Saídas', total: saiu, count: 0 },
    { key: 'back' as const, label: 'Devolvido', total: backTotal, count: 0 },
  ]
  const shownMoves = moveTab === 'all' ? moves : moves.filter((m) => m.dir === moveTab)

  // ainda vai sair: no ciclo da vez, tudo que está a pagar; nos próximos, o que já está comprometido
  const vaiSair =
    month === focus
      ? agenda.totalPay
      : monthDiff(now, month) < 0
        ? 0
        : sumCents(cardRows.map((r) => (r.owner ? r.settle : r.inv.open)))
  const past = monthDiff(now, month) < 0 && month !== focus

  const header = (
    <>
      <TopBar />
      <MeTabs />
      <h1 className="mt-3 text-[34px] leading-[41px] font-bold tracking-[-0.6px] lg:mt-0">
        Minha parte
      </h1>
      <p className="text-label-2 mt-1 text-[15px]">
        Só o que é seu: o que você gastou, recebeu e paga.
      </p>
      <div className="scroll-x -mx-5 mt-4 flex gap-2 px-5 lg:mx-0 lg:flex-wrap lg:px-0">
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
                : 'bg-surface text-[#D1D1D6] hover:bg-surface-2 active:bg-surface-2',
            )}
          >
            {monthTitle(m)}
          </button>
        ))}
      </div>

      <p className="text-label-2 mt-5 text-[15px]">
        {left >= 0 ? (past ? 'Sobrou' : 'Vai sobrar') : past ? 'Faltou' : 'Vai faltar'} em{' '}
        {monthName(month)}
      </p>
      <div className={cx(left < 0 && 'text-red')}>
        <BigAmount value={Math.abs(left)} size={48} />
      </div>
      <p className="text-label-2 mt-0.5 text-[13px]">
        {left >= 0
          ? 'Depois de pagar a sua parte das faturas e dos gastos do mês.'
          : 'Sua parte dos gastos passou do que entrou.'}
      </p>

      <div className="bg-surface mt-4 rounded-[20px] px-4 py-1" aria-label="Conta do mês">
        <div className="border-sep flex items-center gap-3 border-b py-3">
          <span
            className="bg-lime text-on-lime grid size-7 shrink-0 place-items-center rounded-full"
            aria-hidden
          >
            <ArrowDownLeft size={16} strokeWidth={2.4} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px]">Entrou</span>
            <span className="text-label-2 block truncate text-[12px]">
              {s.incomes.length} {s.incomes.length === 1 ? 'entrada' : 'entradas'}
              {profit > 0 ? `, ${brl(profit)} de lucro` : ''}
            </span>
          </span>
          <span className="num text-lime text-[16px] font-semibold whitespace-nowrap">
            + {brl(entrou)}
          </span>
        </div>
        <div className="border-sep flex items-center gap-3 border-b py-3">
          <span
            className="bg-lavender text-ink grid size-7 shrink-0 place-items-center rounded-full"
            aria-hidden
          >
            <ArrowUpRight size={16} strokeWidth={2.4} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px]">Sua parte dos gastos</span>
            <span className="text-label-2 block truncate text-[12px]">
              {s.othersInMonth > 0
                ? `sem os ${brl(s.othersInMonth)} dos outros`
                : 'faturas, Pix, débito e dinheiro'}
            </span>
          </span>
          <span className="num text-[16px] font-semibold whitespace-nowrap">− {brl(s.myCost)}</span>
        </div>
        <div className="flex items-center justify-between gap-3 py-3">
          <span className="text-[15px] font-semibold">{left >= 0 ? 'Sobra' : 'Falta'}</span>
          <span
            className={cx('num text-[17px] font-bold whitespace-nowrap', left < 0 && 'text-red')}
          >
            {left < 0 ? '− ' : ''}
            {brl(Math.abs(left))}
          </span>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <Tile
          label="Já saiu do bolso"
          value={saiu}
          icon={<ArrowUpRight size={16} strokeWidth={2.4} />}
          tone="lavender"
        />
        <Tile
          label="Ainda vai sair"
          value={vaiSair}
          icon={<Clock size={16} strokeWidth={2.4} />}
          tone="dark"
          muted={past}
        />
      </div>
      <p className="text-label-3 mt-2 text-[12px] leading-4">
        Entrou conta suas entradas e o lucro de quem mandou a mais; o que te pagaram de volta não
        conta. Já saiu = faturas pagas, acertos que você fez e Pix, débito ou dinheiro.
        {month === focus ? ' Ainda vai sair = faturas em aberto e o que você deve a alguém.' : ''}
      </p>

      <div className="mt-5">
        <p className="text-label-2 mb-1 text-[13px]">Sua parte mês a mês</p>
        <CycleBars data={bars} selected={month} onSelect={setMonth} />
      </div>
    </>
  )

  return (
    <Page header={header}>
      <PaperTitle>O que é seu para pagar</PaperTitle>
      <p className="text-ink-2 text-[13px]">
        Só a sua parte de cada compra. Toque num cartão para ver só as compras dele.
      </p>

      <div
        role="radiogroup"
        aria-label="Filtrar por forma de pagamento"
        className="scroll-x -mx-5 mt-3 flex gap-2 px-5 lg:mx-0 lg:flex-wrap lg:px-0"
      >
        {filters.map((f) => (
          <button
            key={f.key}
            type="button"
            role="radio"
            aria-checked={filterKind === f.key}
            onClick={() => setFilter(f.key)}
            className={cx(
              'flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[14px] font-semibold transition-colors',
              filterKind === f.key ? 'bg-ink text-white' : 'bg-fill text-ink-2 hover:text-ink',
            )}
          >
            {f.label}
            <span
              className={cx('num font-normal', filterKind === f.key ? 'opacity-70' : 'opacity-80')}
            >
              {brl(f.amount).replace(/,\d\d$/, '')}
            </span>
          </button>
        ))}
      </div>

      {(filterKind === 'all' || filterKind === 'credit') && cardRows.length > 0 && (
        <div className="scroll-x -mx-5 mt-4 flex gap-3 px-5 pb-1 lg:mx-0 lg:grid lg:grid-cols-3 lg:px-0">
          {cardRows.map((r, i) => (
            <MiniCard
              key={r.card.id}
              row={r}
              index={i}
              selected={filter === `card:${r.card.id}`}
              onClick={() =>
                setFilter(filter === `card:${r.card.id}` ? 'credit' : `card:${r.card.id}`)
              }
            />
          ))}
        </div>
      )}

      {selectedCard && (
        <div className="bg-fill mt-4 flex items-center gap-3 rounded-2xl px-4 py-3">
          <CardSwatch color={selectedCard.card.color} outline={!!selectedCard.owner} />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold">
              {selectedCard.owner
                ? `${selectedCard.card.name} de ${selectedCard.owner.name}`
                : selectedCard.card.name}
            </span>
            <span className="text-ink-2 block text-[13px]">
              sua parte {brl(selectedCard.mine)} de {brl(selectedCard.inv.total)}
              {selectedCard.inv.dueDate ? `, vence ${dateShort(selectedCard.inv.dueDate)}` : ''}
            </span>
          </span>
          <PaperLink to={`/faturas/${selectedCard.card.id}?m=${month}`}>Abrir fatura</PaperLink>
          <button
            type="button"
            className="text-ink-2 text-[14px]"
            onClick={() => setFilter('credit')}
            aria-label="Ver todos os cartões"
          >
            ✕
          </button>
        </div>
      )}

      <div className="mt-4">
        {shownList.length === 0 ? (
          <Empty title={`Nada seu ${filterLabel} em ${monthName(month)}`}>
            O que você lançar com “Eu” em De quem é o gasto aparece aqui.
          </Empty>
        ) : (
          shownList.map((o, i) => {
            const e = o.expense
            const card = e.cardId ? index.cardById.get(e.cardId) : undefined
            const where = e.method === 'credit' && card ? card.name : METHOD_LABEL[e.method]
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
                subtitle={[where, dateShort(e.date), installmentText(o)].filter(Boolean).join(', ')}
                trailing={brl(o.mine)}
                trailingSub={
                  o.amount > o.mine ? (
                    <span className="text-ink-2">de {brl(o.amount)}</span>
                  ) : undefined
                }
                last={i === shownList.length - 1}
              />
            )
          })
        )}
        {list.length > shownList.length && (
          <button
            type="button"
            onClick={() => setAllMine(true)}
            className="text-link py-3 text-[15px] font-semibold"
          >
            Ver os {list.length} gastos
          </button>
        )}
        {list.length > 0 && (
          <div className="border-paper-sep mt-1 flex items-baseline justify-between border-t pt-3">
            <span className="text-ink-2 text-[15px]">Sua parte {filterLabel}</span>
            <span className="num text-[17px] font-bold">{brl(listTotal)}</span>
          </div>
        )}
      </div>

      <div className="mt-9">
        <PaperTitle
          action={
            <PaperLink to={`/gastos${month === focus ? '' : `?m=${month}`}`}>
              Por categoria
            </PaperLink>
          }
        >
          Entradas e saídas
        </PaperTitle>
      </div>
      <div
        role="radiogroup"
        aria-label="Tipo de movimento"
        className="bg-fill mt-2 grid grid-cols-4 gap-0.5 rounded-[12px] p-[3px]"
      >
        {moveTabs.map((t) => (
          <button
            key={t.key}
            type="button"
            role="radio"
            aria-checked={moveTab === t.key}
            onClick={() => setMoveTab(t.key)}
            className={cx(
              'flex min-h-11 flex-col items-center justify-center rounded-[10px] px-1 py-1 transition',
              moveTab === t.key ? 'text-ink bg-white shadow-sm' : 'text-ink-2',
            )}
          >
            <span className="text-[13px] font-semibold">{t.label}</span>
            <span className="num text-[11px] opacity-80">
              {t.total === null
                ? `${t.count} ${t.count === 1 ? 'item' : 'itens'}`
                : brl(t.total).replace(/,\d\d$/, '')}
            </span>
          </button>
        ))}
      </div>

      {(moveTab === 'all' || moveTab === 'in') && overpaid.length > 0 && (
        <section className="bg-green-fill mt-4 rounded-2xl px-4 py-3">
          <p className="text-green-ink text-[14px] font-semibold">Mandaram a mais</p>
          <p className="text-ink-2 mt-0.5 text-[13px]">
            Está guardado como crédito dessas pessoas. Se a sobra é sua, conte como lucro.
          </p>
          {overpaid.map(({ person, amount }) => (
            <div key={person.id} className="mt-2 flex items-center justify-between gap-3">
              <span className="min-w-0 truncate text-[15px]">
                <b className="font-semibold">{person.name}</b> mandou{' '}
                <span className="num whitespace-nowrap">{brl(amount)}</span> a mais
              </span>
              <button
                type="button"
                onClick={async () => {
                  await creditToProfit(person.id, amount, today)
                  toast(`${brl(amount)} de ${person.name} contado como lucro`)
                }}
                className="bg-ink h-9 shrink-0 rounded-full px-4 text-[14px] font-semibold text-white active:opacity-80"
              >
                Contar como lucro
              </button>
            </div>
          ))}
        </section>
      )}

      {moveTab === 'back' && (
        <p className="text-ink-2 mt-3 text-[13px]">
          Acertos de quem te devia. Não contam como entrada: é o seu dinheiro voltando.
        </p>
      )}
      <div className="mt-2">
        {shownMoves.length === 0 ? (
          <p className="text-ink-2 py-4 text-[14px]">
            {moveTab === 'in'
              ? `Nenhuma entrada em ${monthName(month)}. Lance salário, freela ou venda em Novo lançamento, Entrada.`
              : moveTab === 'out'
                ? `Nada saiu ainda em ${monthName(month)}.`
                : moveTab === 'back'
                  ? `Ninguém te pagou de volta em ${monthName(month)}.`
                  : `Nada entrou nem saiu em ${monthName(month)}.`}
          </p>
        ) : (
          shownMoves.map((m, i) => <MoveRow key={m.key} m={m} last={i === shownMoves.length - 1} />)
        )}
      </div>
    </Page>
  )
}

function MiniCard({
  row,
  selected,
  onClick,
  index,
}: {
  row: CardRow
  selected: boolean
  onClick: () => void
  index: number
}) {
  const { card, owner, inv, mine } = row
  const fg = textOn(card.color)
  const style: CSSProperties = owner
    ? ({ boxShadow: `inset 0 0 0 2px ${card.color}`, '--i': index } as CSSProperties)
    : ({ background: card.color, color: fg, '--i': index } as CSSProperties)
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cx(
        'anim-rise flex h-[122px] w-[200px] shrink-0 flex-col justify-between rounded-[20px] p-4 text-left transition lg:w-auto',
        owner && 'bg-fill text-ink',
        selected ? 'ring-ink ring-2 ring-offset-2 ring-offset-white' : 'hover:-translate-y-0.5',
      )}
      style={style}
    >
      <span className="flex items-center justify-between gap-2">
        <span className="truncate text-[15px] font-bold">{card.name}</span>
        {owner && <span className="text-ink-2 shrink-0 text-[12px]">de {owner.name}</span>}
      </span>
      <span>
        <span className="block text-[12px] opacity-70">sua parte</span>
        <span className="num block text-[24px] leading-7 font-bold tracking-[-0.5px]">
          {brl(mine)}
        </span>
        <span className="flex justify-between gap-2 text-[12px] opacity-75">
          <span className="truncate">fatura {brl(inv.total)}</span>
          {inv.dueDate && (
            <span className="shrink-0 font-semibold">vence {dateShort(inv.dueDate)}</span>
          )}
        </span>
      </span>
    </button>
  )
}

function MoveRow({ m, last }: { m: Move; last: boolean }) {
  return (
    <Row
      onClick={m.open}
      leading={
        <RowIcon
          bg={m.dir === 'out' ? 'var(--lavender-fill)' : 'var(--green-fill)'}
          color={m.dir === 'out' ? 'var(--lavender-ink)' : 'var(--green-ink)'}
        >
          {m.dir === 'in' ? (
            <ArrowDownLeft size={20} />
          ) : m.dir === 'back' ? (
            <Check size={20} strokeWidth={2.4} />
          ) : (
            <ArrowUpRight size={20} />
          )}
        </RowIcon>
      }
      title={m.title}
      subtitle={`${dateShort(m.date)}, ${m.sub}`}
      trailing={
        <span className={m.dir === 'in' ? 'text-green-ink' : ''}>
          {m.dir === 'in' ? '+ ' : m.dir === 'out' ? '− ' : ''}
          {brl(m.amount)}
        </span>
      }
      trailingSub={m.dir === 'back' ? <span className="text-ink-2">devolvido</span> : undefined}
      last={last}
    />
  )
}

function Tile({
  label,
  value,
  icon,
  tone,
  muted,
  sub,
}: {
  sub?: string
  label: string
  value: Cents
  icon: ReactNode
  tone: 'lime' | 'lavender' | 'dark'
  muted?: boolean
}) {
  return (
    <div className="bg-surface min-w-0 rounded-[18px] px-3 py-3">
      <span
        className={cx(
          'grid size-7 place-items-center rounded-full',
          tone === 'lime' && 'bg-lime text-on-lime',
          tone === 'lavender' && 'bg-lavender text-ink',
          tone === 'dark' && 'bg-surface-3 text-label',
        )}
        aria-hidden
      >
        {icon}
      </span>
      <span className="text-label-2 mt-2 block text-[12px]">{label}</span>
      <span
        className={cx('num block truncate text-[15px] font-bold', muted && 'text-label-3')}
        title={brl(value)}
      >
        {muted ? '–' : brl(value).replace(/,\d\d$/, '')}
      </span>
      {sub && <span className="text-lime block truncate text-[11px] font-semibold">{sub}</span>}
    </div>
  )
}

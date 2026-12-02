import { useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { ArrowDownLeft, ArrowUpRight, Check, Clock, Wallet } from 'lucide-react'
import { useStore } from '@/app/store'
import { personView } from '@/domain/agenda'
import { invoiceFor, monthSummary, occurrencesInMonth, owedToOwner } from '@/domain/ledger'
import { creditToProfit } from '@/db/repo'
import { installmentText } from '@/domain/schedule'
import { METHOD_LABEL } from '@/domain/types'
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
import { BigAmount, Empty, Row, RowIcon, cx } from '@/components/ui'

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
    .filter((r) => r.inv.items.length > 0)
    .sort((a, b) => b.mine - a.mine)
  const offCard = s.occurrences.filter((o) => o.expense.method !== 'credit')
  const offCardMine = sumCents(offCard.map((o) => o.mine))

  // seus gastos: só o que tem parte sua, mostrando a sua parte
  const mineList = s.occurrences
    .filter((o) => o.mine > 0)
    .sort((a, b) =>
      a.expense.date < b.expense.date ? 1 : a.expense.date > b.expense.date ? -1 : b.mine - a.mine,
    )
  const shownMine = allMine ? mineList : mineList.slice(0, 8)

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
        {month === focus
          ? ' Ainda vai sair = faturas em aberto e o que você deve a alguém.'
          : ''}
      </p>

      <div className="mt-5">
        <p className="text-label-2 mb-1 text-[13px]">Sua parte mês a mês</p>
        <CycleBars data={bars} selected={month} onSelect={setMonth} />
      </div>
    </>
  )

  return (
    <Page header={header}>
      <PaperTitle>Sua parte em cada fatura</PaperTitle>
      {cardRows.length === 0 && offCardMine === 0 && (
        <p className="text-ink-2 py-3 text-[15px]">Nenhum gasto no ciclo de {monthName(month)}.</p>
      )}
      {cardRows.map((r, i) => (
        <Row
          key={r.card.id}
          to={`/faturas/${r.card.id}?m=${month}`}
          leading={
            <RowIcon>
              <CardSwatch color={r.card.color} outline={!!r.owner} />
            </RowIcon>
          }
          title={r.owner ? `${r.card.name} de ${r.owner.name}` : r.card.name}
          subtitle={
            r.owner
              ? r.settle > 0
                ? `você acerta ${brl(r.settle)} com ${r.owner.name}`
                : `quem usou paga direto para ${r.owner.name}`
              : `fatura de ${brl(r.inv.total)}${r.inv.dueDate ? `, vence ${dateShort(r.inv.dueDate)}` : ''}`
          }
          trailing={brl(r.mine)}
          trailingSub={
            r.inv.total > r.mine ? (
              <span className="text-ink-2">{brl(r.inv.total - r.mine)} de outros</span>
            ) : undefined
          }
          chevron
          last={i === cardRows.length - 1 && offCardMine === 0}
        />
      ))}
      {offCardMine > 0 && (
        <Row
          leading={
            <RowIcon>
              <Wallet size={18} />
            </RowIcon>
          }
          title="Pix, débito e dinheiro"
          subtitle={`${offCard.length} ${offCard.length === 1 ? 'gasto' : 'gastos'} fora do cartão`}
          trailing={brl(offCardMine)}
          last
        />
      )}
      {(cardRows.length > 0 || offCardMine > 0) && (
        <div className="border-paper-sep mt-1 flex items-baseline justify-between border-t pt-3">
          <span className="text-ink-2 text-[15px]">Total da sua parte</span>
          <span className="num text-[17px] font-bold">{brl(s.myCost)}</span>
        </div>
      )}

      <div className="mt-7">
        <PaperTitle
          action={
            <PaperLink to={`/gastos${month === focus ? '' : `?m=${month}`}`}>
              Por categoria
            </PaperLink>
          }
        >
          Seus gastos
        </PaperTitle>
      </div>
      {mineList.length === 0 ? (
        <Empty title="Nenhum gasto seu neste ciclo">
          O que você lançar com “Eu” em De quem é o gasto aparece aqui.
        </Empty>
      ) : (
        shownMine.map((o, i) => {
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
              last={i === shownMine.length - 1}
            />
          )
        })
      )}
      {mineList.length > shownMine.length && (
        <button
          type="button"
          onClick={() => setAllMine(true)}
          className="text-link py-3 text-[15px] font-semibold"
        >
          Ver os {mineList.length} gastos
        </button>
      )}

      <MoveSection
        title="Entradas"
        total={entrou}
        rows={moves.filter((m) => m.dir === 'in')}
        empty={`Nenhuma entrada em ${monthName(month)}. Lance salário, freela ou venda em Novo lançamento, Entrada.`}
      />
      {overpaid.length > 0 && (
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
      <MoveSection
        title="Saídas"
        total={saiu}
        rows={moves.filter((m) => m.dir === 'out')}
        empty={`Nada saiu ainda em ${monthName(month)}. Faturas pagas, acertos que você fez e gastos no Pix, débito ou dinheiro aparecem aqui.`}
      />
      {back.length > 0 && (
        <MoveSection
          title="Te pagaram de volta"
          total={backTotal}
          note="Acertos de quem te devia. Não contam como entrada: é o seu dinheiro voltando."
          rows={back}
        />
      )}
    </Page>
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

function MoveSection({
  title,
  total,
  rows,
  note,
  empty,
}: {
  title: string
  total: Cents
  rows: Move[]
  note?: string
  empty?: string
}) {
  return (
    <section className="mt-7">
      <PaperTitle
        action={
          rows.length ? (
            <span className="num text-ink-2 text-[15px] font-semibold">{brl(total)}</span>
          ) : undefined
        }
      >
        {title}
      </PaperTitle>
      {note && <p className="text-ink-2 mb-1 text-[13px]">{note}</p>}
      {rows.length === 0 ? (
        <p className="text-ink-2 py-2 text-[14px]">{empty}</p>
      ) : (
        rows.map((m, i) => (
          <Row
            key={m.key}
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
            last={i === rows.length - 1}
          />
        ))
      )}
    </section>
  )
}

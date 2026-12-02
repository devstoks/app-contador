import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  ChevronDown,
  Ellipsis,
  MessageCircle,
  Plus,
} from 'lucide-react'
import { useStore } from '@/app/store'
import { deletePerson, savePerson } from '@/db/repo'
import { PERSON_COLORS } from '@/domain/categories'
import { personView, type PersonMonth } from '@/domain/agenda'
import { peopleSummaries, type PersonLine } from '@/domain/ledger'
import { chargeMessage, whatsappLink } from '@/domain/message'
import { installmentText } from '@/domain/schedule'
import { METHOD_LABEL, type ID, type Person, type Transfer } from '@/domain/types'
import { brl, sumCents } from '@/lib/money'
import { dateShort, monthName } from '@/lib/dates'
import { Page, PaperTitle } from '@/components/Shell'
import { CategoryIcon } from '@/components/icons'
import { TourHint } from '@/tour/Tour'
import {
  Avatar,
  BackLink,
  Button,
  Empty,
  ErrorNote,
  IconButton,
  Label,
  Row,
  RowIcon,
  Sheet,
  cx,
} from '@/components/ui'

/* ================================================================== */
/* Lista                                                               */
/* ================================================================== */

export default function People() {
  const { data, agenda, ready } = useStore()
  const [adding, setAdding] = useState(false)
  const list = peopleSummaries(data, agenda.focus)
  const open = list.filter((s) => s.balance !== 0)
  const settled = list.filter((s) => s.balance === 0)
  const owedToMe = sumCents(open.filter((s) => s.balance > 0).map((s) => s.balance))
  const iOwe = sumCents(open.filter((s) => s.balance < 0).map((s) => -s.balance))

  const header = (
    <>
      <div className="flex h-12 items-center justify-between">
        <h1 className="text-[34px] leading-[41px] font-bold tracking-[-0.6px]">Pessoas</h1>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-2.5">
        <div className="bg-lime text-on-lime flex min-h-[92px] flex-col justify-between rounded-[22px] p-4">
          <ArrowDownLeft size={20} strokeWidth={2.4} aria-hidden />
          <span>
            <span className="num block text-[20px] leading-6 font-bold tracking-[-0.4px]">
              {brl(owedToMe)}
            </span>
            <span className="block text-[13px] font-medium opacity-75">te devem</span>
          </span>
        </div>
        <div className="bg-lavender text-ink flex min-h-[92px] flex-col justify-between rounded-[22px] p-4">
          <ArrowUpRight size={20} strokeWidth={2.4} aria-hidden />
          <span>
            <span className="num block text-[20px] leading-6 font-bold tracking-[-0.4px]">
              {brl(iOwe)}
            </span>
            <span className="block text-[13px] font-medium opacity-75">você deve</span>
          </span>
        </div>
      </div>
    </>
  )

  return (
    <Page header={header}>
      {ready && list.length === 0 && (
        <Empty title="Ninguém por aqui ainda">
          Cadastre quem usa seu cartão e quem te empresta o cartão.
        </Empty>
      )}
      {open.length > 0 && <PaperTitle>Em aberto</PaperTitle>}
      {open.map((s, i) => (
        <Row
          key={s.person.id}
          to={`/pessoas/${s.person.id}`}
          leading={<Avatar name={s.person.name} color={s.person.color} size={40} />}
          title={s.person.name}
          subtitle={
            s.balance > 0 ? (
              s.overdue > 0 ? (
                <span className="text-red-ink font-semibold">{brl(s.overdue)} atrasado</span>
              ) : (
                'te deve'
              )
            ) : (
              'você deve'
            )
          }
          trailing={
            <span className={s.balance > 0 ? 'text-green-ink' : 'text-orange-ink'}>
              {s.balance > 0 ? `+ ${brl(s.balance)}` : brl(-s.balance)}
            </span>
          }
          chevron
          last={i === open.length - 1}
        />
      ))}
      {settled.length > 0 && (
        <>
          <div className="mt-6" />
          <PaperTitle>Tudo acertado</PaperTitle>
          {settled.map((s, i) => (
            <Row
              key={s.person.id}
              to={`/pessoas/${s.person.id}`}
              leading={<Avatar name={s.person.name} color={s.person.color} size={40} />}
              title={s.person.name}
              subtitle={
                <span className="text-green-ink flex items-center gap-1">
                  <Check size={13} strokeWidth={3} aria-hidden /> nada pendente
                </span>
              }
              chevron
              last={i === settled.length - 1}
            />
          ))}
        </>
      )}
      <button
        type="button"
        data-tour="add-person"
        onClick={() => setAdding(true)}
        className="border-paper-sep text-ink-2 hover:text-ink mt-4 flex h-14 w-full items-center justify-center gap-2 rounded-[18px] border-2 border-dashed text-[15px] font-semibold transition-colors"
      >
        <Plus size={18} strokeWidth={2.4} aria-hidden /> Adicionar pessoa
      </button>
      <PersonSheet person={adding ? 'new' : null} onClose={() => setAdding(false)} />
    </Page>
  )
}

/* ================================================================== */
/* Uma pessoa                                                          */
/* ================================================================== */

export function PersonDetail() {
  const { id } = useParams()
  const { data, index, agenda, settings, openEntry } = useStore()
  const [editing, setEditing] = useState(false)
  const [openMonth, setOpenMonth] = useState<string | null>(null)
  const person = id ? index.personById.get(id) : undefined
  const v = person ? personView(data, person.id, agenda.focus, index) : null

  if (!person || !v)
    return (
      <Page header={<BackLink to="/pessoas" label="Pessoas" />}>
        <Empty title="Pessoa não encontrada" />
      </Page>
    )

  const first = person.name.split(' ')[0]
  const s = v.summary
  const focusLines = v.months.find((m) => m.month === agenda.focus)
  const previous = v.months
    .filter((m) => m.month < agenda.focus)
    .reverse()
    .slice(0, 6)
  const recItem = agenda.receive.find((r) => r.person.id === person.id)
  const payItem = agenda.pay.find((p) => p.person?.id === person.id)
  const due = recItem?.date ?? payItem?.date ?? null
  const charge = () =>
    window.open(
      whatsappLink(person.phone, chargeMessage(s, agenda.focus, settings)),
      '_blank',
      'noopener',
    )

  const usesLine = [
    v.myCardsUsed.length && `Usa seu ${v.myCardsUsed.map((c) => c.name).join(' e o ')}.`,
    v.theirCards.length && `Você usa o ${v.theirCards.map((c) => c.name).join(' e o ')}.`,
  ]
    .filter(Boolean)
    .join(' ')
  const twoSides = v.iOwe > 0 || v.theirCards.length > 0

  const header = (
    <>
      <div className="flex h-11 items-center justify-between">
        <BackLink to="/pessoas" label="Pessoas" />
        <IconButton label="Editar pessoa" className="size-9" onClick={() => setEditing(true)}>
          <Ellipsis size={18} />
        </IconButton>
      </div>

      <div className="mt-3 flex items-center gap-3.5">
        <Avatar name={person.name} color={person.color} size={56} />
        <div className="min-w-0">
          <h1 className="truncate text-[28px] leading-[34px] font-bold tracking-[-0.5px]">
            {person.name}
          </h1>
          {usesLine && <p className="text-label-2 text-[13px] leading-[18px]">{usesLine}</p>}
        </div>
      </div>

      <div className={cx('mt-5 grid gap-2.5', twoSides ? 'grid-cols-2' : 'grid-cols-1')}>
        <div className="bg-lime text-on-lime flex min-h-[104px] flex-col justify-between rounded-[22px] px-4 py-3.5">
          <span className="flex items-center gap-1.5 text-[13px] font-semibold">
            <ArrowDownLeft size={16} strokeWidth={2.4} aria-hidden /> {first} te deve
          </span>
          <span>
            <span className="num block text-[24px] leading-7 font-bold tracking-[-0.5px]">
              {brl(v.owesMe)}
            </span>
            {v.myCardsUsed.length > 0 && (
              <span className="block text-[12px] opacity-70">
                gastos no seu {v.myCardsUsed.map((c) => c.name).join(' e ')}
              </span>
            )}
          </span>
        </div>
        {twoSides && (
          <div className="bg-lavender text-ink flex min-h-[104px] flex-col justify-between rounded-[22px] px-4 py-3.5">
            <span className="flex items-center gap-1.5 text-[13px] font-semibold">
              <ArrowUpRight size={16} strokeWidth={2.4} aria-hidden /> Você deve
            </span>
            <span>
              <span className="num block text-[24px] leading-7 font-bold tracking-[-0.5px]">
                {brl(v.iOwe)}
              </span>
              {v.theirCards.length > 0 && (
                <span className="block text-[12px] opacity-70">
                  gastos no {v.theirCards.map((c) => c.name).join(' e ')}
                </span>
              )}
            </span>
          </div>
        )}
      </div>

      {v.owesMe > 0 && v.iOwe > 0 && (
        <div className="bg-surface mt-2.5 flex h-[52px] items-center justify-between rounded-2xl px-4">
          <span className="text-label-2 text-[15px]">
            {v.net > 0
              ? `Acertando tudo, ${first} te passa`
              : v.net < 0
                ? 'Acertando tudo, você passa'
                : 'Acertando tudo'}
          </span>
          <span className="num text-[17px] font-bold">
            {v.net === 0 ? 'zera' : brl(Math.abs(v.net))}
          </span>
        </div>
      )}

      <div className="mt-3 grid grid-cols-[1.5fr_1fr] gap-2.5">
        {v.net < 0 ? (
          <Button
            variant="primary"
            onClick={() =>
              openEntry({ kind: 'transfer', personId: person.id, direction: 'out', amount: -v.net })
            }
          >
            Paguei {brl(-v.net)}
          </Button>
        ) : (
          <Button
            variant="primary"
            onClick={charge}
            disabled={v.net === 0 && s.monthLines.length === 0}
          >
            <MessageCircle size={18} aria-hidden /> Cobrar no WhatsApp
          </Button>
        )}
        <Button
          variant="secondary"
          onClick={() =>
            v.net < 0
              ? charge()
              : openEntry({
                  kind: 'transfer',
                  personId: person.id,
                  direction: 'in',
                  amount: Math.max(0, v.net),
                })
          }
        >
          {v.net < 0 ? 'Resumo' : 'Recebi'}
        </Button>
      </div>
    </>
  )

  return (
    <Page header={header}>
      {s.overdue > 0 && (
        <div className="bg-red-soft mb-3 rounded-2xl px-4 py-3">
          <p className="text-red-ink text-[15px] font-semibold">
            {brl(s.overdue)} de ciclos anteriores
          </p>
          <p className="text-red-ink text-[13px]">
            Ainda em aberto, já está somado no que {first} te deve.
          </p>
        </div>
      )}

      <PaperTitle
        action={due && <span className="text-ink-2 text-[13px]">vence {dateShort(due)}</span>}
      >
        Ciclo de {monthName(agenda.focus)}
      </PaperTitle>
      {!focusLines?.lines.length && (
        <p className="text-ink-2 py-3 text-[15px]">Nenhum gasto com {first} neste ciclo.</p>
      )}
      {focusLines?.lines.map((l, i) => (
        <LineRow
          key={`${l.occurrence.expense.id}-${l.occurrence.index}`}
          line={l}
          personId={person.id}
          last={i === focusLines.lines.length - 1}
        />
      ))}

      {s.transfers.length > 0 && (
        <>
          <div className="mt-6" />
          <PaperTitle>Pagamentos</PaperTitle>
          {s.transfers.slice(0, 8).map((t, i, arr) => (
            <TransferRow key={t.id} t={t} first={first ?? ''} last={i === arr.length - 1} />
          ))}
        </>
      )}

      {(s.futureOwesMe > 0 || s.futureIOwe > 0 || s.recurringNet !== 0) && (
        <>
          <div className="mt-6" />
          <PaperTitle>Depois deste ciclo</PaperTitle>
          {s.futureOwesMe > 0 && (
            <Row
              title="Parcelas que ainda vão cair"
              subtitle={s.endsIn ? `até ${monthName(s.endsIn)}` : undefined}
              trailing={<span className="text-green-ink">+ {brl(s.futureOwesMe)}</span>}
              last={!(s.futureIOwe > 0) && s.recurringNet === 0}
            />
          )}
          {s.futureIOwe > 0 && (
            <Row
              title="Parcelas que você ainda deve"
              trailing={<span className="text-orange-ink">{brl(s.futureIOwe)}</span>}
              last={s.recurringNet === 0}
            />
          )}
          {s.recurringNet !== 0 && (
            <Row
              title="Todo mês"
              subtitle="assinaturas e contas divididas"
              trailing={brl(Math.abs(s.recurringNet))}
              last
            />
          )}
        </>
      )}

      {previous.length > 0 && (
        <>
          <div className="mt-6" />
          <PaperTitle>Ciclos anteriores</PaperTitle>
          {previous.map((m, i) => (
            <PreviousMonth
              key={m.month}
              m={m}
              personId={person.id}
              open={openMonth === m.month}
              onToggle={() => setOpenMonth(openMonth === m.month ? null : m.month)}
              last={i === previous.length - 1}
            />
          ))}
        </>
      )}

      <PersonSheet person={editing ? person : null} onClose={() => setEditing(false)} />
    </Page>
  )
}

function LineRow({ line, last }: { line: PersonLine; personId?: ID; last: boolean }) {
  const { index, openEntry } = useStore()
  const o = line.occurrence
  const e = o.expense
  const card = e.cardId ? index.cardById.get(e.cardId) : undefined
  const where =
    e.method === 'credit' && card
      ? card.ownerId === null
        ? `seu ${card.name}`
        : card.name
      : METHOD_LABEL[e.method]
  const inst = installmentText(o)
  return (
    <Row
      onClick={() => openEntry({ kind: 'expense', id: e.id })}
      leading={
        <RowIcon
          bg={line.value < 0 ? 'var(--lavender-fill)' : undefined}
          color={line.value < 0 ? 'var(--lavender-ink)' : undefined}
        >
          <CategoryIcon category={e.category} size={20} />
        </RowIcon>
      }
      title={e.description}
      subtitle={[where, dateShort(e.date), inst].filter(Boolean).join(', ')}
      trailing={brl(Math.abs(line.value))}
      trailingSub={
        line.value < 0 ? (
          <span className="text-orange-ink font-semibold">você deve</span>
        ) : o.settled ? (
          <span className="text-green-ink font-semibold">já acertada</span>
        ) : undefined
      }
      last={last}
    />
  )
}

function TransferRow({ t, first, last }: { t: Transfer; first: string; last: boolean }) {
  const { openEntry } = useStore()
  const received = t.direction === 'in'
  return (
    <Row
      onClick={() => openEntry({ kind: 'transfer', id: t.id })}
      leading={
        <RowIcon
          bg={received ? 'var(--green-fill)' : 'var(--lavender-fill)'}
          color={received ? 'var(--green-ink)' : 'var(--lavender-ink)'}
        >
          {received ? (
            <Check size={20} strokeWidth={2.4} />
          ) : (
            <ArrowUpRight size={20} strokeWidth={2.2} />
          )}
        </RowIcon>
      }
      title={received ? `${first} te pagou` : `Você pagou ${first}`}
      subtitle={[dateShort(t.date), t.note].filter(Boolean).join(', ')}
      trailing={
        <span className={received ? 'text-green-ink' : ''}>
          {received ? '− ' : ''}
          {brl(t.amount)}
        </span>
      }
      trailingSub={
        <span className="text-ink-2">
          {received ? 'abateu da dívida' : 'abateu do que você deve'}
        </span>
      }
      last={last}
    />
  )
}

function PreviousMonth({
  m,
  personId,
  open,
  onToggle,
  last,
}: {
  m: PersonMonth
  personId: ID
  open: boolean
  onToggle: () => void
  last: boolean
}) {
  const net = m.owesMe - m.iOwe
  return (
    <>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className={cx(
          'flex w-full items-center gap-3 py-3 text-left',
          !(last || open) && 'border-paper-sep border-b',
        )}
      >
        <span className="flex-1 text-[16px] font-semibold">Ciclo de {monthName(m.month)}</span>
        <span className="num text-[15px] font-semibold">{brl(Math.abs(net))}</span>
        <span className="text-ink-2 text-[13px]">{net >= 0 ? 'te devia' : 'você devia'}</span>
        <ChevronDown
          size={18}
          className={cx('text-ink-3 transition', open && 'rotate-180')}
          aria-hidden
        />
      </button>
      {open && (
        <div className={cx('pl-2', !last && 'border-paper-sep border-b')}>
          {m.lines.map((l, i) => (
            <LineRow
              key={`${l.occurrence.expense.id}-${l.occurrence.index}`}
              line={l}
              personId={personId}
              last={i === m.lines.length - 1}
            />
          ))}
        </div>
      )}
    </>
  )
}

/* ================================================================== */
/* Cadastro de pessoa                                                  */
/* ================================================================== */

export function PersonSheet({
  person,
  onClose,
}: {
  person: Person | 'new' | null
  onClose: () => void
}) {
  const editing = person && person !== 'new' ? person : undefined
  return (
    <Sheet open={!!person} onClose={onClose} title={editing ? 'Editar pessoa' : 'Nova pessoa'}>
      {person && <PersonForm key={editing?.id ?? 'new'} person={editing} onClose={onClose} />}
    </Sheet>
  )
}

function PersonForm({ person, onClose }: { person?: Person; onClose: () => void }) {
  const { data, toast } = useStore()
  const navigate = useNavigate()
  const [name, setName] = useState(person?.name ?? '')
  const [phone, setPhone] = useState(person?.phone ?? '')
  const [color, setColor] = useState(
    person?.color ?? PERSON_COLORS[data.people.length % PERSON_COLORS.length]!,
  )
  const [error, setError] = useState('')

  return (
    <form
      className="space-y-5"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!name.trim()) return setError('Digite o nome.')
        const saved = await savePerson({
          id: person?.id,
          name,
          phone,
          color,
          note: person?.note ?? '',
        })
        onClose()
        toast(person ? 'Pessoa atualizada' : `${saved.name} adicionada`)
      }}
    >
      <TourHint step="pessoa">
        Escreva o nome. O celular é opcional: serve para mandar a cobrança pelo WhatsApp depois.
      </TourHint>
      <div className="flex justify-center">
        <Avatar name={name || '?'} color={color} size={64} />
      </div>
      <div>
        <Label htmlFor="p-name">Nome</Label>
        <input
          id="p-name"
          className="field"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoFocus={!person}
          placeholder="Ex.: Mãe, João"
        />
      </div>
      <div>
        <Label htmlFor="p-phone" hint="para cobrar no WhatsApp">
          Celular
        </Label>
        <input
          id="p-phone"
          className="field num"
          type="tel"
          inputMode="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="(21) 99999-9999"
        />
      </div>
      <div>
        <Label>Cor</Label>
        <div className="flex flex-wrap gap-2.5">
          {PERSON_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`Cor ${c}`}
              aria-pressed={color === c}
              onClick={() => setColor(c)}
              className={cx(
                'size-9 rounded-full',
                color === c && 'ring-label ring-2 ring-offset-2 ring-offset-[var(--surface)]',
              )}
              style={{ background: c }}
            />
          ))}
        </div>
      </div>
      <ErrorNote>{error}</ErrorNote>
      <Button type="submit" variant="primary" size="lg">
        {person ? 'Salvar' : 'Adicionar pessoa'}
      </Button>
      {person && (
        <div className="flex justify-center">
          <Button
            variant="danger"
            onClick={async () => {
              const r = await deletePerson(person.id)
              if (!r.ok)
                return setError(
                  `${person.name} aparece em ${r.usage} lançamento(s). Apague esses lançamentos antes.`,
                )
              onClose()
              navigate('/pessoas')
              toast('Pessoa apagada')
            }}
          >
            Apagar pessoa
          </Button>
        </div>
      )}
    </form>
  )
}

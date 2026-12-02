import { useEffect, useState, type CSSProperties } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Minus, PiggyBank, Plus } from 'lucide-react'
import { useStore } from '@/app/store'
import { currentInvoiceMonth } from '@/domain/agenda'
import { invoiceFor, limitUsed } from '@/domain/ledger'
import { boxViews, type BoxView } from '@/domain/savings'
import { SWATCHES } from '@/domain/categories'
import type { Card } from '@/domain/types'
import { deleteBox, moveBox, saveBox } from '@/db/repo'
import { brl, sumCents, type Cents } from '@/lib/money'
import { dateShort, monthName, todayKey, type DateKey } from '@/lib/dates'
import { Page, PaperTitle, TopBar } from '@/components/Shell'
import { CardSwatch } from '@/components/CardFace'
import {
  BigAmount,
  Button,
  ErrorNote,
  Label,
  Meter,
  MoneyInput,
  Sheet,
  cx,
  textOn,
} from '@/components/ui'

type Action =
  { kind: 'new' } | { kind: 'edit'; view: BoxView } | { kind: 'in' | 'out'; view: BoxView }

/** Carteira: o dinheiro guardado (cofrinhos) e o crédito dos seus cartões, como no app do banco. */
export default function Wallet() {
  const { data, today, index } = useStore()
  const [action, setAction] = useState<Action | null>(null)
  const [params, setParams] = useSearchParams()
  // atalho "Guardar" do Início: abre direto (ou cria o primeiro cofrinho)
  useEffect(() => {
    if (params.get('acao') !== 'guardar') return
    const first = boxViews(data)[0]
    setParams({}, { replace: true })
    const t = setTimeout(() => setAction(first ? { kind: 'in', view: first } : { kind: 'new' }), 0)
    return () => clearTimeout(t)
  }, [params, setParams, data])
  const boxes = boxViews(data)
  const cash = sumCents(boxes.map((b) => b.balance))

  const myCards = data.cards.filter((c) => c.ownerId === null && !c.archived)
  const credit = myCards.map((card) => {
    const month = currentInvoiceMonth(data, card, today)
    const inv = invoiceFor(data, card, month, today)
    const used = card.limit ? limitUsed(data, card, month) : 0
    return { card, inv, used, available: card.limit ? Math.max(0, card.limit - used) : null }
  })
  const withLimit = credit.filter((c) => c.card.limit)
  const limitTotal = sumCents(withLimit.map((c) => c.card.limit ?? 0))
  const usedTotal = sumCents(withLimit.map((c) => c.used))
  const availableTotal = Math.max(0, limitTotal - usedTotal)
  const otherCards = data.cards.filter((c) => c.ownerId !== null && !c.archived)

  const header = (
    <>
      <TopBar />
      <h1 className="mt-3 text-[34px] leading-[41px] font-bold tracking-[-0.6px] lg:mt-0">
        Carteira
      </h1>

      <section className="bg-surface mt-4 rounded-[24px] p-5">
        <p className="text-label-2 flex items-center gap-2 text-[14px]">
          <PiggyBank size={16} aria-hidden /> Caixa total
        </p>
        <BigAmount value={cash} size={44} />
        <p className="text-label-2 mt-0.5 text-[13px]">
          {boxes.length
            ? `Guardado em ${boxes.length} ${boxes.length === 1 ? 'cofrinho' : 'cofrinhos'}`
            : 'Crie um cofrinho para anotar o que você já tem guardado.'}
        </p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button
            variant="primary"
            disabled={!boxes.length}
            onClick={() => boxes[0] && setAction({ kind: 'in', view: boxes[0] })}
          >
            <Plus size={18} aria-hidden /> Guardar
          </Button>
          <Button
            disabled={!boxes.length}
            onClick={() => boxes[0] && setAction({ kind: 'out', view: boxes[0] })}
          >
            <Minus size={18} aria-hidden /> Tirar
          </Button>
        </div>
      </section>

      <section className="bg-surface mt-3 rounded-[24px] p-5">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-label-2 text-[14px]">Crédito disponível</p>
          {limitTotal > 0 && <p className="text-label-2 text-[13px]">de {brl(limitTotal)}</p>}
        </div>
        {limitTotal > 0 ? (
          <>
            <BigAmount value={availableTotal} size={32} />
            <div className="mt-3">
              <Meter
                value={usedTotal}
                max={limitTotal}
                color="var(--lavender)"
                track="var(--surface-3)"
              />
            </div>
            <p className="text-label-2 mt-2 text-[13px]">
              {brl(usedTotal)} usado, já contando as parcelas que ainda vão cair.
            </p>
          </>
        ) : (
          <p className="text-label-2 mt-1 text-[14px]">
            Coloque o limite nos seus cartões (em Faturas, no lápis do cartão) para ver aqui quanto
            ainda dá para usar.
          </p>
        )}
      </section>
    </>
  )

  return (
    <Page header={header}>
      <PaperTitle
        action={
          <button
            type="button"
            onClick={() => setAction({ kind: 'new' })}
            data-tour="add-box"
            className="text-link flex items-center gap-1 text-[15px] font-semibold"
          >
            <Plus size={16} aria-hidden /> Cofrinho
          </button>
        }
      >
        Cofrinhos
      </PaperTitle>
      {boxes.length === 0 ? (
        <button
          type="button"
          onClick={() => setAction({ kind: 'new' })}
          className="border-paper-sep text-ink-2 hover:text-ink mt-2 flex w-full flex-col items-center gap-1 rounded-[20px] border-2 border-dashed px-4 py-8 text-center"
        >
          <PiggyBank size={26} aria-hidden />
          <span className="text-ink text-[16px] font-semibold">Criar cofrinho</span>
          <span className="max-w-[36ch] text-[14px]">
            Caixa, reserva de emergência, viagem… Anote quanto já tem guardado e vá somando.
          </span>
        </button>
      ) : (
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          {boxes.map((v) => (
            <BoxCard
              key={v.box.id}
              view={v}
              onAction={(kind) =>
                setAction(kind === 'edit' ? { kind, view: v } : { kind, view: v })
              }
            />
          ))}
        </div>
      )}

      <div className="mt-8">
        <PaperTitle>Seus cartões</PaperTitle>
      </div>
      {credit.length === 0 && (
        <p className="text-ink-2 py-2 text-[15px]">Nenhum cartão seu ainda.</p>
      )}
      <div className="mt-2 grid gap-3 sm:grid-cols-2">
        {credit.map((c) => (
          <CreditCard key={c.card.id} {...c} />
        ))}
      </div>

      {otherCards.length > 0 && (
        <>
          <div className="mt-8">
            <PaperTitle>Cartões de outras pessoas</PaperTitle>
          </div>
          {otherCards.map((card: Card, i) => {
            const owner = index.personById.get(card.ownerId!)
            const month = currentInvoiceMonth(data, card, today)
            const inv = invoiceFor(data, card, month, today)
            return (
              <Link
                key={card.id}
                to={`/faturas/${card.id}?m=${month}`}
                className={cx(
                  'flex items-center gap-3 py-3',
                  i < otherCards.length - 1 && 'border-paper-sep border-b',
                )}
              >
                <CardSwatch color={card.color} outline />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">
                    {card.name} de {owner?.name ?? '?'}
                  </span>
                  <span className="text-ink-2 block text-[13px]">
                    fatura de {monthName(month)}
                    {inv.dueDate ? `, vence ${dateShort(inv.dueDate)}` : ''}
                  </span>
                </span>
                <span className="num font-semibold">{brl(inv.total)}</span>
              </Link>
            )
          })}
        </>
      )}

      <BoxSheet action={action} onClose={() => setAction(null)} boxes={boxes} />
    </Page>
  )
}

function BoxCard({
  view,
  onAction,
}: {
  view: BoxView
  onAction: (k: 'in' | 'out' | 'edit') => void
}) {
  const { box, balance, progress, moves } = view
  const fg = textOn(box.color)
  const last = moves[0]
  return (
    <div
      className="rounded-[22px] p-4"
      style={{ background: box.color, color: fg } as CSSProperties}
    >
      <button
        type="button"
        onClick={() => onAction('edit')}
        className="block w-full text-left"
        aria-label={`Editar ${box.name}`}
      >
        <span className="flex items-center justify-between gap-2">
          <span className="truncate text-[16px] font-bold">{box.name}</span>
          <PiggyBank size={18} aria-hidden className="shrink-0 opacity-70" />
        </span>
        <span className="num mt-2 block text-[28px] leading-8 font-bold tracking-[-0.6px]">
          {brl(balance)}
        </span>
        {progress !== null && box.goal ? (
          <span className="mt-2 block">
            <span
              className="block h-1.5 overflow-hidden rounded-full"
              style={{
                background: fg === '#FFFFFF' ? 'rgb(255 255 255 / 0.25)' : 'rgb(10 10 10 / 0.12)',
              }}
            >
              <span
                className="block h-full rounded-full"
                style={{ width: `${progress * 100}%`, background: fg }}
              />
            </span>
            <span className="mt-1 block text-[12px] opacity-75">
              {Math.round(progress * 100)}% da meta de {brl(box.goal)}
            </span>
          </span>
        ) : (
          <span className="mt-1 block text-[12px] opacity-75">
            {last
              ? `${last.amount > 0 ? 'guardou' : 'tirou'} ${brl(Math.abs(last.amount))} em ${dateShort(last.date)}`
              : 'sem movimentos'}
          </span>
        )}
      </button>
      <span className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onAction('in')}
          className="flex h-9 items-center justify-center gap-1 rounded-full text-[14px] font-semibold"
          style={{
            background: fg === '#FFFFFF' ? 'rgb(255 255 255 / 0.2)' : 'rgb(10 10 10 / 0.1)',
          }}
        >
          <Plus size={15} aria-hidden /> Guardar
        </button>
        <button
          type="button"
          onClick={() => onAction('out')}
          disabled={balance <= 0}
          className="flex h-9 items-center justify-center gap-1 rounded-full text-[14px] font-semibold disabled:opacity-40"
          style={{
            background: fg === '#FFFFFF' ? 'rgb(255 255 255 / 0.2)' : 'rgb(10 10 10 / 0.1)',
          }}
        >
          <Minus size={15} aria-hidden /> Tirar
        </button>
      </span>
    </div>
  )
}

function CreditCard({
  card,
  inv,
  used,
  available,
}: {
  card: Card
  inv: ReturnType<typeof invoiceFor>
  used: Cents
  available: Cents | null
}) {
  const fg = textOn(card.color)
  const best = card.closingDay ? (card.closingDay % 31) + 1 : null
  return (
    <Link
      to={`/faturas/${card.id}?m=${inv.month}`}
      className="bg-fill hover:bg-fill/70 block overflow-hidden rounded-[22px] transition-colors"
    >
      <span
        className="flex items-center justify-between gap-3 px-4 py-3"
        style={{ background: card.color, color: fg }}
      >
        <span className="truncate text-[16px] font-bold">{card.name}</span>
        {card.limit ? (
          <span className="text-[13px] font-semibold opacity-80">limite {brl(card.limit)}</span>
        ) : null}
      </span>
      <span className="block px-4 pt-3 pb-4">
        <span className="text-ink-2 flex items-center gap-2 text-[13px]">
          Fatura de {monthName(inv.month)}
          {inv.status === 'vencida' && <span className="text-red-ink font-semibold">atrasada</span>}
          {inv.status === 'paga' && <span className="text-green-ink font-semibold">paga</span>}
        </span>
        <span className="num block text-[22px] font-bold">{brl(inv.open || inv.total)}</span>
        <span className="text-ink-2 block text-[13px]">
          sua parte {brl(inv.mine)}
          {inv.dueDate ? `, vence ${dateShort(inv.dueDate)}` : ''}
        </span>
        {card.limit && available !== null ? (
          <span className="mt-3 block">
            <Meter value={used} max={card.limit} color={card.color} />
            <span className="mt-1.5 flex justify-between text-[12px]">
              <span className="text-ink-2">usado {brl(used)}</span>
              <span className="font-semibold">disponível {brl(available)}</span>
            </span>
          </span>
        ) : null}
        <span className="text-ink-2 mt-2 block text-[12px]">
          {card.closingDay ? `Fecha dia ${card.closingDay}` : 'Fechamento não informado'}
          {card.dueDay ? `, vence dia ${card.dueDay}` : ''}
          {best ? `. Melhor dia de compra: ${best}` : ''}
        </span>
      </span>
    </Link>
  )
}

function BoxSheet({
  action,
  onClose,
  boxes,
}: {
  action: Action | null
  onClose: () => void
  boxes: BoxView[]
}) {
  const title = !action
    ? ''
    : action.kind === 'new'
      ? 'Novo cofrinho'
      : action.kind === 'edit'
        ? 'Editar cofrinho'
        : action.kind === 'in'
          ? 'Guardar dinheiro'
          : 'Tirar dinheiro'
  return (
    <Sheet open={!!action} onClose={onClose} title={title}>
      {action &&
        (action.kind === 'new' || action.kind === 'edit' ? (
          <BoxForm
            key={action.kind === 'edit' ? action.view.box.id : 'new'}
            view={action.kind === 'edit' ? action.view : undefined}
            onClose={onClose}
          />
        ) : (
          <MoveForm
            key={action.kind + action.view.box.id}
            dir={action.kind}
            start={action.view}
            boxes={boxes}
            onClose={onClose}
          />
        ))}
    </Sheet>
  )
}

function BoxForm({ view, onClose }: { view?: BoxView; onClose: () => void }) {
  const { data, toast } = useStore()
  const box = view?.box
  const [name, setName] = useState(box?.name ?? '')
  const [color, setColor] = useState(box?.color ?? SWATCHES[data.savings.length % SWATCHES.length]!)
  const [goal, setGoal] = useState<Cents>(box?.goal ?? 0)
  const [start, setStart] = useState<Cents>(0)
  const [error, setError] = useState('')
  return (
    <form
      className="space-y-5"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!name.trim()) return setError('Dê um nome para o cofrinho.')
        const saved = await saveBox({
          id: box?.id,
          name,
          color,
          goal: goal > 0 ? goal : null,
          note: box?.note ?? '',
          archived: false,
        })
        if (!box && start > 0) await moveBox(saved.id, start, todayKey(), 'saldo inicial')
        onClose()
        toast(box ? 'Cofrinho atualizado' : `Cofrinho ${saved.name} criado`)
      }}
    >
      <div>
        <Label htmlFor="box-name">Nome</Label>
        <input
          id="box-name"
          className="field"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoFocus={!box}
          placeholder="Ex.: Caixa, Reserva, Viagem"
        />
      </div>
      {!box && (
        <div>
          <Label htmlFor="box-start" hint="opcional">
            Quanto já tem guardado
          </Label>
          <MoneyInput
            id="box-start"
            value={start}
            onChange={setStart}
            ariaLabel="Quanto já tem guardado"
          />
        </div>
      )}
      <div>
        <Label htmlFor="box-goal" hint="opcional">
          Meta
        </Label>
        <MoneyInput id="box-goal" value={goal} onChange={setGoal} ariaLabel="Meta" />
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
        {box ? 'Salvar' : 'Criar cofrinho'}
      </Button>
      {box && (
        <div className="flex justify-center">
          <Button
            variant="danger"
            onClick={async () => {
              await deleteBox(box.id)
              onClose()
              toast('Cofrinho apagado')
            }}
          >
            Apagar cofrinho
          </Button>
        </div>
      )}
    </form>
  )
}

function MoveForm({
  dir,
  start,
  boxes,
  onClose,
}: {
  dir: 'in' | 'out'
  start: BoxView
  boxes: BoxView[]
  onClose: () => void
}) {
  const { toast } = useStore()
  const [boxId, setBoxId] = useState(start.box.id)
  const [amount, setAmount] = useState<Cents>(0)
  const [date, setDate] = useState<DateKey>(todayKey())
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const current = boxes.find((b) => b.box.id === boxId) ?? start
  return (
    <form
      className="space-y-5"
      onSubmit={async (e) => {
        e.preventDefault()
        if (amount <= 0) return setError('Digite o valor.')
        if (dir === 'out' && amount > current.balance)
          return setError(`O ${current.box.name} só tem ${brl(current.balance)}.`)
        await moveBox(boxId, dir === 'in' ? amount : -amount, date, note)
        onClose()
        toast(
          dir === 'in'
            ? `${brl(amount)} guardado no ${current.box.name}`
            : `${brl(amount)} tirado do ${current.box.name}`,
        )
      }}
    >
      <MoneyInput hero value={amount} onChange={setAmount} autoFocus ariaLabel="Valor" />
      <div>
        <p className="text-label-2 mb-2 text-[13px]">
          {dir === 'in' ? 'Em qual cofrinho' : 'De qual cofrinho'}
        </p>
        <div className="flex flex-wrap gap-2">
          {boxes.map((b) => (
            <button
              key={b.box.id}
              type="button"
              aria-pressed={boxId === b.box.id}
              onClick={() => setBoxId(b.box.id)}
              className={cx(
                'flex h-10 items-center gap-2 rounded-full px-3 text-[15px] font-semibold',
                boxId === b.box.id ? 'bg-label text-bg' : 'bg-surface-2 text-label-2',
              )}
            >
              <span
                className="size-3 rounded-full"
                style={{ background: b.box.color }}
                aria-hidden
              />
              {b.box.name}
              <span className="num font-normal opacity-70">{brl(b.balance)}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label htmlFor="mv-date">Data</Label>
          <input
            id="mv-date"
            type="date"
            className="field"
            value={date}
            onChange={(e) => e.target.value && setDate(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="mv-note">Observação</Label>
          <input
            id="mv-note"
            className="field"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Opcional"
          />
        </div>
      </div>
      <ErrorNote>{error}</ErrorNote>
      <Button type="submit" variant="primary" size="lg">
        {dir === 'in' ? 'Guardar' : 'Tirar'}
      </Button>
    </form>
  )
}

import { Link } from 'react-router'
import type { Invoice } from '@/domain/ledger'
import { invoiceStatusText } from '@/domain/agenda'
import { brl } from '@/lib/money'
import { dateShort, monthName } from '@/lib/dates'
import type { CSSProperties } from 'react'
import { Sparkline } from './charts'
import { cx, textOn } from './ui'

/** Cartão grande, com a fatura da vez. */
export function CardFace({
  invoice,
  today,
  to,
  className,
}: {
  invoice: Invoice
  today: string
  to?: string
  className?: string
}) {
  const { card } = invoice
  const fg = textOn(card.color)
  const status = invoiceStatusText(invoice, today)
  const body = (
    <>
      <span className="flex items-center justify-between gap-2">
        <span className="truncate text-[17px] font-bold">{card.name}</span>
        <span
          className="shrink-0 rounded-full px-2.5 py-1 text-[12px] font-semibold"
          style={{
            background: fg === '#FFFFFF' ? 'rgb(255 255 255 / 0.18)' : 'rgb(10 10 10 / 0.1)',
          }}
        >
          {status.text}
        </span>
      </span>
      <span>
        <span className="block text-[13px] font-medium opacity-70">
          Fatura de {monthName(invoice.month)}
        </span>
        <span className="num block text-[30px] leading-9 font-bold tracking-[-0.8px]">
          {brl(invoice.open || invoice.total).replace(/,(\d\d)$/, '')}
          <span className="text-[20px] opacity-55">
            {brl(invoice.open || invoice.total).match(/,\d\d$/)?.[0]}
          </span>
        </span>
      </span>
      <span className="flex justify-between gap-2 text-[13px]">
        <span>
          <span className="opacity-70">sua parte </span>
          <b className="num font-semibold">{brl(invoice.mine)}</b>
        </span>
        {invoice.dueDate && (
          <span className="font-semibold">vence {dateShort(invoice.dueDate)}</span>
        )}
      </span>
    </>
  )
  const cls = cx(
    'flex h-[182px] w-[296px] shrink-0 flex-col justify-between rounded-[24px] p-5 transition active:scale-[0.98]',
    className,
  )
  const style = { background: card.color, color: fg }
  return to ? (
    <Link to={to} className={cls} style={style}>
      {body}
    </Link>
  ) : (
    <div className={cls} style={style}>
      {body}
    </div>
  )
}

/** Cartão do painel do computador: fatura da vez, vencimento, parte dos outros e as últimas faturas. */
export function CardTile({
  invoice,
  today,
  to,
  trend,
  index = 0,
}: {
  invoice: Invoice
  today: string
  to: string
  trend: number[]
  index?: number
}) {
  const { card } = invoice
  const fg = textOn(card.color)
  const st = invoiceStatusText(invoice, today)
  const value = brl(invoice.open || invoice.total)
  return (
    <Link
      to={to}
      className="lift anim-rise flex min-h-[196px] min-w-0 flex-col justify-between rounded-[22px] p-5"
      style={{ background: card.color, color: fg, '--i': index } as CSSProperties}
    >
      <span className="flex items-center justify-between gap-2">
        <span className="truncate text-[17px] font-bold">{card.name}</span>
        <span
          className="shrink-0 rounded-full px-2.5 py-1 text-[12px] font-semibold"
          style={{
            background: fg === '#FFFFFF' ? 'rgb(255 255 255 / 0.18)' : 'rgb(10 10 10 / 0.1)',
          }}
        >
          {st.text}
        </span>
      </span>
      <span>
        <span className="block text-[13px] opacity-70">Fatura de {monthName(invoice.month)}</span>
        <span className="num block text-[32px] leading-10 font-bold tracking-[-0.8px]">
          {value.replace(/,\d\d$/, '')}
          <span className="text-[20px] opacity-55">{value.match(/,\d\d$/)?.[0]}</span>
        </span>
      </span>
      <span className="flex items-end justify-between gap-3">
        <span className="min-w-0 text-[13px] leading-[18px]">
          {invoice.dueDate && (
            <span className="block font-semibold">vence {dateShort(invoice.dueDate)}</span>
          )}
          {invoice.others > 0 && (
            <span className="block truncate opacity-70">
              {brl(invoice.others)} de outras pessoas
            </span>
          )}
        </span>
        <Sparkline values={trend} color={fg} />
      </span>
    </Link>
  )
}

/** Retângulo pequeno com a cor do cartão (listas e escolhas). */
export function CardSwatch({ color, outline }: { color: string; outline?: boolean }) {
  return (
    <span
      aria-hidden
      className="inline-block h-[14px] w-[22px] shrink-0 rounded-[4px]"
      style={outline ? { boxShadow: `inset 0 0 0 1.5px ${color}` } : { background: color }}
    />
  )
}

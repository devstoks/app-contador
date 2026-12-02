import { brl, type Cents } from '@/lib/money'
import { monthShort, type MonthKey } from '@/lib/dates'
import { cx } from './ui'

export interface Segment {
  key: string
  value: Cents
  color: string
  label: string
}

/** Barra de composição: de onde vem o total (cada fatura, cada acerto). */
export function CompositionBar({
  segments,
  showValues,
  className,
}: {
  segments: Segment[]
  showValues?: boolean
  className?: string
}) {
  const total = segments.reduce((s, x) => s + Math.max(0, x.value), 0)
  if (total <= 0) return null
  const visible = segments.filter((s) => s.value > 0)
  return (
    <div className={className}>
      <div
        className="flex h-2.5 gap-[2px]"
        role="img"
        aria-label={visible.map((s) => `${s.label}: ${brl(s.value)}`).join(', ')}
      >
        {visible.map((s, i) => (
          <div
            key={s.key}
            title={`${s.label}: ${brl(s.value)}`}
            className={cx(
              'h-full min-w-[6px]',
              i === 0 ? 'rounded-l-[5px]' : 'rounded-l-[2px]',
              i === visible.length - 1 ? 'rounded-r-[5px]' : 'rounded-r-[2px]',
            )}
            style={{ flexGrow: s.value, flexBasis: 0, background: s.color }}
          />
        ))}
      </div>
      <ul className="text-label-2 mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
        {visible.map((s) => (
          <li key={s.key} className="flex items-center gap-1.5">
            <span className="size-2 rounded-full" style={{ background: s.color }} aria-hidden />
            {s.label}
            {showValues && <span className="text-label num font-semibold">{brl(s.value)}</span>}
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Colunas dos últimos ciclos. Toque numa coluna para ver aquele ciclo. */
export function CycleBars({
  data,
  selected,
  onSelect,
}: {
  data: { month: MonthKey; value: Cents }[]
  selected: MonthKey
  onSelect?: (m: MonthKey) => void
}) {
  const max = Math.max(1, ...data.map((d) => d.value))
  const H = 88
  return (
    <figure
      className="m-0 grid h-[118px] items-end"
      style={{ gridTemplateColumns: `repeat(${data.length}, minmax(0, 1fr))` }}
      aria-label="Sua parte nos últimos ciclos"
    >
      {data.map((d) => {
        const on = d.month === selected
        const h = d.value > 0 ? Math.max(4, Math.round((d.value / max) * H)) : 2
        const name = monthShort(d.month).split('/')[0]
        return (
          <button
            key={d.month}
            type="button"
            onClick={() => onSelect?.(d.month)}
            aria-pressed={on}
            aria-label={`${name}: ${brl(d.value)}`}
            title={`${name}: ${brl(d.value)}`}
            className="group relative flex h-full flex-col items-center justify-end gap-1.5"
          >
            {on && (
              <span
                className="num text-ink absolute rounded-full bg-[#F5F5F7] px-[7px] py-[2px] text-[12px] font-semibold whitespace-nowrap"
                style={{ bottom: h + 30 }}
              >
                {brl(d.value).replace(/,\d\d$/, '')}
              </span>
            )}
            <span
              className={cx(
                'w-7 rounded-t-[4px] transition-colors',
                on ? 'bg-lime' : 'bg-surface-3 group-hover:bg-[#48484A]',
              )}
              style={{ height: h }}
            />
            <span
              className={cx(
                'text-[12px] leading-4',
                on ? 'text-label font-semibold' : 'text-label-2',
              )}
            >
              {name}
            </span>
          </button>
        )
      })}
    </figure>
  )
}

/** Linha pequena com área, para mostrar a tendência das últimas faturas no cartão. */
export function Sparkline({
  values,
  color = 'currentColor',
  width = 96,
  height = 30,
}: {
  values: number[]
  color?: string
  width?: number
  height?: number
}) {
  if (values.length < 2) return null
  const max = Math.max(1, ...values)
  const step = width / (values.length - 1)
  const pts = values.map((v, i) => [i * step, height - 3 - (v / max) * (height - 6)] as const)
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
  const area = `${line} L${width},${height} L0,${height} Z`
  const last = pts[pts.length - 1]!
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden
      className="overflow-visible"
    >
      <path d={area} fill={color} opacity={0.16} />
      <path
        d={line}
        fill="none"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={last[0]} cy={last[1]} r={2.6} fill={color} />
    </svg>
  )
}

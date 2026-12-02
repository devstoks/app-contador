import {
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from 'react'
import { Link } from 'react-router'
import { ChevronRight } from 'lucide-react'
import { brl, brlPlain, type Cents } from '@/lib/money'
import { addMonths, currentMonth, monthLong, monthDiff, type MonthKey } from '@/lib/dates'

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

/** Preto ou branco, o que ler melhor em cima da cor. */
export function textOn(hex: string): string {
  const h = hex.replace('#', '')
  const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h.padEnd(6, '0')
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255)
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  const L = 0.2126 * lin(r ?? 0) + 0.7152 * lin(g ?? 0) + 0.0722 * lin(b ?? 0)
  return L > 0.36 ? '#0A0A0A' : '#FFFFFF'
}

/* ---------------- botões ---------------- */

type Variant = 'primary' | 'secondary' | 'dark' | 'paper' | 'danger' | 'ghost'
const variants: Record<Variant, string> = {
  primary: 'bg-lime text-on-lime active:brightness-95',
  secondary: 'bg-surface-2 text-label active:bg-surface-3',
  dark: 'bg-label text-bg active:opacity-85',
  paper: 'bg-fill text-ink active:bg-paper-sep',
  danger: 'text-red active:bg-red-soft',
  ghost: 'text-lime active:opacity-70',
}

export function Button({
  variant = 'secondary',
  size = 'md',
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant
  size?: 'sm' | 'md' | 'lg'
}) {
  return (
    <button
      type="button"
      {...props}
      className={cx(
        'inline-flex items-center justify-center gap-2 font-semibold whitespace-nowrap transition select-none disabled:pointer-events-none disabled:opacity-40',
        size === 'sm' && 'h-9 rounded-full px-4 text-[15px]',
        size === 'md' && 'h-12 rounded-2xl px-5 text-[16px]',
        size === 'lg' && 'h-[54px] w-full rounded-[18px] px-6 text-[17px]',
        variants[variant],
        className,
      )}
    />
  )
}

export function IconButton({
  label,
  tone = 'dark',
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; tone?: 'dark' | 'paper' | 'bare' }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...props}
      className={cx(
        'inline-grid size-10 shrink-0 place-items-center rounded-full transition',
        tone === 'dark' && 'bg-surface text-label active:bg-surface-2',
        tone === 'paper' && 'bg-fill text-ink active:bg-paper-sep',
        tone === 'bare' && 'text-label-2 active:bg-surface',
        className,
      )}
    />
  )
}

/** "‹ Voltar" no estilo do iPhone. */
export function BackLink({ to, label }: { to: string; label: string }) {
  return (
    <Link
      to={to}
      className="text-lime -ml-1.5 inline-flex h-11 items-center gap-0.5 text-[17px] active:opacity-60"
    >
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
        <path
          d="m15 18-6-6 6-6"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {label}
    </Link>
  )
}

/* ---------------- escolhas ---------------- */

export function Chip({
  active,
  children,
  look = 'ring',
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean; look?: 'ring' | 'fill' }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      {...props}
      className={cx(
        'inline-flex h-11 shrink-0 items-center gap-2 rounded-[14px] px-3.5 text-[15px] font-semibold whitespace-nowrap transition',
        !active && 'bg-surface-2 text-label-2 active:bg-surface-3',
        active && look === 'ring' && 'bg-surface-2 text-label shadow-[inset_0_0_0_2px_var(--lime)]',
        active && look === 'fill' && 'bg-label text-bg',
        className,
      )}
    >
      {children}
    </button>
  )
}

/** Controle segmentado do iOS. */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className,
  label,
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: ReactNode }[]
  className?: string
  label?: string
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cx('bg-surface-2 grid gap-0.5 rounded-[10px] p-[3px]', className)}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            'h-8 truncate rounded-[8px] px-2 text-[14px] font-semibold transition',
            value === o.value ? 'bg-[var(--seg)] text-label shadow-sm' : 'text-label-2',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Switch({
  checked,
  onChange,
  label,
  hint,
  disabled,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  label: ReactNode
  hint?: ReactNode
  disabled?: boolean
}) {
  const id = useId()
  return (
    <label
      htmlFor={id}
      className={cx(
        'flex min-h-12 cursor-pointer items-center justify-between gap-4 py-1',
        disabled && 'pointer-events-none opacity-40',
      )}
    >
      <span className="min-w-0">
        <span className="block text-[16px]">{label}</span>
        {hint && <span className="text-label-2 block text-[13px]">{hint}</span>}
      </span>
      <span className="relative inline-flex shrink-0">
        <input
          id={id}
          type="checkbox"
          className="peer sr-only"
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span className="bg-surface-3 peer-checked:bg-lime peer-focus-visible:outline-lime h-[31px] w-[51px] rounded-full transition peer-focus-visible:outline-2" />
        <span className="absolute top-[2px] left-[2px] size-[27px] rounded-full bg-white shadow transition peer-checked:translate-x-5" />
      </span>
    </label>
  )
}

/* ---------------- formulário ---------------- */

export function Label({
  children,
  hint,
  htmlFor,
}: {
  children: ReactNode
  hint?: ReactNode
  htmlFor?: string
}) {
  return (
    <label
      htmlFor={htmlFor}
      className="text-label-2 mb-2 flex items-baseline justify-between gap-3 text-[13px]"
    >
      <span>{children}</span>
      {hint && <span className="text-label-3">{hint}</span>}
    </label>
  )
}

/**
 * Dinheiro como nos apps de banco: você digita só números
 * e os centavos se ajustam sozinhos (1 → 0,01 → 0,12 → 1,23…).
 */
export function MoneyInput({
  value,
  onChange,
  autoFocus,
  hero,
  id,
  ariaLabel,
}: {
  value: Cents
  onChange: (c: Cents) => void
  autoFocus?: boolean
  /** Valor grande, centralizado (topo do novo lançamento). */
  hero?: boolean
  id?: string
  ariaLabel?: string
}) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (autoFocus) {
      const t = setTimeout(() => ref.current?.focus({ preventScroll: true }), 150)
      return () => clearTimeout(t)
    }
  }, [autoFocus])
  const display = value ? brlPlain(value) : ''
  // valores muito grandes diminuem para caber na tela
  const heroSize = display.length > 9 ? { fontSize: 42, lineHeight: '64px' } : undefined
  return (
    <div
      className={cx(
        'flex cursor-text items-baseline gap-1.5',
        hero ? 'justify-center' : 'field items-center',
      )}
      onClick={() => ref.current?.focus()}
    >
      <span className={cx('text-label-3 font-semibold', hero ? 'text-[28px]' : 'text-[15px]')}>
        R$
      </span>
      <span className={cx('min-w-0', hero ? 'inline-grid' : 'flex-1')}>
        {hero && (
          <span
            aria-hidden
            className="num invisible col-start-1 row-start-1 px-0.5 text-[56px] leading-[64px] font-bold tracking-[-0.03em] whitespace-pre"
            style={heroSize}
          >
            {display || '0,00'}
          </span>
        )}
        <input
          ref={ref}
          id={id}
          aria-label={ariaLabel}
          inputMode="numeric"
          autoComplete="off"
          enterKeyHint="next"
          placeholder="0,00"
          size={hero ? 1 : undefined}
          // no valor grande, quem dá a largura é o texto invisível ao lado (o campo só ocupa o espaço dele)
          style={hero ? { width: 0, minWidth: '100%', ...heroSize } : undefined}
          value={display}
          onChange={(e) => {
            const digits = e.target.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 11)
            onChange(digits ? parseInt(digits, 10) : 0)
          }}
          onFocus={(e) => {
            const el = e.target
            requestAnimationFrame(() => el.setSelectionRange(el.value.length, el.value.length))
          }}
          className={cx(
            'num placeholder:text-label-3 bg-transparent outline-none',
            hero
              ? 'caret-lime col-start-1 row-start-1 text-center text-[56px] leading-[64px] font-bold tracking-[-0.03em]'
              : 'w-full min-w-0 text-[17px] font-semibold',
          )}
        />
      </span>
    </div>
  )
}

/** Escolha de mês (o Safari não tem <input type="month">). */
export function MonthSelect({
  id,
  value,
  onChange,
  emptyLabel,
  from = -24,
  to = 36,
}: {
  id?: string
  value: MonthKey | ''
  onChange: (m: MonthKey | '') => void
  emptyLabel?: string
  from?: number
  to?: number
}) {
  const now = currentMonth()
  const months: MonthKey[] = []
  for (let i = from; i <= to; i++) months.push(addMonths(now, i))
  if (value && !months.includes(value)) {
    months.push(value)
    months.sort((a, b) => monthDiff(b, a))
  }
  return (
    <select id={id} className="field" value={value} onChange={(e) => onChange(e.target.value)}>
      {emptyLabel !== undefined && <option value="">{emptyLabel}</option>}
      {months.map((m) => (
        <option key={m} value={m}>
          {monthLong(m, true)}
        </option>
      ))}
    </select>
  )
}

/* ---------------- exibição ---------------- */

/**
 * O número "conta" até o valor novo (0,6 s, desacelerando no fim).
 * Quem pediu para reduzir animações vê o valor direto.
 */
export function useCountUp(target: number, ms = 700): number {
  // na primeira vez conta a partir do zero (os números "sobem" quando a tela abre)
  const [shown, setShown] = useState(0)
  const from = useRef(0)
  useEffect(() => {
    const start = from.current
    if (start === target || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      from.current = target
      setShown(target)
      return
    }
    let raf = 0
    const t0 = performance.now()
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / ms)
      const e = 1 - (1 - k) ** 3
      const v = Math.round(start + (target - start) * e)
      setShown(v)
      from.current = v
      if (k < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, ms])
  return shown
}

/** R$ 1.196,50 com os centavos menores (o número grande das telas). */
export function BigAmount({
  value,
  size = 44,
  className,
  centsClassName = 'text-label-3',
}: {
  value: Cents
  size?: number
  className?: string
  centsClassName?: string
}) {
  const shown = useCountUp(value)
  const text = brl(Math.abs(shown))
  const i = text.lastIndexOf(',')
  const whole = i > -1 ? text.slice(0, i) : text
  const cents = i > -1 ? text.slice(i) : ''
  return (
    <span
      className={cx('num font-bold whitespace-nowrap', className)}
      style={{
        fontSize: size,
        lineHeight: `${Math.round(size * 1.18)}px`,
        letterSpacing: -size * 0.027,
      }}
    >
      {shown < 0 && '−'}
      {whole}
      <span className={centsClassName} style={{ fontSize: Math.round(size * 0.64) }}>
        {cents}
      </span>
    </span>
  )
}

export function Avatar({
  name,
  color,
  size = 40,
  photo,
}: {
  name: string
  color: string
  size?: number
  photo?: string
}) {
  if (photo)
    return (
      <img
        src={photo}
        alt=""
        aria-hidden
        className="shrink-0 rounded-full object-cover"
        style={{ width: size, height: size }}
      />
    )
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 1)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('')
  return (
    <span
      aria-hidden
      className="inline-grid shrink-0 place-items-center rounded-full font-bold"
      style={{
        background: color,
        color: textOn(color),
        width: size,
        height: size,
        fontSize: Math.round(size * 0.42),
      }}
    >
      {initials || '?'}
    </span>
  )
}

export type PillTone = 'lime' | 'orange' | 'red' | 'neutral' | 'green'
/** Etiqueta curta de situação (aberta, vence em 2 dias, atrasado…). */
export function Pill({
  tone = 'neutral',
  paper,
  children,
  className,
}: {
  tone?: PillTone
  paper?: boolean
  children: ReactNode
  className?: string
}) {
  const dark: Record<PillTone, string> = {
    lime: 'bg-lime-soft text-lime',
    orange: 'bg-orange-soft text-orange',
    red: 'bg-red-soft text-red',
    neutral: 'bg-surface-2 text-label-2',
    green: 'bg-lime-soft text-lime',
  }
  const light: Record<PillTone, string> = {
    lime: 'bg-green-fill text-green-ink',
    orange: 'bg-orange-soft text-orange-ink',
    red: 'bg-red-soft text-red-ink',
    neutral: 'bg-fill text-ink-2',
    green: 'bg-green-fill text-green-ink',
  }
  return (
    <span
      className={cx(
        'inline-flex h-[22px] shrink-0 items-center rounded-full px-2 text-[12px] font-semibold whitespace-nowrap',
        (paper ? light : dark)[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}

/** Linha de lista na folha branca. */
export function Row({
  leading,
  title,
  subtitle,
  trailing,
  trailingSub,
  to,
  onClick,
  chevron,
  last,
}: {
  leading?: ReactNode
  title: ReactNode
  subtitle?: ReactNode
  trailing?: ReactNode
  trailingSub?: ReactNode
  to?: string
  onClick?: () => void
  chevron?: boolean
  last?: boolean
}) {
  const body = (
    <>
      {leading}
      <span
        className={cx(
          'flex min-w-0 flex-1 items-center gap-3 self-stretch py-2.5',
          !last && 'border-paper-sep border-b',
        )}
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[16px] leading-[21px] font-semibold">{title}</span>
          {subtitle && (
            <span className="text-ink-2 block truncate text-[13px] leading-[18px]">{subtitle}</span>
          )}
        </span>
        {(trailing || trailingSub) && (
          <span className="shrink-0 text-right">
            <span className="num block text-[16px] leading-[21px] font-semibold">{trailing}</span>
            {trailingSub && <span className="block text-[12px] leading-4">{trailingSub}</span>}
          </span>
        )}
        {chevron && <ChevronRight size={18} className="text-ink-3 -mr-1 shrink-0" aria-hidden />}
      </span>
    </>
  )
  const cls = 'flex w-[calc(100%+40px)] items-center gap-3 text-left active:bg-fill/70 -mx-5 px-5'
  if (to)
    return (
      <Link to={to} className={cls}>
        {body}
      </Link>
    )
  if (onClick)
    return (
      <button type="button" onClick={onClick} className={cls}>
        {body}
      </button>
    )
  return <div className={cx(cls, 'active:bg-transparent')}>{body}</div>
}

/** Quadradinho com ícone, à esquerda das linhas. */
export function RowIcon({
  children,
  bg = 'var(--fill)',
  color = 'var(--ink)',
}: {
  children: ReactNode
  bg?: string
  color?: string
}) {
  return (
    <span
      className="grid size-10 shrink-0 place-items-center rounded-xl"
      style={{ background: bg, color }}
      aria-hidden
    >
      {children}
    </span>
  )
}

export function Empty({
  title,
  children,
  action,
  paper = true,
}: {
  title: string
  children?: ReactNode
  action?: ReactNode
  paper?: boolean
}) {
  return (
    <div className={cx('px-2 py-8 text-center', paper ? 'text-ink' : 'text-label')}>
      <p className="text-[17px] font-semibold">{title}</p>
      {children && (
        <p
          className={cx(
            'mx-auto mt-1 max-w-[34ch] text-[15px]',
            paper ? 'text-ink-2' : 'text-label-2',
          )}
        >
          {children}
        </p>
      )}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  )
}

/** Grupo de linhas no estilo Ajustes do iPhone (fundo escuro). */
export function Group({
  title,
  footer,
  children,
}: {
  title?: ReactNode
  footer?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="mt-6">
      {title && <h2 className="text-label-2 mb-2 px-4 text-[13px]">{title}</h2>}
      <div className="bg-surface divide-sep overflow-hidden rounded-2xl [&>*]:border-sep [&>*:not(:last-child)]:border-b">
        {children}
      </div>
      {footer && <p className="text-label-2 mt-2 px-4 text-[13px]">{footer}</p>}
    </section>
  )
}

export function GroupRow({
  children,
  onClick,
  trailing,
  danger,
  chevron,
}: {
  children: ReactNode
  onClick?: () => void
  trailing?: ReactNode
  danger?: boolean
  chevron?: boolean
}) {
  const cls = cx(
    'flex min-h-12 w-full items-center justify-between gap-3 px-4 py-2 text-left text-[16px]',
    danger && 'text-red',
    onClick && 'active:bg-surface-2',
  )
  const inner = (
    <>
      <span className="min-w-0 flex-1">{children}</span>
      {trailing && <span className="text-label-2 shrink-0 text-[15px]">{trailing}</span>}
      {chevron && <ChevronRight size={18} className="text-label-3 shrink-0" aria-hidden />}
    </>
  )
  return onClick ? (
    <button type="button" className={cls} onClick={onClick}>
      {inner}
    </button>
  ) : (
    <div className={cls}>{inner}</div>
  )
}

/* ---------------- folha (formulários) ---------------- */

export function Sheet({
  open,
  onClose,
  title,
  children,
  left,
  right,
  wide,
}: {
  open: boolean
  onClose: () => void
  title: ReactNode
  children: ReactNode
  /** Por padrão, "Cancelar". */
  left?: ReactNode
  right?: ReactNode
  /** No computador vira uma janela larga (formulários em duas colunas). */
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  useEffect(() => {
    const d = ref.current
    if (!d) return
    const handle = () => onClose()
    d.addEventListener('close', handle)
    return () => d.removeEventListener('close', handle)
  }, [onClose])

  return (
    <dialog
      ref={ref}
      className={cx('sheet', wide && 'sheet-wide')}
      onClick={(e) => {
        if (e.target === ref.current) onClose()
      }}
    >
      {open && (
        <div className="flex max-h-[inherit] flex-col">
          <header className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-4 pt-3 pb-1">
            <div className="justify-self-start">
              {left ?? (
                <button
                  type="button"
                  className="text-lime h-11 text-[17px] active:opacity-60"
                  onClick={onClose}
                >
                  Cancelar
                </button>
              )}
            </div>
            <h2 className="truncate text-[17px] font-semibold">{title}</h2>
            <div className="justify-self-end">{right}</div>
          </header>
          <div className="pb-safe min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-2 pb-6">
            {children}
          </div>
        </div>
      )}
    </dialog>
  )
}

/** Barra fina de progresso. */
export function Meter({
  value,
  max,
  color = 'var(--ink)',
  track = 'var(--fill)',
  height = 4,
}: {
  value: number
  max: number
  color?: string
  track?: string
  height?: number
}) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0
  return (
    <div
      className="w-full overflow-hidden rounded-full"
      style={{ background: track, height }}
      role="meter"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={max}
    >
      <div className="h-full rounded-full" style={{ width: `${pct}%`, background: color }} />
    </div>
  )
}

export function ErrorNote({ children }: { children: ReactNode }) {
  if (!children) return null
  return (
    <p role="alert" className="bg-red-soft text-red rounded-xl px-4 py-3 text-[15px]">
      {children}
    </p>
  )
}

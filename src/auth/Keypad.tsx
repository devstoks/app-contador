import { useEffect } from 'react'
import { Delete, Fingerprint } from 'lucide-react'
import { cx } from '@/components/ui'

/** Bolinhas do PIN. */
export function PinDots({
  length,
  filled,
  error,
}: {
  length: number
  filled: number
  error?: boolean
}) {
  return (
    <div
      className={cx('flex justify-center gap-4', error && 'shake')}
      role="img"
      aria-label={`${filled} de ${length} números digitados`}
    >
      {Array.from({ length }, (_, i) => (
        <span
          key={i}
          className={cx(
            'size-[14px] rounded-full transition',
            i < filled
              ? error
                ? 'bg-red'
                : 'bg-lime'
              : 'shadow-[inset_0_0_0_1.5px_var(--label-3)]',
          )}
        />
      ))}
    </div>
  )
}

/**
 * Teclado numérico de banco. Também aceita o teclado do computador (números e apagar).
 */
export function Keypad({
  value,
  length,
  onChange,
  onBiometric,
  disabled,
}: {
  value: string
  length: number
  onChange: (v: string) => void
  onBiometric?: () => void
  disabled?: boolean
}) {
  const press = (d: string) => {
    if (disabled || value.length >= length) return
    onChange(value + d)
  }
  const back = () => {
    if (disabled) return
    onChange(value.slice(0, -1))
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (/^\d$/.test(e.key)) {
        e.preventDefault()
        press(e.key)
      } else if (e.key === 'Backspace') {
        e.preventDefault()
        back()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const key =
    'grid size-[76px] place-items-center rounded-full bg-surface text-[30px] font-normal text-label transition active:bg-surface-3 disabled:opacity-40'
  return (
    <div className="mx-auto grid w-fit grid-cols-3 gap-x-6 gap-y-4" aria-label="Teclado do PIN">
      {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
        <button key={d} type="button" className={key} onClick={() => press(d)} disabled={disabled}>
          {d}
        </button>
      ))}
      {onBiometric ? (
        <button
          type="button"
          className={cx(key, 'bg-lime-soft text-lime')}
          onClick={onBiometric}
          disabled={disabled}
          aria-label="Entrar com a digital"
        >
          <Fingerprint size={32} strokeWidth={1.8} />
        </button>
      ) : (
        <span />
      )}
      <button type="button" className={key} onClick={() => press('0')} disabled={disabled}>
        0
      </button>
      <button
        type="button"
        className={cx(key, 'bg-transparent')}
        onClick={back}
        disabled={disabled || !value}
        aria-label="Apagar"
      >
        <Delete size={28} strokeWidth={1.8} />
      </button>
    </div>
  )
}

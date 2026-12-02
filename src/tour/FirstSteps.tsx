import { useState } from 'react'
import { motion } from 'motion/react'
import { ChevronRight, X } from 'lucide-react'
import { useAuth } from '@/auth/AuthGate'
import { useStore } from '@/app/store'
import { cx } from '@/components/ui'
import { STEPS, useTour } from './Tour'

const hiddenKey = (owner: string) => `contador.primeiros-passos.${owner}`

function useHidden(): [boolean, () => void] {
  const { account } = useAuth()
  const key = hiddenKey(account?.id ?? 'local')
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(key) === '1'
    } catch {
      return false
    }
  })
  return [
    hidden,
    () => {
      try {
        localStorage.setItem(key, '1')
      } catch {
        /* modo privado */
      }
      setHidden(true)
    },
  ]
}

/**
 * "Primeiros passos": quanto do tutorial já foi feito e o botão do próximo passo.
 * `hero` vai dentro do card verde do Início; `side` no menu lateral do computador.
 */
export function FirstSteps({ variant }: { variant: 'hero' | 'side' }) {
  const { steps, doneCount, start, step } = useTour()
  const [hidden, hide] = useHidden()
  const { settings } = useStore()
  if (!settings.onboarded || hidden || !steps.length || doneCount === steps.length || step)
    return null
  const missing = steps.filter((s) => !s.done)
  const next = missing[0]!
  const missingText =
    missing.length === 1
      ? `Falta: ${next.def.label.toLowerCase()}.`
      : `Falta: ${missing
          .slice(0, -1)
          .map((s) => s.def.label.toLowerCase())
          .join(', ')} e ${missing[missing.length - 1]!.def.label.toLowerCase()}.`

  if (variant === 'side')
    return (
      <div className="bg-surface flex flex-col gap-2.5 rounded-[20px] p-3.5">
        <b className="text-[14px]">
          Primeiros passos: {doneCount} de {STEPS.length}
        </b>
        <span className="bg-surface-3 block h-1.5 overflow-hidden rounded-full">
          <motion.span
            className="bg-lime block h-full rounded-full"
            initial={{ width: 0 }}
            animate={{ width: `${(doneCount / STEPS.length) * 100}%` }}
            transition={{ type: 'spring', stiffness: 120, damping: 20 }}
          />
        </span>
        <button
          type="button"
          onClick={start}
          className="text-lime text-left text-[14px] font-semibold"
        >
          Continuar: {next.def.label}
        </button>
      </div>
    )

  return (
    <div className="flex flex-col gap-3.5 rounded-[24px] bg-[rgb(10_10_10/0.08)] p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[14px] font-bold">
            Primeiros passos: {doneCount} de {STEPS.length}
          </p>
          <p className="mt-1 text-[13px] leading-[18px] opacity-75">{missingText}</p>
        </div>
        <button
          type="button"
          onClick={hide}
          aria-label="Esconder primeiros passos"
          className="grid size-7 shrink-0 place-items-center rounded-full bg-[#0a0a0a] text-[#b8f36a]"
        >
          <X size={14} strokeWidth={3} aria-hidden />
        </button>
      </div>
      <div className="flex gap-1" aria-hidden>
        {steps.map((s) => (
          <span
            key={s.def.id}
            className={cx(
              'h-1 flex-1 rounded-full',
              s.done ? 'bg-[#0a0a0a]' : 'bg-[rgb(10_10_10/0.18)]',
            )}
          />
        ))}
      </div>
      <button
        type="button"
        onClick={start}
        className="flex h-[52px] items-center gap-3 rounded-full bg-white px-1.5 text-[15px] font-bold text-[#0a0a0a] transition active:scale-[0.98]"
      >
        <span className="grid size-10 place-items-center rounded-full bg-[#0a0a0a] text-white">
          <ChevronRight size={18} strokeWidth={2.6} aria-hidden />
        </span>
        <span className="mr-[46px] flex-1 text-center">{next.def.label}</span>
      </button>
    </div>
  )
}

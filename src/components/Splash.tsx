import { useEffect, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'

/** A marca do app (o mesmo desenho do ícone). */
export function LogoMark({ size = 64 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" aria-hidden>
      <rect width="512" height="512" rx="128" fill="#B8F36A" />
      <path
        d="M344 172 A120 120 0 1 0 344 340"
        fill="none"
        stroke="#0A0A0A"
        strokeWidth="62"
        strokeLinecap="round"
        transform="translate(14 0)"
      />
      <circle cx="372" cy="256" r="31" fill="#0A0A0A" />
    </svg>
  )
}

/** Três bolinhas que respiram: o "carregando" do app. */
export function Loader({ label = 'Carregando' }: { label?: string }) {
  const reduce = useReducedMotion()
  return (
    <span role="status" aria-label={label} className="inline-flex items-center gap-1.5">
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="bg-lime block size-2.5 rounded-full"
          animate={reduce ? { opacity: 0.8 } : { y: [0, -6, 0], opacity: [0.45, 1, 0.45] }}
          transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.14, ease: 'easeInOut' }}
        />
      ))}
    </span>
  )
}

/** Tela de espera (enquanto confere a conta ou carrega uma tela). */
export function LoadingScreen() {
  return (
    <main className="grid min-h-dvh place-items-center" aria-busy="true">
      <div className="flex flex-col items-center gap-6">
        <LogoMark size={56} />
        <Loader />
      </div>
    </main>
  )
}

/**
 * Abertura do app: a marca entra com mola, o nome aparece e a cortina sai.
 * Roda uma vez por abertura e não segura o app (ele carrega por baixo).
 */
export function Splash({ children }: { children: ReactNode }) {
  const reduce = useReducedMotion()
  const [show, setShow] = useState(() => {
    try {
      return !sessionStorage.getItem('contador.splash')
    } catch {
      return true
    }
  })
  useEffect(() => {
    if (!show) return
    try {
      sessionStorage.setItem('contador.splash', '1')
    } catch {
      /* modo privado */
    }
    const t = setTimeout(() => setShow(false), reduce ? 200 : 1250)
    return () => clearTimeout(t)
  }, [show, reduce])

  return (
    <>
      {children}
      <AnimatePresence>
        {show && (
          <motion.div
            key="splash"
            className="bg-bg fixed inset-0 z-[100] grid place-items-center"
            exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 1.04 }}
            transition={{ duration: 0.45, ease: [0.2, 0.8, 0.2, 1] }}
            aria-hidden
          >
            <div className="flex flex-col items-center">
              <motion.div
                initial={reduce ? false : { scale: 0.4, rotate: -12, opacity: 0 }}
                animate={{ scale: 1, rotate: 0, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 220, damping: 16 }}
              >
                <LogoMark size={84} />
              </motion.div>
              <motion.p
                className="mt-5 text-[28px] font-bold tracking-[-0.6px]"
                initial={reduce ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.28, duration: 0.45, ease: [0.2, 0.8, 0.2, 1] }}
              >
                Contador
              </motion.p>
              <motion.p
                className="text-label-2 mt-1 text-[14px]"
                initial={reduce ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.5, duration: 0.4 }}
              >
                Faturas e quem deve o quê
              </motion.p>
              <motion.span
                className="bg-surface-2 mt-8 block h-1 w-28 overflow-hidden rounded-full"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.4 }}
              >
                <motion.span
                  className="bg-lime block h-full rounded-full"
                  initial={{ width: '0%' }}
                  animate={{ width: '100%' }}
                  transition={{ delay: 0.45, duration: 0.7, ease: 'easeInOut' }}
                />
              </motion.span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

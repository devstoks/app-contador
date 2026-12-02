import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useLocation, useNavigate } from 'react-router'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Check, Sparkles, X } from 'lucide-react'
import { useStore } from '@/app/store'
import { useAuth } from '@/auth/AuthGate'
import { useSyncState } from '@/sync/sync'
import { saveSettings } from '@/db/repo'
import type { AppData, Card, Settings } from '@/domain/types'
import { Button, cx } from '@/components/ui'

/*
  Tutorial (versão 3): aparece uma vez para todo mundo, inclusive quem já usava o app.
  Cada passo leva até a tela certa, acende onde tocar e só avança quando a pessoa faz.
  O que já estiver preenchido é pulado sozinho.
*/

export const TOUR_VERSION = 3

export type StepId = 'foto' | 'cargo' | 'pix' | 'cartao' | 'pessoa' | 'gasto' | 'cofrinho'

interface Ctx {
  data: AppData
  settings: Settings
}

interface StepDef {
  id: StepId
  label: string
  title: string
  text: string
  route: (c: Ctx) => string
  target: (c: Ctx) => string
  done: (c: Ctx) => boolean
  doneToast: string
}

/** Cartão seu sem limite, fechamento ou vencimento (o tutorial pede para completar). */
function incompleteCard(d: AppData): Card | undefined {
  return d.cards.find(
    (c) => c.ownerId === null && !c.archived && (!c.limit || !c.closingDay || !c.dueDay),
  )
}
const cardComplete = (d: AppData) =>
  d.cards.some((c) => c.ownerId === null && !c.archived && c.limit && c.closingDay && c.dueDay)

export const STEPS: StepDef[] = [
  {
    id: 'foto',
    label: 'Foto de perfil',
    title: 'Coloque sua foto',
    text: 'Toque no círculo e escolha uma foto. Ela aparece no Início e nas cobranças que você manda.',
    route: () => '/perfil',
    target: () => 'profile-photo',
    done: (c) => !!c.settings.photo,
    doneToast: 'Foto salva!',
  },
  {
    id: 'cargo',
    label: 'Cargo',
    title: 'O que você faz?',
    text: 'Toque em Cargo e escreva sua função. Se você trabalha, ela fica junto do seu salário em Minha parte.',
    route: () => '/perfil',
    target: () => 'profile-role',
    done: (c) => !!c.settings.role.trim(),
    doneToast: 'Cargo salvo!',
  },
  {
    id: 'pix',
    label: 'Chaves Pix',
    title: 'Suas chaves Pix',
    text: 'Adicione uma chave para cada banco que você usa. Você pode ter várias e escolher a principal: ela vai junto quando você cobra alguém.',
    route: () => '/perfil',
    target: () => 'pix-add',
    done: (c) => c.settings.pixKeys.length > 0 || !!c.settings.pixKey,
    doneToast: 'Chave Pix salva!',
  },
  {
    id: 'cartao',
    label: 'Seu cartão completo',
    title: 'Seu cartão',
    text: 'Nome e cor para reconhecer rápido. Limite: o app mostra quanto ainda dá para usar. Fecha e vence: com isso cada compra cai na fatura certa.',
    route: (c) => {
      const card = incompleteCard(c.data)
      return card ? `/faturas/${card.id}` : '/faturas'
    },
    target: (c) => (incompleteCard(c.data) ? 'card-edit' : 'add-card'),
    done: (c) => cardComplete(c.data),
    doneToast: 'Cartão pronto!',
  },
  {
    id: 'pessoa',
    label: 'Primeira pessoa',
    title: 'Quem usa seu cartão?',
    text: 'Toque no + e cadastre alguém: mãe, amigo, irmão. O celular é opcional e serve para cobrar no WhatsApp.',
    route: () => '/pessoas',
    target: () => 'add-person',
    done: (c) => c.data.people.length > 0,
    doneToast: 'Pessoa cadastrada!',
  },
  {
    id: 'gasto',
    label: 'Primeiro gasto dividido',
    title: 'Lance um gasto dividido',
    text: 'Toque no + para lançar uma compra. Escolha o cartão e, em De quem é o gasto, toque em você e na pessoa. O aviso verde mostra quem passa a dever o quê.',
    route: () => '/',
    target: () => 'new-entry',
    done: (c) => c.data.expenses.some((e) => e.splits.length > 0),
    doneToast: 'Primeiro gasto dividido lançado!',
  },
  {
    id: 'cofrinho',
    label: 'Primeiro cofrinho',
    title: 'Crie um cofrinho',
    text: 'Anote quanto você já tem guardado: caixa, reserva, viagem. Ele soma no Caixa total da Carteira.',
    route: () => '/carteira',
    target: () => 'add-box',
    done: (c) => c.data.savings.length > 0,
    doneToast: 'Cofrinho criado!',
  },
]

export interface StepState {
  def: StepDef
  done: boolean
}

interface TourCtx {
  step: StepId | null
  steps: StepState[]
  doneCount: number
  /** Começa (ou continua) pelo primeiro passo que falta. */
  start: () => void
  stop: () => void
}
const TourContext = createContext<TourCtx>({
  step: null,
  steps: [],
  doneCount: 0,
  start: () => {},
  stop: () => {},
})
export const useTour = () => useContext(TourContext)

export function TourProvider({ children }: { children: ReactNode }) {
  const { data, settings, ready, toast } = useStore()
  const { mode } = useAuth()
  const sync = useSyncState()
  const navigate = useNavigate()
  const ctx = useMemo<Ctx>(() => ({ data, settings }), [data, settings])
  const steps = useMemo(() => STEPS.map((def) => ({ def, done: def.done(ctx) })), [ctx])
  const doneCount = steps.filter((s) => s.done).length

  const [current, setCurrent] = useState<StepId | null>(null)
  const [finished, setFinished] = useState(false)
  // passos que a pessoa pulou nesta rodada
  const skipped = useRef(new Set<StepId>())

  const nextMissing = useCallback(
    (after?: StepId) => {
      const from = after ? STEPS.findIndex((s) => s.id === after) + 1 : 0
      return steps.slice(from).find((s) => !s.done && !skipped.current.has(s.def.id)) ?? null
    },
    [steps],
  )

  const goTo = useCallback(
    (s: StepState | null) => {
      if (!s) {
        setCurrent(null)
        setFinished(true)
        void saveSettings({ tourSeen: TOUR_VERSION })
        return
      }
      setCurrent(s.def.id)
      const route = s.def.route(ctx)
      if (route) navigate(route)
    },
    [ctx, navigate],
  )

  const start = useCallback(() => {
    skipped.current.clear()
    setFinished(false)
    const first = steps.find((s) => !s.done) ?? null
    if (!first) {
      toast('Está tudo preenchido!')
      return
    }
    goTo(first)
  }, [steps, goTo, toast])

  const stop = useCallback(() => {
    setCurrent(null)
    void saveSettings({ tourSeen: TOUR_VERSION })
  }, [])

  // aparece sozinho uma vez para cada conta (depois das perguntas da primeira vez)
  const cloudReady = mode === 'local' || sync.lastSyncAt !== null || sync.status === 'offline'
  const auto = useRef(false)
  useEffect(() => {
    if (auto.current || !ready || !cloudReady || !settings.onboarded) return
    if (settings.tourSeen >= TOUR_VERSION || current) return
    auto.current = true
    if (steps.every((s) => s.done)) {
      void saveSettings({ tourSeen: TOUR_VERSION })
      return
    }
    const t = setTimeout(() => {
      skipped.current.clear()
      goTo(steps.find((s) => !s.done) ?? null)
    }, 900)
    return () => clearTimeout(t)
  }, [ready, cloudReady, settings.onboarded, settings.tourSeen, current, steps, goTo])

  // avança quando a pessoa faz o que o passo pede
  const step = current ? (steps.find((s) => s.def.id === current) ?? null) : null
  useEffect(() => {
    if (!step?.done) return
    const t = setTimeout(() => {
      toast(step.def.doneToast)
      goTo(nextMissing(step.def.id) ?? nextMissing())
    }, 500)
    return () => clearTimeout(t)
  }, [step, toast, goTo, nextMissing])

  const value = useMemo<TourCtx>(
    () => ({ step: current, steps, doneCount, start, stop }),
    [current, steps, doneCount, start, stop],
  )

  return (
    <TourContext.Provider value={value}>
      {children}
      <AnimatePresence>
        {step && !step.done && (
          <Coach
            key="coach"
            step={step.def}
            ctx={ctx}
            number={STEPS.findIndex((s) => s.id === step.def.id) + 1}
            steps={steps}
            onSkipStep={() => {
              skipped.current.add(step.def.id)
              goTo(nextMissing(step.def.id) ?? nextMissing())
            }}
            onSkip={stop}
          />
        )}
        {finished && <Finished key="fim" onClose={() => setFinished(false)} />}
      </AnimatePresence>
    </TourContext.Provider>
  )
}

/* ------------------------------------------------------------------ */
/* Destaque + balão                                                    */
/* ------------------------------------------------------------------ */

function visibleTarget(name: string): HTMLElement | null {
  const all = document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`)
  for (const el of all) {
    const r = el.getBoundingClientRect()
    if (r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden') return el
  }
  return null
}

const ROUTE_NAMES: Record<string, string> = {
  '/faturas': 'Faturas',
  '/pessoas': 'Pessoas',
  '/perfil': 'Perfil',
  '/carteira': 'Carteira',
  '/': 'Início',
}

function Coach({
  step,
  ctx,
  number,
  steps,
  onSkipStep,
  onSkip,
}: {
  step: StepDef
  ctx: Ctx
  number: number
  steps: StepState[]
  onSkipStep: () => void
  onSkip: () => void
}) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const reduce = useReducedMotion()
  const target = step.target(ctx)
  const route = step.route(ctx)
  const [rect, setRect] = useState<DOMRect | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [vw, setVw] = useState(() => window.innerWidth)
  const [vh, setVh] = useState(() => window.innerHeight)

  // acompanha o lugar do botão (rolagem, troca de tela, janela)
  useEffect(() => {
    let raf = 0
    let last = 'inicio'
    let scrolled = false
    const loop = () => {
      const open = !!document.querySelector('dialog[open]')
      setSheetOpen((o) => (o === open ? o : open))
      const el = visibleTarget(target)
      if (el && !scrolled) {
        scrolled = true
        const r0 = el.getBoundingClientRect()
        if (r0.top < 80 || r0.bottom > window.innerHeight - 120)
          el.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' })
      }
      const r = el?.getBoundingClientRect() ?? null
      const sig = r
        ? `${Math.round(r.x)}|${Math.round(r.y)}|${Math.round(r.width)}|${Math.round(r.height)}`
        : ''
      if (sig !== last) {
        last = sig
        setRect(r)
      }
      setVw((w) => (w === window.innerWidth ? w : window.innerWidth))
      setVh((h) => (h === window.innerHeight ? h : window.innerHeight))
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [target, pathname, reduce])

  // com um formulário aberto, quem ajuda é a dica dentro dele
  if (sheetOpen) return null

  const pad = 8
  const w = Math.min(360, vw - 32)
  let pos: React.CSSProperties
  if (!rect) pos = { left: (vw - w) / 2, top: Math.max(24, vh / 2 - 150) }
  else {
    const below = rect.top + rect.height / 2 < vh / 2
    const left = Math.min(Math.max(16, rect.left + rect.width / 2 - w / 2), vw - w - 16)
    pos = below ? { left, top: rect.bottom + pad + 14 } : { left, bottom: vh - rect.top + pad + 14 }
  }
  const spring = reduce ? { duration: 0 } : { type: 'spring' as const, stiffness: 260, damping: 30 }
  const wrongPage = !rect && route.split('?')[0] !== pathname
  const pageName = ROUTE_NAMES[route] ?? (route.startsWith('/faturas') ? 'Faturas' : 'lá')

  return (
    <motion.div
      className="pointer-events-none fixed inset-0 z-[60]"
      aria-live="polite"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      {rect ? (
        <motion.div
          className="absolute rounded-2xl"
          initial={false}
          animate={{
            left: rect.left - pad,
            top: rect.top - pad,
            width: rect.width + pad * 2,
            height: rect.height + pad * 2,
          }}
          transition={spring}
          style={{ boxShadow: '0 0 0 9999px var(--scrim)' }}
        >
          <span
            className="absolute inset-0 rounded-2xl"
            style={{ animation: 'pulse-ring 1.4s ease-out infinite' }}
          />
        </motion.div>
      ) : (
        <div className="absolute inset-0" style={{ background: 'var(--scrim)' }} />
      )}
      <motion.div
        role="dialog"
        aria-label={step.title}
        key={step.id}
        initial={reduce ? false : { opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={spring}
        className="bg-surface border-sep pointer-events-auto absolute rounded-[22px] border p-5 shadow-[0_24px_60px_-12px_rgb(0_0_0/0.6)]"
        style={{ ...pos, width: w }}
      >
        <div className="flex items-center justify-between gap-3">
          <span className="text-lime flex items-center gap-1.5 text-[12px] font-semibold">
            <Sparkles size={14} aria-hidden />
            Passo {number} de {STEPS.length}
          </span>
          <span className="flex gap-1" aria-hidden>
            {steps.map((s, i) => (
              <span
                key={s.def.id}
                className={cx(
                  'h-1.5 rounded-full transition-all',
                  i === number - 1
                    ? 'bg-lime w-4'
                    : s.done
                      ? 'bg-lime w-1.5'
                      : 'bg-surface-3 w-1.5',
                )}
              />
            ))}
          </span>
        </div>
        <h2 className="mt-2 text-[18px] leading-6 font-bold">{step.title}</h2>
        <p className="text-label-2 mt-1.5 text-[15px] leading-[21px]">{step.text}</p>
        <div className="mt-4 flex items-center justify-between gap-2">
          <span className="flex gap-3">
            <button
              type="button"
              onClick={onSkip}
              className="text-label-2 hover:text-label py-2 text-[14px]"
            >
              Sair do tutorial
            </button>
            <button
              type="button"
              onClick={onSkipStep}
              className="text-label-2 hover:text-label py-2 text-[14px]"
            >
              Pular este
            </button>
          </span>
          {wrongPage ? (
            <Button variant="primary" size="sm" onClick={() => navigate(route)}>
              Ir para {pageName}
            </Button>
          ) : (
            <span className="text-label-3 text-[13px]">
              {rect ? 'toque no destaque' : 'procurando…'}
            </span>
          )}
        </div>
      </motion.div>
    </motion.div>
  )
}

function Finished({ onClose }: { onClose: () => void }) {
  const { steps, doneCount } = useTour()
  const { settings } = useStore()
  const first = (settings.myName || '').split(' ')[0]
  return (
    <motion.div
      className="fixed inset-0 z-[60] grid place-items-center p-6"
      style={{ background: 'var(--scrim)' }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <motion.div
        role="dialog"
        aria-label="Tutorial concluído"
        initial={{ opacity: 0, y: 20, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 260, damping: 26 }}
        className="bg-surface border-sep w-full max-w-[380px] rounded-[26px] border p-6"
      >
        <span className="bg-lime text-on-lime grid size-14 place-items-center rounded-[18px]">
          <Check size={28} strokeWidth={3} aria-hidden />
        </span>
        <h2 className="mt-4 text-[24px] leading-7 font-bold">
          {doneCount === STEPS.length
            ? `Tudo pronto${first ? `, ${first}` : ''}.`
            : 'Tutorial encerrado.'}
        </h2>
        <p className="text-label-2 mt-2 text-[15px] leading-[21px]">
          {doneCount === STEPS.length
            ? 'Sempre que comprar, toque no + e escolha de quem é o gasto.'
            : 'O que ficou faltando continua nos Primeiros passos do Início.'}
        </p>
        <ul className="mt-4 space-y-2">
          {steps.map((s) => (
            <li key={s.def.id} className="flex items-center gap-2.5 text-[15px]">
              <span
                className={cx(
                  'grid size-5 place-items-center rounded-full',
                  s.done ? 'bg-lime text-on-lime' : 'bg-surface-3 text-label-3',
                )}
              >
                {s.done ? (
                  <Check size={12} strokeWidth={3.5} aria-hidden />
                ) : (
                  <X size={11} strokeWidth={3} aria-hidden />
                )}
              </span>
              <span className={s.done ? '' : 'text-label-2'}>{s.def.label}</span>
            </li>
          ))}
        </ul>
        <Button variant="primary" size="lg" className="mt-6" onClick={onClose}>
          Ir para o app
        </Button>
      </motion.div>
    </motion.div>
  )
}

/** Dica dentro dos formulários, só enquanto o tutorial está naquele passo. */
export function TourHint({ step, children }: { step: StepId; children: ReactNode }) {
  const { step: current } = useTour()
  if (current !== step) return null
  return (
    <div className="bg-lime-soft anim-pop mb-5 flex gap-3 rounded-2xl px-4 py-3">
      <Sparkles size={18} className="text-lime mt-0.5 shrink-0" aria-hidden />
      <p className="text-[14px] leading-5">{children}</p>
    </div>
  )
}

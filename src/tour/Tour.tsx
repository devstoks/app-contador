import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { useLocation, useNavigate } from 'react-router'
import { Check, Sparkles } from 'lucide-react'
import { useStore } from '@/app/store'
import { useAuth } from '@/auth/AuthGate'
import { useSyncState } from '@/sync/sync'
import type { AppData } from '@/domain/types'
import { Button, cx } from '@/components/ui'

/*
  Tutorial da primeira vez: a pessoa faz de verdade (cadastra o cartão, alguém, o primeiro gasto)
  e o app vai mostrando onde tocar. Cada passo avança sozinho quando a coisa é criada.
*/

type StepId = 'welcome' | 'card' | 'person' | 'expense' | 'done'

interface Step {
  id: StepId
  title: string
  text: string
  /** Onde fica o botão que a pessoa deve tocar (atributo data-tour). */
  target?: string
  route?: string
  /** Quantas coisas do tipo que o passo pede já existem (avança quando aumenta). */
  count?: (d: AppData) => number
  cta?: string
}

const STEPS: Step[] = [
  {
    id: 'welcome',
    title: 'Vamos montar seu Contador',
    text: 'São 3 passos rápidos: o seu cartão, quem usa ele e o primeiro gasto. Você faz e eu vou mostrando onde tocar.',
    cta: 'Começar',
  },
  {
    id: 'card',
    route: '/faturas',
    target: 'add-card',
    title: 'Adicione seu cartão',
    text: 'Toque aqui e cadastre o cartão que você mais usa. O dia que a fatura fecha e o dia que vence estão no app do seu banco.',
    count: (d) => d.cards.length,
  },
  {
    id: 'person',
    route: '/pessoas',
    target: 'add-person',
    title: 'Quem usa seu cartão?',
    text: 'Toque aqui e cadastre alguém que usa seu cartão, ou que te empresta o dela. Pode ser a mãe, um amigo…',
    count: (d) => d.people.length,
  },
  {
    id: 'expense',
    target: 'new-entry',
    title: 'Lance um gasto',
    text: 'Toque aqui para lançar uma compra. Escolha o cartão e de quem é: se for da pessoa, ela passa a te dever.',
    count: (d) => d.expenses.length,
  },
  {
    id: 'done',
    route: '/',
    target: 'home-hero',
    title: 'Pronto, é isso!',
    text: 'Aqui fica quanto você paga e até quando. Embaixo, cada vencimento e quem vai te pagar. Sempre que comprar, toque em + e pronto.',
    cta: 'Concluir',
  },
]

/** Os passos em que a pessoa precisa fazer algo (para o "Passo 1 de 3"). */
const ACTION_STEPS = STEPS.filter((s) => s.count)
const ROUTE_NAMES: Record<string, string> = {
  '/faturas': 'Faturas',
  '/pessoas': 'Pessoas',
  '/': 'Início',
}

interface TourCtx {
  step: StepId | null
  start: () => void
  stop: () => void
}
const Ctx = createContext<TourCtx>({ step: null, start: () => {}, stop: () => {} })
export const useTour = () => useContext(Ctx)

const keyFor = (id: string) => `contador.tour.${id}`
function readSaved(id: string): 'done' | number | null {
  try {
    const v = localStorage.getItem(keyFor(id))
    if (v === null) return null
    return v === 'done' ? 'done' : Number(v) || 0
  } catch {
    return 'done'
  }
}
function save(id: string, v: 'done' | number) {
  try {
    localStorage.setItem(keyFor(id), String(v))
  } catch {
    /* sem armazenamento */
  }
}

export function TourProvider({ children }: { children: ReactNode }) {
  const { data, ready, toast } = useStore()
  const { account, mode } = useAuth()
  const sync = useSyncState()
  const navigate = useNavigate()
  const owner = account?.id ?? 'local'
  const [index, setIndex] = useState<number | null>(() => {
    const s = readSaved(owner)
    return typeof s === 'number' ? s : null
  })
  const step = index === null ? null : (STEPS[index] ?? null)
  // quantos já existiam quando o passo começou: só avança quando a pessoa criar mais um agora
  // (assim dá para refazer o tutorial numa conta que já tem dados)
  const [baseline, setBaseline] = useState(0)

  const go = useCallback(
    (i: number | null) => {
      if (i === null || i >= STEPS.length) {
        save(owner, 'done')
        setIndex(null)
        return
      }
      save(owner, i)
      setIndex(i)
      const s = STEPS[i]!
      setBaseline(s.count ? s.count(data) : 0)
      if (s.route) navigate(s.route)
    },
    [owner, data, navigate],
  )

  // começa sozinho na primeira vez: conta vazia (depois da primeira sincronização, para não
  // mostrar o tutorial a quem já tem dados em outro aparelho)
  const cloudReady = mode === 'local' || sync.lastSyncAt !== null || sync.status === 'offline'
  useEffect(() => {
    if (!ready || !cloudReady || index !== null) return
    if (readSaved(owner) !== null) return
    const empty = !data.cards.length && !data.people.length && !data.expenses.length
    if (!empty) {
      save(owner, 'done')
      return
    }
    // um respiro depois de abrir o app, antes de mostrar o tutorial
    const t = setTimeout(() => go(0), 600)
    return () => clearTimeout(t)
  }, [ready, cloudReady, index, owner, data, go])

  // avança quando a pessoa cria o que o passo pede
  useEffect(() => {
    if (!step?.count) return
    if (step.count(data) > baseline) {
      const t = setTimeout(() => {
        toast(
          step.id === 'card'
            ? 'Cartão criado. Agora, quem usa ele?'
            : step.id === 'person'
              ? 'Pessoa cadastrada. Falta o primeiro gasto!'
              : 'Primeiro gasto lançado!',
        )
        go(index! + 1)
      }, 450)
      return () => clearTimeout(t)
    }
  }, [step, data, index, go, toast, baseline])

  const value = useMemo<TourCtx>(
    () => ({
      step: step?.id ?? null,
      start: () => go(0),
      stop: () => go(null),
    }),
    [step, go],
  )

  return (
    <Ctx.Provider value={value}>
      {children}
      {step && index !== null && (
        <Coach
          key={step.id}
          step={step}
          already={!!step.count && baseline > 0}
          onNext={() => go(index + 1)}
          onSkip={() => go(null)}
        />
      )}
    </Ctx.Provider>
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

function Coach({
  step,
  already,
  onNext,
  onSkip,
}: {
  step: Step
  already: boolean
  onNext: () => void
  onSkip: () => void
}) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [rect, setRect] = useState<DOMRect | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [vw, setVw] = useState(() => window.innerWidth)
  const [vh, setVh] = useState(() => window.innerHeight)

  // acompanha o lugar do botão (rolagem, mudança de tela, janela)
  useEffect(() => {
    let raf = 0
    let last = 'inicio'
    const loop = () => {
      const open = !!document.querySelector('dialog[open]')
      setSheetOpen((o) => (o === open ? o : open))
      const el = step.target ? visibleTarget(step.target) : null
      const r = el?.getBoundingClientRect() ?? null
      const sig = r ? `${r.x}|${r.y}|${r.width}|${r.height}` : ''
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
  }, [step.target, pathname])

  // com um formulário aberto, quem ajuda é a dica dentro dele
  if (sheetOpen) return null

  const n = ACTION_STEPS.findIndex((s) => s.id === step.id)
  const pad = 8
  const centered = !step.target || !rect
  const w = Math.min(360, vw - 32)
  let pos: React.CSSProperties
  if (centered) pos = { left: (vw - w) / 2, top: Math.max(24, vh / 2 - 140) }
  else {
    const below = rect.top + rect.height / 2 < vh / 2
    const left = Math.min(Math.max(16, rect.left + rect.width / 2 - w / 2), vw - w - 16)
    pos = below ? { left, top: rect.bottom + pad + 14 } : { left, bottom: vh - rect.top + pad + 14 }
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-[60]" aria-live="polite">
      {centered ? (
        <div key="dim" className="anim-page absolute inset-0 bg-black/60" />
      ) : (
        <div
          key="spot"
          className="absolute rounded-2xl transition-all duration-300 ease-out"
          style={{
            left: rect.left - pad,
            top: rect.top - pad,
            width: rect.width + pad * 2,
            height: rect.height + pad * 2,
            boxShadow: '0 0 0 9999px rgb(0 0 0 / 0.55)',
          }}
        >
          <span
            className="absolute inset-0 rounded-2xl"
            style={{ animation: 'pulse-ring 1.4s ease-out infinite' }}
          />
        </div>
      )}
      <div
        role="dialog"
        aria-label={step.title}
        className="bg-surface border-sep anim-pop pointer-events-auto absolute rounded-2xl border p-5 shadow-[0_24px_60px_-12px_rgb(0_0_0/0.8)]"
        style={{ ...pos, width: w }}
      >
        <div className="flex items-center justify-between gap-3">
          <span className="text-lime flex items-center gap-1.5 text-[12px] font-semibold">
            <Sparkles size={14} aria-hidden />
            {n >= 0 ? `Passo ${n + 1} de ${ACTION_STEPS.length}` : 'Tutorial'}
          </span>
          {n >= 0 && (
            <span className="flex gap-1" aria-hidden>
              {ACTION_STEPS.map((s, i) => (
                <span
                  key={s.id}
                  className={cx(
                    'h-1.5 rounded-full transition-all',
                    i <= n ? 'bg-lime w-4' : 'bg-surface-3 w-1.5',
                  )}
                />
              ))}
            </span>
          )}
        </div>
        <h2 className="mt-2 text-[18px] leading-6 font-bold">{step.title}</h2>
        <p className="text-label-2 mt-1.5 text-[15px] leading-[21px]">{step.text}</p>
        <div className="mt-4 flex items-center justify-between gap-2">
          {step.id === 'done' ? (
            <span />
          ) : (
            <button
              type="button"
              onClick={onSkip}
              className="text-label-2 hover:text-label py-2 text-[14px]"
            >
              Pular tutorial
            </button>
          )}
          {step.cta ? (
            <Button variant="primary" size="sm" onClick={onNext}>
              {step.cta}
            </Button>
          ) : !rect && step.route && pathname !== step.route ? (
            <Button variant="primary" size="sm" onClick={() => navigate(step.route!)}>
              Ir para {ROUTE_NAMES[step.route] ?? 'lá'}
            </Button>
          ) : already ? (
            <Button variant="primary" size="sm" onClick={onNext}>
              <Check size={15} aria-hidden /> Já tenho, próximo
            </Button>
          ) : (
            <span className="text-label-3 text-[13px]">
              {rect ? 'toque no destaque' : 'procurando…'}
            </span>
          )}
        </div>
      </div>
    </div>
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

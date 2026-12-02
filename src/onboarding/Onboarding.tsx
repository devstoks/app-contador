import { useMemo, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Check, ChevronLeft, Plus, X } from 'lucide-react'
import { useStore } from '@/app/store'
import { useAuth } from '@/auth/AuthGate'
import { useSyncState } from '@/sync/sync'
import { applyTheme } from '@/app/theme'
import { saveIncome, saveSettings } from '@/db/repo'
import type { CardsMode, Deduction, Income, Theme, WorkKind } from '@/domain/types'
import { brl, sumCents, type Cents } from '@/lib/money'
import { dateInMonth, monthOf, todayKey } from '@/lib/dates'
import { Button, ErrorNote, MoneyInput, cx } from '@/components/ui'

/** O salário (ou a renda do trabalho) que já existe, para editar em vez de criar outro. */
export function salaryIncome(incomes: Income[]): Income | undefined {
  // só conta como salário o que foi criado como salário (uma "Mesada" na categoria Salário fica de fora)
  return incomes.find(
    (i) =>
      i.recurring &&
      (i.gross != null || i.description === 'Salário' || i.note === 'renda do trabalho'),
  )
}

type Step = 'work' | 'salary' | 'cards' | 'theme'

/**
 * Perguntas da primeira vez (aparece uma vez para cada conta, inclusive para quem já usava).
 * Quem trabalha já cai na tela do salário.
 */
export function Onboarding() {
  const { settings, ready, data } = useStore()
  const { mode } = useAuth()
  const sync = useSyncState()
  const cloudReady = mode === 'local' || sync.lastSyncAt !== null || sync.status === 'offline'
  if (!ready || !cloudReady || settings.onboarded) return null
  return <Questions key="q" existing={salaryIncome(data.incomes)} />
}

const WORK: { id: WorkKind; label: string; hint: string }[] = [
  { id: 'clt', label: 'Sim, de carteira assinada', hint: 'Salário com descontos (INSS, VT…)' },
  { id: 'self', label: 'Sim, por conta própria', hint: 'Freela, vendas, serviços' },
  { id: 'none', label: 'Não, no momento', hint: 'Mesada, ajuda ou nenhuma entrada fixa' },
]
const CARDS: { id: CardsMode; label: string }[] = [
  { id: 'lend', label: 'Empresto o meu' },
  { id: 'borrow', label: 'Uso o de alguém' },
  { id: 'both', label: 'Os dois' },
  { id: 'none', label: 'Só eu uso o meu' },
]
const THEMES: { id: Theme; label: string; bg: string; card: string }[] = [
  { id: 'dark', label: 'Escuro', bg: '#0a0a0a', card: '#2c2c2e' },
  { id: 'light', label: 'Claro', bg: '#f2f2f7', card: '#ffffff' },
  {
    id: 'auto',
    label: 'Automático',
    bg: 'linear-gradient(90deg,#0a0a0a 50%,#f2f2f7 50%)',
    card: '#8e8e93',
  },
]
const DEDUCTIONS = [
  'INSS',
  'Imposto de renda',
  'Vale-transporte',
  'Plano de saúde',
  'Vale-refeição',
]

function Questions({ existing }: { existing?: Income }) {
  const { settings, toast } = useStore()
  const reduce = useReducedMotion()
  const [step, setStep] = useState<Step>('work')
  const [dir, setDir] = useState(1)
  const [work, setWork] = useState<WorkKind>(settings.work || 'clt')
  const [cards, setCards] = useState<CardsMode>(settings.cardsMode || 'both')
  const [theme, setTheme] = useState<Theme>(settings.theme)
  const [gross, setGross] = useState<Cents>(existing?.gross ?? existing?.amount ?? 0)
  const [deductions, setDeductions] = useState<Deduction[]>(
    existing?.deductions?.length ? existing.deductions : [{ label: 'INSS', amount: 0 }],
  )
  const [day, setDay] = useState(existing ? Number(existing.date.slice(8, 10)) : 5)
  const [error, setError] = useState('')

  const order = useMemo<Step[]>(
    () => (work === 'none' ? ['work', 'cards', 'theme'] : ['work', 'salary', 'cards', 'theme']),
    [work],
  )
  const pos = order.indexOf(step)
  const clt = work === 'clt'
  const ded = clt ? deductions.filter((d) => d.amount > 0) : []
  const net = gross - sumCents(ded.map((d) => d.amount))
  const first = (settings.myName || '').split(' ')[0]

  const go = (n: number) => {
    setError('')
    setDir(n > pos ? 1 : -1)
    setStep(order[n]!)
  }

  const saveSalary = async () => {
    if (gross <= 0)
      return setError(clt ? 'Digite o salário bruto.' : 'Digite quanto costuma entrar por mês.')
    if (net <= 0) return setError(`Os descontos passam do bruto em ${brl(-net)}.`)
    const d = Math.min(28, Math.max(1, day || 1))
    await saveIncome({
      id: existing?.id,
      description: clt ? 'Salário' : 'Trabalho por conta',
      category: clt ? 'Salário' : 'Freela',
      amount: net,
      date:
        existing?.date && Number(existing.date.slice(8, 10)) === d
          ? existing.date
          : dateInMonth(monthOf(todayKey()), d),
      type: clt ? 'fixo' : 'variavel',
      recurring: true,
      endMonth: null,
      note: clt ? '' : 'renda do trabalho',
      transferId: null,
      gross: ded.length ? gross : null,
      deductions: ded,
    })
    go(pos + 1)
  }

  const finish = async () => {
    await saveSettings({ work, cardsMode: cards, theme, onboarded: true })
    toast('Tudo certo! Agora o tour.')
  }

  const variants = {
    enter: (d: number) => (reduce ? { opacity: 0 } : { opacity: 0, x: 40 * d }),
    center: { opacity: 1, x: 0 },
    exit: (d: number) => (reduce ? { opacity: 0 } : { opacity: 0, x: -40 * d }),
  }

  return (
    <motion.div
      className="bg-bg text-label fixed inset-0 z-[70] overflow-y-auto"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      role="dialog"
      aria-modal="true"
      aria-label="Primeiras perguntas"
    >
      <div className="pt-safe mx-auto flex min-h-dvh max-w-[480px] flex-col px-5 pb-8">
        <div className="mt-4 flex items-center gap-3">
          {pos > 0 && (
            <button
              type="button"
              aria-label="Voltar"
              onClick={() => go(pos - 1)}
              className="bg-surface grid size-11 shrink-0 place-items-center rounded-full"
            >
              <ChevronLeft size={22} aria-hidden />
            </button>
          )}
          <div className="flex flex-1 gap-1.5" aria-hidden>
            {order.map((s, i) => (
              <span
                key={s}
                className={cx(
                  'h-[5px] flex-1 rounded-full transition-colors duration-300',
                  i <= pos ? 'bg-lime' : 'bg-surface-2',
                )}
              />
            ))}
          </div>
        </div>

        <div className="relative flex-1">
          <AnimatePresence mode="wait" custom={dir} initial={false}>
            <motion.section
              key={step}
              custom={dir}
              variants={variants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ type: 'spring', stiffness: 320, damping: 32 }}
              className="pt-9"
            >
              {step === 'work' && (
                <>
                  <p className="text-lime text-[14px] font-semibold">
                    Oi{first ? `, ${first}` : ''}. Três perguntas e pronto.
                  </p>
                  <h1 className="mt-2.5 text-[32px] leading-[38px] font-extrabold tracking-[-0.8px]">
                    Você trabalha?
                  </h1>
                  <p className="text-label-2 mt-2 mb-6 text-[15px] leading-[21px]">
                    Assim o app já sabe quanto entra todo mês e calcula quanto sobra.
                  </p>
                  <div className="space-y-2.5" role="radiogroup" aria-label="Você trabalha?">
                    {WORK.map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        role="radio"
                        aria-checked={work === o.id}
                        onClick={() => setWork(o.id)}
                        className={cx(
                          'bg-surface flex min-h-[72px] w-full items-center gap-3.5 rounded-[22px] px-4 py-3.5 text-left transition-shadow',
                          work === o.id && 'shadow-[inset_0_0_0_2px_var(--lime)]',
                        )}
                      >
                        <span className="flex-1">
                          <span className="block text-[17px] font-bold">{o.label}</span>
                          <span className="text-label-2 block text-[13px]">{o.hint}</span>
                        </span>
                        <span
                          className={cx(
                            'grid size-6 place-items-center rounded-full',
                            work === o.id
                              ? 'bg-lime text-on-lime'
                              : 'shadow-[inset_0_0_0_2px_var(--surface-3)]',
                          )}
                        >
                          {work === o.id && <Check size={14} strokeWidth={3} aria-hidden />}
                        </span>
                      </button>
                    ))}
                  </div>
                </>
              )}

              {step === 'salary' && (
                <>
                  <p className="text-lime text-[14px] font-semibold">
                    {clt ? 'Seu salário' : 'Sua renda'}
                  </p>
                  <h1 className="mt-2.5 text-[32px] leading-[38px] font-extrabold tracking-[-0.8px]">
                    {clt ? 'Quanto você recebe?' : 'Quanto costuma entrar?'}
                  </h1>
                  <p className="text-label-2 mt-2 mb-5 text-[15px] leading-[21px]">
                    {clt
                      ? 'Coloque o bruto e os descontos do contracheque. Fica tudo em Minha parte e dá para mudar depois.'
                      : 'Uma média por mês já ajuda. Fica em Minha parte e dá para mudar depois.'}
                  </p>
                  <div className="bg-surface [&>*]:border-sep overflow-hidden rounded-[22px] [&>*:not(:last-child)]:border-b">
                    <div className="flex items-center gap-3 px-4 py-2">
                      <span className="flex-1 text-[16px] font-semibold">
                        {clt ? 'Salário bruto' : 'Por mês'}
                      </span>
                      <div className="w-40">
                        <MoneyInput
                          value={gross}
                          onChange={setGross}
                          ariaLabel={clt ? 'Salário bruto' : 'Quanto entra por mês'}
                          autoFocus
                        />
                      </div>
                    </div>
                    {clt &&
                      deductions.map((d, i) => (
                        <div key={i} className="flex items-center gap-2 px-4 py-2">
                          <input
                            aria-label="Nome do desconto"
                            className="placeholder:text-label-3 min-w-0 flex-1 bg-transparent text-[15px] outline-none"
                            value={d.label}
                            placeholder="Desconto"
                            onChange={(e) =>
                              setDeductions((all) =>
                                all.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)),
                              )
                            }
                          />
                          <div className="w-32">
                            <MoneyInput
                              value={d.amount}
                              onChange={(v) =>
                                setDeductions((all) =>
                                  all.map((x, k) => (k === i ? { ...x, amount: v } : x)),
                                )
                              }
                              ariaLabel={`Valor de ${d.label || 'desconto'}`}
                            />
                          </div>
                          <button
                            type="button"
                            aria-label={`Tirar ${d.label || 'desconto'}`}
                            className="text-label-2 hover:text-label grid size-8 place-items-center rounded-full"
                            onClick={() => setDeductions((all) => all.filter((_, k) => k !== i))}
                          >
                            <X size={16} aria-hidden />
                          </button>
                        </div>
                      ))}
                    {clt && (
                      <div className="flex flex-wrap gap-2 px-4 py-3">
                        {[
                          ...DEDUCTIONS.filter((l) => !deductions.some((d) => d.label === l)),
                          'Outro',
                        ].map((l) => (
                          <button
                            key={l}
                            type="button"
                            onClick={() =>
                              setDeductions((d) => [
                                ...d,
                                { label: l === 'Outro' ? '' : l, amount: 0 },
                              ])
                            }
                            className="bg-surface-2 text-label-2 hover:text-label flex h-8 items-center gap-1 rounded-full px-3 text-[13px] font-semibold"
                          >
                            <Plus size={13} aria-hidden /> {l}
                          </button>
                        ))}
                      </div>
                    )}
                    <label className="flex items-center justify-between gap-3 px-4 py-3">
                      <span className="text-[15px]">Cai todo dia</span>
                      <input
                        inputMode="numeric"
                        aria-label="Dia em que cai"
                        className="bg-surface-2 num h-10 w-16 rounded-xl text-center text-[16px] font-semibold outline-none focus:shadow-[0_0_0_2px_var(--lime)]"
                        value={day || ''}
                        onChange={(e) =>
                          setDay(
                            Math.min(31, parseInt(e.target.value.replace(/\D/g, '') || '0', 10)),
                          )
                        }
                      />
                    </label>
                  </div>
                  <div className="bg-lime-soft mt-4 flex items-center justify-between rounded-[18px] px-4 py-3.5">
                    <span className="text-lime text-[15px] font-semibold">Cai na conta</span>
                    <span className="num text-lime text-[22px] font-extrabold">
                      {brl(Math.max(0, net))}
                    </span>
                  </div>
                </>
              )}

              {step === 'cards' && (
                <>
                  <p className="text-lime text-[14px] font-semibold">Cartões</p>
                  <h1 className="mt-2.5 text-[32px] leading-[38px] font-extrabold tracking-[-0.8px]">
                    Os cartões circulam?
                  </h1>
                  <p className="text-label-2 mt-2 mb-6 text-[15px] leading-[21px]">
                    Se alguém usa o seu ou você usa o de alguém, o app separa quem deve o quê.
                  </p>
                  <div
                    className="grid grid-cols-2 gap-2.5"
                    role="radiogroup"
                    aria-label="Os cartões circulam?"
                  >
                    {CARDS.map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        role="radio"
                        aria-checked={cards === o.id}
                        onClick={() => setCards(o.id)}
                        className={cx(
                          'bg-surface flex h-[120px] flex-col justify-between rounded-[22px] p-4 text-left transition-shadow',
                          cards === o.id && 'shadow-[inset_0_0_0_2px_var(--lime)]',
                        )}
                      >
                        <span
                          className={cx(
                            'grid size-6 place-items-center rounded-[7px]',
                            cards === o.id
                              ? 'bg-lime text-on-lime'
                              : 'shadow-[inset_0_0_0_2px_var(--surface-3)]',
                          )}
                        >
                          {cards === o.id && <Check size={14} strokeWidth={3} aria-hidden />}
                        </span>
                        <span className="text-[16px] leading-5 font-bold">{o.label}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}

              {step === 'theme' && (
                <>
                  <p className="text-lime text-[14px] font-semibold">Aparência</p>
                  <h1 className="mt-2.5 text-[32px] leading-[38px] font-extrabold tracking-[-0.8px]">
                    Escuro ou claro?
                  </h1>
                  <p className="text-label-2 mt-2 mb-6 text-[15px] leading-[21px]">
                    Dá para trocar quando quiser em Perfil, Aparência.
                  </p>
                  <div
                    className="grid grid-cols-3 gap-2.5"
                    role="radiogroup"
                    aria-label="Aparência"
                  >
                    {THEMES.map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        role="radio"
                        aria-checked={theme === o.id}
                        onClick={() => {
                          setTheme(o.id)
                          applyTheme(o.id)
                        }}
                        className={cx(
                          'bg-surface flex flex-col items-center gap-2.5 rounded-[22px] p-2.5 transition-shadow',
                          theme === o.id && 'shadow-[inset_0_0_0_2px_var(--lime)]',
                        )}
                      >
                        <span
                          className="flex h-[120px] w-full flex-col gap-1.5 rounded-[14px] p-2.5"
                          style={{ background: o.bg }}
                          aria-hidden
                        >
                          <span className="bg-lime h-[34px] rounded-lg" />
                          <span className="h-4 rounded-md" style={{ background: o.card }} />
                          <span className="h-4 rounded-md" style={{ background: o.card }} />
                        </span>
                        <span className="text-[14px] font-bold">{o.label}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </motion.section>
          </AnimatePresence>
        </div>

        <ErrorNote>{error}</ErrorNote>
        <Button
          variant="primary"
          size="lg"
          className="mt-4"
          onClick={() => {
            if (step === 'salary') void saveSalary()
            else if (step === 'theme') void finish()
            else go(pos + 1)
          }}
        >
          {step === 'salary'
            ? 'Salvar e continuar'
            : step === 'theme'
              ? 'Terminar e ver o tour'
              : 'Continuar'}
        </Button>
        {step === 'salary' && (
          <button
            type="button"
            className="text-label-2 mt-2 h-11 text-[15px] font-semibold"
            onClick={() => go(pos + 1)}
          >
            Fazer depois
          </button>
        )}
      </div>
    </motion.div>
  )
}

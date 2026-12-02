import { useState } from 'react'
import { Link } from 'react-router'
import { Briefcase, ChevronRight, Plus, X } from 'lucide-react'
import { useStore } from '@/app/store'
import { saveIncome, saveSettings } from '@/db/repo'
import { incomeOccurrences } from '@/domain/schedule'
import type { Deduction, Income, WorkKind } from '@/domain/types'
import { salaryIncome } from '@/onboarding/Onboarding'
import { brl, sumCents, type Cents } from '@/lib/money'
import { addMonths, dateInMonth, daysBetween, monthName, monthOf, todayKey } from '@/lib/dates'
import { Rise, SectionTitle } from '@/components/Shell'
import {
  BackLink,
  BigAmount,
  Button,
  ErrorNote,
  MoneyInput,
  Segmented,
  Sheet,
  cx,
} from '@/components/ui'

const WORK_LABEL: Record<WorkKind, string> = {
  clt: 'Carteira assinada',
  self: 'Por conta própria',
  none: 'Não trabalho no momento',
  '': 'Não informado',
}

/** Meu salário: quanto cai, quando, os descontos e os últimos meses. */
export default function Salary() {
  const { data, settings, today } = useStore()
  const [editing, setEditing] = useState(false)
  const salary = salaryIncome(data.incomes)
  const now = monthOf(today)
  const day = salary ? Number(salary.date.slice(8, 10)) : null
  const next = day
    ? dateInMonth(now, day) >= today
      ? dateInMonth(now, day)
      : dateInMonth(addMonths(now, 1), day)
    : null
  const inDays = next ? daysBetween(today, next) : null
  const dedTotal = sumCents((salary?.deductions ?? []).map((d) => d.amount))
  const history = salary ? incomeOccurrences(salary, addMonths(now, -2), now) : []

  return (
    <div className="pt-safe px-4 lg:max-w-[720px] lg:px-0">
      <div className="pt-2 lg:pt-4">
        <BackLink to="/eu" label="Minha parte" />
      </div>
      <Rise>
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-[34px] font-extrabold tracking-[-0.8px]">
            {salary?.category === 'Freela' ? 'Minha renda' : 'Meu salário'}
          </h1>
          {salary && (
            <Button size="sm" onClick={() => setEditing(true)}>
              Editar
            </Button>
          )}
        </div>
      </Rise>

      {!salary ? (
        <Rise i={1}>
          <section className="bg-surface mt-4 flex flex-col items-center gap-3 rounded-[26px] px-6 py-10 text-center">
            <span className="bg-lime text-on-lime grid size-14 place-items-center rounded-[18px]">
              <Briefcase size={26} aria-hidden />
            </span>
            <h2 className="text-[20px] font-bold">Configure seu salário</h2>
            <p className="text-label-2 max-w-[34ch] text-[15px]">
              Coloque o bruto, os descontos do contracheque e o dia em que cai. Ele entra sozinho
              todo mês em Minha parte.
            </p>
            <Button variant="primary" onClick={() => setEditing(true)}>
              Configurar salário
            </Button>
          </section>
        </Rise>
      ) : (
        <>
          <Rise i={1}>
            <section className="bg-tile text-on-tile mt-4 flex flex-col gap-3.5 rounded-[26px] p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[14px] opacity-60">Cai na conta todo dia {day}</p>
                  <BigAmount value={salary.amount} size={38} centsClassName="opacity-50" />
                </div>
                {inDays !== null && (
                  <span className="bg-lime text-on-lime shrink-0 rounded-full px-2.5 py-1.5 text-[12px] font-bold">
                    {inDays === 0 ? 'hoje' : inDays === 1 ? 'amanhã' : `em ${inDays} dias`}
                  </span>
                )}
              </div>
              {salary.gross && dedTotal > 0 && (
                <>
                  <div className="flex h-3 gap-[3px] overflow-hidden rounded-full" aria-hidden>
                    <span className="bg-lime" style={{ flex: salary.amount }} />
                    <span className="bg-lavender" style={{ flex: dedTotal }} />
                  </div>
                  <div className="flex justify-between text-[13px]">
                    <span className="opacity-60">
                      bruto <b className="opacity-100">{brl(salary.gross)}</b>
                    </span>
                    <span className="opacity-60">
                      descontos <b>{brl(dedTotal)}</b>
                    </span>
                  </div>
                </>
              )}
            </section>
          </Rise>

          {!!salary.deductions?.length && (
            <Rise i={2}>
              <SectionTitle>Descontos do contracheque</SectionTitle>
              <div className="bg-surface rounded-[24px] px-4">
                {salary.deductions.map((d, i) => (
                  <div
                    key={i}
                    className={cx(
                      'flex justify-between py-3.5 text-[15px]',
                      i < salary.deductions!.length - 1 && 'border-sep border-b',
                    )}
                  >
                    <span>{d.label}</span>
                    <span className="num text-label-2">− {brl(d.amount)}</span>
                  </div>
                ))}
              </div>
            </Rise>
          )}
        </>
      )}

      <Rise i={3}>
        <SectionTitle>Trabalho</SectionTitle>
        <div className="bg-surface rounded-[24px] px-4">
          <Link
            to="/perfil"
            className="border-sep flex items-center justify-between gap-3 border-b py-3.5 text-[15px]"
          >
            <span>Cargo</span>
            <span className="text-label-2 flex items-center gap-1">
              {settings.role || 'adicionar'} <ChevronRight size={16} aria-hidden />
            </span>
          </Link>
          <div className="flex items-center justify-between gap-3 py-2.5 text-[15px]">
            <span>Tipo</span>
            <select
              aria-label="Tipo de trabalho"
              value={settings.work}
              onChange={(e) => void saveSettings({ work: e.target.value as WorkKind })}
              className="text-label-2 bg-transparent text-right outline-none"
            >
              {(['clt', 'self', 'none', ''] as WorkKind[]).map((k) => (
                <option key={k} value={k}>
                  {WORK_LABEL[k]}
                </option>
              ))}
            </select>
          </div>
        </div>
      </Rise>

      {history.length > 0 && (
        <Rise i={4}>
          <SectionTitle>Últimos meses</SectionTitle>
          <div className="grid grid-cols-3 gap-2">
            {history.map((h) => {
              const date = dateInMonth(h.month, day ?? 1)
              const got = date <= today
              return (
                <span
                  key={h.month}
                  className={cx(
                    'bg-surface flex flex-col gap-0.5 rounded-[18px] p-3',
                    !got && 'shadow-[inset_0_0_0_2px_var(--surface-2)]',
                  )}
                >
                  <span className="text-label-2 text-[12px] capitalize">{monthName(h.month)}</span>
                  <b className="num text-[15px]">{brl(h.amount)}</b>
                  <span className={cx('text-[12px]', got ? 'text-lime' : 'text-orange')}>
                    {got ? 'recebido' : `dia ${day}`}
                  </span>
                </span>
              )
            })}
          </div>
        </Rise>
      )}

      <Sheet
        open={editing}
        onClose={() => setEditing(false)}
        title={salary ? 'Editar salário' : 'Configurar salário'}
      >
        {editing && <SalaryForm existing={salary} onClose={() => setEditing(false)} />}
      </Sheet>
    </div>
  )
}

const DEDUCTIONS = [
  'INSS',
  'Imposto de renda',
  'Vale-transporte',
  'Plano de saúde',
  'Vale-refeição',
]

/** Salário com bruto, descontos e dia (o valor da entrada é o líquido). */
export function SalaryForm({ existing, onClose }: { existing?: Income; onClose: () => void }) {
  const { settings, toast } = useStore()
  const [kind, setKind] = useState<'clt' | 'self'>(
    existing?.category === 'Freela' || settings.work === 'self' ? 'self' : 'clt',
  )
  const [gross, setGross] = useState<Cents>(existing?.gross ?? existing?.amount ?? 0)
  const [deductions, setDeductions] = useState<Deduction[]>(
    existing?.deductions?.length ? existing.deductions : [{ label: 'INSS', amount: 0 }],
  )
  const [day, setDay] = useState(existing ? Number(existing.date.slice(8, 10)) : 5)
  const [error, setError] = useState('')
  const clt = kind === 'clt'
  const ded = clt ? deductions.filter((d) => d.amount > 0) : []
  const net = gross - sumCents(ded.map((d) => d.amount))

  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault()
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
            existing && Number(existing.date.slice(8, 10)) === d
              ? existing.date
              : dateInMonth(monthOf(todayKey()), d),
          type: clt ? 'fixo' : 'variavel',
          recurring: true,
          endMonth: existing?.endMonth ?? null,
          note: clt ? '' : 'renda do trabalho',
          transferId: null,
          gross: ded.length ? gross : null,
          deductions: ded,
        })
        if (settings.work !== kind) await saveSettings({ work: kind })
        onClose()
        toast(existing ? 'Salário atualizado' : 'Salário configurado')
      }}
    >
      <Segmented<'clt' | 'self'>
        label="Tipo"
        value={kind}
        onChange={setKind}
        options={[
          { value: 'clt', label: 'Carteira assinada' },
          { value: 'self', label: 'Por conta própria' },
        ]}
      />
      <div className="bg-surface-2 [&>*]:border-surface-3 overflow-hidden rounded-2xl [&>*:not(:last-child)]:border-b">
        <div className="flex items-center gap-3 px-4 py-2">
          <span className="flex-1 text-[15px] font-semibold">
            {clt ? 'Salário bruto' : 'Por mês (média)'}
          </span>
          <div className="w-40">
            <MoneyInput
              value={gross}
              onChange={setGross}
              ariaLabel={clt ? 'Salário bruto' : 'Quanto entra por mês'}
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
                    setDeductions((all) => all.map((x, k) => (k === i ? { ...x, amount: v } : x)))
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
            {[...DEDUCTIONS.filter((l) => !deductions.some((d) => d.label === l)), 'Outro'].map(
              (l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() =>
                    setDeductions((d) => [...d, { label: l === 'Outro' ? '' : l, amount: 0 }])
                  }
                  className="bg-surface-3 text-label-2 hover:text-label flex h-8 items-center gap-1 rounded-full px-3 text-[13px] font-semibold"
                >
                  <Plus size={13} aria-hidden /> {l}
                </button>
              ),
            )}
          </div>
        )}
        <label className="flex items-center justify-between gap-3 px-4 py-3">
          <span className="text-[15px]">Cai todo dia</span>
          <input
            inputMode="numeric"
            aria-label="Dia em que cai"
            className="bg-surface-3 num h-10 w-16 rounded-xl text-center text-[16px] font-semibold outline-none focus:shadow-[0_0_0_2px_var(--lime)]"
            value={day || ''}
            onChange={(e) =>
              setDay(Math.min(31, parseInt(e.target.value.replace(/\D/g, '') || '0', 10)))
            }
          />
        </label>
      </div>
      <div className="bg-lime-soft flex items-center justify-between rounded-[18px] px-4 py-3.5">
        <span className="text-lime text-[15px] font-semibold">Cai na conta</span>
        <span className="num text-lime text-[22px] font-extrabold">{brl(Math.max(0, net))}</span>
      </div>
      <ErrorNote>{error}</ErrorNote>
      <Button type="submit" variant="primary" size="lg">
        Salvar salário
      </Button>
    </form>
  )
}

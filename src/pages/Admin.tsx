import { useCallback, useEffect, useState } from 'react'
import { Navigate } from 'react-router'
import { RefreshCw, ShieldCheck } from 'lucide-react'
import { useAuth } from '@/auth/AuthGate'
import { isAdmin } from '@/app/admin'
import { supabase } from '@/sync/supabase'
import { Rise, SectionTitle, TopBar } from '@/components/Shell'
import { Loader } from '@/components/Splash'
import { cx } from '@/components/ui'

interface DayStat {
  day: string
  signups: number
  active: number
  avg_seconds: number
}

interface Stats {
  generated_at: string
  users_total: number
  users_today: number
  users_7d: number
  users_30d: number
  users_with_data: number
  online_now: number
  active_today: number
  active_7d: number
  active_30d: number
  avg_seconds_today: number
  avg_seconds_7d: number
  total_seconds_today: number
  sessions_7d: number
  avg_session_seconds_7d: number
  by_day: DayStat[]
  records: Record<string, number>
}

const RECORD_LABELS: [string, string][] = [
  ['cards', 'Cartões'],
  ['people', 'Pessoas'],
  ['expenses', 'Gastos'],
  ['incomes', 'Entradas'],
  ['transfers', 'Acertos'],
  ['invoicePayments', 'Faturas pagas'],
  ['savings', 'Cofrinhos'],
  ['savingsMoves', 'Movimentos de cofrinho'],
]

/** 1h 05min, 12min, 40s */
function duration(secs: number): string {
  const s = Math.round(secs)
  if (s < 60) return `${s}s`
  const m = Math.round(s / 60)
  if (m < 60) return `${m}min`
  const h = Math.floor(m / 60)
  return m % 60 ? `${h}h ${String(m % 60).padStart(2, '0')}min` : `${h}h`
}

const n = (v: number) => v.toLocaleString('pt-BR')

/** Painel do desenvolvedor: cadastros, quem está usando agora e tempo de uso. Só contagens. */
export default function Admin() {
  const { account } = useAuth()
  const [stats, setStats] = useState<Stats | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const load = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    const { data, error: e } = await supabase.rpc('admin_stats')
    setLoading(false)
    if (e) {
      setError(
        e.code === '42501'
          ? 'Esta conta não tem acesso ao painel.'
          : 'Não deu para carregar os números. Confira a internet.',
      )
      return
    }
    setError('')
    setStats(data as Stats)
  }, [])

  useEffect(() => {
    const first = setTimeout(() => void load(), 0)
    // "usando agora" muda rápido: atualiza a cada 30 segundos
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') void load()
    }, 30_000)
    return () => {
      clearTimeout(first)
      clearInterval(t)
    }
  }, [load])

  if (!isAdmin(account?.email)) return <Navigate to="/" replace />

  const time = stats
    ? new Date(stats.generated_at).toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : ''

  return (
    <div className="pt-safe px-4 lg:px-0">
      <div className="lg:hidden">
        <TopBar />
      </div>
      <Rise>
        <header className="flex flex-wrap items-end justify-between gap-3 pt-3 lg:pt-4">
          <div>
            <p className="text-lime flex items-center gap-1.5 text-[13px] font-semibold">
              <ShieldCheck size={15} aria-hidden /> Só você vê esta tela
            </p>
            <h1 className="text-[34px] font-extrabold tracking-[-0.8px]">Painel do app</h1>
            <p className="text-label-2 text-[14px]">
              {time ? `Atualizado às ${time}, de 30 em 30 segundos` : 'Carregando…'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            aria-label="Atualizar agora"
            className="bg-surface hover:bg-surface-2 grid size-11 place-items-center rounded-full transition-colors"
          >
            <RefreshCw size={19} className={cx(loading && 'animate-spin')} aria-hidden />
          </button>
        </header>
      </Rise>

      {error && (
        <p className="bg-red-soft text-red-ink mt-4 rounded-2xl px-4 py-3 text-[15px]">{error}</p>
      )}
      {!stats && !error && (
        <div className="grid min-h-[40dvh] place-items-center">
          <Loader />
        </div>
      )}

      {stats && (
        <>
          <div className="mt-4 grid gap-2.5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:gap-4">
            <Rise i={1}>
              <section className="bg-lime text-on-lime flex h-full flex-col justify-between gap-4 rounded-[26px] p-5">
                <p className="flex items-center gap-2 text-[14px] font-semibold opacity-80">
                  <span className="relative flex size-2.5">
                    {stats.online_now > 0 && (
                      <span className="absolute inset-0 animate-ping rounded-full bg-[#0a0a0a] opacity-50" />
                    )}
                    <span className="relative size-2.5 rounded-full bg-[#0a0a0a]" />
                  </span>
                  Usando agora
                </p>
                <p className="num text-[64px] leading-[64px] font-extrabold tracking-[-2px]">
                  {n(stats.online_now)}
                </p>
                <p className="text-[14px] opacity-75">
                  {n(stats.active_today)}{' '}
                  {stats.active_today === 1 ? 'pessoa abriu' : 'pessoas abriram'} o app hoje,
                  somando {duration(stats.total_seconds_today)}
                </p>
              </section>
            </Rise>
            <Rise i={2} className="grid grid-cols-2 gap-2.5 lg:gap-4">
              <Tile
                label="Cadastros"
                value={n(stats.users_total)}
                sub={`+${n(stats.users_today)} hoje, +${n(stats.users_7d)} em 7 dias`}
              />
              <Tile
                label="Ativos em 7 dias"
                value={n(stats.active_7d)}
                sub={`${n(stats.active_30d)} em 30 dias`}
              />
              <Tile
                label="Tempo médio por dia"
                value={duration(stats.avg_seconds_7d)}
                sub={`por pessoa, últimos 7 dias. Hoje: ${duration(stats.avg_seconds_today)}`}
              />
              <Tile
                label="Sessões em 7 dias"
                value={n(stats.sessions_7d)}
                sub={`cada uma dura ${duration(stats.avg_session_seconds_7d)} em média`}
              />
              <Tile
                label="Já lançaram algo"
                value={n(stats.users_with_data)}
                sub={
                  stats.users_total
                    ? `${Math.round((stats.users_with_data / stats.users_total) * 100)}% de quem se cadastrou`
                    : ''
                }
              />
              <Tile label="Cadastros em 30 dias" value={n(stats.users_30d)} sub="contando hoje" />
            </Rise>
          </div>

          <div className="mt-2 grid gap-x-4 lg:grid-cols-2">
            <Rise i={3}>
              <SectionTitle>Pessoas ativas por dia</SectionTitle>
              <Bars
                days={stats.by_day}
                pick={(d) => d.active}
                color="var(--lime)"
                hint={(d) =>
                  d.active
                    ? `${d.active} ${d.active === 1 ? 'ativa' : 'ativas'}, ${duration(d.avg_seconds)} em média`
                    : 'ninguém abriu'
                }
              />
            </Rise>
            <Rise i={4}>
              <SectionTitle>Cadastros por dia</SectionTitle>
              <Bars
                days={stats.by_day}
                pick={(d) => d.signups}
                color="var(--lavender)"
                hint={(d) => `${d.signups} ${d.signups === 1 ? 'cadastro' : 'cadastros'}`}
              />
            </Rise>
          </div>

          <Rise i={5}>
            <SectionTitle>O que já foi lançado (todo mundo)</SectionTitle>
            <div className="bg-surface grid grid-cols-2 rounded-[24px] px-4 py-1 sm:grid-cols-4">
              {RECORD_LABELS.map(([k, label]) => (
                <div key={k} className="py-3">
                  <span className="text-label-2 block text-[12px]">{label}</span>
                  <b className="num block text-[20px]">{n(stats.records[k] ?? 0)}</b>
                </div>
              ))}
            </div>
            <p className="text-label-3 mt-3 px-1 text-[12px]">
              Só contagens: nada do que as pessoas lançam aparece aqui. O tempo de uso conta só com
              o app aberto na tela, e "usando agora" é quem mexeu nos últimos 2 minutos.
            </p>
          </Rise>
        </>
      )}
    </div>
  )
}

function Tile({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="bg-surface flex min-h-[118px] flex-col justify-between rounded-[22px] p-4">
      <span className="text-label-2 text-[13px] font-semibold">{label}</span>
      <span>
        <b className="num block text-[26px] leading-8 tracking-[-0.5px]">{value}</b>
        <span className="text-label-2 block text-[12px] leading-4">{sub}</span>
      </span>
    </div>
  )
}

/** Barras dos últimos 30 dias (passe o dedo ou o mouse para ver o número do dia). */
function Bars({
  days,
  pick,
  color,
  hint,
}: {
  days: DayStat[]
  pick: (d: DayStat) => number
  color: string
  hint: (d: DayStat) => string
}) {
  const [sel, setSel] = useState<number | null>(null)
  const max = Math.max(1, ...days.map(pick))
  const shown = sel !== null ? days[sel] : days[days.length - 1]
  const label = (d: DayStat) =>
    new Date(`${d.day}T12:00:00`)
      .toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' })
      .replace('.', '')
  return (
    <div className="bg-surface rounded-[24px] p-4">
      <p className="text-[14px]">
        <b>{shown ? label(shown) : ''}</b>
        <span className="text-label-2">{shown ? `: ${hint(shown)}` : ''}</span>
      </p>
      <div className="mt-3 flex h-[110px] items-end gap-[3px]" onMouseLeave={() => setSel(null)}>
        {days.map((d, i) => {
          const v = pick(d)
          return (
            <button
              key={d.day}
              type="button"
              aria-label={`${label(d)}: ${hint(d)}`}
              onMouseEnter={() => setSel(i)}
              onFocus={() => setSel(i)}
              onClick={() => setSel(i)}
              className="flex h-full flex-1 items-end"
            >
              <span
                className="block w-full rounded-t-[4px] rounded-b-[2px] transition-[height] duration-500"
                style={{
                  height: v ? `${Math.max(6, (v / max) * 100)}%` : '3px',
                  background: v ? color : 'var(--surface-3)',
                  opacity: sel === null || sel === i ? 1 : 0.45,
                }}
              />
            </button>
          )
        })}
      </div>
      <div className="text-label-3 mt-1.5 flex justify-between text-[11px]">
        <span>{days[0] ? label(days[0]) : ''}</span>
        <span>hoje</span>
      </div>
    </div>
  )
}

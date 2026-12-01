import type { ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import { Cloud, CloudOff, RefreshCw } from 'lucide-react'
import { useStore } from '@/app/store'
import { useAuth } from '@/auth/AuthGate'
import { syncNow, useSyncState } from '@/sync/sync'
import { Avatar, cx } from './ui'

/**
 * Coluna do app. No celular ocupa a tela, com a barra de abas embaixo.
 * No computador (tela larga) vira painel: menu à esquerda e conteúdo em duas colunas.
 */
export function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="relative min-h-dvh w-full">
      <SideBar />
      <div className="lg:pl-[240px]">
        <div className="relative mx-auto min-h-dvh w-full max-w-[480px] lg:max-w-[1100px] lg:px-10">
          {children}
        </div>
      </div>
      <TabBar />
    </div>
  )
}

/**
 * Tela padrão: parte de cima escura (os números grandes) e folha branca embaixo (as listas).
 */
export function Page({
  header,
  children,
  paperClassName,
}: {
  header: ReactNode
  children?: ReactNode
  paperClassName?: string
}) {
  return (
    <div className="flex min-h-dvh flex-col lg:grid lg:grid-cols-[minmax(340px,400px)_minmax(0,1fr)] lg:items-start lg:gap-8">
      <header className="pt-safe px-5 pb-6 lg:sticky lg:top-0 lg:max-h-dvh lg:overflow-y-auto lg:px-0 lg:pt-8">
        {header}
      </header>
      {children !== undefined && (
        <section
          className={cx(
            'on-paper bg-paper text-ink flex-1 rounded-t-[28px] px-5 pt-2 pb-[calc(112px+env(safe-area-inset-bottom))] lg:my-8 lg:min-h-[calc(100dvh-64px)] lg:rounded-[28px] lg:px-8 lg:pt-6 lg:pb-8',
            paperClassName,
          )}
        >
          <div className="mx-auto mb-3 h-[5px] w-9 rounded-full bg-[#D1D1D6] lg:hidden" aria-hidden />
          {children}
        </section>
      )}
    </div>
  )
}

/** Título de seção dentro da folha branca. */
export function PaperTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mt-1 mb-1 flex min-h-8 items-baseline justify-between gap-3">
      <h2 className="text-[17px] font-semibold">{children}</h2>
      {action}
    </div>
  )
}

export function PaperLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="text-link text-[15px] font-semibold active:opacity-60">
      {children}
    </Link>
  )
}

function greeting(): string {
  const h = new Date().getHours()
  return h < 12 ? 'Bom dia,' : h < 18 ? 'Boa tarde,' : 'Boa noite,'
}

/** Topo das abas: avatar (vai para Ajustes), saudação e o estado da sincronização. */
export function TopBar() {
  const { settings } = useStore()
  const { account } = useAuth()
  const name = settings.myName || account?.name || ''
  const first = name.split(' ')[0]
  return (
    <div className="flex h-12 items-center justify-between">
      <Link to="/perfil" className="flex items-center gap-3 active:opacity-70" aria-label="Perfil">
        <Avatar name={name || account?.email || 'C'} color="#B8F36A" size={40} photo={settings.photo} />
        {first ? (
          <span>
            <span className="text-label-2 block text-[13px] leading-4">{greeting()}</span>
            <span className="block text-[17px] leading-[22px] font-semibold">{first}</span>
          </span>
        ) : (
          <span className="text-[17px] font-semibold">{greeting().replace(',', '')}</span>
        )}
      </Link>
      <SyncButton />
    </div>
  )
}

export function SyncButton() {
  const { mode } = useAuth()
  const s = useSyncState()
  if (mode === 'local') return null
  const label =
    s.status === 'syncing'
      ? 'Sincronizando…'
      : s.status === 'offline'
        ? `Sem internet${s.pending ? `: ${s.pending} mudança(s) esperando` : ''}`
        : s.status === 'error'
          ? `Não sincronizou: ${s.error ?? ''}`
          : s.pending
            ? `${s.pending} mudança(s) para enviar`
            : 'Tudo salvo na nuvem'
  const Icon = s.status === 'syncing' ? RefreshCw : s.status === 'offline' || s.status === 'error' ? CloudOff : Cloud
  return (
    <button
      type="button"
      onClick={() => void syncNow()}
      aria-label={label}
      title={label}
      className="bg-surface text-label relative grid size-11 place-items-center rounded-full active:bg-surface-2"
    >
      <Icon size={20} className={cx(s.status === 'syncing' && 'animate-spin', s.status === 'error' && 'text-red')} />
      {(s.pending > 0 || s.status === 'error') && (
        <span
          className={cx(
            'border-bg absolute top-2 right-2 size-2.5 rounded-full border-2',
            s.status === 'error' ? 'bg-red' : 'bg-orange',
          )}
        />
      )}
    </button>
  )
}

const TABS = [
  {
    to: '/',
    label: 'Início',
    icon: (on: boolean) => (
      <svg width="24" height="24" viewBox="0 0 24 24" fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden>
        <path d="M3 10a2 2 0 0 1 .7-1.5l7-6a2 2 0 0 1 2.6 0l7 6a2 2 0 0 1 .7 1.5v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      </svg>
    ),
  },
  {
    to: '/faturas',
    label: 'Faturas',
    icon: (on: boolean) => (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <rect width="20" height="14" x="2" y="5" rx="2" fill={on ? 'currentColor' : 'none'} />
        <path d="M2 10h20" stroke={on ? 'var(--paper)' : 'currentColor'} />
      </svg>
    ),
  },
  null,
  {
    to: '/pessoas',
    label: 'Pessoas',
    icon: (on: boolean) => (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" fill={on ? 'currentColor' : 'none'} />
        <circle cx="9" cy="7" r="4" fill={on ? 'currentColor' : 'none'} />
        <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    ),
  },
  {
    to: '/gastos',
    label: 'Gastos',
    icon: (on: boolean) => (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M21.21 15.89A10 10 0 1 1 8 2.83" />
        <path d="M22 12A10 10 0 0 0 12 2v10z" fill={on ? 'currentColor' : 'none'} />
      </svg>
    ),
  },
] as const

/** Menu lateral do computador (só aparece em tela larga). */
function SideBar() {
  const { openEntry, settings } = useStore()
  const { account } = useAuth()
  const name = settings.myName || account?.name || ''
  const sync = useSyncState()
  const items = TABS.filter((t): t is NonNullable<(typeof TABS)[number]> => t !== null)
  return (
    <aside
      aria-label="Menu"
      className="border-sep fixed inset-y-0 left-0 z-30 hidden w-[240px] flex-col border-r bg-[#0F0F10] px-4 py-6 lg:flex"
    >
      <Link to="/" className="flex items-center gap-2.5 px-2">
        <img src="./favicon.svg" alt="" className="size-8 rounded-lg" />
        <span className="text-[19px] font-bold tracking-[-0.3px]">Contador</span>
      </Link>
      <button
        type="button"
        onClick={() => openEntry({ kind: 'expense' })}
        className="bg-lime text-on-lime mt-6 flex h-11 items-center justify-center gap-2 rounded-xl text-[15px] font-semibold transition active:scale-[0.98]"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden>
          <path d="M5 12h14" />
          <path d="M12 5v14" />
        </svg>
        Novo lançamento
      </button>
      <nav className="mt-6 flex flex-col gap-1">
        {items.map((t) => (
          <NavLink
            key={t.to}
            to={t.to}
            end={t.to === '/'}
            className={({ isActive }) =>
              cx(
                'flex h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-semibold transition',
                isActive ? 'bg-surface-2 text-label' : 'text-label-2 hover:bg-surface hover:text-label',
              )
            }
          >
            {({ isActive }) => (
              <>
                {t.icon(isActive)}
                {t.label}
              </>
            )}
          </NavLink>
        ))}
      </nav>
      <div className="mt-auto flex flex-col gap-1">
        <NavLink
          to="/ajustes"
          className={({ isActive }) =>
            cx(
              'flex h-10 items-center rounded-xl px-3 text-[14px] font-semibold',
              isActive ? 'bg-surface-2 text-label' : 'text-label-2 hover:bg-surface hover:text-label',
            )
          }
        >
          Ajustes
        </NavLink>
        <NavLink
          to="/perfil"
          className={({ isActive }) =>
            cx('mt-2 flex items-center gap-3 rounded-xl p-2', isActive ? 'bg-surface-2' : 'hover:bg-surface')
          }
        >
          <Avatar name={name || account?.email || 'C'} color="#B8F36A" size={36} photo={settings.photo} />
          <span className="min-w-0">
            <span className="block truncate text-[14px] font-semibold">{name || 'Perfil'}</span>
            <span className="text-label-2 block truncate text-[12px]">
              {sync.status === 'off'
                ? 'só neste aparelho'
                : sync.status === 'error'
                  ? 'sincronização com problema'
                  : sync.status === 'offline'
                    ? 'sem internet'
                    : sync.pending
                      ? 'sincronizando…'
                      : 'salvo na nuvem'}
            </span>
          </span>
        </NavLink>
      </div>
    </aside>
  )
}

function TabBar() {
  const { openEntry } = useStore()
  const { pathname } = useLocation()
  if (pathname.startsWith('/ajustes') || pathname.startsWith('/perfil')) return null
  return (
    <nav
      aria-label="Principal"
      className="pb-safe border-paper-sep fixed inset-x-0 bottom-0 z-30 mx-auto max-w-[480px] border-t bg-white/95 backdrop-blur-md lg:hidden"
    >
      <div className="grid h-[58px] grid-cols-5 items-start pt-2">
        {TABS.map((t, i) =>
          t === null ? (
            <button
              key={i}
              type="button"
              onClick={() => openEntry({ kind: 'expense' })}
              aria-label="Novo lançamento"
              className="bg-lime text-on-lime -mt-7 size-[58px] justify-self-center rounded-full shadow-[0_8px_20px_rgb(120_170_40/0.35)] active:scale-95 transition"
            >
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" className="mx-auto" aria-hidden>
                <path d="M5 12h14" />
                <path d="M12 5v14" />
              </svg>
            </button>
          ) : (
            <NavLink
              key={t.to}
              to={t.to}
              end={t.to === '/'}
              className={({ isActive }) =>
                cx(
                  'flex flex-col items-center gap-[3px] text-[10px] font-semibold',
                  isActive ? 'text-ink' : 'text-ink-2',
                )
              }
            >
              {({ isActive }) => (
                <>
                  {t.icon(isActive)}
                  {t.label}
                </>
              )}
            </NavLink>
          ),
        )}
      </div>
    </nav>
  )
}

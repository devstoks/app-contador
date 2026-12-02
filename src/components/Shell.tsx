import type { ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import { motion, useReducedMotion } from 'motion/react'
import {
  Cloud,
  CloudOff,
  CreditCard,
  House,
  PieChart,
  PiggyBank,
  Plus,
  RefreshCw,
  Settings,
  ShieldCheck,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import { useStore } from '@/app/store'
import { useAuth } from '@/auth/AuthGate'
import { syncNow, useSyncState } from '@/sync/sync'
import { isAdmin } from '@/app/admin'
import { FirstSteps } from '@/tour/FirstSteps'
import { Avatar, cx } from './ui'
import { SearchBox } from './Search'
import { LogoMark } from './Splash'

/**
 * Coluna do app. No celular ocupa a tela, com a barra de abas flutuando embaixo.
 * No computador vira painel: menu à esquerda e o conteúdo ao lado.
 */
export function Shell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const reduce = useReducedMotion()
  const full = pathname.startsWith('/perfil') || pathname.startsWith('/ajustes')
  return (
    <div className="relative min-h-dvh w-full">
      <SideBar />
      <div className="lg:pl-[264px]">
        {!full && <DesktopTop />}
        {/* cada tela entra deslizando de leve */}
        <motion.div
          key={pathname}
          initial={reduce ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 300, damping: 32 }}
          className="relative mx-auto min-h-dvh w-full max-w-[480px] pb-[calc(112px+env(safe-area-inset-bottom))] lg:min-h-0 lg:max-w-[1200px] lg:px-8 lg:pb-12"
        >
          {children}
        </motion.div>
      </div>
      <TabBar />
    </div>
  )
}

/** Entrada em cascata para os blocos de uma tela (cada um um pouco depois do outro). */
export function Rise({
  i = 0,
  children,
  className,
}: {
  i?: number
  children: ReactNode
  className?: string
}) {
  const reduce = useReducedMotion()
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 260, damping: 28, delay: i * 0.04 }}
    >
      {children}
    </motion.div>
  )
}

/**
 * Tela com números em cima e as listas num cartão embaixo.
 * No computador: números à esquerda (fixos) e as listas à direita.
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
    <div className="flex flex-col lg:grid lg:grid-cols-[minmax(340px,400px)_minmax(0,1fr)] lg:items-start lg:gap-8">
      <header className="pt-safe px-4 pb-4 lg:sticky lg:top-[88px] lg:max-h-[calc(100dvh-88px)] lg:overflow-y-auto lg:px-0 lg:pt-6">
        {header}
      </header>
      {children !== undefined && (
        <Rise i={1} className="px-4 lg:px-0">
          <section
            className={cx(
              'on-paper bg-paper text-ink rounded-[26px] px-4 pt-3 pb-4 lg:mt-6 lg:px-6 lg:pt-5 lg:pb-6',
              paperClassName,
            )}
          >
            {children}
          </section>
        </Rise>
      )}
    </div>
  )
}

/** Título de seção dentro do cartão de listas. */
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

/** Título de seção fora do cartão (telas sem a folha). */
export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mt-6 mb-2.5 flex items-baseline justify-between gap-3 px-1">
      <h2 className="text-[20px] font-bold tracking-[-0.3px]">{children}</h2>
      {action}
    </div>
  )
}

export function greeting(): string {
  const h = new Date().getHours()
  return h < 12 ? 'Bom dia,' : h < 18 ? 'Boa tarde,' : 'Boa noite,'
}

/** Topo das abas no celular: avatar (vai para o Perfil), saudação e a sincronização. */
export function TopBar({ onLime }: { onLime?: boolean }) {
  const { settings } = useStore()
  const { account } = useAuth()
  const name = settings.myName || account?.name || ''
  const first = name.split(' ')[0]
  return (
    <div className="flex h-12 items-center justify-between lg:hidden">
      <Link to="/perfil" className="flex items-center gap-3 active:opacity-70" aria-label="Perfil">
        <Avatar
          name={name || account?.email || 'C'}
          color={onLime ? '#0a0a0a' : '#B8F36A'}
          size={44}
          photo={settings.photo}
        />
        {first ? (
          <span>
            <span
              className={cx('block text-[13px] leading-4', onLime ? 'opacity-65' : 'text-label-2')}
            >
              {greeting()}
            </span>
            <span className="block text-[17px] leading-[22px] font-bold">{first}</span>
          </span>
        ) : (
          <span className="text-[17px] font-semibold">{greeting().replace(',', '')}</span>
        )}
      </Link>
      <SyncButton onLime={onLime} />
    </div>
  )
}

export function SyncButton({ onLime }: { onLime?: boolean }) {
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
  const Icon =
    s.status === 'syncing'
      ? RefreshCw
      : s.status === 'offline' || s.status === 'error'
        ? CloudOff
        : Cloud
  return (
    <button
      type="button"
      onClick={() => void syncNow()}
      aria-label={label}
      title={label}
      className={cx(
        'relative grid size-11 place-items-center rounded-full transition active:scale-95',
        onLime ? 'bg-[rgb(10_10_10/0.08)] text-[#0a0a0a]' : 'bg-surface text-label',
      )}
    >
      <Icon
        size={20}
        className={cx(s.status === 'syncing' && 'animate-spin', s.status === 'error' && 'text-red')}
      />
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

const TITLES: Record<string, string> = {
  '': 'Início',
  eu: 'Minha parte',
  carteira: 'Carteira',
  faturas: 'Faturas',
  pessoas: 'Pessoas',
  gastos: 'Gastos',
  ajustes: 'Ajustes',
  perfil: 'Perfil',
  admin: 'Painel do app',
}

/** Barra de cima no computador: onde você está, busca e novo lançamento. */
function DesktopTop() {
  const { openEntry, index } = useStore()
  const { pathname } = useLocation()
  const part = pathname.split('/')[1] ?? ''
  const sub = pathname.split('/')[2]
  const subName =
    (sub && part === 'faturas' && index.cardById.get(sub)?.name) ||
    (sub && part === 'pessoas' && index.personById.get(sub)?.name) ||
    (sub === 'salario' && 'Meu salário') ||
    (sub && 'Detalhe')
  return (
    <div className="bg-bg/85 sticky top-0 z-20 hidden backdrop-blur-md lg:block">
      <div className="mx-auto flex h-[72px] max-w-[1200px] items-center gap-4 px-8">
        <nav
          aria-label="Você está em"
          className="text-label-2 flex min-w-0 flex-1 items-center gap-2 text-[14px]"
        >
          <Link to="/" className="hover:text-label flex items-center gap-2">
            <House size={16} aria-hidden />
            Contador
          </Link>
          <span className="text-label-3">/</span>
          {sub ? (
            <>
              <Link to={`/${part}`} className="hover:text-label">
                {TITLES[part] ?? ''}
              </Link>
              <span className="text-label-3">/</span>
              <span className="text-label truncate font-semibold">{subName}</span>
            </>
          ) : (
            <span className="text-label font-semibold">{TITLES[part] ?? ''}</span>
          )}
        </nav>
        <SearchBox />
        <button
          type="button"
          data-tour="new-entry"
          onClick={() => openEntry({ kind: 'expense' })}
          className="bg-lime text-on-lime flex h-11 items-center gap-2 rounded-[14px] px-4 text-[15px] font-bold transition hover:brightness-105 active:scale-[0.98]"
        >
          <Plus size={18} strokeWidth={2.6} aria-hidden />
          Novo lançamento
        </button>
      </div>
    </div>
  )
}

interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  badge?: number
  /** Outras telas que acendem este item. */
  also?: string[]
}

/** Menu lateral do computador (só aparece em tela larga). */
function SideBar() {
  const { settings, data, agenda } = useStore()
  const { account } = useAuth()
  const { pathname } = useLocation()
  const name = settings.myName || account?.name || ''
  const sync = useSyncState()
  const cards = data.cards.filter((c) => !c.archived).length
  const owing = agenda.receive.length + agenda.pay.filter((p) => p.kind === 'owe').length
  const items: NavItem[] = [
    { to: '/', label: 'Início', icon: House },
    { to: '/eu', label: 'Minha parte', icon: Wallet },
    { to: '/carteira', label: 'Carteira', icon: PiggyBank },
    { to: '/faturas', label: 'Faturas', icon: CreditCard, badge: cards },
    { to: '/pessoas', label: 'Pessoas', icon: Users, badge: owing },
    { to: '/gastos', label: 'Gastos', icon: PieChart },
    { to: '/ajustes', label: 'Ajustes', icon: Settings },
    ...(isAdmin(account?.email)
      ? [{ to: '/admin', label: 'Painel do app', icon: ShieldCheck }]
      : []),
  ]
  return (
    <aside className="border-surface fixed inset-y-0 left-0 z-30 hidden w-[264px] flex-col border-r px-4 py-6 lg:flex">
      <Link to="/" className="flex items-center gap-2.5 px-1.5">
        <LogoMark size={38} />
        <span>
          <b className="block text-[16px] leading-5">Contador</b>
          <span className="text-label-2 block text-[12px]">Faturas e quem deve o quê</span>
        </span>
      </Link>
      <nav aria-label="Principal" className="mt-7 flex flex-col gap-1">
        {items.map((it) => {
          const active = it.to === '/' ? pathname === '/' : pathname.startsWith(it.to)
          const Icon = it.icon
          return (
            <NavLink
              key={it.to}
              to={it.to}
              className={cx(
                'relative flex h-11 items-center gap-3 rounded-[14px] px-3.5 text-[15px] transition-colors',
                active
                  ? 'text-on-lime font-bold'
                  : 'text-label-2 hover:text-label hover:bg-surface',
              )}
            >
              {active && (
                <motion.span
                  layoutId="side-active"
                  className="bg-lime absolute inset-0 rounded-[14px]"
                  transition={{ type: 'spring', stiffness: 380, damping: 34 }}
                />
              )}
              <Icon size={20} className="relative" aria-hidden />
              <span className="relative flex-1">{it.label}</span>
              {!!it.badge && (
                <span
                  className={cx(
                    'num relative rounded-lg px-2 py-0.5 text-[12px] font-semibold',
                    active ? 'bg-[rgb(10_10_10/0.12)]' : 'bg-surface text-label',
                  )}
                >
                  {it.badge}
                </span>
              )}
            </NavLink>
          )
        })}
      </nav>
      <div className="mt-auto space-y-3">
        <FirstSteps variant="side" />
        <Link
          to="/perfil"
          className="bg-surface hover:bg-surface-2 flex items-center gap-3 rounded-[18px] p-2.5 transition-colors"
        >
          <Avatar
            name={name || account?.email || 'C'}
            color="#B8F36A"
            size={38}
            photo={settings.photo}
          />
          <span className="min-w-0">
            <b className="block truncate text-[14px]">{name || 'Perfil'}</b>
            <span className="text-label-2 flex items-center gap-1.5 text-[12px]">
              <span
                className={cx(
                  'size-1.5 rounded-full',
                  sync.status === 'error'
                    ? 'bg-red'
                    : sync.status === 'offline' || sync.pending
                      ? 'bg-orange'
                      : 'bg-lime',
                )}
                aria-hidden
              />
              {account
                ? sync.status === 'offline'
                  ? 'sem internet'
                  : 'tudo salvo na nuvem'
                : 'só neste aparelho'}
            </span>
          </span>
        </Link>
      </div>
    </aside>
  )
}

/** Barra de abas do celular: flutua embaixo, com o + no meio. */
function TabBar() {
  const { openEntry } = useStore()
  const { account } = useAuth()
  const { pathname } = useLocation()
  const admin = isAdmin(account?.email)
  if (pathname.startsWith('/ajustes') || pathname.startsWith('/perfil')) return null
  const tabs: (NavItem | null)[] = [
    { to: '/', label: 'Início', icon: House },
    { to: '/faturas', label: 'Faturas', icon: CreditCard },
    null,
    { to: '/pessoas', label: 'Pessoas', icon: Users },
    { to: '/eu', label: 'Minha parte', icon: Wallet, also: ['/carteira', '/gastos'] },
    ...(admin ? [{ to: '/admin', label: 'Painel do app', icon: ShieldCheck }] : []),
  ]
  return (
    <nav
      aria-label="Principal"
      className="fixed inset-x-3 bottom-[calc(14px+env(safe-area-inset-bottom))] z-30 mx-auto max-w-[456px] lg:hidden"
    >
      <div
        className={cx(
          'bg-bar grid h-[70px] items-center justify-items-center rounded-[28px] shadow-[0_12px_32px_-8px_rgb(0_0_0/0.45)]',
          admin ? 'grid-cols-6' : 'grid-cols-5',
        )}
      >
        {tabs.map((t, i) => {
          if (t === null)
            return (
              <button
                key={i}
                type="button"
                onClick={() => openEntry({ kind: 'expense' })}
                aria-label="Novo lançamento"
                data-tour="new-entry"
                className="bg-label text-bg grid size-[52px] place-items-center rounded-full transition active:scale-90"
              >
                <Plus size={24} strokeWidth={2.6} aria-hidden />
              </button>
            )
          const active =
            (t.to === '/' ? pathname === '/' : pathname.startsWith(t.to)) ||
            !!t.also?.some((p) => pathname.startsWith(p))
          const Icon = t.icon
          return (
            <NavLink
              key={t.to}
              to={t.to}
              aria-label={t.label}
              title={t.label}
              className={cx(
                cx(
                  'relative grid h-12 place-items-center rounded-[18px]',
                  admin ? 'w-[calc(100%-6px)] max-w-16' : 'w-16',
                ),
                active ? 'text-on-lime' : 'text-label-2',
              )}
            >
              {active && (
                <motion.span
                  layoutId="tab-active"
                  className="bg-lime absolute inset-0 rounded-[18px]"
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                />
              )}
              <Icon size={22} strokeWidth={active ? 2.4 : 2} className="relative" aria-hidden />
            </NavLink>
          )
        })}
      </div>
    </nav>
  )
}

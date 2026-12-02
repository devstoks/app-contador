import type { ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import { Cloud, CloudOff, RefreshCw } from 'lucide-react'
import { useStore } from '@/app/store'
import { useAuth } from '@/auth/AuthGate'
import { syncNow, useSyncState } from '@/sync/sync'
import { Avatar, Pill, cx } from './ui'
import { SearchBox } from './Search'
import { brl } from '@/lib/money'
import { dateShort, monthName, todayKey } from '@/lib/dates'

/**
 * Coluna do app. No celular ocupa a tela, com a barra de abas embaixo.
 * No computador (tela larga) vira painel: menu à esquerda e conteúdo em duas colunas.
 */
export function Shell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const full = pathname.startsWith('/perfil') || pathname.startsWith('/ajustes')
  return (
    <div className="relative min-h-dvh w-full">
      <SideBar />
      <div className="lg:pl-[260px]">
        {!full && <DesktopTop />}
        {/* a chave faz cada tela entrar com uma animação curta */}
        <div
          key={pathname}
          className="anim-page relative mx-auto min-h-dvh w-full max-w-[480px] lg:min-h-0 lg:max-w-[1240px] lg:px-8"
        >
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
    <div className="flex min-h-dvh flex-col lg:min-h-0 lg:grid lg:grid-cols-[minmax(340px,400px)_minmax(0,1fr)] lg:items-start lg:gap-8">
      <header className="pt-safe px-5 pb-6 lg:sticky lg:top-[108px] lg:max-h-[calc(100dvh-108px)] lg:overflow-y-auto lg:px-0 lg:pt-8">
        {header}
      </header>
      {children !== undefined && (
        <section
          className={cx(
            'on-paper bg-paper text-ink flex-1 rounded-t-[28px] px-5 pt-2 pb-[calc(112px+env(safe-area-inset-bottom))] lg:my-8 lg:min-h-[calc(100dvh-172px)] lg:rounded-[28px] lg:px-8 lg:pt-6 lg:pb-8',
            paperClassName,
          )}
        >
          <div
            className="mx-auto mb-3 h-[5px] w-9 rounded-full bg-[#D1D1D6] lg:hidden"
            aria-hidden
          />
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
    <div className="flex h-12 items-center justify-between lg:hidden">
      <Link to="/perfil" className="flex items-center gap-3 active:opacity-70" aria-label="Perfil">
        <Avatar
          name={name || account?.email || 'C'}
          color="#B8F36A"
          size={40}
          photo={settings.photo}
        />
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
      className="bg-surface text-label relative grid size-11 place-items-center rounded-full active:bg-surface-2"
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

const ME_ICON = (on: boolean) => (
  <svg
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={on ? 2.5 : 2}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" />
    <path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" />
  </svg>
)

const PIGGY_ICON = (on: boolean) => (
  <svg
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={on ? 2.5 : 2}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <path d="M11 17h3v2a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1v-3a3.16 3.16 0 0 0 2-2h1a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1h-1a5 5 0 0 0-2-4V3a4 4 0 0 0-3.2 1.6l-.3.4H11a6 6 0 0 0-6 6v1a5 5 0 0 0 2 4v3a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1z" />
    <path d="M16 10h.01" />
    <path d="M2 8v1a2 2 0 0 0 2 2h1" />
  </svg>
)

const TABS = [
  {
    to: '/',
    label: 'Início',
    icon: (on: boolean) => (
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill={on ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d="M3 10a2 2 0 0 1 .7-1.5l7-6a2 2 0 0 1 2.6 0l7 6a2 2 0 0 1 .7 1.5v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      </svg>
    ),
  },
  {
    to: '/faturas',
    label: 'Faturas',
    icon: (on: boolean) => (
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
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
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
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
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d="M21.21 15.89A10 10 0 1 1 8 2.83" />
        <path d="M22 12A10 10 0 0 0 12 2v10z" fill={on ? 'currentColor' : 'none'} />
      </svg>
    ),
  },
] as const

/** Abas do celular: a 5ª é "Minha parte" (Gastos fica dentro dela). */
const MOBILE_TABS = [
  TABS[0],
  TABS[1],
  null,
  TABS[3],
  { to: '/eu', label: 'Minha parte', icon: ME_ICON },
] as const

const TITLES: Record<string, string> = {
  '': 'Início',
  eu: 'Minha parte',
  carteira: 'Carteira',
  faturas: 'Faturas',
  pessoas: 'Pessoas',
  gastos: 'Gastos',
  ajustes: 'Ajustes',
  perfil: 'Perfil',
}

/** Barra de cima no computador: onde você está, busca e novo lançamento. Embaixo, a faixa de vencimentos. */
function DesktopTop() {
  const { openEntry, index } = useStore()
  const { pathname } = useLocation()
  const part = pathname.split('/')[1] ?? ''
  const sub = pathname.split('/')[2]
  const subName =
    (sub && part === 'faturas' && index.cardById.get(sub)?.name) ||
    (sub && part === 'pessoas' && index.personById.get(sub)?.name) ||
    'Detalhe'
  return (
    <div className="bg-bg/85 border-sep sticky top-0 z-20 hidden border-b backdrop-blur-md lg:block">
      <div className="mx-auto flex h-16 max-w-[1240px] items-center gap-4 px-8">
        <nav
          aria-label="Você está em"
          className="text-label-2 flex min-w-0 flex-1 items-center gap-2 text-[14px]"
        >
          <Link to="/" className="hover:text-label flex items-center gap-2">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
              aria-hidden
            >
              <path d="M3 10a2 2 0 0 1 .7-1.5l7-6a2 2 0 0 1 2.6 0l7 6a2 2 0 0 1 .7 1.5v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
            </svg>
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
          className="bg-lime text-on-lime flex h-10 items-center gap-2 rounded-xl px-4 text-[14px] font-semibold transition hover:brightness-105 active:scale-[0.98]"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
            aria-hidden
          >
            <path d="M5 12h14" />
            <path d="M12 5v14" />
          </svg>
          Novo lançamento
        </button>
      </div>
      <Ticker />
    </div>
  )
}

/** Faixa com cada vencimento e quem te deve, lado a lado. */
function Ticker() {
  const { agenda } = useStore()
  const items = [
    ...agenda.pay.map((p) => ({
      key: p.key,
      color: p.color,
      outline: p.kind === 'owe',
      name: p.kind === 'invoice' ? p.card!.name : p.person!.name,
      what:
        p.kind === 'invoice' ? `fatura ${p.month.slice(5)}/${p.month.slice(2, 4)}` : 'você deve',
      amount: p.amount,
      tone: p.overdue ? 'red' : 'orange',
      tag: p.overdue ? 'atrasada' : p.date ? `vence ${dateShort(p.date)}` : '',
      to: p.kind === 'invoice' ? `/faturas/${p.card!.id}?m=${p.month}` : `/pessoas/${p.person!.id}`,
    })),
    ...agenda.receive.map((r) => ({
      key: r.key,
      color: r.person.color,
      outline: false,
      name: r.person.name,
      what: 'te deve',
      amount: r.amount,
      tone: r.overdue > 0 ? 'red' : 'lime',
      tag: r.overdue > 0 ? 'em atraso' : r.date ? `até ${dateShort(r.date)}` : '',
      to: `/pessoas/${r.person.id}`,
    })),
  ]
  if (!items.length) return null
  return (
    <div className="scroll-x mx-auto flex h-11 max-w-[1240px] items-center gap-6 px-8 text-[13px] [mask-image:linear-gradient(to_right,black_calc(100%-64px),transparent)]">
      {items.map((it) => (
        <Link
          key={it.key}
          to={it.to}
          className="hover:text-label flex shrink-0 items-center gap-2 transition"
        >
          <span
            className="size-2.5 rounded-[3px]"
            style={
              it.outline ? { boxShadow: `inset 0 0 0 1.5px ${it.color}` } : { background: it.color }
            }
            aria-hidden
          />
          <span className="font-semibold">{it.name}</span>
          <span className="text-label-2">{it.what}</span>
          <span className={cx('num font-semibold', it.what === 'te deve' && 'text-lime')}>
            {brl(it.amount)}
          </span>
          {it.tag && (
            <Pill tone={it.tone as 'red' | 'orange' | 'lime'} className="h-5 px-1.5 text-[11px]">
              {it.tag}
            </Pill>
          )}
        </Link>
      ))}
    </div>
  )
}

/** Menu lateral do computador (só aparece em tela larga). */
function SideBar() {
  const { settings, data, agenda } = useStore()
  const { account } = useAuth()
  const name = settings.myName || account?.name || ''
  const first = name.split(' ')[0]
  const sync = useSyncState()
  const cards = data.cards.filter((c) => !c.archived).length
  const owing = agenda.receive.length + agenda.pay.filter((p) => p.kind === 'owe').length
  const today = new Date()
  const groups: {
    label: string
    items: { to: string; label: string; badge?: number; icon: (on: boolean) => ReactNode }[]
  }[] = [
    {
      label: 'Visão geral',
      items: [
        { to: '/', label: 'Início', icon: TABS[0]!.icon },
        { to: '/eu', label: 'Minha parte', icon: ME_ICON },
        { to: '/carteira', label: 'Carteira', icon: PIGGY_ICON },
      ],
    },
    {
      label: 'Contas',
      items: [
        { to: '/faturas', label: 'Faturas', badge: cards, icon: TABS[1]!.icon },
        { to: '/pessoas', label: 'Pessoas', badge: owing, icon: TABS[3]!.icon },
      ],
    },
    { label: 'Atividade', items: [{ to: '/gastos', label: 'Gastos', icon: TABS[4]!.icon }] },
    {
      label: 'Outros',
      items: [
        {
          to: '/ajustes',
          label: 'Ajustes',
          icon: () => (
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
          ),
        },
      ],
    },
  ]
  return (
    <aside
      aria-label="Menu"
      className="border-sep fixed inset-y-0 left-0 z-30 hidden w-[260px] flex-col border-r bg-[#0F0F10] lg:flex"
    >
      <div className="px-5 pt-6">
        <Link to="/" className="flex items-center gap-3">
          <img src="./favicon.svg" alt="" className="size-10 rounded-xl" />
          <span>
            <span className="block text-[16px] leading-5 font-bold">Contador</span>
            <span className="text-label-2 block text-[12px]">Faturas e quem deve o quê</span>
          </span>
        </Link>
        <p className="mt-7 text-[24px] leading-[28px] font-bold tracking-[-0.4px]">
          {first ? (
            <>
              Olá,
              <br />
              {first}
            </>
          ) : (
            'Boas-vindas'
          )}
        </p>
        <p className="text-label-2 mt-1.5 text-[13px]">
          Hoje é {today.getDate()} {dateShort(todayKey()).split(' ')[1]}, ciclo de{' '}
          {monthName(agenda.focus)}
        </p>
      </div>
      <nav className="mt-6 flex-1 overflow-y-auto px-3">
        {groups.map((g) => (
          <div key={g.label} className="mb-4">
            <p className="text-label-3 mb-1 px-3 text-[12px] font-semibold">{g.label}</p>
            {g.items.map((t) => (
              <NavLink
                key={t.to}
                to={t.to}
                end={t.to === '/'}
                className={({ isActive }) =>
                  cx(
                    'relative flex h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-semibold transition-colors',
                    isActive
                      ? 'bg-surface-2 text-label'
                      : 'text-label-2 hover:bg-surface hover:text-label',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <span
                        className="bg-lime absolute top-2.5 bottom-2.5 left-0 w-[3px] rounded-full"
                        aria-hidden
                      />
                    )}
                    {t.icon(isActive)}
                    <span className="flex-1">{t.label}</span>
                    {!!t.badge && (
                      <span className="bg-surface-3 text-label num min-w-6 rounded-md px-1.5 text-center text-[12px] leading-5">
                        {t.badge}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>
      <div className="p-3">
        <NavLink
          to="/perfil"
          className={({ isActive }) =>
            cx(
              'flex items-center gap-3 rounded-2xl p-2.5 transition-colors',
              isActive ? 'bg-surface-2' : 'bg-surface hover:bg-surface-2',
            )
          }
        >
          <Avatar
            name={name || account?.email || 'C'}
            color="#B8F36A"
            size={36}
            photo={settings.photo}
          />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[14px] font-semibold">{name || 'Perfil'}</span>
            <span className="text-label-2 flex items-center gap-1.5 truncate text-[12px]">
              <span
                className={cx(
                  'size-1.5 shrink-0 rounded-full',
                  sync.status === 'error'
                    ? 'bg-red'
                    : sync.status === 'offline'
                      ? 'bg-orange'
                      : 'bg-lime',
                )}
                aria-hidden
              />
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
        {MOBILE_TABS.map((t, i) =>
          t === null ? (
            <button
              key={i}
              type="button"
              onClick={() => openEntry({ kind: 'expense' })}
              aria-label="Novo lançamento"
              data-tour="new-entry"
              className="bg-lime text-on-lime -mt-7 size-[58px] justify-self-center rounded-full shadow-[0_8px_20px_rgb(120_170_40/0.35)] active:scale-95 transition"
            >
              <svg
                width="26"
                height="26"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.6"
                strokeLinecap="round"
                className="mx-auto"
                aria-hidden
              >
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
                  'flex flex-col items-center gap-[3px] text-[10px] font-semibold whitespace-nowrap',
                  isActive ||
                    (t.to === '/eu' &&
                      (pathname.startsWith('/gastos') || pathname.startsWith('/carteira')))
                    ? 'text-ink'
                    : 'text-ink-2',
                )
              }
            >
              {({ isActive }) => (
                <>
                  {t.icon(
                    isActive ||
                      (t.to === '/eu' &&
                        (pathname.startsWith('/gastos') || pathname.startsWith('/carteira'))),
                  )}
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

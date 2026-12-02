import { lazy, Suspense, useEffect, type ReactNode } from 'react'
import { HashRouter, Navigate, Route, Routes, useLocation, useSearchParams } from 'react-router'
import { StoreProvider, useStore } from '@/app/store'
import { AuthGate, useAuth } from '@/auth/AuthGate'
import { rememberAccount, rememberedAccount } from '@/auth/lock'
import { Shell } from '@/components/Shell'
import { TourProvider } from '@/tour/Tour'
import { EntrySheet } from '@/components/EntrySheet'
import { Toasts } from '@/components/Toasts'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import Home from '@/pages/Home'

const Invoices = lazy(() => import('@/pages/Invoices'))
const InvoiceDetail = lazy(() =>
  import('@/pages/Invoices').then((m) => ({ default: m.InvoiceDetail })),
)
const People = lazy(() => import('@/pages/People'))
const PersonDetail = lazy(() => import('@/pages/People').then((m) => ({ default: m.PersonDetail })))
const Spending = lazy(() => import('@/pages/Spending'))
const Me = lazy(() => import('@/pages/Me'))
const Wallet = lazy(() => import('@/pages/Wallet'))
const Settings = lazy(() => import('@/pages/Settings'))
const Profile = lazy(() => import('@/pages/Profile'))

/** Atalhos do ícone do app (segurar o ícone no Android → "Novo gasto"). */
function Shortcuts() {
  const [params, setParams] = useSearchParams()
  const { openEntry } = useStore()
  useEffect(() => {
    if (params.get('novo') === 'gasto') {
      openEntry({ kind: 'expense' })
      setParams({}, { replace: true })
    }
  }, [params, setParams, openEntry])
  return null
}

function ScrollTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

/** Avisa uma vez que os dados antigos deste aparelho foram para a conta. */
function MovedNotice() {
  const { moved, clearMoved } = useAuth()
  const { toast } = useStore()
  useEffect(() => {
    if (moved > 0) {
      toast(`Os ${moved} registros que estavam neste aparelho foram para a sua conta`)
      clearMoved()
    }
  }, [moved, clearMoved, toast])
  return null
}

/** Guarda a foto no aparelho para a tela do PIN mostrar antes de abrir os dados. */
function RememberPhoto() {
  const { account } = useAuth()
  const { settings, ready } = useStore()
  useEffect(() => {
    if (!account || !ready) return
    const r = rememberedAccount()
    if (r?.email === account.email && (r.photo ?? '') !== settings.photo)
      rememberAccount({ ...r, photo: settings.photo || undefined })
  }, [account, ready, settings.photo])
  return null
}

function RouteBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  return <ErrorBoundary resetKey={pathname}>{children}</ErrorBoundary>
}

function AccountApp() {
  const { account } = useAuth()
  return (
    <StoreProvider key={account?.id ?? 'local'}>
      <HashRouter>
        <Shortcuts />
        <ScrollTop />
        <MovedNotice />
        <RememberPhoto />
        <TourProvider>
          <Shell>
            <RouteBoundary>
              <Suspense fallback={null}>
                <Routes>
                  <Route path="/" element={<Home />} />
                  <Route path="/faturas" element={<Invoices />} />
                  <Route path="/faturas/:id" element={<InvoiceDetail />} />
                  <Route path="/pessoas" element={<People />} />
                  <Route path="/pessoas/:id" element={<PersonDetail />} />
                  <Route path="/gastos" element={<Spending />} />
                  <Route path="/eu" element={<Me />} />
                  <Route path="/carteira" element={<Wallet />} />
                  <Route path="/perfil" element={<Profile />} />
                  <Route path="/ajustes" element={<Settings />} />
                  {/* endereços da versão anterior */}
                  <Route path="/cartoes/*" element={<Navigate to="/faturas" replace />} />
                  <Route path="/lancamentos" element={<Navigate to="/gastos" replace />} />
                  <Route path="*" element={<Home />} />
                </Routes>
              </Suspense>
            </RouteBoundary>
          </Shell>
          <EntrySheet />
          <Toasts />
        </TourProvider>
      </HashRouter>
    </StoreProvider>
  )
}

export default function App() {
  return (
    <AuthGate>
      <AccountApp />
    </AuthGate>
  )
}

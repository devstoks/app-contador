import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import type { Session } from '@supabase/supabase-js'
import { LOCAL_DB, db, switchDatabase, userDbName } from '@/db/db'
import { cloudEnabled, supabase, supabaseRemote } from '@/sync/supabase'
import { migrateDeviceData } from '@/sync/migrate'
import { startSync, stopSync } from '@/sync/sync'
import { startActivity, stopActivity } from '@/sync/activity'
import * as lock from './lock'
import {
  BiometricOfferScreen,
  BootScreen,
  CheckEmailScreen,
  NewPasswordScreen,
  SetPinScreen,
  SigninScreen,
  SignupScreen,
  UnlockScreen,
  WelcomeScreen,
} from './screens'

export interface Account {
  id: string
  email: string
  name: string
}

type Screen =
  | { name: 'boot' }
  | { name: 'welcome' }
  | { name: 'signin'; notice?: string }
  | { name: 'signup' }
  | { name: 'check-email'; email: string }
  | { name: 'new-password' }
  | { name: 'set-pin'; reason: 'first' | 'change' }
  | { name: 'bio-offer' }
  | { name: 'locked' }
  | { name: 'ready' }

interface AuthCtx {
  mode: 'cloud' | 'local'
  account: Account | null
  /** Quantos registros vieram da versão sem conta deste aparelho (para avisar uma vez). */
  moved: number
  clearMoved: () => void
  lockNow: () => void
  signOut: () => Promise<void>
  /** Sai e apaga deste aparelho os dados da conta (para celular emprestado ou compartilhado). */
  signOutAndWipe: () => Promise<void>
  changePin: () => void
  bio: {
    available: boolean
    enabled: boolean
    enable: () => Promise<boolean>
    disable: () => void
  }
}

const Ctx = createContext<AuthCtx | null>(null)
export function useAuth(): AuthCtx {
  const c = useContext(Ctx)
  if (!c) throw new Error('useAuth fora do AuthGate')
  return c
}

/*
  Recarregar a página (atualização do app, F5) dentro de 1 minuto de uso não pede o PIN de novo.
  Fica na sessionStorage: some quando a aba/app é fechado, então abrir o app do zero sempre pede.
*/
const ACTIVE_KEY = 'contador.activeAt'
function markActive() {
  try {
    sessionStorage.setItem(ACTIVE_KEY, String(Date.now()))
  } catch {
    /* sem armazenamento */
  }
}
function forgetActive() {
  try {
    sessionStorage.removeItem(ACTIVE_KEY)
  } catch {
    /* sem armazenamento */
  }
}
function recentlyActive(): boolean {
  try {
    const t = Number(sessionStorage.getItem(ACTIVE_KEY) || 0)
    return t > 0 && Date.now() - t < lock.LOCK_AFTER_MS
  } catch {
    return false
  }
}

const redirectTo = () => `${location.origin}${location.pathname}`

/** Mensagens do Supabase em português, com o que fazer. */
function authError(message: string | undefined): string {
  const m = (message ?? '').toLowerCase()
  if (m.includes('invalid login credentials')) return 'E-mail ou senha incorretos.'
  if (m.includes('email not confirmed'))
    return 'Confirme seu e-mail antes de entrar: abra o link que mandamos.'
  if (m.includes('already registered') || m.includes('already been registered'))
    return 'Já existe uma conta com esse e-mail. Entre com sua senha.'
  if (m.includes('password should be') || m.includes('weak password'))
    return 'Senha fraca: use pelo menos 8 caracteres, misturando letras e números.'
  if (m.includes('email rate limit') || m.includes('over_email_send_rate_limit'))
    return 'O app não conseguiu mandar o e-mail de confirmação agora (limite de e-mails do servidor). Tente de novo mais tarde.'
  if (m.includes('rate limit') || m.includes('security purposes'))
    return 'Muitas tentativas seguidas. Espere um minuto e tente de novo.'
  if (m.includes('invalid email') || m.includes('unable to validate email'))
    return 'Esse e-mail não parece certo.'
  if (m.includes('failed to fetch') || m.includes('network'))
    return 'Sem conexão. Para entrar é preciso internet.'
  if (m.includes('code verifier') || m.includes('flow state'))
    return 'Abra o link no mesmo aparelho e navegador em que você pediu.'
  return message || 'Algo deu errado. Tente de novo.'
}

export function AuthGate({ children }: { children: ReactNode }) {
  // sem Supabase configurado, o app abre direto (dados só neste aparelho)
  const [screen, setScreen] = useState<Screen>(() =>
    supabase ? { name: 'boot' } : { name: 'ready' },
  )
  const [account, setAccount] = useState<Account | null>(null)
  const [moved, setMoved] = useState(0)
  const [bioAvailable, setBioAvailable] = useState(false)
  const [bioVersion, setBioVersion] = useState(0)
  const [attemptsLeft, setAttemptsLeft] = useState(lock.MAX_ATTEMPTS)
  const screenRef = useRef(screen)
  const accountRef = useRef(account)
  const leavingRef = useRef(false)
  useEffect(() => {
    screenRef.current = screen
  }, [screen])
  useEffect(() => {
    accountRef.current = account
  }, [account])

  /** Conta pronta: abre o banco dela, traz dados antigos do aparelho e liga a sincronização. */
  const enter = useCallback(async (session: Session, how: 'restore' | 'password' | 'recovery') => {
    const u = session.user
    const remembered = lock.rememberedAccount()
    const name =
      (typeof u.user_metadata?.name === 'string' && u.user_metadata.name) ||
      (remembered?.email === u.email ? remembered?.name : '') ||
      ''
    const acc: Account = { id: u.id, email: u.email ?? '', name }
    accountRef.current = acc
    lock.rememberAccount({
      email: acc.email,
      name: acc.name,
      photo: remembered?.email === acc.email ? remembered.photo : undefined,
    })
    switchDatabase(userDbName(u.id))
    try {
      setMoved(await migrateDeviceData(u.id))
    } catch {
      /* se falhar, os dados antigos continuam no aparelho e dá para importar por backup */
    }
    if (supabase) {
      await startSync(supabaseRemote(supabase, u.id))
      startActivity(supabase)
    }
    setAccount(acc)
    setAttemptsLeft(lock.MAX_ATTEMPTS - lock.failCount(u.id))
    if (how === 'recovery') setScreen({ name: 'new-password' })
    else if (!lock.hasPin(u.id)) setScreen({ name: 'set-pin', reason: 'first' })
    else if (how === 'password' || recentlyActive()) setScreen({ name: 'ready' })
    else setScreen({ name: 'locked' })
  }, [])

  /**
   * Sai da conta. O PIN deste aparelho continua guardado (ao entrar de novo com a senha não pede
   * para criar outro), a não ser que `dropPin` (esqueceu o PIN / errou demais), outra conta ou apagar tudo.
   */
  const leave = useCallback(
    async (notice?: string, forget = false, wipe = false, dropPin = false) => {
      const acc = accountRef.current
      leavingRef.current = true
      stopSync()
      stopActivity()
      forgetActive()
      if (acc && (dropPin || forget || wipe)) lock.clearLock(acc.id)
      if (forget) lock.forgetAccount()
      setAccount(null)
      accountRef.current = null
      if (wipe && acc) {
        // apaga o banco da conta neste aparelho (a cópia da nuvem continua)
        await db.delete().catch(() => undefined)
        switchDatabase(LOCAL_DB)
      }
      await supabase?.auth.signOut({ scope: 'local' }).catch(() => undefined)
      setScreen(lock.rememberedAccount() ? { name: 'signin', notice } : { name: 'welcome' })
      setTimeout(() => {
        leavingRef.current = false
      }, 500)
    },
    [],
  )

  /* ---------------- início ---------------- */
  useEffect(() => {
    void lock.biometricAvailable().then(setBioAvailable)
    if (!supabase) {
      switchDatabase(LOCAL_DB)
      return
    }
    const client = supabase
    let cancelled = false
    const params = new URLSearchParams(location.search)
    const urlError = params.get('error_description')
    const fromLink = params.has('code')

    const { data: sub } = client.auth.onAuthStateChange((event, session) => {
      // não chama o Supabase direto aqui dentro (recomendação deles): agenda para depois
      if (event === 'PASSWORD_RECOVERY' && session)
        setTimeout(() => void enter(session, 'recovery'), 0)
      // saiu por fora (sessão expirada/revogada): volta para a tela de entrar
      if (event === 'SIGNED_OUT' && !leavingRef.current)
        setTimeout(() => {
          stopSync()
          stopActivity()
          setAccount(null)
          setScreen(lock.rememberedAccount() ? { name: 'signin' } : { name: 'welcome' })
        }, 0)
    })

    void client.auth.getSession().then(({ data }) => {
      if (cancelled) return
      if (location.search) history.replaceState(null, '', location.pathname + location.hash)
      if (screenRef.current.name === 'new-password') return
      if (data.session) {
        void enter(data.session, fromLink ? 'password' : 'restore')
        return
      }
      const notice = urlError
        ? authError(urlError)
        : fromLink
          ? 'E-mail confirmado. Agora entre com sua senha.'
          : undefined
      setScreen(
        lock.rememberedAccount() || notice ? { name: 'signin', notice } : { name: 'welcome' },
      )
    })
    return () => {
      cancelled = true
      sub.subscription.unsubscribe()
    }
  }, [enter])

  /* ---------------- "ainda estou usando" (recarregar a página não pede o PIN de novo) ---------------- */
  useEffect(() => {
    if (screen.name !== 'ready' || !account) return
    markActive()
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') markActive()
    }, 10_000)
    const onHide = () => {
      if (document.visibilityState === 'hidden') markActive()
    }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', markActive)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', markActive)
    }
  }, [screen.name, account])

  /* ---------------- trava ao voltar do segundo plano ---------------- */
  useEffect(() => {
    let hiddenAt: number | null = null
    const onVis = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now()
        return
      }
      const acc = accountRef.current
      if (
        hiddenAt !== null &&
        acc &&
        screenRef.current.name === 'ready' &&
        lock.hasPin(acc.id) &&
        Date.now() - hiddenAt > lock.LOCK_AFTER_MS
      ) {
        forgetActive()
        setScreen({ name: 'locked' })
      }
      hiddenAt = null
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  /* ---------------- ações das telas ---------------- */

  const signIn = async (email: string, password: string): Promise<string | null> => {
    if (!supabase) return null
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error || !data.session) return authError(error?.message)
    await enter(data.session, 'password')
    return null
  }

  const signUp = async (name: string, email: string, password: string): Promise<string | null> => {
    if (!supabase) return null
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { name }, emailRedirectTo: redirectTo() },
    })
    if (error) return authError(error.message)
    lock.rememberAccount({ email, name })
    // e-mail já cadastrado: o Supabase responde sem erro, mas sem identidades
    if (data.user && data.user.identities && data.user.identities.length === 0)
      return 'Já existe uma conta com esse e-mail. Entre com sua senha.'
    if (data.session) await enter(data.session, 'password')
    else setScreen({ name: 'check-email', email })
    return null
  }

  const forgotPassword = async (email: string): Promise<string | null> => {
    if (!supabase) return null
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: redirectTo() })
    return error ? authError(error.message) : null
  }

  const setNewPassword = async (password: string): Promise<string | null> => {
    if (!supabase) return null
    const { data, error } = await supabase.auth.updateUser({ password })
    if (error) return authError(error.message)
    const { data: s } = await supabase.auth.getSession()
    if (s.session) await enter(s.session, 'password')
    else if (data.user)
      setScreen({ name: 'signin', notice: 'Senha trocada. Entre com a senha nova.' })
    return null
  }

  const savePin = useCallback(
    async (pin: string) => {
      const acc = accountRef.current
      if (!acc) return
      await lock.setPin(acc.id, pin)
      setAttemptsLeft(lock.MAX_ATTEMPTS)
      const reason = screenRef.current.name === 'set-pin' ? screenRef.current.reason : 'first'
      if (reason === 'first' && bioAvailable && !lock.hasBiometric(acc.id))
        setScreen({ name: 'bio-offer' })
      else setScreen({ name: 'ready' })
    },
    [bioAvailable],
  )

  const tryPin = useCallback(
    async (pin: string): Promise<boolean> => {
      const acc = accountRef.current
      if (!acc) return false
      if (await lock.checkPin(acc.id, pin)) {
        lock.resetFails(acc.id)
        setAttemptsLeft(lock.MAX_ATTEMPTS)
        setScreen({ name: 'ready' })
        return true
      }
      const fails = lock.registerFail(acc.id)
      setAttemptsLeft(lock.MAX_ATTEMPTS - fails)
      if (fails >= lock.MAX_ATTEMPTS)
        await leave(
          `Você errou o PIN ${lock.MAX_ATTEMPTS} vezes. Entre com sua senha para criar outro.`,
          false,
          false,
          true,
        )
      return false
    },
    [leave],
  )

  const tryBiometric = useCallback(async (): Promise<boolean> => {
    const acc = accountRef.current
    if (!acc) return false
    const ok = await lock.unlockWithBiometric(acc.id)
    if (ok) {
      lock.resetFails(acc.id)
      setScreen({ name: 'ready' })
    }
    return ok
  }, [])

  const enableBio = useCallback(async () => {
    const acc = accountRef.current
    if (!acc) return false
    const ok = await lock.enrollBiometric(acc.id, acc.email, acc.name)
    setBioVersion((v) => v + 1)
    return ok
  }, [])

  const ctx: AuthCtx = {
    mode: cloudEnabled ? 'cloud' : 'local',
    account,
    moved,
    clearMoved: () => setMoved(0),
    lockNow: () => {
      forgetActive()
      if (account && lock.hasPin(account.id)) setScreen({ name: 'locked' })
    },
    signOut: () => leave(),
    signOutAndWipe: () => leave(undefined, true, true),
    changePin: () => setScreen({ name: 'set-pin', reason: 'change' }),
    bio: {
      available: bioAvailable,
      enabled: !!account && bioVersion >= 0 && lock.hasBiometric(account.id),
      enable: enableBio,
      disable: () => {
        if (account) lock.removeBiometric(account.id)
        setBioVersion((v) => v + 1)
      },
    },
  }

  const remembered = lock.rememberedAccount()
  let view: ReactNode
  switch (screen.name) {
    case 'boot':
      view = <BootScreen />
      break
    case 'welcome':
      view = (
        <WelcomeScreen
          onSignup={() => setScreen({ name: 'signup' })}
          onSignin={() => setScreen({ name: 'signin' })}
        />
      )
      break
    case 'signin':
      view = (
        <SigninScreen
          key={remembered?.email ?? 'novo'}
          initialEmail={remembered?.email ?? ''}
          rememberedName={remembered?.name}
          rememberedPhoto={remembered?.photo}
          notice={screen.notice}
          onBack={remembered ? undefined : () => setScreen({ name: 'welcome' })}
          onSignup={() => setScreen({ name: 'signup' })}
          onSubmit={signIn}
          onForgot={forgotPassword}
          onOtherAccount={() => {
            lock.forgetAccount()
            setScreen({ name: 'welcome' })
          }}
        />
      )
      break
    case 'signup':
      view = (
        <SignupScreen
          onBack={() => setScreen({ name: 'welcome' })}
          onSignin={() => setScreen({ name: 'signin' })}
          onSubmit={signUp}
        />
      )
      break
    case 'check-email':
      view = (
        <CheckEmailScreen
          email={screen.email}
          onSignin={() => setScreen({ name: 'signin' })}
          onResend={async () => {
            if (!supabase) return null
            const { error } = await supabase.auth.resend({
              type: 'signup',
              email: screen.email,
              options: { emailRedirectTo: redirectTo() },
            })
            return error ? authError(error.message) : null
          }}
        />
      )
      break
    case 'new-password':
      view = <NewPasswordScreen onSubmit={setNewPassword} />
      break
    case 'set-pin':
      view = (
        <SetPinScreen
          title={screen.reason === 'change' ? 'Crie o PIN novo' : 'Crie seu PIN'}
          onDone={savePin}
          onCancel={screen.reason === 'change' ? () => setScreen({ name: 'ready' }) : undefined}
        />
      )
      break
    case 'bio-offer':
      view = (
        <BiometricOfferScreen
          onEnable={async () => {
            const ok = await enableBio()
            if (ok) setScreen({ name: 'ready' })
            return ok
          }}
          onSkip={() => setScreen({ name: 'ready' })}
        />
      )
      break
    case 'locked':
      view = account && (
        <UnlockScreen
          name={account.name}
          email={account.email}
          photo={remembered?.email === account.email ? remembered.photo : undefined}
          attemptsLeft={attemptsLeft}
          hasBiometric={lock.hasBiometric(account.id)}
          autoBiometric
          onPin={tryPin}
          onBiometric={tryBiometric}
          onForgot={() =>
            void leave('Entre com sua senha para criar um PIN novo.', false, false, true)
          }
          onOtherAccount={() => void leave(undefined, true)}
        />
      )
      break
    case 'ready':
      view = children
      break
  }
  return <Ctx.Provider value={ctx}>{view}</Ctx.Provider>
}

import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Eye, EyeOff, Mail } from 'lucide-react'
import { Avatar, Button, ErrorNote, cx } from '@/components/ui'
import { Keypad, PinDots } from './Keypad'
import { invitedBy } from '@/app/invite'
import { InstallCard } from '@/components/InstallCard'
import { PIN_LENGTH, maskEmail, weakPin } from './lock'

/** Senha boa o suficiente para proteger dados de dinheiro. */
export function weakPassword(p: string, email = ''): string | null {
  if (p.length < 8) return 'A senha precisa ter pelo menos 8 caracteres.'
  if (!/[a-zA-Z]/.test(p) || !/\d/.test(p)) return 'Use letras e números na senha.'
  const user = email.split('@')[0]?.toLowerCase()
  if (user && user.length >= 4 && p.toLowerCase().includes(user))
    return 'A senha não pode conter o seu e-mail.'
  if (/^(.)\1+$/.test(p) || /^(12345678|password|senha123|abc12345)/i.test(p))
    return 'Essa senha é fácil de adivinhar.'
  return null
}

/* ---------------- moldura ---------------- */

export function AuthFrame({
  children,
  top,
  className,
}: {
  children: ReactNode
  top?: ReactNode
  className?: string
}) {
  // no celular: uma coluna. No computador: painel da marca à esquerda e o formulário à direita.
  return (
    <div className="lg:grid lg:min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(460px,560px)]">
      <BrandPanel />
      <main className="pt-safe pb-safe mx-auto flex min-h-dvh w-full max-w-[440px] flex-col px-6 lg:justify-center lg:py-12">
        <div className="flex h-12 items-center">{top}</div>
        <div className={cx('flex flex-1 flex-col lg:min-h-[560px] lg:flex-none', className)}>
          {children}
        </div>
      </main>
    </div>
  )
}

/** Cartões de exemplo (boas-vindas e painel do computador). */
function CardsIllustration({ className }: { className?: string }) {
  return (
    <div className={cx('relative mx-auto h-[230px] w-full max-w-[330px]', className)} aria-hidden>
      <div className="bg-lavender text-ink absolute top-2 left-6 h-[150px] w-[250px] -rotate-[8deg] rounded-[24px] p-5">
        <p className="text-[16px] font-bold">Inter</p>
      </div>
      <div className="bg-lime text-ink absolute top-[52px] right-2 flex h-[160px] w-[262px] rotate-[4deg] flex-col justify-between rounded-[24px] p-5 shadow-[0_20px_40px_-12px_rgb(0_0_0/0.6)]">
        <p className="text-[16px] font-bold">Nubank</p>
        <div>
          <p className="text-[13px] opacity-70">Fatura de dezembro</p>
          <p className="num text-[28px] leading-8 font-bold tracking-[-0.5px]">
            R$ 1.196<span className="text-[18px] opacity-55">,50</span>
          </p>
          <p className="text-[13px] font-semibold">vence 10 dez</p>
        </div>
      </div>
      <div className="bg-surface-2 absolute bottom-0 left-2 flex items-center gap-2 rounded-full py-1.5 pr-4 pl-1.5 shadow-lg">
        <span className="grid size-7 place-items-center rounded-full bg-[#E07AA3] text-[13px] font-bold text-black">
          M
        </span>
        <span className="text-lime num text-[15px] font-semibold">+ R$ 115</span>
      </div>
    </div>
  )
}

/** Lado esquerdo das telas de entrar no computador. */
function BrandPanel() {
  return (
    <aside className="bg-surface/60 border-sep sticky top-0 hidden h-dvh flex-col justify-between border-r px-14 py-12 lg:flex">
      <div className="flex items-center gap-2.5">
        <img src="./favicon.svg" alt="" className="size-9 rounded-xl" />
        <span className="text-[20px] font-bold tracking-[-0.3px]">Contador</span>
      </div>
      <div className="mx-auto w-full max-w-[520px]">
        <CardsIllustration className="max-w-[360px] scale-110" />
        <h2 className="mt-16 text-[44px] leading-[50px] font-bold tracking-[-1px]">
          Quem deve o quê, sem confusão.
        </h2>
        <ul className="text-label-2 mt-6 space-y-3 text-[17px]">
          {[
            'Quanto pagar e até quando, fatura por fatura',
            'Quem usa seu cartão e quanto te deve',
            'O que você deve no cartão dos outros',
            'Sincroniza no celular e no computador',
          ].map((t) => (
            <li key={t} className="flex items-center gap-3">
              <span className="bg-lime size-2 shrink-0 rounded-full" aria-hidden />
              {t}
            </li>
          ))}
        </ul>
      </div>
      <p className="text-label-3 text-[13px]">Seus dados ficam na sua conta e só você vê.</p>
    </aside>
  )
}

function BackButton({ onClick, label = 'Voltar' }: { onClick: () => void; label?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="bg-surface text-label grid size-10 place-items-center rounded-full active:bg-surface-2"
    >
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
        <path
          d="m15 18-6-6 6-6"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  )
}

/** Campos agrupados como nos Ajustes do iPhone. */
function Fields({ children }: { children: ReactNode }) {
  return (
    <div className="bg-surface divide-sep overflow-hidden rounded-2xl [&>*:not(:last-child)]:border-b [&>*]:border-sep">
      {children}
    </div>
  )
}

function Field({
  label,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="flex min-h-14 items-center gap-3 px-4">
      <span className="text-label-2 w-[64px] shrink-0 text-[15px]">{label}</span>
      <input
        {...props}
        className="placeholder:text-label-3 min-w-0 flex-1 bg-transparent py-3 text-[17px] outline-none"
      />
    </label>
  )
}

function PasswordField({
  value,
  onChange,
  autoComplete,
}: {
  value: string
  onChange: (v: string) => void
  autoComplete: 'current-password' | 'new-password'
}) {
  const [show, setShow] = useState(false)
  return (
    <div className="flex min-h-14 items-center gap-3 pl-4 pr-2">
      <label htmlFor="auth-password" className="text-label-2 w-[64px] shrink-0 text-[15px]">
        Senha
      </label>
      <input
        id="auth-password"
        type={show ? 'text' : 'password'}
        autoComplete={autoComplete}
        required
        minLength={autoComplete === 'new-password' ? 8 : undefined}
        placeholder={autoComplete === 'new-password' ? 'mínimo 8, com letra e número' : ''}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="placeholder:text-label-3 min-w-0 flex-1 bg-transparent py-3 text-[17px] outline-none"
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? 'Esconder senha' : 'Mostrar senha'}
        className="text-label-2 grid size-10 place-items-center rounded-full active:bg-surface-2"
      >
        {show ? <EyeOff size={20} /> : <Eye size={20} />}
      </button>
    </div>
  )
}

function Notice({ children }: { children: ReactNode }) {
  if (!children) return null
  return <p className="bg-lime-soft text-label mt-4 rounded-xl px-4 py-3 text-[15px]">{children}</p>
}

/* ---------------- boas-vindas ---------------- */

export function WelcomeScreen({
  onSignup,
  onSignin,
}: {
  onSignup: () => void
  onSignin: () => void
}) {
  return (
    <AuthFrame>
      <CardsIllustration className="mt-4 lg:hidden" />

      {invitedBy && (
        <p className="bg-lime-soft text-lime mt-8 self-start rounded-full px-3 py-1.5 text-[14px] font-semibold">
          {invitedBy} te convidou para o Contador
        </p>
      )}
      <h1
        className={cx(
          'text-[34px] leading-[40px] font-bold tracking-[-0.6px]',
          invitedBy ? 'mt-4' : 'mt-10 lg:mt-0',
        )}
      >
        <span className="lg:hidden">Quem deve o quê, sem confusão.</span>
        <span className="hidden lg:inline">Bem-vindo ao Contador</span>
      </h1>
      <p className="text-label-2 mt-3 text-[17px] leading-6">
        Suas faturas, o que cada pessoa te deve e o que você deve aos outros, cada coisa com a data
        certa.
      </p>
      <div className="mt-auto space-y-3 pt-8 pb-4 lg:mt-0 lg:pt-10">
        <InstallCard tone="dark" />
        <Button variant="primary" size="lg" onClick={onSignup}>
          Criar conta
        </Button>
        <Button variant="secondary" size="lg" onClick={onSignin}>
          Já tenho conta
        </Button>
      </div>
    </AuthFrame>
  )
}

/* ---------------- entrar ---------------- */

export function SigninScreen({
  initialEmail,
  rememberedName,
  rememberedPhoto,
  notice,
  onBack,
  onSignup,
  onSubmit,
  onForgot,
  onOtherAccount,
}: {
  initialEmail: string
  rememberedName?: string
  rememberedPhoto?: string
  notice?: string
  onBack?: () => void
  onSignup: () => void
  onSubmit: (email: string, password: string) => Promise<string | null>
  onForgot: (email: string) => Promise<string | null>
  onOtherAccount?: () => void
}) {
  const [email, setEmail] = useState(initialEmail)
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [info, setInfo] = useState(notice ?? '')
  const [busy, setBusy] = useState(false)
  const remembered = !!initialEmail && !!rememberedName

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    const err = await onSubmit(email.trim(), password)
    setBusy(false)
    if (err) setError(err)
  }
  const forgot = async () => {
    setError('')
    if (!email.trim()) return setError('Digite seu e-mail para receber o link.')
    setBusy(true)
    const err = await onForgot(email.trim())
    setBusy(false)
    if (err) setError(err)
    else
      setInfo(
        `Mandamos um link para ${email.trim()}. Abra neste aparelho para criar uma senha nova.`,
      )
  }

  return (
    <AuthFrame top={onBack && <BackButton onClick={onBack} />}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-1 flex-col">
        {remembered ? (
          <div className="mt-6 flex flex-col items-center text-center">
            <Avatar name={rememberedName!} color="#B8F36A" size={64} photo={rememberedPhoto} />
            <h1 className="mt-4 text-[28px] leading-[34px] font-bold">
              Olá de novo, {rememberedName!.split(' ')[0]}
            </h1>
            <p className="text-label-2 mt-1 text-[15px]">Digite sua senha para entrar.</p>
          </div>
        ) : (
          <h1 className="mt-4 text-[34px] leading-[41px] font-bold tracking-[-0.6px]">Entrar</h1>
        )}
        <div className="mt-6">
          <Fields>
            <Field
              label="E-mail"
              type="email"
              autoComplete="email"
              inputMode="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="seu@email.com"
            />
            <PasswordField
              value={password}
              onChange={setPassword}
              autoComplete="current-password"
            />
          </Fields>
        </div>
        <Notice>{info}</Notice>
        <div className="mt-4">
          <ErrorNote>{error}</ErrorNote>
        </div>
        <button
          type="button"
          onClick={() => void forgot()}
          className="text-lime mt-2 self-start py-2 text-[15px]"
        >
          Esqueci a senha
        </button>
        <div className="mt-auto space-y-3 pt-8 pb-4">
          <Button type="submit" variant="primary" size="lg" disabled={busy}>
            {busy ? 'Entrando…' : 'Entrar'}
          </Button>
          {remembered && onOtherAccount ? (
            <button
              type="button"
              onClick={onOtherAccount}
              className="text-label-2 w-full py-2 text-[15px]"
            >
              Entrar com outra conta
            </button>
          ) : (
            <p className="text-label-2 text-center text-[15px]">
              Ainda não tem conta?{' '}
              <button type="button" onClick={onSignup} className="text-lime font-semibold">
                Criar conta
              </button>
            </p>
          )}
        </div>
      </form>
    </AuthFrame>
  )
}

/* ---------------- criar conta ---------------- */

export function SignupScreen({
  onBack,
  onSignin,
  onSubmit,
}: {
  onBack: () => void
  onSignin: () => void
  onSubmit: (name: string, email: string, password: string) => Promise<string | null>
}) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    const weak = weakPassword(password, email)
    if (weak) return setError(weak)
    setBusy(true)
    const err = await onSubmit(name.trim(), email.trim(), password)
    setBusy(false)
    if (err) setError(err)
  }

  return (
    <AuthFrame top={<BackButton onClick={onBack} />}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-1 flex-col">
        <h1 className="mt-4 text-[34px] leading-[41px] font-bold tracking-[-0.6px]">Criar conta</h1>
        <p className="text-label-2 mt-2 text-[15px]">Use a mesma conta no celular e no Mac.</p>
        <div className="mt-6">
          <Fields>
            <Field
              label="Nome"
              autoComplete="given-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Como quer ser chamado"
            />
            <Field
              label="E-mail"
              type="email"
              autoComplete="email"
              inputMode="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="seu@email.com"
            />
            <PasswordField value={password} onChange={setPassword} autoComplete="new-password" />
          </Fields>
        </div>
        <p className="text-label-2 mt-3 px-1 text-[13px]">
          Depois você cria um PIN de 6 números para abrir o app rápido, e pode usar a digital.
        </p>
        <div className="mt-4">
          <ErrorNote>{error}</ErrorNote>
        </div>
        <div className="mt-auto space-y-3 pt-8 pb-4">
          <Button type="submit" variant="primary" size="lg" disabled={busy}>
            {busy ? 'Criando…' : 'Criar conta'}
          </Button>
          <p className="text-label-2 text-center text-[15px]">
            Já tem conta?{' '}
            <button type="button" onClick={onSignin} className="text-lime font-semibold">
              Entrar
            </button>
          </p>
          <p className="text-label-3 text-center text-[12px]">
            Seus dados ficam guardados na sua conta e só você vê.
          </p>
        </div>
      </form>
    </AuthFrame>
  )
}

/* ---------------- confirmar e-mail ---------------- */

export function CheckEmailScreen({
  email,
  onSignin,
  onResend,
}: {
  email: string
  onSignin: () => void
  onResend: () => Promise<string | null>
}) {
  const [msg, setMsg] = useState('')
  return (
    <AuthFrame className="items-center justify-center text-center">
      <span className="bg-lime-soft text-lime grid size-20 place-items-center rounded-full">
        <Mail size={36} />
      </span>
      <h1 className="mt-6 text-[28px] leading-[34px] font-bold">Confirme seu e-mail</h1>
      <p className="text-label-2 mt-2 max-w-[32ch] text-[17px] leading-6">
        Mandamos um link para <b className="text-label font-semibold">{email}</b>. Toque nele e
        depois entre aqui com sua senha.
      </p>
      {msg && <p className="text-label-2 mt-4 text-[15px]">{msg}</p>}
      <div className="mt-10 w-full space-y-3">
        <Button variant="primary" size="lg" onClick={onSignin}>
          Já confirmei, entrar
        </Button>
        <Button
          variant="secondary"
          size="lg"
          onClick={async () => {
            const err = await onResend()
            setMsg(err ?? 'Link enviado de novo.')
          }}
        >
          Reenviar o link
        </Button>
      </div>
    </AuthFrame>
  )
}

/* ---------------- senha nova ---------------- */

export function NewPasswordScreen({
  onSubmit,
}: {
  onSubmit: (password: string) => Promise<string | null>
}) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <AuthFrame>
      <form
        className="flex flex-1 flex-col"
        onSubmit={async (e) => {
          e.preventDefault()
          const weak = weakPassword(password)
          if (weak) return setError(weak)
          setBusy(true)
          const err = await onSubmit(password)
          setBusy(false)
          if (err) setError(err)
        }}
      >
        <h1 className="mt-4 text-[34px] leading-[41px] font-bold tracking-[-0.6px]">Senha nova</h1>
        <p className="text-label-2 mt-2 text-[15px]">Escolha a senha que vai usar para entrar.</p>
        <div className="mt-6">
          <Fields>
            <PasswordField value={password} onChange={setPassword} autoComplete="new-password" />
          </Fields>
        </div>
        <div className="mt-4">
          <ErrorNote>{error}</ErrorNote>
        </div>
        <div className="mt-auto pt-8 pb-4">
          <Button type="submit" variant="primary" size="lg" disabled={busy}>
            Salvar senha
          </Button>
        </div>
      </form>
    </AuthFrame>
  )
}

/* ---------------- criar PIN ---------------- */

export function SetPinScreen({
  title,
  onDone,
  onCancel,
}: {
  title: string
  onDone: (pin: string) => Promise<void>
  onCancel?: () => void
}) {
  const [first, setFirst] = useState<string | null>(null)
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  const [shake, setShake] = useState(false)

  useEffect(() => {
    if (value.length !== PIN_LENGTH) return
    const t = setTimeout(async () => {
      if (first === null) {
        if (weakPin(value)) {
          setError('Esse PIN é fácil de adivinhar. Escolha outro.')
          setShake(true)
          setValue('')
          return
        }
        setFirst(value)
        setValue('')
        setError('')
        return
      }
      if (value !== first) {
        setError('Os PINs não batem. Comece de novo.')
        setShake(true)
        setFirst(null)
        setValue('')
        return
      }
      await onDone(value)
    }, 120)
    return () => clearTimeout(t)
  }, [value, first, onDone])

  useEffect(() => {
    if (!shake) return
    const t = setTimeout(() => setShake(false), 450)
    return () => clearTimeout(t)
  }, [shake])

  return (
    <AuthFrame
      top={onCancel && <BackButton onClick={onCancel} label="Cancelar" />}
      className="items-center"
    >
      <h1 className="mt-6 text-center text-[24px] leading-[30px] font-bold">
        {first === null ? title : 'Digite de novo'}
      </h1>
      <p className="text-label-2 mt-2 max-w-[30ch] text-center text-[15px]">
        {first === null
          ? `${PIN_LENGTH} números para abrir o app neste aparelho, como no banco.`
          : 'Para confirmar o PIN.'}
      </p>
      <div className="mt-8">
        <PinDots length={PIN_LENGTH} filled={value.length} error={shake} />
      </div>
      <p className="text-red mt-4 h-5 text-center text-[14px]" role="alert">
        {error}
      </p>
      <div className="mt-auto pt-6 pb-6">
        <Keypad
          value={value}
          length={PIN_LENGTH}
          onChange={(v) => {
            setError('')
            setValue(v)
          }}
        />
      </div>
    </AuthFrame>
  )
}

/* ---------------- digital ---------------- */

export function BiometricOfferScreen({
  onEnable,
  onSkip,
}: {
  onEnable: () => Promise<boolean>
  onSkip: () => void
}) {
  const [error, setError] = useState('')
  return (
    <AuthFrame className="items-center justify-center text-center">
      <span className="bg-lime-soft text-lime grid size-24 place-items-center rounded-full">
        <svg
          width="48"
          height="48"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4" />
          <path d="M14 13.12c0 2.38 0 6.38-1 8.88" />
          <path d="M17.29 21.02c.12-.6.43-2.3.5-3.02" />
          <path d="M2 12a10 10 0 0 1 18-6" />
          <path d="M2 16h.01" />
          <path d="M21.8 16c.2-2 .131-5.354 0-6" />
          <path d="M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2" />
          <path d="M8.65 22c.21-.66.45-1.32.57-2" />
          <path d="M9 6.8a6 6 0 0 1 9 5.2v2" />
        </svg>
      </span>
      <h1 className="mt-6 text-[28px] leading-[34px] font-bold">Entrar com a digital?</h1>
      <p className="text-label-2 mt-2 max-w-[30ch] text-[17px] leading-6">
        Abra o app com a digital neste aparelho. O PIN continua valendo.
      </p>
      <p className="text-red mt-3 min-h-5 text-[14px]">{error}</p>
      <div className="mt-8 w-full space-y-3">
        <Button
          variant="primary"
          size="lg"
          onClick={async () => {
            setError('')
            const ok = await onEnable()
            if (!ok) setError('Não deu para cadastrar agora. Você pode ligar depois em Ajustes.')
          }}
        >
          Usar a digital
        </Button>
        <Button variant="secondary" size="lg" onClick={onSkip}>
          Agora não
        </Button>
      </div>
    </AuthFrame>
  )
}

/* ---------------- desbloquear ---------------- */

export function UnlockScreen({
  name,
  email,
  photo,
  attemptsLeft,
  hasBiometric,
  autoBiometric,
  onPin,
  onBiometric,
  onForgot,
  onOtherAccount,
}: {
  name: string
  email: string
  photo?: string
  attemptsLeft: number
  hasBiometric: boolean
  autoBiometric: boolean
  onPin: (pin: string) => Promise<boolean>
  onBiometric: () => Promise<boolean>
  onForgot: () => void
  onOtherAccount: () => void
}) {
  const [value, setValue] = useState('')
  const [shake, setShake] = useState(false)
  const [busy, setBusy] = useState(false)

  // pede a digital assim que a tela abre
  useEffect(() => {
    if (hasBiometric && autoBiometric) void onBiometric()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const change = (v: string) => {
    setValue(v)
    if (v.length !== PIN_LENGTH) return
    setBusy(true)
    void onPin(v).then((ok) => {
      setBusy(false)
      if (!ok) {
        setShake(true)
        setTimeout(() => {
          setShake(false)
          setValue('')
        }, 450)
      }
    })
  }

  const first = name.split(' ')[0] || 'você'
  return (
    <AuthFrame className="items-center">
      <div className="mt-6 flex flex-col items-center text-center">
        <Avatar name={name || email} color="#B8F36A" size={64} photo={photo} />
        <h1 className="mt-4 text-[24px] leading-[30px] font-bold">Olá, {first}</h1>
        <p className="text-label-2 mt-1 text-[15px]">{maskEmail(email)}</p>
      </div>
      <p className="mt-8 text-[17px] font-semibold">Digite seu PIN</p>
      <div className="mt-5">
        <PinDots length={PIN_LENGTH} filled={value.length} error={shake} />
      </div>
      <p className="text-red mt-4 h-5 text-center text-[14px]" role="alert">
        {attemptsLeft < 5 && attemptsLeft > 0
          ? `PIN errado. ${attemptsLeft === 1 ? 'Última tentativa' : `Mais ${attemptsLeft} tentativas`} antes de pedir a senha.`
          : ''}
      </p>
      <div className="mt-auto pt-4">
        <Keypad
          value={value}
          length={PIN_LENGTH}
          onChange={change}
          disabled={busy}
          onBiometric={hasBiometric ? () => void onBiometric() : undefined}
        />
      </div>
      <div className="flex w-full justify-between pt-6 pb-4 text-[15px]">
        <button type="button" onClick={onForgot} className="text-lime py-2">
          Esqueci o PIN
        </button>
        <button type="button" onClick={onOtherAccount} className="text-label-2 py-2">
          Entrar com outra conta
        </button>
      </div>
    </AuthFrame>
  )
}

export function BootScreen() {
  return (
    <main className="grid min-h-dvh place-items-center" aria-busy="true">
      <span className="bg-lime size-3 animate-pulse rounded-full" />
    </main>
  )
}

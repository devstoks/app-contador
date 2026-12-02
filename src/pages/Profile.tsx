import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { useStore } from '@/app/store'
import { useAuth } from '@/auth/AuthGate'
import { importBackup } from '@/db/backup'
import { saveSettings } from '@/db/repo'
import { isLocalAddress, shareInvite } from '@/app/invite'
import { InstallCard } from '@/components/InstallCard'
import { useTour } from '@/tour/Tour'
import { deviceDataSummary, migrateDeviceData, type DeviceDataSummary } from '@/sync/migrate'
import { syncNow, useSyncState } from '@/sync/sync'
import { pendingCount } from '@/sync/engine'
import { Camera, Check, Pencil, Plus } from 'lucide-react'
import { PIX_KIND_LABEL } from '@/db/settings'
import type { PixKey, PixKind, Theme } from '@/domain/types'
import { uid } from '@/lib/id'
import { resizePhoto } from '@/lib/photo'
import {
  Avatar,
  BackLink,
  Button,
  ErrorNote,
  Group,
  GroupRow,
  Label,
  Pill,
  Sheet,
  Switch,
  cx,
} from '@/components/ui'

/** Perfil: quem é você, os dados para cobrança e trazer para a conta o que já estava no aparelho. */
export default function Profile() {
  const { settings, data, toast } = useStore()
  const auth = useAuth()
  const sync = useSyncState()
  const navigate = useNavigate()
  const tour = useTour()
  const fileRef = useRef<HTMLInputElement>(null)
  const [device, setDevice] = useState<DeviceDataSummary | null>(null)
  const [busy, setBusy] = useState(false)
  const name = settings.myName || auth.account?.name || ''
  const cloud = auth.mode === 'cloud'

  useEffect(() => {
    if (!cloud) return
    let alive = true
    void deviceDataSummary().then((s) => alive && setDevice(s))
    return () => {
      alive = false
    }
  }, [cloud])

  const bringDeviceData = async () => {
    if (!auth.account) return
    setBusy(true)
    try {
      const moved = await migrateDeviceData(auth.account.id, true)
      await syncNow()
      toast(
        moved
          ? `${moved} registro${moved > 1 ? 's' : ''} deste aparelho foram para a sua conta`
          : 'Tudo deste aparelho já estava na sua conta',
      )
    } catch {
      toast('Não deu para trazer os dados agora. Tente de novo.')
    } finally {
      setBusy(false)
    }
  }

  const importFile = async (f: File | undefined) => {
    if (!f) return
    try {
      const r = await importBackup(JSON.parse(await f.text()), 'merge')
      toast(`Importado: ${r.added} novos, ${r.updated} atualizados`)
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Não foi possível ler o arquivo.')
    } finally {
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const syncPill =
    sync.status === 'error' ? (
      <Pill tone="red">sincronização com problema</Pill>
    ) : sync.status === 'offline' ? (
      <Pill tone="orange">sem internet</Pill>
    ) : sync.pending > 0 || sync.status === 'syncing' ? (
      <Pill tone="neutral">sincronizando…</Pill>
    ) : (
      <Pill tone="lime">salvo na nuvem</Pill>
    )

  const parts = device
    ? [
        device.people && `${device.people} pessoa${device.people > 1 ? 's' : ''}`,
        device.cards && `${device.cards} ${device.cards > 1 ? 'cartões' : 'cartão'}`,
        device.expenses && `${device.expenses} gasto${device.expenses > 1 ? 's' : ''}`,
        device.incomes && `${device.incomes} entrada${device.incomes > 1 ? 's' : ''}`,
        device.transfers && `${device.transfers} acerto${device.transfers > 1 ? 's' : ''}`,
      ].filter(Boolean)
    : []

  return (
    <main className="pt-safe mx-auto min-h-dvh max-w-[480px] px-4 pb-16 lg:max-w-[640px] lg:pt-8">
      <div className="flex h-11 items-center">
        <BackLink to="/" label="Início" />
      </div>

      <div className="mt-2 flex flex-col items-center text-center">
        <PhotoPicker name={name || auth.account?.email || 'C'} />
        <h1 className="mt-4 text-[28px] leading-[34px] font-bold tracking-[-0.5px]">
          {name || 'Seu perfil'}
        </h1>
        <RoleField />
        <p className="text-label-2 mt-2 text-[14px]">
          {auth.account?.email ?? 'Usando só neste aparelho'}
        </p>
        {cloud && <div className="mt-3">{syncPill}</div>}
      </div>

      <PixKeys />

      <Group title="Aparência" footer="Vale para todos os aparelhos da sua conta.">
        <ThemePicker />
      </Group>

      <div className="mt-6 grid grid-cols-3 gap-2 text-center">
        {[
          [data.cards.filter((c) => !c.archived).length, 'cartões'],
          [data.people.length, 'pessoas'],
          [data.expenses.length, 'gastos'],
        ].map(([n, label]) => (
          <div key={label} className="bg-surface rounded-2xl py-3">
            <p className="num text-[22px] font-bold">{n}</p>
            <p className="text-label-2 text-[13px]">{label}</p>
          </div>
        ))}
      </div>

      <Group
        title="Convidar"
        footer={
          isLocalAddress()
            ? 'Atenção: você está no endereço do seu computador, que não abre no celular dos outros. Mande o convite pelo app publicado na Vercel.'
            : 'Manda o link do app. A pessoa instala pelo Chrome, cria a conta dela e só vê os próprios dados.'
        }
      >
        <GroupRow
          onClick={async () => {
            const r = await shareInvite(name)
            if (r === 'copied') toast('Convite copiado. Cole no WhatsApp para mandar.')
          }}
          chevron
        >
          <span className="text-lime">Convidar alguém para usar o Contador</span>
        </GroupRow>
      </Group>

      <InstallCard tone="dark" className="mt-6" />

      <Group title="Seus dados" footer="O nome vai no fim da mensagem de cobrança do WhatsApp.">
        <ProfileFields key={settings.myName} />
      </Group>

      {cloud && (
        <Group
          title="Trazer dados antigos para a conta"
          footer={
            device && device.total > 0
              ? 'Junta com o que já está na conta, sem duplicar. Se o mesmo item existir nos dois, fica a versão mais nova. Depois aparece no celular e nos outros aparelhos.'
              : 'Os dados de antes da conta ficam no navegador onde você usava o app. Se você usava pelo localhost no Mac, abra http://localhost:5173 no mesmo navegador, entre na conta e toque aqui. Outra opção: faça um backup lá e importe o arquivo aqui.'
          }
        >
          <GroupRow>
            <span className="block">Salvo neste navegador</span>
            <span className="text-label-2 block text-[14px]">
              {device ? (device.total ? parts.join(', ') : 'nada salvo aqui') : '…'}
            </span>
          </GroupRow>
          <GroupRow onClick={busy || !device?.total ? undefined : () => void bringDeviceData()}>
            <span className={device?.total ? 'text-lime' : 'text-label-3'}>
              {busy ? 'Trazendo…' : 'Juntar à minha conta'}
            </span>
          </GroupRow>
          <GroupRow onClick={() => fileRef.current?.click()} chevron>
            Importar arquivo de backup
          </GroupRow>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => void importFile(e.target.files?.[0])}
          />
        </Group>
      )}

      <Group>
        <GroupRow onClick={() => navigate('/eu/salario')} chevron>
          Salário e trabalho
        </GroupRow>
        <GroupRow onClick={() => navigate('/ajustes')} chevron>
          Ajustes, segurança e backup
        </GroupRow>
        <GroupRow onClick={tour.start} chevron>
          Ver o tutorial de novo
        </GroupRow>
        {cloud && (
          <GroupRow onClick={() => void auth.signOut()} danger>
            Sair da conta
          </GroupRow>
        )}
        {cloud && (
          <GroupRow
            danger
            onClick={async () => {
              await syncNow()
              // só apaga se tudo já está na nuvem (senão perderia o que não subiu)
              if (!navigator.onLine || (await pendingCount()) > 0)
                return toast(
                  'Ainda tem mudanças que não subiram para a nuvem. Conecte na internet e tente de novo.',
                )
              await auth.signOutAndWipe()
            }}
          >
            Sair e apagar deste aparelho
          </GroupRow>
        )}
      </Group>
    </main>
  )
}

/** Foto de perfil: toque para escolher (no celular dá para tirar na hora ou pegar da galeria). */
function PhotoPicker({ name }: { name: string }) {
  const { settings, toast } = useStore()
  const ref = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const pick = async (f: File | undefined) => {
    if (!f) return
    setBusy(true)
    try {
      await saveSettings({ photo: await resizePhoto(f) })
      toast('Foto atualizada')
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Não deu para usar essa foto.')
    } finally {
      setBusy(false)
      if (ref.current) ref.current.value = ''
    }
  }
  return (
    <div className="flex flex-col items-center">
      <button
        type="button"
        onClick={() => ref.current?.click()}
        data-tour="profile-photo"
        aria-label={settings.photo ? 'Trocar foto de perfil' : 'Adicionar foto de perfil'}
        className="relative rounded-full active:opacity-80"
        disabled={busy}
      >
        <Avatar name={name} color="#B8F36A" size={96} photo={settings.photo} />
        <span className="bg-surface-2 text-label border-bg absolute right-0 bottom-0 grid size-9 place-items-center rounded-full border-[3px]">
          <Camera size={16} aria-hidden />
        </span>
      </button>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => void pick(e.target.files?.[0])}
      />
      {settings.photo ? (
        <button
          type="button"
          className="text-label-2 mt-2 text-[13px]"
          onClick={async () => {
            await saveSettings({ photo: '' })
            toast('Foto removida')
          }}
        >
          Remover foto
        </button>
      ) : (
        <button
          type="button"
          className="text-lime mt-2 text-[13px] font-semibold"
          onClick={() => ref.current?.click()}
        >
          Adicionar foto
        </button>
      )}
    </div>
  )
}

function ProfileFields() {
  const { settings, toast } = useStore()
  const { account } = useAuth()
  // sem nome salvo ainda: começa com o nome da conta
  const [myName, setMyName] = useState(settings.myName || account?.name || '')
  const save = async () => {
    if (myName === settings.myName) return
    await saveSettings({ myName: myName.trim() })
    toast('Salvo')
  }
  return (
    <label className="flex min-h-12 items-center gap-3 px-4">
      <span className="w-24 shrink-0 text-[16px]">Seu nome</span>
      <input
        className="placeholder:text-label-3 min-w-0 flex-1 bg-transparent py-3 text-right text-[16px] outline-none"
        value={myName}
        placeholder="Como assina"
        onChange={(e) => setMyName(e.target.value)}
        onBlur={() => void save()}
      />
    </label>
  )
}

/** Cargo: aparece embaixo do nome; toque para escrever. */
function RoleField() {
  const { settings, toast } = useStore()
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(settings.role)
  if (editing)
    return (
      <form
        className="mt-2 flex w-full max-w-[320px] items-center gap-2"
        onSubmit={async (e) => {
          e.preventDefault()
          await saveSettings({ role: value.trim() })
          setEditing(false)
          if (value.trim()) toast('Cargo salvo')
        }}
      >
        <input
          className="field flex-1 text-center"
          value={value}
          autoFocus
          maxLength={80}
          placeholder="Ex.: Atendente, Designer"
          aria-label="Cargo"
          onChange={(e) => setValue(e.target.value)}
        />
        <button
          type="submit"
          aria-label="Salvar cargo"
          className="bg-lime text-on-lime grid size-12 shrink-0 place-items-center rounded-xl"
        >
          <Check size={20} strokeWidth={2.6} aria-hidden />
        </button>
      </form>
    )
  return (
    <button
      type="button"
      data-tour="profile-role"
      onClick={() => {
        setValue(settings.role)
        setEditing(true)
      }}
      className={cx(
        'mt-2 flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[14px]',
        settings.role
          ? 'text-label-2 hover:text-label'
          : 'bg-surface text-label-2 hover:text-label',
      )}
    >
      {settings.role ? (
        <>
          {settings.role} <Pencil size={13} aria-hidden />
        </>
      ) : (
        <>
          <Plus size={14} aria-hidden /> Adicionar cargo
        </>
      )}
    </button>
  )
}

const THEMES: { id: Theme; label: string }[] = [
  { id: 'dark', label: 'Escuro' },
  { id: 'light', label: 'Claro' },
  { id: 'auto', label: 'Automático' },
]

function ThemePicker() {
  const { settings } = useStore()
  return (
    <div className="grid grid-cols-3 gap-1 p-1" role="radiogroup" aria-label="Aparência">
      {THEMES.map((t) => (
        <button
          key={t.id}
          type="button"
          role="radio"
          aria-checked={settings.theme === t.id}
          onClick={() => void saveSettings({ theme: t.id })}
          className={cx(
            'h-11 rounded-[14px] text-[15px] transition-colors',
            settings.theme === t.id
              ? 'bg-label text-bg font-bold'
              : 'text-label-2 hover:text-label font-semibold',
          )}
        >
          {t.label}
        </button>
      ))}
    </div>
  )
}

const BANKS = [
  'Nubank',
  'Picpay',
  'Mercado Pago',
  'Inter',
  'Itaú',
  'Bradesco',
  'Banco do Brasil',
  'Caixa',
  'Santander',
  'C6 Bank',
]
const BANK_COLORS: Record<string, string> = {
  Nubank: '#A9A6F8',
  Picpay: '#19A974',
  'Mercado Pago': '#3D8BFD',
  Inter: '#FF9F0A',
  Itaú: '#FF7A00',
  Bradesco: '#FF453A',
  'Banco do Brasil': '#F3D36B',
  Caixa: '#7CC8F8',
  Santander: '#FF6B61',
  'C6 Bank': '#C7C7CC',
}

/** Chaves Pix: uma ou mais, em bancos diferentes; a principal vai na cobrança. */
function PixKeys() {
  const { settings } = useStore()
  const [editing, setEditing] = useState<PixKey | 'new' | null>(null)
  const keys = settings.pixKeys
  const legacy = !keys.length && settings.pixKey
  return (
    <section className="mt-6">
      <div className="flex items-baseline justify-between px-1">
        <h2 className="text-[20px] font-bold">Suas chaves Pix</h2>
        <span className="text-label-2 text-[13px]">a principal vai na cobrança</span>
      </div>
      <div className="bg-surface mt-2.5 rounded-[24px] px-4">
        {legacy && (
          <button
            type="button"
            onClick={() =>
              setEditing({
                id: uid(),
                bank: '',
                kind: 'aleatoria',
                value: settings.pixKey,
                main: true,
              })
            }
            className="border-sep flex w-full items-center gap-3 border-b py-3 text-left"
          >
            <span className="bg-surface-2 grid size-10 place-items-center rounded-xl text-[13px] font-bold">
              Pix
            </span>
            <span className="min-w-0 flex-1">
              <b className="block text-[15px]">Chave sem banco</b>
              <span className="text-label-2 block truncate text-[13px]">{settings.pixKey}</span>
            </span>
            <span className="text-lime text-[13px] font-semibold">Dizer o banco</span>
          </button>
        )}
        {keys.map((k) => (
          <button
            key={k.id}
            type="button"
            onClick={() => setEditing(k)}
            className="border-sep flex w-full items-center gap-3 border-b py-3 text-left"
          >
            <span
              className="grid size-10 shrink-0 place-items-center rounded-xl text-[14px] font-extrabold text-[#0a0a0a]"
              style={{ background: BANK_COLORS[k.bank] ?? '#C7C7CC' }}
              aria-hidden
            >
              {(k.bank || 'P')[0]?.toUpperCase()}
            </span>
            <span className="min-w-0 flex-1">
              <b className="block truncate text-[15px]">{k.bank || 'Banco'}</b>
              <span className="text-label-2 block truncate text-[13px]">
                {PIX_KIND_LABEL[k.kind]}, {k.value}
              </span>
            </span>
            {k.main && (
              <span className="bg-lime text-on-lime rounded-full px-2.5 py-1 text-[12px] font-bold">
                principal
              </span>
            )}
          </button>
        ))}
        <button
          type="button"
          data-tour="pix-add"
          onClick={() => setEditing('new')}
          className="text-lime flex w-full items-center gap-2 py-3.5 text-[15px] font-semibold"
        >
          <Plus size={18} aria-hidden /> Adicionar chave Pix
        </button>
      </div>
      <Sheet
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'Nova chave Pix' : 'Chave Pix'}
      >
        {editing && (
          <PixForm
            key={editing === 'new' ? 'new' : editing.id}
            pix={editing === 'new' ? undefined : editing}
            onClose={() => setEditing(null)}
          />
        )}
      </Sheet>
    </section>
  )
}

const KINDS: PixKind[] = ['celular', 'email', 'cpf', 'cnpj', 'aleatoria']

function PixForm({ pix, onClose }: { pix?: PixKey; onClose: () => void }) {
  const { settings, toast } = useStore()
  const existing = pix && settings.pixKeys.some((k) => k.id === pix.id)
  const [bank, setBank] = useState(pix?.bank ?? '')
  const [kind, setKind] = useState<PixKind>(pix?.kind ?? 'celular')
  const [value, setValue] = useState(pix?.value ?? '')
  const [main, setMain] = useState(pix?.main ?? !settings.pixKeys.length)
  const [error, setError] = useState('')
  const placeholder = {
    celular: '(21) 99999-9999',
    email: 'voce@email.com',
    cpf: '000.000.000-00',
    cnpj: '00.000.000/0000-00',
    aleatoria: 'Cole a chave',
  }[kind]
  return (
    <form
      className="space-y-5"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!bank.trim()) return setError('Escolha ou escreva o banco.')
        if (!value.trim()) return setError('Digite a chave.')
        const item: PixKey = {
          id: pix?.id ?? uid(),
          bank: bank.trim(),
          kind,
          value: value.trim(),
          main,
        }
        let list = existing
          ? settings.pixKeys.map((k) => (k.id === item.id ? item : k))
          : [...settings.pixKeys, item]
        if (main) list = list.map((k) => ({ ...k, main: k.id === item.id }))
        if (!list.some((k) => k.main)) list = list.map((k, i) => ({ ...k, main: i === 0 }))
        await saveSettings({ pixKeys: list, pixKey: list.find((k) => k.main)?.value ?? '' })
        onClose()
        toast(existing ? 'Chave atualizada' : 'Chave Pix salva')
      }}
    >
      <div>
        <Label htmlFor="pix-bank">Banco</Label>
        <input
          id="pix-bank"
          className="field"
          value={bank}
          onChange={(e) => setBank(e.target.value)}
          placeholder="Ex.: Nubank"
          autoFocus={!pix}
        />
        <div className="mt-2 flex flex-wrap gap-1.5">
          {BANKS.map((b) => (
            <button
              key={b}
              type="button"
              aria-pressed={bank === b}
              onClick={() => setBank(b)}
              className={cx(
                'h-8 rounded-full px-3 text-[13px] font-semibold',
                bank === b ? 'bg-label text-bg' : 'bg-surface-2 text-label-2',
              )}
            >
              {b}
            </button>
          ))}
        </div>
      </div>
      <div>
        <Label>Tipo de chave</Label>
        <div className="flex flex-wrap gap-1.5">
          {KINDS.map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={kind === k}
              onClick={() => setKind(k)}
              className={cx(
                'h-9 rounded-full px-3.5 text-[14px] font-semibold',
                kind === k ? 'bg-lime text-on-lime' : 'bg-surface-2 text-label-2',
              )}
            >
              {PIX_KIND_LABEL[k]}
            </button>
          ))}
        </div>
      </div>
      <div>
        <Label htmlFor="pix-value">Chave</Label>
        <input
          id="pix-value"
          className="field"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={placeholder}
          inputMode={
            kind === 'celular' || kind === 'cpf' || kind === 'cnpj'
              ? 'numeric'
              : kind === 'email'
                ? 'email'
                : 'text'
          }
        />
      </div>
      <div className="bg-surface-2 rounded-2xl px-4">
        <Switch
          checked={main}
          onChange={setMain}
          label="Chave principal"
          hint="É a que vai na mensagem de cobrança"
        />
      </div>
      <ErrorNote>{error}</ErrorNote>
      <Button type="submit" variant="primary" size="lg">
        {existing ? 'Salvar' : 'Adicionar chave'}
      </Button>
      {existing && (
        <div className="flex justify-center">
          <Button
            variant="danger"
            onClick={async () => {
              let list = settings.pixKeys.filter((k) => k.id !== pix!.id)
              if (list.length && !list.some((k) => k.main))
                list = list.map((k, i) => ({ ...k, main: i === 0 }))
              await saveSettings({ pixKeys: list, pixKey: list.find((k) => k.main)?.value ?? '' })
              onClose()
              toast('Chave apagada')
            }}
          >
            Apagar chave
          </Button>
        </div>
      )}
    </form>
  )
}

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
import { Camera } from 'lucide-react'
import { resizePhoto } from '@/lib/photo'
import { Avatar, BackLink, Group, GroupRow, Pill } from '@/components/ui'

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
        <p className="text-label-2 mt-1 text-[15px]">
          {auth.account?.email ?? 'Usando só neste aparelho'}
        </p>
        {cloud && <div className="mt-3">{syncPill}</div>}
      </div>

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

      <Group
        title="Seus dados"
        footer="O nome e a chave Pix vão no fim da mensagem de cobrança do WhatsApp."
      >
        <ProfileFields key={`${settings.myName}|${settings.pixKey}`} />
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
  const [pixKey, setPixKey] = useState(settings.pixKey)
  const save = async () => {
    if (myName === settings.myName && pixKey === settings.pixKey) return
    await saveSettings({ myName: myName.trim(), pixKey: pixKey.trim() })
    toast('Salvo')
  }
  return (
    <>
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
      <label className="flex min-h-12 items-center gap-3 px-4">
        <span className="w-24 shrink-0 text-[16px]">Chave Pix</span>
        <input
          className="placeholder:text-label-3 min-w-0 flex-1 bg-transparent py-3 text-right text-[16px] outline-none"
          value={pixKey}
          placeholder="Celular, e-mail, CPF…"
          onChange={(e) => setPixKey(e.target.value)}
          onBlur={() => void save()}
        />
      </label>
    </>
  )
}

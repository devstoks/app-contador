import { useRef, useState } from 'react'
import { useStore } from '@/app/store'
import { useAuth } from '@/auth/AuthGate'
import { isStandalone, platform, useInstallPrompt } from '@/app/install'
import { backupFileName, createBackup, importBackup } from '@/db/backup'
import { eraseEverything, saveSettings } from '@/db/repo'
import { syncNow, useSyncState } from '@/sync/sync'
import { Avatar, BackLink, Group, GroupRow, Switch } from '@/components/ui'

function ago(ts: number | null): string {
  if (!ts) return 'nunca'
  const s = Math.round((Date.now() - ts) / 1000)
  if (s < 60) return 'agora há pouco'
  if (s < 3600) return `há ${Math.round(s / 60)} min`
  if (s < 86400) return `há ${Math.round(s / 3600)} h`
  return new Date(ts).toLocaleDateString('pt-BR')
}

/** Ajustes no estilo do iPhone. */
export default function Settings() {
  const { settings, data, toast } = useStore()
  const auth = useAuth()
  const sync = useSyncState()
  const { canInstall, install } = useInstallPrompt()
  const fileRef = useRef<HTMLInputElement>(null)
  const [confirmErase, setConfirmErase] = useState(false)
  const [bioError, setBioError] = useState('')
  const [now] = useState(() => Date.now())
  const os = platform()
  const name = settings.myName || auth.account?.name || ''

  const exportBackup = async () => {
    const backup = await createBackup()
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
    const file = new File([blob], backupFileName(), { type: 'application/json' })
    // no celular abre o compartilhar (WhatsApp, Drive, e-mail…)
    if (os === 'android' && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'Backup do Contador' })
        await saveSettings({ lastBackupAt: Date.now() })
        return
      } catch {
        /* cancelado: baixa o arquivo */
      }
    }
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = file.name
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
    await saveSettings({ lastBackupAt: Date.now() })
    toast('Backup salvo')
  }

  const doImport = async (f: File | undefined) => {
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

  const backupDays = settings.lastBackupAt ? Math.floor((now - settings.lastBackupAt) / 86_400_000) : null
  const syncText =
    sync.status === 'syncing'
      ? 'sincronizando…'
      : sync.status === 'offline'
        ? 'sem internet'
        : sync.status === 'error'
          ? 'com problema'
          : ago(sync.lastSyncAt)

  return (
    <main className="pt-safe mx-auto min-h-dvh max-w-[480px] px-4 pb-16">
      <div className="flex h-11 items-center">
        <BackLink to="/" label="Início" />
      </div>
      <h1 className="mt-1 px-1 text-[34px] leading-[41px] font-bold tracking-[-0.6px]">Ajustes</h1>

      <div className="bg-surface mt-5 flex items-center gap-3.5 rounded-2xl p-4">
        <Avatar name={name || auth.account?.email || 'C'} color="#B8F36A" size={56} />
        <div className="min-w-0">
          <p className="truncate text-[20px] font-semibold">{name || 'Sem nome'}</p>
          <p className="text-label-2 truncate text-[15px]">
            {auth.account?.email ?? 'Usando só neste aparelho'}
          </p>
        </div>
      </div>

      <Group title="Para as cobranças" footer="Vão no fim da mensagem de cobrança do WhatsApp.">
        <ProfileFields key={`${settings.myName}|${settings.pixKey}`} />
      </Group>

      {auth.mode === 'cloud' ? (
        <>
          <Group
            title="Sincronização"
            footer={
              sync.status === 'error'
                ? sync.error
                : 'Tudo que você lança vai para a sua conta e aparece no celular e no Mac. Sem internet, fica guardado e sobe quando voltar.'
            }
          >
            <GroupRow trailing={syncText}>Última sincronização</GroupRow>
            {sync.pending > 0 && <GroupRow trailing={sync.pending}>Mudanças esperando para subir</GroupRow>}
            <GroupRow onClick={() => void syncNow()}>
              <span className="text-lime">Sincronizar agora</span>
            </GroupRow>
          </Group>

          <Group
            title="Segurança neste aparelho"
            footer={
              bioError ||
              (!auth.bio.available
                ? 'A digital funciona no app instalado pelo endereço https (no Android, Chrome; no Mac, Touch ID).'
                : 'O app pede o PIN ou a digital quando você abre, e depois de 1 minuto em segundo plano.')
            }
          >
            <GroupRow onClick={auth.changePin} chevron>
              Trocar PIN
            </GroupRow>
            <div className="px-4">
              <Switch
                checked={auth.bio.enabled}
                disabled={!auth.bio.available}
                label="Entrar com a digital"
                onChange={async (on) => {
                  setBioError('')
                  if (!on) return auth.bio.disable()
                  const ok = await auth.bio.enable()
                  if (!ok) setBioError('Não deu para cadastrar a digital agora. Tente de novo.')
                }}
              />
            </div>
            <GroupRow onClick={auth.lockNow}>Bloquear agora</GroupRow>
          </Group>
        </>
      ) : (
        <Group
          title="Nuvem"
          footer="Para sincronizar entre o celular e o Mac, coloque as chaves do Supabase no arquivo .env (veja o README). Por enquanto os dados ficam só neste aparelho."
        >
          <GroupRow trailing="desligada">Sincronização</GroupRow>
        </Group>
      )}

      <Group
        title="Backup"
        footer={
          backupDays === null
            ? 'Um arquivo com tudo, para guardar onde quiser. Importar junta com o que já existe.'
            : `Último backup: ${backupDays === 0 ? 'hoje' : `há ${backupDays} dia${backupDays > 1 ? 's' : ''}`}.`
        }
      >
        <GroupRow onClick={() => void exportBackup()} chevron>
          Fazer backup
        </GroupRow>
        <GroupRow onClick={() => fileRef.current?.click()} chevron>
          Importar backup
        </GroupRow>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => void doImport(e.target.files?.[0])}
        />
      </Group>

      {(canInstall || !isStandalone()) && (
        <Group
          title="App"
          footer={
            canInstall
              ? undefined
              : os === 'ios'
                ? 'No iPhone: Compartilhar → Adicionar à Tela de Início.'
                : 'No Chrome: menu ⋮ → Instalar app (ou Adicionar à tela inicial).'
          }
        >
          {canInstall ? (
            <GroupRow onClick={() => void install()}>
              <span className="text-lime">Instalar o Contador</span>
            </GroupRow>
          ) : (
            <GroupRow trailing="pelo navegador">Instalar o Contador</GroupRow>
          )}
        </Group>
      )}

      <Group
        footer={
          confirmErase
            ? auth.mode === 'cloud'
              ? 'Isso apaga tudo da sua conta, em todos os aparelhos. Faça um backup antes se quiser guardar.'
              : 'Isso apaga tudo deste aparelho. Faça um backup antes se quiser guardar.'
            : `${data.expenses.length} gastos, ${data.incomes.length} entradas, ${data.transfers.length} acertos.`
        }
      >
        {auth.mode === 'cloud' && (
          <GroupRow onClick={() => void auth.signOut()} danger>
            Sair da conta
          </GroupRow>
        )}
        {confirmErase ? (
          <GroupRow
            danger
            onClick={async () => {
              await eraseEverything()
              setConfirmErase(false)
              toast('Todos os dados foram apagados')
            }}
          >
            Sim, apagar tudo
          </GroupRow>
        ) : (
          <GroupRow danger onClick={() => setConfirmErase(true)}>
            Apagar todos os dados
          </GroupRow>
        )}
      </Group>

      <p className="text-label-3 mt-8 text-center text-[12px]">Contador {__APP_VERSION__}</p>
    </main>
  )
}

function ProfileFields() {
  const { settings, toast } = useStore()
  const [myName, setMyName] = useState(settings.myName)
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

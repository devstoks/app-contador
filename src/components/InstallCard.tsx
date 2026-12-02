import { useState } from 'react'
import { X } from 'lucide-react'
import { isStandalone, platform, useInstallPrompt } from '@/app/install'
import { Button, cx } from './ui'

const KEY = 'contador.installDismissedAt'
const dismissedRecently = () => {
  try {
    const t = Number(localStorage.getItem(KEY) || 0)
    return Date.now() - t < 14 * 86_400_000
  } catch {
    return false
  }
}

/**
 * Convite para instalar o app (o "Instalar" do Chrome/Google no Android e no Mac).
 * Só aparece no navegador, nunca dentro do app instalado. No iPhone explica o caminho.
 */
export function InstallCard({
  tone = 'paper',
  className,
}: {
  tone?: 'paper' | 'dark'
  className?: string
}) {
  const { canInstall, install } = useInstallPrompt()
  const [hidden, setHidden] = useState(() => dismissedRecently())
  const ios = platform() === 'ios'
  if (hidden || isStandalone() || (!canInstall && !ios)) return null

  const dismiss = () => {
    try {
      localStorage.setItem(KEY, String(Date.now()))
    } catch {
      /* ok */
    }
    setHidden(true)
  }
  const paper = tone === 'paper'
  return (
    <div
      className={cx(
        'flex items-center gap-3 rounded-2xl p-3',
        paper ? 'bg-fill text-ink' : 'bg-surface text-label',
        className,
      )}
    >
      <img src="./pwa-192.png" alt="" className="size-11 shrink-0 rounded-xl" />
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-semibold">Instale o Contador</p>
        <p className={cx('text-[13px] leading-[18px]', paper ? 'text-ink-2' : 'text-label-2')}>
          {ios
            ? 'Toque em Compartilhar e depois em “Adicionar à Tela de Início”.'
            : 'Abre mais rápido e funciona sem internet.'}
        </p>
      </div>
      {!ios && (
        <Button size="sm" variant={paper ? 'dark' : 'primary'} onClick={() => void install()}>
          Instalar
        </Button>
      )}
      <button
        type="button"
        onClick={dismiss}
        aria-label="Agora não"
        className={cx(
          'grid size-8 shrink-0 place-items-center rounded-full',
          paper ? 'text-ink-2' : 'text-label-2',
        )}
      >
        <X size={16} />
      </button>
    </div>
  )
}

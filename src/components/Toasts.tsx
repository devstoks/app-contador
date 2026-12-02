import { useEffect } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { useStore } from '@/app/store'

/** Avisos rápidos (com "Desfazer") e o aviso de versão nova do app. */
export function Toasts() {
  const { toasts, dismissToast, toast } = useStore()
  const {
    needRefresh: [needRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW()

  useEffect(() => {
    if (offlineReady) {
      toast('Pronto para usar sem internet')
      setOfflineReady(false)
    }
  }, [offlineReady, setOfflineReady, toast])

  const box =
    'pointer-events-auto flex w-full max-w-[420px] items-center justify-between gap-3 rounded-2xl bg-[#2C2C2E]/95 px-4 py-3 text-label shadow-[0_16px_40px_-12px_rgb(0_0_0/0.7)] backdrop-blur'
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(96px+env(safe-area-inset-bottom))] z-50 lg:bottom-6 lg:pl-[260px] flex flex-col items-center gap-2 px-4"
    >
      {needRefresh && (
        <div className={box} style={{ animation: 'toast-in .2s ease-out' }}>
          <span className="text-[15px]">Tem uma versão nova do Contador.</span>
          <button
            type="button"
            className="text-lime shrink-0 text-[15px] font-semibold"
            onClick={() => void updateServiceWorker(true)}
          >
            Atualizar
          </button>
        </div>
      )}
      {toasts.map((t) => (
        <div key={t.id} className={box} style={{ animation: 'toast-in .2s ease-out' }}>
          <span className="text-[15px]">{t.text}</span>
          {t.action && (
            <button
              type="button"
              className="text-lime shrink-0 text-[15px] font-semibold"
              onClick={() => {
                t.action!.run()
                dismissToast(t.id)
              }}
            >
              {t.action.label}
            </button>
          )}
        </div>
      ))}
    </div>
  )
}

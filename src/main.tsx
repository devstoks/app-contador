import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import '@/app/install'
import App from './App'
import { applyTheme, savedTheme } from '@/app/theme'

// abre já no tema certo (antes de carregar a conta)
applyTheme(savedTheme())

// Pede ao navegador para não apagar os dados quando faltar espaço.
void navigator.storage?.persist?.()

// Só no desenvolvimento: abrir com ?demo carrega dados de exemplo (para testar telas).
if (import.meta.env.DEV && new URLSearchParams(location.search).has('demo')) {
  void import('@/db/seed').then(async ({ loadDemoData }) => {
    const { readAll } = await import('@/db/repo')
    if (!(await readAll()).people.length) await loadDemoData()
    history.replaceState(null, '', location.pathname + location.hash)
  })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

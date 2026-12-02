import type { Theme } from '@/domain/types'

const KEY = 'contador.theme'
let current: Theme = 'dark'
let media: MediaQueryList | null = null

function resolve(t: Theme): 'dark' | 'light' {
  if (t !== 'auto') return t
  return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
}

function paint() {
  const r = resolve(current)
  const root = document.documentElement
  if (r === 'light') root.dataset.theme = 'light'
  else delete root.dataset.theme
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', r === 'light' ? '#f2f2f7' : '#0a0a0a')
}

/** Aplica o tema (escuro, claro ou igual ao aparelho) e lembra neste aparelho para abrir já certo. */
export function applyTheme(t: Theme) {
  current = t
  try {
    localStorage.setItem(KEY, t)
  } catch {
    /* modo privado */
  }
  if (!media && window.matchMedia) {
    media = window.matchMedia('(prefers-color-scheme: light)')
    media.addEventListener?.('change', () => current === 'auto' && paint())
  }
  paint()
}

/** Tema guardado neste aparelho (antes de entrar na conta). */
export function savedTheme(): Theme {
  try {
    const t = localStorage.getItem(KEY)
    if (t === 'light' || t === 'auto' || t === 'dark') return t
  } catch {
    /* modo privado */
  }
  return 'dark'
}

import { useSyncExternalStore } from 'react'

/** Verdadeiro quando a tela é de computador (mesma largura do `lg:` do Tailwind). */
const QUERY = '(min-width: 1024px)'

export function useIsDesktop(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(QUERY)
      m.addEventListener('change', cb)
      return () => m.removeEventListener('change', cb)
    },
    () => window.matchMedia(QUERY).matches,
    () => false,
  )
}

/** Quem pediu ao sistema para reduzir animações. */
export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

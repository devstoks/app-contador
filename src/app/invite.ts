/** Convite: manda o link do app para alguém instalar e criar a própria conta. */

/** Endereço público do app (na Vercel). No localhost cai no endereço atual. */
export function appUrl(): string {
  const fixed = (import.meta.env.VITE_APP_URL as string | undefined)?.trim()
  return fixed || `${location.origin}${location.pathname}`
}

/** O link só funciona no seu computador (localhost ou rede de casa). */
export function isLocalAddress(url = appUrl()): boolean {
  try {
    const h = new URL(url).hostname
    return (
      h === 'localhost' ||
      h === '127.0.0.1' ||
      /^192\.168\.|^10\.|^172\.(1[6-9]|2\d|3[01])\./.test(h)
    )
  } catch {
    return false
  }
}

export function inviteLink(fromName: string): string {
  const u = new URL(appUrl())
  if (fromName.trim()) u.searchParams.set('de', fromName.trim().split(' ')[0]!)
  return u.toString()
}

export const INVITE_TEXT =
  'Oi! Estou usando o Contador para controlar as faturas do cartão e quem deve o quê. ' +
  'Abre o link no Chrome, toca em "Instalar app" e cria a sua conta (cada um vê só os próprios dados):'

/**
 * Abre o compartilhar do celular (WhatsApp, Telegram…). Sem ele, abre o WhatsApp;
 * no computador sem WhatsApp, copia o convite.
 */
export async function shareInvite(
  fromName: string,
): Promise<'shared' | 'whatsapp' | 'copied' | 'cancelled'> {
  const url = inviteLink(fromName)
  const text = INVITE_TEXT
  if (navigator.share) {
    try {
      await navigator.share({ title: 'Contador', text, url })
      return 'shared'
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled'
    }
  }
  if (/Android|iPhone|iPad/i.test(navigator.userAgent)) {
    window.open(`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`, '_blank', 'noopener')
    return 'whatsapp'
  }
  try {
    await navigator.clipboard.writeText(`${text} ${url}`)
  } catch {
    /* sem permissão de copiar */
  }
  return 'copied'
}

/** Quem convidou (vem no link: ?de=Chefe). Lido uma vez, antes do app limpar o endereço. */
const KEY = 'contador.invitedBy'
export const invitedBy: string | null = (() => {
  try {
    const fromUrl = new URLSearchParams(location.search).get('de')
    if (fromUrl) sessionStorage.setItem(KEY, fromUrl.slice(0, 40))
    return sessionStorage.getItem(KEY)
  } catch {
    return null
  }
})()

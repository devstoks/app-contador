/**
 * Conta do desenvolvedor: só ela vê o ícone do painel de Admin.
 * (A proteção de verdade está no servidor: a função admin_stats só responde para esta conta.)
 */
export const ADMIN_EMAIL = 'mattcb.rj@gmail.com'

export function isAdmin(email: string | null | undefined): boolean {
  return !!email && email.trim().toLowerCase() === ADMIN_EMAIL
}

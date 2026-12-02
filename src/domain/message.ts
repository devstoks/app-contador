import { brl } from '@/lib/money'
import { monthLong, monthShort, type MonthKey } from '@/lib/dates'
import { installmentLabel } from './schedule'
import type { PersonSummary } from './ledger'
import type { Settings } from './types'
import { mainPix } from '@/db/settings'

/** Mensagem de cobrança pronta para mandar no WhatsApp. */
export function chargeMessage(
  s: PersonSummary,
  month: MonthKey,
  settings: Pick<Settings, 'pixKey' | 'myName'> & Partial<Pick<Settings, 'pixKeys'>>,
): string {
  const first = s.person.name.split(' ')[0]
  const lines: string[] = [`Oi, ${first}! Segue o resumo de ${monthLong(month)}:`, '']

  const owes = s.monthLines.filter((l) => l.value > 0)
  const mine = s.monthLines.filter((l) => l.value < 0)

  for (const l of owes) {
    const inst = installmentLabel(l.occurrence)
    lines.push(`• ${l.occurrence.expense.description}${inst ? ` (${inst})` : ''}: ${brl(l.value)}`)
  }
  if (mine.length) {
    if (owes.length) lines.push('')
    lines.push('Descontando o que eu usei no seu cartão:')
    for (const l of mine) {
      const inst = installmentLabel(l.occurrence)
      lines.push(
        `• ${l.occurrence.expense.description}${inst ? ` (${inst})` : ''}: −${brl(-l.value)}`,
      )
    }
  }

  lines.push('')
  if (s.monthLines.length) lines.push(`Total de ${monthShort(month)}: ${brl(s.monthNet)}`)
  if (s.carry > 0) lines.push(`Em aberto de meses anteriores: ${brl(s.carry)}`)
  else if (s.carry < 0 && s.monthLines.length) lines.push(`Já pago / crédito: −${brl(-s.carry)}`)
  if (s.balance > 0) {
    lines.push(`*Total para acertar: ${brl(s.balance)}*`)
    const pix = mainPix({ pixKeys: settings.pixKeys ?? [], pixKey: settings.pixKey })
    if (pix) lines.push('', `Pix${pix.bank ? ` (${pix.bank})` : ''}: ${pix.value}`)
  } else if (s.balance < 0) {
    lines.push(`Pelas minhas contas eu te devo ${brl(-s.balance)}.`)
  } else {
    lines.push('Está tudo acertado. Obrigado!')
  }
  if (settings.myName) lines.push('', settings.myName)
  return lines.join('\n')
}

/** Normaliza um telefone brasileiro para o link do WhatsApp (55 + DDD + número). */
export function whatsappNumber(phone: string): string | null {
  const d = (phone || '').replace(/\D/g, '')
  if (d.length === 10 || d.length === 11) return `55${d}`
  if ((d.length === 12 || d.length === 13) && d.startsWith('55')) return d
  return null
}

export function whatsappLink(phone: string, text: string): string {
  const n = whatsappNumber(phone)
  const q = `text=${encodeURIComponent(text)}`
  return n ? `https://wa.me/${n}?${q}` : `https://wa.me/?${q}`
}

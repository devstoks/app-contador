/**
 * Dinheiro é sempre guardado em CENTAVOS (inteiros).
 * Isso evita erros de ponto flutuante (ex.: 0.1 + 0.2 = 0.30000000000000004)
 * que existiam na versão antiga em HTML.
 */
export type Cents = number

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const plain = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** R$ 1.234,56 */
export const brl = (cents: Cents): string =>
  currency.format((cents || 0) / 100).replace(/[\u00a0\u202f]/g, ' ')

/** 1.234,56 (sem o R$) */
export const brlPlain = (cents: Cents): string => plain.format((cents || 0) / 100)

/** Valor com sinal explícito: + R$ 10,00 / − R$ 10,00 */
export const brlSigned = (cents: Cents): string =>
  cents > 0 ? `+ ${brl(cents)}` : cents < 0 ? `− ${brl(-cents)}` : brl(0)

/** Converte reais (number) para centavos. */
export const toCents = (reais: number): Cents => Math.round(reais * 100)

/**
 * Lê um valor digitado no formato brasileiro ou internacional.
 * "1.234,56" → 123456 | "1234,5" → 123450 | "1234.56" → 123456 | "12" → 1200
 */
export function parseBRL(input: string): Cents | null {
  let s = String(input ?? '')
    .replace(/[R$\s ]/g, '')
    .trim()
  if (!s) return null
  const negative = s.startsWith('-')
  s = s.replace(/^-/, '')
  const lastComma = s.lastIndexOf(',')
  const lastDot = s.lastIndexOf('.')
  if (lastComma > -1 && lastComma > lastDot) {
    // vírgula é o separador decimal
    s = s.replace(/\./g, '').replace(',', '.')
  } else if (lastDot > -1 && lastComma > -1) {
    // ponto é o decimal, vírgula é milhar
    s = s.replace(/,/g, '')
  } else if (lastDot > -1) {
    // só pontos: "1.234" (milhar) ou "12.5" (decimal)
    const decimals = s.length - lastDot - 1
    const dots = (s.match(/\./g) || []).length
    if (dots > 1 || decimals === 3) s = s.replace(/\./g, '')
  }
  if (!/^\d+(\.\d+)?$/.test(s)) return null
  const value = Math.round(parseFloat(s) * 100)
  return negative ? -value : value
}

/**
 * Divide um total em N partes inteiras que somam exatamente o total.
 * Os centavos que sobram vão para as primeiras partes (como os bancos fazem).
 * splitCents(10000, 3) → [3334, 3333, 3333]
 */
export function splitCents(total: Cents, parts: number): Cents[] {
  const n = Math.max(1, Math.floor(parts))
  const sign = total < 0 ? -1 : 1
  const abs = Math.abs(total)
  const base = Math.floor(abs / n)
  const rest = abs - base * n
  return Array.from({ length: n }, (_, i) => sign * (base + (i < rest ? 1 : 0)))
}

export const sumCents = (values: Cents[]): Cents => values.reduce((s, v) => s + v, 0)

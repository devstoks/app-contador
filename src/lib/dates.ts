/**
 * Datas trabalham em horário LOCAL (a versão antiga usava toISOString(),
 * que é UTC — depois das 21h no Brasil a data "pulava" para o dia seguinte).
 */
export type MonthKey = string // 'YYYY-MM'
export type DateKey = string // 'YYYY-MM-DD'

const pad = (n: number) => String(n).padStart(2, '0')

export const toDateKey = (d: Date): DateKey =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

export const todayKey = (): DateKey => toDateKey(new Date())
export const monthOf = (d: DateKey): MonthKey => d.slice(0, 7)
export const currentMonth = (): MonthKey => monthOf(todayKey())
export const dayOf = (d: DateKey): number => Number(d.slice(8, 10))

export function parseMonth(m: MonthKey): { y: number; m: number } {
  const [y, mm] = m.split('-').map(Number)
  return { y: y ?? 1970, m: mm ?? 1 }
}

export function addMonths(m: MonthKey, n: number): MonthKey {
  const { y, m: mm } = parseMonth(m)
  const total = y * 12 + (mm - 1) + n
  return `${Math.floor(total / 12)}-${pad((total % 12) + 1)}`
}

/** Quantos meses de `a` até `b` (b - a). */
export function monthDiff(a: MonthKey, b: MonthKey): number {
  const A = parseMonth(a)
  const B = parseMonth(b)
  return (B.y - A.y) * 12 + (B.m - A.m)
}

export const daysInMonth = (m: MonthKey): number => {
  const { y, m: mm } = parseMonth(m)
  return new Date(y, mm, 0).getDate()
}

/** Data do dia `day` no mês (ajustando para meses curtos: dia 31 em fevereiro → 28/29). */
export const dateInMonth = (m: MonthKey, day: number): DateKey =>
  `${m}-${pad(Math.min(Math.max(1, day), daysInMonth(m)))}`

const MONTHS_SHORT = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
]
const MONTHS_LONG = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
]

/** 'nov/26' */
export function monthShort(m: MonthKey): string {
  const { y, m: mm } = parseMonth(m)
  return `${MONTHS_SHORT[mm - 1]}/${String(y).slice(2)}`
}

/** 'novembro' (ou 'novembro de 2027' quando não é o ano atual) */
export function monthLong(m: MonthKey, forceYear = false): string {
  const { y, m: mm } = parseMonth(m)
  const name = MONTHS_LONG[mm - 1] ?? ''
  const thisYear = new Date().getFullYear()
  return forceYear || y !== thisYear ? `${name} de ${y}` : name
}

export const monthName = (m: MonthKey): string => MONTHS_LONG[parseMonth(m).m - 1] ?? ''

/** '16 nov' ou '16 nov 2025' quando é de outro ano */
export function dateShort(d: DateKey): string {
  const [y, m, day] = d.split('-').map(Number)
  const thisYear = new Date().getFullYear()
  const base = `${day} ${MONTHS_SHORT[(m ?? 1) - 1]}`
  return y !== thisYear ? `${base} ${y}` : base
}

/** 'hoje', 'ontem', 'seg, 16 nov' */
export function dateRelative(d: DateKey): string {
  const today = todayKey()
  if (d === today) return 'hoje'
  const y = new Date()
  y.setDate(y.getDate() - 1)
  if (d === toDateKey(y)) return 'ontem'
  const [yy, mm, dd] = d.split('-').map(Number)
  const weekday = new Date(yy ?? 1970, (mm ?? 1) - 1, dd ?? 1).toLocaleDateString('pt-BR', {
    weekday: 'short',
  })
  return `${weekday.replace('.', '')}, ${dateShort(d)}`
}

export function isValidMonth(m: unknown): m is MonthKey {
  return typeof m === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(m)
}
export function isValidDate(d: unknown): d is DateKey {
  return typeof d === 'string' && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(d)
}

const WEEKDAYS_LONG = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']
const WEEKDAYS_SHORT = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']

const toDate = (d: DateKey) => {
  const [y, m, day] = d.split('-').map(Number)
  return new Date(y ?? 1970, (m ?? 1) - 1, day ?? 1)
}

/** Dias de `from` até `to` (positivo = no futuro). */
export function daysBetween(from: DateKey, to: DateKey): number {
  return Math.round((toDate(to).getTime() - toDate(from).getTime()) / 86_400_000)
}

/** 'qui' */
export const weekdayShort = (d: DateKey) => WEEKDAYS_SHORT[toDate(d).getDay()] ?? ''

/** 'quinta, 10 de dezembro' */
export function dateLong(d: DateKey, withWeekday = true): string {
  const date = toDate(d)
  const base = `${date.getDate()} de ${MONTHS_LONG[date.getMonth()]}`
  const year = date.getFullYear() !== new Date().getFullYear() ? ` de ${date.getFullYear()}` : ''
  return withWeekday ? `${WEEKDAYS_LONG[date.getDay()]}, ${base}${year}` : `${base}${year}`
}

/** 'hoje', 'amanhã', 'em 4 dias', 'há 2 dias' */
export function relativeDays(d: DateKey, today = todayKey()): string {
  const n = daysBetween(today, d)
  if (n === 0) return 'hoje'
  if (n === 1) return 'amanhã'
  if (n === -1) return 'ontem'
  return n > 0 ? `em ${n} dias` : `há ${-n} dias`
}

/** 'Dezembro' */
export const monthTitle = (m: MonthKey) => {
  const n = monthName(m)
  return n.charAt(0).toUpperCase() + n.slice(1)
}

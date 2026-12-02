import type { Cents } from '@/lib/money'
import type { DateKey, MonthKey } from '@/lib/dates'

export type ID = string

/** Campos comuns a todo registro. `updatedAt` e `deletedAt` permitem mesclar backups e sincronizar aparelhos. */
export interface BaseRecord {
  id: ID
  createdAt: number
  updatedAt: number
  deletedAt: number | null
}

export interface Person extends BaseRecord {
  name: string
  /** Telefone com DDD, só números — usado para cobrar no WhatsApp. */
  phone: string
  color: string
  note: string
}

export interface Card extends BaseRecord {
  name: string
  /** null = cartão meu. Senão, o id da pessoa dona do cartão. */
  ownerId: ID | null
  color: string
  /** Dia em que a fatura fecha (1–31). null quando não sei. */
  closingDay: number | null
  /** Dia de vencimento (1–31). */
  dueDay: number | null
  /** Limite em centavos (opcional). */
  limit: Cents | null
  archived: boolean
}

export type PaymentMethod = 'credit' | 'pix' | 'debit' | 'cash'

/** Parte de um gasto que pertence a outra pessoa. A minha parte é o que sobra. */
export interface Split {
  personId: ID
  /** Valor total da parte da pessoa (para recorrentes: valor por mês). */
  amount: Cents
}

export interface Expense extends BaseRecord {
  description: string
  category: string
  /** Valor total da compra. Para recorrentes, é o valor de cada mês. */
  amount: Cents
  /** Data da compra. */
  date: DateKey
  method: PaymentMethod
  cardId: ID | null
  /** Número de parcelas (1 = à vista). */
  installments: number
  /** Mês da fatura em que cai a 1ª parcela (ou mês do gasto, quando não é crédito). */
  firstMonth: MonthKey
  /** Assinatura / conta que se repete todo mês. */
  recurring: boolean
  /** Último mês de um recorrente (null = sem fim). */
  endMonth: MonthKey | null
  splits: Split[]
  /** Parcelas que já estavam acertadas antes de eu cadastrar (não entram nas cobranças). */
  paidInstallments: number
  /**
   * Só vale para compra no cartão de outra pessoa: as outras pessoas da compra acertam
   * direto com o dono do cartão (eu só devo a minha parte e não cobro ninguém).
   */
  othersPayOwner?: boolean
  note: string
}

export type IncomeType = 'fixo' | 'variavel'

export interface Income extends BaseRecord {
  description: string
  category: string
  amount: Cents
  date: DateKey
  type: IncomeType
  recurring: boolean
  endMonth: MonthKey | null
  note: string
  /** Quando o ganho veio de um excedente de pagamento de alguém. */
  transferId: ID | null
  /** Salário: valor bruto (o `amount` é o líquido que cai na conta). */
  gross?: Cents | null
  /** Salário: descontos que já vêm no contracheque (INSS, IR, VT, plano…). */
  deductions?: Deduction[]
}

export interface Deduction {
  label: string
  amount: Cents
}

/** Cofrinho: dinheiro guardado (caixa, reserva, viagem…). */
export interface SavingsBox extends BaseRecord {
  name: string
  color: string
  /** Meta (opcional). */
  goal: Cents | null
  note: string
  archived: boolean
}

/** Dinheiro que entrou (+) ou saiu (−) de um cofrinho. */
export interface SavingsMove extends BaseRecord {
  boxId: ID
  amount: Cents
  date: DateKey
  note: string
}

/** Dinheiro que passou entre mim e uma pessoa (Pix, dinheiro…). */
export interface Transfer extends BaseRecord {
  personId: ID
  /** in = recebi da pessoa | out = paguei / emprestei para a pessoa */
  direction: 'in' | 'out'
  amount: Cents
  date: DateKey
  note: string
}

/** Pagamento da fatura de um cartão MEU. */
export interface InvoicePayment extends BaseRecord {
  cardId: ID
  month: MonthKey
  amount: Cents
  date: DateKey
}

export type PixKind = 'celular' | 'email' | 'cpf' | 'cnpj' | 'aleatoria'

/** Uma chave Pix: dá para ter várias, em bancos diferentes. */
export interface PixKey {
  id: string
  bank: string
  kind: PixKind
  value: string
  /** A que vai junto na cobrança. */
  main: boolean
}

export type WorkKind = 'clt' | 'self' | 'none' | ''
export type CardsMode = 'lend' | 'borrow' | 'both' | 'none' | ''
export type Theme = 'dark' | 'light' | 'auto'

export interface Settings {
  myName: string
  /** Chave Pix antiga (uma só). Hoje a cobrança usa a principal de `pixKeys`. */
  pixKey: string
  lastBackupAt: number | null
  /** Foto de perfil (pequena, em data URL) ou vazio. */
  photo: string
  /** Cargo / o que faz. */
  role: string
  work: WorkKind
  cardsMode: CardsMode
  theme: Theme
  pixKeys: PixKey[]
  /** Já respondeu as perguntas da primeira vez. */
  onboarded: boolean
  /** Versão do tutorial que a pessoa já viu (0 = nunca). */
  tourSeen: number
  /** Para a sincronização saber qual versão é a mais nova. */
  updatedAt: number
}

export const DEFAULT_SETTINGS: Settings = {
  myName: '',
  pixKey: '',
  lastBackupAt: null,
  photo: '',
  role: '',
  work: '',
  cardsMode: '',
  theme: 'dark',
  pixKeys: [],
  onboarded: false,
  tourSeen: 0,
  updatedAt: 0,
}

export interface AppData {
  people: Person[]
  cards: Card[]
  expenses: Expense[]
  incomes: Income[]
  transfers: Transfer[]
  invoicePayments: InvoicePayment[]
  savings: SavingsBox[]
  savingsMoves: SavingsMove[]
}

export const METHOD_LABEL: Record<PaymentMethod, string> = {
  credit: 'Crédito',
  pix: 'Pix',
  debit: 'Débito',
  cash: 'Dinheiro',
}

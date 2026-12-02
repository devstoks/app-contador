import {
  useEffect,
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { getSettings, readAll } from '@/db/repo'
import { applyTheme } from './theme'
import type { Cents } from '@/lib/money'
import { todayKey, type DateKey } from '@/lib/dates'
import { buildIndex, type Index } from '@/domain/ledger'
import { agenda, type Agenda } from '@/domain/agenda'
import { DEFAULT_SETTINGS, type AppData, type ID, type Settings } from '@/domain/types'

export type EntryRequest =
  | { kind: 'expense'; id?: ID; personId?: ID; cardId?: ID }
  | { kind: 'income'; id?: ID }
  | { kind: 'transfer'; id?: ID; personId?: ID; direction?: 'in' | 'out'; amount?: Cents }

export interface ToastMsg {
  id: number
  text: string
  action?: { label: string; run: () => void }
}

interface Store {
  data: AppData
  index: Index
  ready: boolean
  settings: Settings
  today: DateKey
  /** O que pagar e receber no ciclo atual (usado em várias telas). */
  agenda: Agenda
  entry: EntryRequest | null
  openEntry: (r: EntryRequest) => void
  closeEntry: () => void
  toasts: ToastMsg[]
  toast: (text: string, action?: ToastMsg['action']) => void
  dismissToast: (id: number) => void
}

const EMPTY: AppData = {
  people: [],
  cards: [],
  expenses: [],
  incomes: [],
  transfers: [],
  invoicePayments: [],
  savings: [],
  savingsMoves: [],
}
const Ctx = createContext<Store | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const live = useLiveQuery(readAll, [])
  const settingsLive = useLiveQuery(getSettings, [])
  const settings = settingsLive ?? DEFAULT_SETTINGS
  // tema escolhido em Perfil (vale para todos os aparelhos da conta)
  useEffect(() => {
    if (settingsLive) applyTheme(settingsLive.theme)
  }, [settingsLive])
  const data = live ?? EMPTY
  const index = useMemo(() => buildIndex(data), [data])
  // a data muda quando o app fica aberto de um dia para o outro
  const today = todayKey()
  const ag = useMemo(() => agenda(data, today, index), [data, today, index])

  const [entry, setEntry] = useState<EntryRequest | null>(null)
  const openEntry = useCallback((r: EntryRequest) => setEntry(r), [])
  const closeEntry = useCallback(() => setEntry(null), [])

  const [toasts, setToasts] = useState<ToastMsg[]>([])
  const seq = useRef(0)
  const dismissToast = useCallback(
    (id: number) => setToasts((t) => t.filter((x) => x.id !== id)),
    [],
  )
  const toast = useCallback(
    (text: string, action?: ToastMsg['action']) => {
      const id = ++seq.current
      setToasts((t) => [...t.slice(-2), { id, text, action }])
      setTimeout(() => dismissToast(id), action ? 6000 : 2800)
    },
    [dismissToast],
  )

  const value: Store = {
    data,
    index,
    ready: live !== undefined && settingsLive !== undefined,
    settings,
    today,
    agenda: ag,
    entry,
    openEntry,
    closeEntry,
    toasts,
    toast,
    dismissToast,
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useStore(): Store {
  const s = useContext(Ctx)
  if (!s) throw new Error('useStore fora do StoreProvider')
  return s
}

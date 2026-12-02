import { z } from 'zod'
import { isPhoto } from '@/lib/photo'
import { DEFAULT_SETTINGS, type PixKey, type Settings } from '@/domain/types'

const text = (max: number) => z.string().max(max)

const pixKeySchema = z.object({
  id: text(64).min(1),
  bank: text(60),
  kind: z.enum(['celular', 'email', 'cpf', 'cnpj', 'aleatoria']),
  value: text(140).min(1),
  main: z.boolean(),
})

/**
 * Lê ajustes que vieram de fora (nuvem ou backup) campo a campo: o que não passa na checagem
 * fica com o valor que já existe neste aparelho.
 */
export function sanitizeSettings(raw: unknown, current: Settings): Settings {
  const d = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const pick = <T>(schema: z.ZodType<T>, v: unknown, fallback: T): T => {
    const r = schema.safeParse(v)
    return r.success ? r.data : fallback
  }
  const keys = pick(z.array(pixKeySchema).max(20), d.pixKeys, current.pixKeys)
  return {
    ...DEFAULT_SETTINGS,
    ...current,
    myName: pick(text(80), d.myName, current.myName),
    pixKey: pick(text(140), d.pixKey, current.pixKey),
    photo: d.photo === '' || isPhoto(d.photo) ? (d.photo as string) : current.photo,
    role: pick(text(80), d.role, current.role),
    work: pick(z.enum(['clt', 'self', 'none', '']), d.work, current.work),
    cardsMode: pick(z.enum(['lend', 'borrow', 'both', 'none', '']), d.cardsMode, current.cardsMode),
    theme: pick(z.enum(['dark', 'light', 'auto']), d.theme, current.theme),
    pixKeys: keys,
    onboarded: pick(z.boolean(), d.onboarded, current.onboarded),
    tourSeen: pick(z.number().int().min(0).max(100), d.tourSeen, current.tourSeen),
  }
}

/** A chave que vai na cobrança: a principal, senão a primeira, senão a antiga. */
export function mainPix(s: Pick<Settings, 'pixKeys' | 'pixKey'>): PixKey | null {
  const list = s.pixKeys ?? []
  const k = list.find((x) => x.main) ?? list[0]
  if (k) return k
  return s.pixKey
    ? { id: 'legacy', bank: '', kind: 'aleatoria', value: s.pixKey, main: true }
    : null
}

export const PIX_KIND_LABEL: Record<PixKey['kind'], string> = {
  celular: 'Celular',
  email: 'E-mail',
  cpf: 'CPF',
  cnpj: 'CNPJ',
  aleatoria: 'Chave aleatória',
}

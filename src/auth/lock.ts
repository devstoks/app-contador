/**
 * Trava do app neste aparelho: PIN de 6 números e digital (WebAuthn).
 * O e-mail e a senha ficam com o Supabase; o PIN só abre o app que já está logado aqui,
 * como nos apps de banco. Nada disso sai do aparelho.
 */

export const PIN_LENGTH = 6
export const MAX_ATTEMPTS = 5
/** Quanto tempo o app pode ficar em segundo plano antes de pedir o PIN de novo. */
export const LOCK_AFTER_MS = 60_000

const pinKey = (uid: string) => `contador.pin.${uid}`
const failKey = (uid: string) => `contador.pinFails.${uid}`
const bioKey = (uid: string) => `contador.bio.${uid}`

const store = {
  get(k: string): string | null {
    try {
      return localStorage.getItem(k)
    } catch {
      return null
    }
  },
  set(k: string, v: string) {
    try {
      localStorage.setItem(k, v)
    } catch {
      /* sem armazenamento */
    }
  },
  del(k: string) {
    try {
      localStorage.removeItem(k)
    } catch {
      /* sem armazenamento */
    }
  },
}

/* ---------------- bytes ---------------- */

const enc = (s: string) => new TextEncoder().encode(s)
const toB64 = (buf: ArrayBuffer | Uint8Array) =>
  btoa(
    String.fromCharCode(...new Uint8Array(buf instanceof Uint8Array ? buf : new Uint8Array(buf))),
  )
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n))
const concat = (a: Uint8Array, b: Uint8Array) => {
  const out = new Uint8Array(a.length + b.length)
  out.set(a)
  out.set(b, a.length)
  return out
}

/** SHA-256 em JavaScript, só para quando o navegador não libera crypto.subtle (app aberto por http na rede de casa). */
function sha256(data: Uint8Array): Uint8Array {
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ])
  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ])
  const len = data.length
  const padded = new Uint8Array(((len + 9 + 63) >> 6) << 6)
  padded.set(data)
  padded[len] = 0x80
  const view = new DataView(padded.buffer)
  view.setUint32(padded.length - 4, len * 8)
  view.setUint32(padded.length - 8, Math.floor(len / 0x20000000))
  const W = new Uint32Array(64)
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n))
  for (let off = 0; off < padded.length; off += 64) {
    for (let i = 0; i < 16; i++) W[i] = view.getUint32(off + i * 4)
    for (let i = 16; i < 64; i++) {
      const w15 = W[i - 15]!
      const w2 = W[i - 2]!
      const s0 = rotr(w15, 7) ^ rotr(w15, 18) ^ (w15 >>> 3)
      const s1 = rotr(w2, 17) ^ rotr(w2, 19) ^ (w2 >>> 10)
      W[i] = (W[i - 16]! + s0 + W[i - 7]! + s1) >>> 0
    }
    let [a, b, c, d, e, f, g, h] = H as unknown as number[]
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e!, 6) ^ rotr(e!, 11) ^ rotr(e!, 25)
      const ch = (e! & f!) ^ (~e! & g!)
      const t1 = (h! + S1 + ch + K[i]! + W[i]!) >>> 0
      const S0 = rotr(a!, 2) ^ rotr(a!, 13) ^ rotr(a!, 22)
      const maj = (a! & b!) ^ (a! & c!) ^ (b! & c!)
      const t2 = (S0 + maj) >>> 0
      h = g
      g = f
      f = e
      e = (d! + t1) >>> 0
      d = c
      c = b
      b = a
      a = (t1 + t2) >>> 0
    }
    H[0] = (H[0]! + a!) >>> 0
    H[1] = (H[1]! + b!) >>> 0
    H[2] = (H[2]! + c!) >>> 0
    H[3] = (H[3]! + d!) >>> 0
    H[4] = (H[4]! + e!) >>> 0
    H[5] = (H[5]! + f!) >>> 0
    H[6] = (H[6]! + g!) >>> 0
    H[7] = (H[7]! + h!) >>> 0
  }
  const out = new Uint8Array(32)
  const ov = new DataView(out.buffer)
  H.forEach((x, i) => ov.setUint32(i * 4, x))
  return out
}

/* ---------------- PIN ---------------- */

interface PinRecord {
  v: 1
  alg: 'pbkdf2' | 'sha256x'
  salt: string
  hash: string
  iter: number
}

const hasSubtle = () => typeof crypto !== 'undefined' && !!crypto.subtle

async function derive(pin: string, salt: Uint8Array, alg: PinRecord['alg'], iter: number) {
  if (alg === 'pbkdf2') {
    const key = await crypto.subtle.importKey('raw', enc(pin), 'PBKDF2', false, ['deriveBits'])
    const bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: iter },
      key,
      256,
    )
    return toB64(bits)
  }
  let h = sha256(concat(salt, enc(pin)))
  for (let i = 0; i < iter; i++) h = sha256(concat(h, salt))
  return toB64(h)
}

function readPin(uid: string): PinRecord | null {
  const raw = store.get(pinKey(uid))
  if (!raw) return null
  try {
    const r = JSON.parse(raw) as PinRecord
    return r && r.v === 1 && r.hash && r.salt ? r : null
  } catch {
    return null
  }
}

export const hasPin = (uid: string) => readPin(uid) !== null

export const isValidPin = (pin: string) => new RegExp(`^\\d{${PIN_LENGTH}}$`).test(pin)

export async function setPin(uid: string, pin: string): Promise<void> {
  if (!isValidPin(pin)) throw new Error(`O PIN precisa ter ${PIN_LENGTH} números.`)
  const salt = random(16)
  const alg: PinRecord['alg'] = hasSubtle() ? 'pbkdf2' : 'sha256x'
  const iter = alg === 'pbkdf2' ? 150_000 : 4_000
  const rec: PinRecord = {
    v: 1,
    alg,
    salt: toB64(salt),
    hash: await derive(pin, salt, alg, iter),
    iter,
  }
  store.set(pinKey(uid), JSON.stringify(rec))
  resetFails(uid)
}

export async function checkPin(uid: string, pin: string): Promise<boolean> {
  const rec = readPin(uid)
  if (!rec || !isValidPin(pin)) return false
  if (rec.alg === 'pbkdf2' && !hasSubtle()) return false
  const got = await derive(pin, fromB64(rec.salt), rec.alg, rec.iter)
  // comparação em tempo constante
  let diff = got.length ^ rec.hash.length
  for (let i = 0; i < Math.max(got.length, rec.hash.length); i++)
    diff |= (got.charCodeAt(i) || 0) ^ (rec.hash.charCodeAt(i) || 0)
  return diff === 0
}

/** O PIN não pode ser óbvio (111111, 123456…). */
export function weakPin(pin: string): boolean {
  if (/^(\d)\1+$/.test(pin)) return true
  const digits = [...pin].map(Number)
  const up = digits.every((d, i) => i === 0 || d === (digits[i - 1]! + 1) % 10)
  const down = digits.every((d, i) => i === 0 || d === (digits[i - 1]! + 9) % 10)
  return up || down
}

export const failCount = (uid: string) => Number(store.get(failKey(uid)) || 0)
export function registerFail(uid: string): number {
  const n = failCount(uid) + 1
  store.set(failKey(uid), String(n))
  return n
}
export const resetFails = (uid: string) => store.del(failKey(uid))

/* ---------------- digital (WebAuthn) ---------------- */

export async function biometricAvailable(): Promise<boolean> {
  try {
    return (
      window.isSecureContext &&
      typeof PublicKeyCredential !== 'undefined' &&
      (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())
    )
  } catch {
    return false
  }
}

export const hasBiometric = (uid: string) => !!store.get(bioKey(uid))

/** Cadastra a digital/Face ID/Touch ID deste aparelho para abrir o app. */
export async function enrollBiometric(uid: string, email: string, name: string): Promise<boolean> {
  try {
    const cred = (await navigator.credentials.create({
      publicKey: {
        challenge: random(32),
        rp: { name: 'Contador' },
        user: { id: enc(uid).slice(0, 64), name: email, displayName: name || email },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'discouraged',
        },
        attestation: 'none',
        timeout: 60_000,
      },
    })) as PublicKeyCredential | null
    if (!cred) return false
    store.set(bioKey(uid), toB64(cred.rawId))
    return true
  } catch {
    return false
  }
}

/** Pede a digital. Só abre se o aparelho confirmou que era você (verificação do usuário). */
export async function unlockWithBiometric(uid: string): Promise<boolean> {
  const id = store.get(bioKey(uid))
  if (!id) return false
  try {
    const a = (await navigator.credentials.get({
      publicKey: {
        challenge: random(32),
        allowCredentials: [{ type: 'public-key', id: fromB64(id), transports: ['internal'] }],
        userVerification: 'required',
        timeout: 60_000,
      },
    })) as PublicKeyCredential | null
    if (!a) return false
    const data = new Uint8Array((a.response as AuthenticatorAssertionResponse).authenticatorData)
    const userVerified = ((data[32] ?? 0) & 0x04) !== 0
    return userVerified
  } catch {
    return false
  }
}

export const removeBiometric = (uid: string) => store.del(bioKey(uid))

/** Esquece a trava deste aparelho (ao sair da conta ou depois de errar o PIN demais). */
export function clearLock(uid: string) {
  store.del(pinKey(uid))
  store.del(failKey(uid))
  store.del(bioKey(uid))
}

/* ---------------- conta lembrada neste aparelho ---------------- */

const ACCOUNT_KEY = 'contador.account'
export interface RememberedAccount {
  email: string
  name: string
  /** Foto para mostrar na tela do PIN (antes de abrir os dados). */
  photo?: string
}
export function rememberedAccount(): RememberedAccount | null {
  try {
    const r = JSON.parse(store.get(ACCOUNT_KEY) || 'null') as RememberedAccount | null
    return r && r.email ? r : null
  } catch {
    return null
  }
}
export const rememberAccount = (a: RememberedAccount) => store.set(ACCOUNT_KEY, JSON.stringify(a))
export const forgetAccount = () => store.del(ACCOUNT_KEY)

/** ch•••@gmail.com */
export function maskEmail(email: string): string {
  const [user = '', domain = ''] = email.split('@')
  const shown = user.slice(0, Math.min(2, Math.max(1, user.length - 1)))
  return `${shown}•••@${domain}`
}

/** Exposto para testes. */
export const __test = { sha256, toB64 }

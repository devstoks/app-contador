import { describe, expect, it } from 'vitest'
import {
  __test,
  checkPin,
  failCount,
  hasPin,
  maskEmail,
  registerFail,
  setPin,
  weakPin,
  clearLock,
} from './lock'

const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('')

describe('trava do app', () => {
  it('SHA-256 de reserva confere com o padrão', () => {
    const enc = new TextEncoder()
    expect(hex(__test.sha256(enc.encode('abc')))).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    )
    expect(hex(__test.sha256(enc.encode('')))).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    )
    const long = enc.encode('a'.repeat(1000))
    expect(hex(__test.sha256(long))).toBe(
      '41edece42d63e8d9bf515a9ba6932e1c20cbc9f5a5d134645adb5db1b9737ea3',
    )
  })

  it('guarda o PIN sem guardar os números e confere', async () => {
    await setPin('u1', '482915')
    expect(hasPin('u1')).toBe(true)
    expect(localStorage.getItem('contador.pin.u1')).not.toContain('482915')
    expect(await checkPin('u1', '482915')).toBe(true)
    expect(await checkPin('u1', '482916')).toBe(false)
    expect(await checkPin('u2', '482915')).toBe(false)
  })

  it('funciona também sem crypto.subtle (app aberto por http na rede de casa)', async () => {
    const original = globalThis.crypto
    Object.defineProperty(globalThis, 'crypto', {
      value: { getRandomValues: original.getRandomValues.bind(original) },
      configurable: true,
    })
    try {
      await setPin('u3', '730264')
      expect(await checkPin('u3', '730264')).toBe(true)
      expect(await checkPin('u3', '730265')).toBe(false)
    } finally {
      Object.defineProperty(globalThis, 'crypto', { value: original, configurable: true })
    }
  })

  it('recusa PIN óbvio e conta as tentativas erradas', () => {
    expect(weakPin('111111')).toBe(true)
    expect(weakPin('123456')).toBe(true)
    expect(weakPin('654321')).toBe(true)
    expect(weakPin('890123')).toBe(true)
    expect(weakPin('482915')).toBe(false)
    registerFail('u4')
    registerFail('u4')
    expect(failCount('u4')).toBe(2)
    clearLock('u4')
    expect(failCount('u4')).toBe(0)
  })

  it('mostra o e-mail escondido', () => {
    expect(maskEmail('chefe@gmail.com')).toBe('ch•••@gmail.com')
    expect(maskEmail('a@b.com')).toBe('a•••@b.com')
  })
})

import { weakPassword } from './screens'
describe('senha da conta', () => {
  it('pede senha forte', () => {
    expect(weakPassword('abc123')).toMatch(/8 caracteres/)
    expect(weakPassword('abcdefgh')).toMatch(/letras e números/)
    expect(weakPassword('chefe2026', 'chefe@gmail.com')).toMatch(/e-mail/)
    expect(weakPassword('12345678a')).toMatch(/fácil/)
    expect(weakPassword('Cartao7Nubank')).toBeNull()
  })
})

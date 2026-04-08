import { describe, it, expect } from 'vitest'
import { encrypt, decrypt } from '@/lib/credentials'

const TEST_KEY = 'a'.repeat(64) // 32-byte hex key

describe('credentials', () => {
  it('encrypts and decrypts a roundtrip', () => {
    const plaintext = JSON.stringify({ ANGELONE_KEY: 'secret-value' })
    const ciphertext = encrypt(plaintext, TEST_KEY)
    const result = decrypt(ciphertext, TEST_KEY)
    expect(result).toBe(plaintext)
  })

  it('produces different ciphertext each time (random IV)', () => {
    const plaintext = 'same-secret'
    const c1 = encrypt(plaintext, TEST_KEY)
    const c2 = encrypt(plaintext, TEST_KEY)
    expect(c1).not.toBe(c2)
  })

  it('throws on tampered ciphertext', () => {
    const plaintext = 'secret'
    const ciphertext = encrypt(plaintext, TEST_KEY)
    const parsed = JSON.parse(ciphertext)
    parsed.data = parsed.data.slice(0, -4) + 'XXXX'
    expect(() => decrypt(JSON.stringify(parsed), TEST_KEY)).toThrow()
  })
})

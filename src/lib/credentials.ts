import { createCipheriv, createDecipheriv, randomBytes } from 'crypto'

const ALGORITHM = 'aes-256-gcm'

function keyToBuffer(hexKey: string): Buffer {
  return Buffer.from(hexKey, 'hex')
}

export function encrypt(plaintext: string, hexKey: string): string {
  const key = keyToBuffer(hexKey)
  const iv = randomBytes(12) // 96-bit IV for GCM
  const cipher = createCipheriv(ALGORITHM, key, iv)

  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()

  return JSON.stringify({
    iv: iv.toString('hex'),
    tag: tag.toString('hex'),
    data: encrypted.toString('hex'),
  })
}

export function decrypt(ciphertext: string, hexKey: string): string {
  const { iv, tag, data } = JSON.parse(ciphertext)
  const key = keyToBuffer(hexKey)
  const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(iv, 'hex'))
  decipher.setAuthTag(Buffer.from(tag, 'hex'))

  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(data, 'hex')),
    decipher.final(),
  ])
  return decrypted.toString('utf8')
}

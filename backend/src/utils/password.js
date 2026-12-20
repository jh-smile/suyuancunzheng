import crypto from 'node:crypto'

/** scrypt 哈希，返回 salt:hash（hex），不含明文 */
export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex')
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex')
  return `${salt}:${hash}`
}

export function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false
  const [salt, hash] = stored.split(':')
  const candidate = crypto.scryptSync(String(password), salt, 64)
  try {
    return crypto.timingSafeEqual(candidate, Buffer.from(hash, 'hex'))
  } catch {
    return false
  }
}

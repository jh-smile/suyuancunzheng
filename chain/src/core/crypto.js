import crypto from 'node:crypto'

/**
 * 确定性序列化：递归按 key 排序，保证同一对象在任意节点/任意插入顺序下哈希一致。
 * 用于交易哈希、区块哈希、Merkle 叶子计算的统一输入。
 */
export function stableStringify(value) {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value)
  }
  if (Array.isArray(value)) {
    return '[' + value.map((v) => stableStringify(v)).join(',') + ']'
  }
  const keys = Object.keys(value).sort()
  return (
    '{' +
    keys.map((k) => JSON.stringify(k) + ':' + stableStringify(value[k])).join(',') +
    '}'
  )
}

export function sha256(data) {
  return crypto.createHash('sha256').update(data).digest('hex')
}

/** 对任意对象取稳定哈希 */
export function hashObject(obj) {
  return sha256(stableStringify(obj))
}

/** 生成 Ed25519 密钥对，导出为 DER HEX 便于 JSON 存储 */
export function generateKeyPair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519')
  return {
    publicKey: publicKey.export({ type: 'spki', format: 'der' }).toString('hex'),
    privateKey: privateKey.export({ type: 'pkcs8', format: 'der' }).toString('hex'),
  }
}

function importPublicKey(hex) {
  return crypto.createPublicKey({
    key: Buffer.from(hex, 'hex'),
    format: 'der',
    type: 'spki',
  })
}

function importPrivateKey(hex) {
  return crypto.createPrivateKey({
    key: Buffer.from(hex, 'hex'),
    format: 'der',
    type: 'pkcs8',
  })
}

/** 由私钥提取对应公钥（Ed25519 私钥对象不能直接 export spki，须经 createPublicKey 派生） */
function publicKeyObjectFromPrivate(privateKeyHex) {
  return crypto.createPublicKey(importPrivateKey(privateKeyHex))
}

/** 用私钥对任意字符串数据签名，返回 hex 签名 */
export function sign(privateKeyHex, data) {
  const sk = importPrivateKey(privateKeyHex)
  return crypto.sign(null, Buffer.from(data, 'utf8'), sk).toString('hex')
}

/** 用公钥验签，失败/异常返回 false */
export function verify(publicKeyHex, data, signatureHex) {
  if (!publicKeyHex || !data || !signatureHex) return false
  try {
    const pk = importPublicKey(publicKeyHex)
    return crypto.verify(null, Buffer.from(data, 'utf8'), pk, Buffer.from(signatureHex, 'hex'))
  } catch {
    return false
  }
}

/** 由私钥导出对应公钥 hex（用于校验密钥一致性） */
export function publicKeyFromPrivate(privateKeyHex) {
  return publicKeyObjectFromPrivate(privateKeyHex).export({ type: 'spki', format: 'der' }).toString('hex')
}

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { generateKeyPair, publicKeyFromPrivate } from './crypto.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
export const CHAIN_ROOT = path.resolve(__dirname, '../..')
const CONFIG_DIR = path.join(CHAIN_ROOT, 'config')
const NODES_FILE = path.join(CONFIG_DIR, 'nodes.json')
const KEYS_FILE = path.join(CONFIG_DIR, 'keys.json')

/** 读取节点列表（联盟成员） */
export function loadNodes() {
  return JSON.parse(fs.readFileSync(NODES_FILE, 'utf8'))
}

/** 生成四节点 Ed25519 密钥并落盘；force=true 时覆盖现有 */
export function generateKeys(force = false) {
  if (fs.existsSync(KEYS_FILE) && !force) {
    return JSON.parse(fs.readFileSync(KEYS_FILE, 'utf8'))
  }
  const nodes = loadNodes()
  const keys = nodes.map((n) => {
    const kp = generateKeyPair()
    return { index: n.index, id: n.id, org: n.org, publicKey: kp.publicKey, privateKey: kp.privateKey }
  })
  fs.mkdirSync(CONFIG_DIR, { recursive: true })
  fs.writeFileSync(KEYS_FILE, JSON.stringify(keys, null, 2))
  return keys
}

/** 读取密钥；若不存在则自动生成（保证开箱即用） */
export function loadKeys() {
  if (!fs.existsSync(KEYS_FILE)) generateKeys()
  return JSON.parse(fs.readFileSync(KEYS_FILE, 'utf8'))
}

export function getKeyByIndex(index) {
  return loadKeys().find((k) => k.index === index)
}

export function getKeyById(id) {
  return loadKeys().find((k) => k.id === id)
}

export function publicKeyById(id) {
  const k = getKeyById(id)
  return k ? k.publicKey : null
}

/** 校验所有私钥可导出对应公钥（密钥文件一致性自检） */
export function validateKeys() {
  return loadKeys().every((k) => {
    try {
      return publicKeyFromPrivate(k.privateKey) === k.publicKey
    } catch {
      return false
    }
  })
}

/** 节点数据目录 */
export function dataDir(index) {
  return path.join(CHAIN_ROOT, 'data', `node${index}`)
}

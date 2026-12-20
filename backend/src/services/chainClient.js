import fs from 'node:fs'
import { config } from '../config.js'
import { createTransaction, signTransaction } from '../../../chain/src/core/types.js'
import { HttpError } from '../middleware/error.js'

const NODE_BY_ROLE = Object.fromEntries(config.chain.nodes.map((n) => [n.id, n.url]))

function loadKeys() {
  return JSON.parse(fs.readFileSync(config.chain.keysFile, 'utf8'))
}
const KEY_BY_ORG = Object.fromEntries(loadKeys().map((k) => [k.id, k.privateKey]))

async function fetchJson(url, options = {}) {
  const res = await fetch(url, { ...options, headers: { 'Content-Type': 'application/json', ...(options.headers || {}) } })
  const text = await res.text()
  let body
  try { body = text ? JSON.parse(text) : {} } catch { body = { raw: text } }
  if (!res.ok) throw new HttpError(res.status, body.error || `chain node error: ${res.status}`)
  return body
}

export const chainClient = {
  nodeUrlForRole(role) {
    return NODE_BY_ROLE[role] || config.chain.primary
  },

  /** 构造并签名交易，提交到对应角色节点；返回交易对象 */
  async submitTx({ role, type, traceId, payload }) {
    const url = this.nodeUrlForRole(role)
    const privKey = KEY_BY_ORG[role]
    if (!privKey) throw new HttpError(400, `未知角色: ${role}`)
    const { nonce } = await fetchJson(`${url}/nonce/${role}`)
    const tx = createTransaction({ type, submitter: role, traceId, payload, nonce })
    signTransaction(tx, privKey)
    return fetchJson(`${url}/tx`, { method: 'POST', body: JSON.stringify(tx) })
  },

  /** 轮询直到 trace 上链（出块确认），用于 seed/等待 */
  async waitForTrace(traceId, timeoutMs = 20000) {
    const start = Date.now()
    while (Date.now() - start < timeoutMs) {
      try {
        await fetchJson(`${config.chain.primary}/trace/${traceId}`)
        return true
      } catch {
        await new Promise((r) => setTimeout(r, 800))
      }
    }
    return false
  },

  async getTraceList() {
    return fetchJson(`${config.chain.primary}/traces`)
  },
  async getTrace(traceId) {
    return fetchJson(`${config.chain.primary}/trace/${traceId}`)
  },
  async getProof(traceId) {
    return fetchJson(`${config.chain.primary}/trace/${traceId}/proof`)
  },
  async getStats() {
    return fetchJson(`${config.chain.primary}/stats`)
  },
  async getHeight() {
    return fetchJson(`${config.chain.primary}/chain/height`)
  },
  async getBlocks(from, to) {
    return fetchJson(`${config.chain.primary}/chain/blocks?from=${from ?? 0}&to=${to ?? ''}`)
  },
  async getBlock(height) {
    return fetchJson(`${config.chain.primary}/chain/block/${height}`)
  },
  async getTx(txId) {
    return fetchJson(`${config.chain.primary}/chain/tx/${txId}`)
  },

  /** 聚合四节点状态（含在线探测） */
  async getNodesStatus() {
    const results = await Promise.all(
      config.chain.nodes.map(async (n) => {
        try {
          const s = await fetchJson(`${n.url}/node/status`)
          return { ...s, online: true, url: n.url }
        } catch {
          return { index: -1, id: n.id, org: n.org, online: false, url: n.url, height: -1, peers: [], mempoolSize: 0 }
        }
      })
    )
    return results.sort((a, b) => a.index - b.index)
  },
}

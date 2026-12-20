import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import express from 'express'
import cors from 'cors'
import { WebSocketServer } from 'ws'
import { loadNodes, getKeyByIndex, loadKeys, dataDir } from '../core/config.js'
import {
  createTransaction,
  verifyTransaction,
  createBlock,
  computeBlockHash,
  computeMerkleRoot,
  signBlock,
  validBlockSigners,
  txMerkleProof,
  verifyTxInclusion,
} from '../core/types.js'
import { createState, cloneState, applyTx, filterValidTxs, getTrace, listTraces } from '../state/machine.js'
import { verify } from '../core/crypto.js'

const GENESIS_TIMESTAMP = 1700000000000
const BLOCK_INTERVAL = 2000 // 出块间隔 ms
const RECONNECT_INTERVAL = 1500 // 重连间隔 ms
const ZERO_HASH = '0'.repeat(64)

/** 联盟链节点：P2P 组网 + PBFT-lite 共识 + 状态机 + RPC + 持久化 */
export class ChainNode {
  constructor(index) {
    this.nodes = loadNodes()
    this.N = this.nodes.length
    this.quorum = Math.ceil((2 * this.N) / 3) // 2/3 多数，N=4 → 3
    this.self = this.nodes.find((n) => n.index === index)
    if (!this.self) throw new Error(`Invalid node index: ${index}`)
    const kp = getKeyByIndex(index)
    this.privKey = kp.privateKey
    this.pubKey = kp.publicKey
    const keys = loadKeys()
    this.pubByOrg = Object.fromEntries(keys.map((k) => [k.id, k.publicKey]))
    this.orgByIndex = Object.fromEntries(this.nodes.map((n) => [n.index, n.id]))

    this.chain = []
    this.state = createState()
    this.mempool = new Map() // txId -> tx
    this.seenTxIds = new Set()
    this.pendingBlocks = new Map() // blockHash -> block
    this.commitVotes = new Map() // blockHash -> Map(org -> sig)
    this.peers = new Map() // index -> ws
    this.appliedHashes = new Set()

    this.httpServer = null
    this.wss = null
    this.blockTimer = null
    this.reconnectTimer = null
  }

  // ---------- 生命周期 ----------
  async start() {
    this.initGenesis()
    this.loadPersistedChain()
    await this.startHttp()
    this.startP2p()
    this.blockTimer = setInterval(() => this.maybePropose(), BLOCK_INTERVAL)
    this.reconnectTimer = setInterval(() => this.connectPeers(), RECONNECT_INTERVAL)
    console.log(`[node ${this.self.index} ${this.self.id}] started on port ${this.self.httpPort} | peers=${this.peers.size} | height=${this.height()}`)
  }

  async stop() {
    clearInterval(this.blockTimer)
    clearInterval(this.reconnectTimer)
    for (const ws of this.peers.values()) try { ws.close() } catch {}
    if (this.wss) this.wss.close()
    if (this.httpServer) this.httpServer.close()
  }

  height() {
    return this.chain.length - 1
  }

  latestBlock() {
    return this.chain[this.chain.length - 1]
  }

  initGenesis() {
    const genesis = createBlock({
      height: 0,
      previousHash: ZERO_HASH,
      proposer: 'genesis',
      transactions: [],
      timestamp: GENESIS_TIMESTAMP,
    })
    this.chain = [genesis]
    this.appliedHashes.add(genesis.hash)
  }

  // ---------- 持久化 ----------
  chainFile() {
    const dir = dataDir(this.self.index)
    fs.mkdirSync(dir, { recursive: true })
    return path.join(dir, 'chain.jsonl')
  }

  loadPersistedChain() {
    const file = this.chainFile()
    if (!fs.existsSync(file)) return
    const lines = fs.readFileSync(file, 'utf8').trim().split('\n').filter(Boolean)
    for (const line of lines) {
      const block = JSON.parse(line)
      this.chain.push(block)
      this.appliedHashes.add(block.hash)
      for (const tx of block.transactions) {
        applyTx(this.state, tx)
        this.seenTxIds.add(tx.id)
      }
    }
  }

  persistBlock(block) {
    fs.appendFileSync(this.chainFile(), JSON.stringify(block) + '\n')
  }

  // ---------- HTTP + WS ----------
  async startHttp() {
    const app = express()
    app.use(cors())
    app.use(express.json({ limit: '2mb' }))

    app.get('/health', (_req, res) => res.json({ ok: true, index: this.self.index, id: this.self.id }))
    app.get('/node/status', (_req, res) => res.json(this.status()))
    app.get('/node/peers', (_req, res) => res.json(Array.from(this.peers.keys())))
    app.get('/chain/height', (_req, res) => res.json({ height: this.height(), count: this.chain.length }))
    app.get('/chain/blocks', (req, res) => {
      const from = Number(req.query.from ?? 0)
      const to = Number(req.query.to ?? this.height())
      res.json(this.chain.slice(Math.max(0, from), Math.min(this.chain.length, to + 1)))
    })
    app.get('/chain/block/:height', (req, res) => {
      const h = Number(req.params.height)
      const b = this.chain[h]
      if (!b) return res.status(404).json({ error: 'block not found' })
      res.json(b)
    })
    app.get('/chain/tx/:txId', (req, res) => {
      const found = this.findTx(req.params.txId)
      if (!found) return res.status(404).json({ error: 'tx not found' })
      res.json(found)
    })
    app.get('/nonce/:org', (req, res) => res.json({ nonce: this.expectedNonce(req.params.org) }))
    app.post('/tx', (req, res) => {
      const result = this.acceptTx(req.body)
      if (!result.ok) return res.status(400).json(result)
      res.json(result)
    })
    app.get('/trace/:traceId', (req, res) => {
      const t = getTrace(this.state, req.params.traceId)
      if (!t) return res.status(404).json({ error: 'trace not found' })
      res.json(this.enrichTrace(t))
    })
    app.get('/traces', (_req, res) => {
      const list = listTraces(this.state).map((t) => ({
        traceId: t.traceId,
        product: t.product,
        status: t.status,
        audited: t.audited,
        rejected: t.rejected,
        eventCount: t.events.length,
        createdAt: t.createdAt,
        updatedAt: t.events.length ? t.events[t.events.length - 1].timestamp : t.createdAt,
      }))
      res.json(list)
    })
    app.get('/stats', (_req, res) => {
      const traces = listTraces(this.state)
      const byStatus = {}
      const byOrg = {}
      for (const t of traces) {
        byStatus[t.status] = (byStatus[t.status] || 0) + 1
        for (const e of t.events) byOrg[e.submitter] = (byOrg[e.submitter] || 0) + 1
      }
      res.json({ totalTraces: traces.length, byStatus, byOrg, height: this.height(), mempoolSize: this.mempool.size })
    })
    app.get('/trace/:traceId/proof', (req, res) => {
      const t = getTrace(this.state, req.params.traceId)
      if (!t) return res.status(404).json({ error: 'trace not found' })
      const txId = req.query.txId || (t.events[0] && t.events[0].txId)
      const proof = this.proofForTx(txId)
      if (!proof) return res.status(404).json({ error: 'tx not finalized' })
      res.json(proof)
    })
    app.post('/verify', (req, res) => {
      const { txId, proof, merkleRoot } = req.body || {}
      const ok = verifyTxInclusion(txId, proof, merkleRoot)
      res.json({ verified: ok })
    })

    this.httpServer = http.createServer(app)
    this.wss = new WebSocketServer({ server: this.httpServer })
    this.wss.on('connection', (ws) => this.onPeerSocket(ws, null))
    await new Promise((resolve) => this.httpServer.listen(this.self.httpPort, resolve))
  }

  startP2p() {
    this.connectPeers()
  }

  // 拨号所有未连接的对等节点
  connectPeers() {
    for (const node of this.nodes) {
      if (node.index === this.self.index) continue
      if (this.peers.has(node.index)) continue
      this.dial(node)
    }
  }

  dial(node) {
    const url = `ws://${node.host}:${node.httpPort}`
    let ws
    try {
      ws = new WebSocket(url) // 全局 WebSocket (Node 22) 或 ws 实例
    } catch (e) {
      return
    }
    ws.addEventListener('open', () => {
      this.addPeer(node.index, ws)
      this.send(ws, { type: 'hello', from: this.self.index, height: this.height() })
    })
    ws.addEventListener('message', (ev) => this.onMessage(ws, ev.data))
    ws.addEventListener('close', () => this.onPeerClose(node.index, ws))
    ws.addEventListener('error', () => {})
  }

  onPeerSocket(ws, _req) {
    ws.on('message', (data) => this.onMessage(ws, data))
    ws.on('close', () => {
      for (const [idx, s] of this.peers.entries()) if (s === ws) this.peers.delete(idx)
    })
    ws.on('error', () => {})
  }

  addPeer(index, ws) {
    const old = this.peers.get(index)
    if (old && old !== ws) {
      try { old.close() } catch {}
    }
    this.peers.set(index, ws)
  }

  onPeerClose(index, ws) {
    if (this.peers.get(index) === ws) this.peers.delete(index)
  }

  send(ws, obj) {
    try {
      if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(obj))
    } catch {}
  }

  broadcast(msg) {
    for (const ws of this.peers.values()) this.send(ws, msg)
  }

  onMessage(ws, data) {
    let msg
    try { msg = JSON.parse(data.toString()) } catch { return }
    switch (msg.type) {
      case 'hello':
        this.addPeer(msg.from, ws)
        this.onHello(msg.from, msg.height)
        break
      case 'tx':
        this.acceptTx(msg.tx, { fromPeer: true })
        break
      case 'propose':
        this.onPropose(msg.block, msg.from)
        break
      case 'commit':
        this.onCommit(msg.blockHash, msg.from, msg.signature)
        break
      case 'finalize':
        this.onFinalize(msg.block)
        break
      case 'get_blocks':
        this.sendBlocksTo(msg.from, msg.fromHeight)
        break
      case 'blocks':
        this.onSyncBlocks(msg.blocks)
        break
    }
  }

  // ---------- 节点状态 ----------
  status() {
    return {
      index: this.self.index,
      id: this.self.id,
      org: this.self.org,
      height: this.height(),
      mempoolSize: this.mempool.size,
      peers: Array.from(this.peers.keys()),
      latestBlockHash: this.latestBlock().hash,
      proposerNext: this.orgByIndex[(this.height() + 1) % this.N],
    }
  }

  expectedNonce(org) {
    const base = this.state.nonces[org] ?? 0
    let pending = 0
    for (const tx of this.mempool.values()) if (tx.submitter === org) pending++
    return base + pending
  }

  /** 投影状态：已提交状态 + 内存池交易按插入顺序应用。
   *  用于接收交易时的预校验，允许依赖内存池中尚未出块的交易（如注册后立即物流）。 */
  projectedState() {
    const clone = cloneState(this.state)
    for (const tx of this.mempool.values()) applyTx(clone, tx)
    return clone
  }

  // ---------- 交易接入 ----------
  acceptTx(tx, opts = {}) {
    if (!tx || !tx.id) return { ok: false, error: 'invalid tx' }
    if (this.seenTxIds.has(tx.id)) return { ok: false, error: 'tx already seen' }
    const pk = this.pubByOrg[tx.submitter]
    if (!pk) return { ok: false, error: `unknown submitter org: ${tx.submitter}` }
    if (!verifyTransaction(tx, pk)) return { ok: false, error: 'invalid signature' }
    const expected = this.expectedNonce(tx.submitter)
    if (tx.nonce !== expected) {
      return { ok: false, error: `invalid nonce: expected ${expected}, got ${tx.nonce}` }
    }
    // 状态机预校验：基于投影状态（含内存池待出块交易），允许链式依赖
    const clone = this.projectedState()
    const res = applyTx(clone, tx)
    if (!res.ok) return { ok: false, error: res.error }

    this.mempool.set(tx.id, tx)
    this.seenTxIds.add(tx.id)
    if (!opts.fromPeer) this.broadcast({ type: 'tx', tx })
    return { ok: true, txId: tx.id }
  }

  // ---------- 共识：提议 ----------
  maybePropose() {
    const nextHeight = this.height() + 1
    const proposerIndex = nextHeight % this.N
    if (proposerIndex !== this.self.index) return
    if (this.mempool.size === 0) return
    const txs = filterValidTxs(this.state, Array.from(this.mempool.values()))
    if (txs.length === 0) return
    const block = createBlock({
      height: nextHeight,
      previousHash: this.latestBlock().hash,
      proposer: this.self.id,
      transactions: txs,
    })
    this.pendingBlocks.set(block.hash, block)
    // 提议者自身提交一票
    this.recordCommit(block.hash, this.self.id, signBlock(block, this.privKey))
    this.broadcast({ type: 'propose', block, from: this.self.index })
  }

  // ---------- 共识：验证提议并提交 ----------
  onPropose(block, from) {
    if (!block) return
    if (this.appliedHashes.has(block.hash)) return
    const check = this.validateBlockContents(block)
    if (!check.valid) {
      console.warn(`[node ${this.self.index}] reject propose height=${block.height}: ${check.error}`)
      return
    }
    this.pendingBlocks.set(block.hash, block)
    // 提交我的支持票
    this.recordCommit(block.hash, this.self.id, signBlock(block, this.privKey))
    this.broadcast({ type: 'commit', blockHash: block.hash, from: this.self.index, signature: signBlock(block, this.privKey) })
    this.tryFinalize(block.hash)
  }

  recordCommit(blockHash, org, signature) {
    const pk = this.pubByOrg[org]
    if (!pk || !verify(pk, blockHash, signature)) return false
    if (!this.commitVotes.has(blockHash)) this.commitVotes.set(blockHash, new Map())
    this.commitVotes.get(blockHash).set(org, signature)
    return true
  }

  onCommit(blockHash, from, signature) {
    const org = this.orgByIndex[from]
    if (!this.recordCommit(blockHash, org, signature)) return
    this.tryFinalize(blockHash)
  }

  tryFinalize(blockHash) {
    if (this.appliedHashes.has(blockHash)) return
    const block = this.pendingBlocks.get(blockHash)
    if (!block) return
    const votes = this.commitVotes.get(blockHash)
    if (!votes || votes.size < this.quorum) return
    // 组装最终区块
    const finalBlock = { ...block, signatures: Object.fromEntries(votes) }
    this.applyFinalBlock(finalBlock)
    this.broadcast({ type: 'finalize', block: finalBlock })
  }

  onFinalize(block) {
    if (!block || this.appliedHashes.has(block.hash)) return
    const check = this.validateBlockContents(block)
    if (!check.valid) return
    const signers = validBlockSigners(block, this.pubByOrg)
    if (signers.length < this.quorum) return
    // 补齐缺失区块（若落后）
    if (block.height > this.height() + 1) {
      // 请求同步缺失区块
      const anyPeer = Array.from(this.peers.keys())[0]
      if (anyPeer !== undefined) this.send(this.peers.get(anyPeer), { type: 'get_blocks', from: this.self.index, fromHeight: this.height() })
      return
    }
    if (block.height !== this.height() + 1) return
    this.applyFinalBlock(block)
  }

  applyFinalBlock(block) {
    if (this.appliedHashes.has(block.hash)) return
    if (block.height !== this.height() + 1) return
    if (block.previousHash !== this.latestBlock().hash) return
    // 再次确认所有交易可应用（确定性）
    for (const tx of block.transactions) {
      const res = applyTx(this.state, tx)
      if (!res.ok) {
        console.error(`[node ${this.self.index}] FATAL apply tx failed in finalized block: ${res.error}`)
        return
      }
    }
    this.chain.push(block)
    this.appliedHashes.add(block.hash)
    // 清理 mempool
    for (const tx of block.transactions) this.mempool.delete(tx.id)
    this.commitVotes.delete(block.hash)
    this.pendingBlocks.delete(block.hash)
    this.persistBlock(block)
  }

  validateBlockContents(block) {
    if (!block) return { valid: false, error: 'null block' }
    const expectedProposer = this.orgByIndex[block.height % this.N]
    if (block.height !== this.height() + 1) return { valid: false, error: `bad height ${block.height}, expected ${this.height() + 1}` }
    if (block.previousHash !== this.latestBlock().hash) return { valid: false, error: 'bad previousHash' }
    if (block.proposer !== expectedProposer) return { valid: false, error: `bad proposer ${block.proposer}, expected ${expectedProposer}` }
    if (computeMerkleRoot(block.transactions) !== block.merkleRoot) return { valid: false, error: 'bad merkleRoot' }
    if (computeBlockHash(block) !== block.hash) return { valid: false, error: 'bad blockHash' }
    for (const tx of block.transactions) {
      const pk = this.pubByOrg[tx.submitter]
      if (!pk || !verifyTransaction(tx, pk)) return { valid: false, error: `bad tx signature: ${tx.id}` }
    }
    const valid = filterValidTxs(this.state, block.transactions)
    if (valid.length !== block.transactions.length || valid.some((t, i) => t.id !== block.transactions[i].id)) {
      return { valid: false, error: 'tx set not fully valid / mismatch' }
    }
    return { valid: true }
  }

  // ---------- 状态同步 ----------
  onHello(from, height) {
    if (height > this.height()) {
      this.send(this.peers.get(from), { type: 'get_blocks', from: this.self.index, fromHeight: this.height() })
    } else if (height < this.height()) {
      this.sendBlocksTo(from, height)
    }
  }

  sendBlocksTo(toIndex, fromHeight) {
    const ws = this.peers.get(toIndex)
    if (!ws) return
    const blocks = this.chain.slice(fromHeight + 1)
    if (blocks.length) this.send(ws, { type: 'blocks', blocks })
  }

  onSyncBlocks(blocks) {
    for (const block of blocks) {
      if (this.appliedHashes.has(block.hash)) continue
      if (block.height !== this.height() + 1) {
        // 顺序断裂，重新向任一 peer 请求
        const anyPeer = Array.from(this.peers.keys())[0]
        if (anyPeer !== undefined) this.send(this.peers.get(anyPeer), { type: 'get_blocks', from: this.self.index, fromHeight: this.height() })
        return
      }
      if (block.previousHash !== this.latestBlock().hash) return
      if (computeBlockHash(block) !== block.hash) return
      const signers = validBlockSigners(block, this.pubByOrg)
      if (signers.length < this.quorum) return
      for (const tx of block.transactions) {
        const res = applyTx(this.state, tx)
        if (!res.ok) return
        this.seenTxIds.add(tx.id)
      }
      this.chain.push(block)
      this.appliedHashes.add(block.hash)
      for (const tx of block.transactions) this.mempool.delete(tx.id)
      this.persistBlock(block)
    }
    console.log(`[node ${this.self.index}] synced to height ${this.height()}`)
  }

  // ---------- 查询辅助 ----------
  findTx(txId) {
    for (let h = this.chain.length - 1; h >= 0; h--) {
      const b = this.chain[h]
      const idx = b.transactions.findIndex((t) => t.id === txId)
      if (idx >= 0) return { blockHeight: h, blockHash: b.hash, merkleRoot: b.merkleRoot, txIndex: idx, transaction: b.transactions[idx] }
    }
    return null
  }

  enrichTrace(t) {
    const events = t.events.map((e) => {
      const found = this.findTx(e.txId)
      return { ...e, blockHeight: found ? found.blockHeight : null, blockHash: found ? found.blockHash : null }
    })
    return { ...t, events }
  }

  proofForTx(txId) {
    const found = this.findTx(txId)
    if (!found) return null
    const block = this.chain[found.blockHeight]
    const proof = txMerkleProof(block, found.txIndex)
    const verified = verifyTxInclusion(txId, proof, found.merkleRoot)
    return { txId, blockHeight: found.blockHeight, blockHash: found.blockHash, merkleRoot: found.merkleRoot, proof, verified }
  }
}

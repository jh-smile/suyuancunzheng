import { hashObject, sign, verify } from './crypto.js'
import { merkleRoot, merkleProof, verifyProof } from './merkle.js'

/** 联盟链支持的交易类型（存证合约的状态机入口） */
export const TX_TYPES = {
  PRODUCT_REGISTER: 'PRODUCT_REGISTER',
  LOGISTICS_UPDATE: 'LOGISTICS_UPDATE',
  CUSTOMS_DECLARE: 'CUSTOMS_DECLARE',
  CUSTOMS_CLEAR: 'CUSTOMS_CLEAR',
  REGULATOR_AUDIT: 'REGULATOR_AUDIT',
  REGULATOR_REJECT: 'REGULATOR_REJECT',
}

/** 参与签名/哈希的交易体（排除 id 与 signature） */
export function txBody(tx) {
  const { type, submitter, traceId, payload, timestamp, nonce } = tx
  return { type, submitter, traceId, payload, timestamp, nonce }
}

export function computeTxId(tx) {
  return hashObject(txBody(tx))
}

export function createTransaction({ type, submitter, traceId, payload, nonce, timestamp }) {
  const tx = {
    type,
    submitter,
    traceId,
    payload: payload || {},
    nonce,
    timestamp: timestamp || Date.now(),
  }
  tx.id = computeTxId(tx)
  return tx
}

/** 用提交方私钥对 tx.id 签名 */
export function signTransaction(tx, privateKeyHex) {
  tx.id = computeTxId(tx)
  tx.signature = sign(privateKeyHex, tx.id)
  return tx
}

/** 校验 tx.id 自洽 + 签名有效 */
export function verifyTransaction(tx, publicKeyHex) {
  if (!tx || !tx.id || !tx.signature) return false
  if (computeTxId(tx) !== tx.id) return false
  return verify(publicKeyHex, tx.id, tx.signature)
}

/** 参与区块哈希的区块头（排除 hash 与 signatures） */
export function blockHeader(block) {
  return {
    height: block.height,
    timestamp: block.timestamp,
    previousHash: block.previousHash,
    proposer: block.proposer,
    merkleRoot: block.merkleRoot,
  }
}

export function computeMerkleRoot(transactions) {
  return merkleRoot((transactions || []).map((t) => t.id))
}

export function computeBlockHash(block) {
  return hashObject(blockHeader(block))
}

export function createBlock({ height, previousHash, proposer, transactions, timestamp }) {
  const txs = transactions || []
  const block = {
    height,
    timestamp: timestamp || Date.now(),
    previousHash,
    proposer,
    transactions: txs,
    merkleRoot: computeMerkleRoot(txs),
    signatures: {},
  }
  block.hash = computeBlockHash(block)
  return block
}

/** 对区块哈希签名（验证者提交签名） */
export function signBlock(block, privateKeyHex) {
  return sign(privateKeyHex, block.hash)
}

/** 校验区块提交签名集合：返回有效签名的 org 列表 */
export function validBlockSigners(block, publicKeyById) {
  const ok = []
  for (const [org, sig] of Object.entries(block.signatures || {})) {
    const pk = publicKeyById[org]
    if (pk && verify(pk, block.hash, sig)) ok.push(org)
  }
  return ok
}

/** 生成某交易在其区块中的 Merkle 证明 */
export function txMerkleProof(block, txIndex) {
  return merkleProof(block.transactions.map((t) => t.id), txIndex)
}

/** 校验某交易的 Merkle 证明与区块 merkleRoot */
export function verifyTxInclusion(txId, proof, merkleRoot) {
  return verifyProof(txId, proof, merkleRoot)
}

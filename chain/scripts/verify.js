/**
 * 独立校验脚本（AC-1 取证）：从节点拉取区块，独立重算 txId / merkleRoot / blockHash，
 * 并校验区块提交签名，不依赖节点返回的 hash 字段本身。
 *
 * 用法: node chain/scripts/verify.js [nodeUrl] [height]
 *   nodeUrl 默认 http://127.0.0.1:8501，height 默认最新高度
 */
import {
  computeTxId,
  computeMerkleRoot,
  computeBlockHash,
} from '../src/core/types.js'
import { loadKeys } from '../src/core/config.js'
import { verify } from '../src/core/crypto.js'

const nodeUrl = process.argv[2] || 'http://127.0.0.1:8501'
const heightArg = process.argv[3]

async function main() {
  let height = heightArg
  if (height === undefined) {
    const res = await fetch(`${nodeUrl}/chain/height`)
    if (!res.ok) throw new Error(`height fetch failed: ${res.status}`)
    height = (await res.json()).height
  }
  height = Number(height)
  if (!Number.isFinite(height) || height < 0) {
    console.log('No blocks to verify')
    return
  }

  const res = await fetch(`${nodeUrl}/chain/block/${height}`)
  if (!res.ok) throw new Error(`block fetch failed: ${res.status}`)
  const block = await res.json()

  // 1. 每笔交易 id 自洽
  let txIdOk = true
  for (const tx of block.transactions || []) {
    if (computeTxId(tx) !== tx.id) {
      txIdOk = false
      console.error(`  TX id mismatch: expected ${computeTxId(tx)} got ${tx.id}`)
    }
  }

  // 2. merkleRoot 自洽
  const mr = computeMerkleRoot(block.transactions || [])
  const merkleOk = mr === block.merkleRoot

  // 3. blockHash 自洽
  const bh = computeBlockHash(block)
  const hashOk = bh === block.hash

  // 4. 区块提交签名有效
  const keys = loadKeys()
  const pubByOrg = Object.fromEntries(keys.map((k) => [k.id, k.publicKey]))
  let sigCount = 0
  let sigOk = true
  for (const [org, sig] of Object.entries(block.signatures || {})) {
    const pk = pubByOrg[org]
    if (pk && verify(pk, block.hash, sig)) {
      sigCount++
    } else {
      sigOk = false
      console.error(`  Bad/invalid signature from org=${org}`)
    }
  }

  const result = {
    height: block.height,
    proposer: block.proposer,
    txCount: (block.transactions || []).length,
    txIdSelfConsistent: txIdOk,
    merkleRootMatch: merkleOk,
    blockHashMatch: hashOk,
    validSignatureCount: sigCount,
    signaturesAllValid: sigOk,
    quorumReached: sigCount >= 3,
  }
  console.log(JSON.stringify(result, null, 2))

  const pass = txIdOk && merkleOk && hashOk && sigOk && sigCount >= 3
  console.log(pass ? '\nVERIFY PASS' : '\nVERIFY FAIL')
  process.exit(pass ? 0 : 1)
}

main().catch((e) => {
  console.error('Verify error:', e)
  process.exit(1)
})

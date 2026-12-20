import { sha256 } from './crypto.js'

const EMPTY_HASH = sha256('')

/**
 * 计算各层节点：levels[0] 为叶子层（已哈希），末层为 [root]。
 * 奇数层时复制最后一个节点，与比特币 Merkle 树规则一致，保证证明与根计算可互验。
 */
function computeLevels(leafHashes) {
  const levels = [leafHashes.slice()]
  while (levels[levels.length - 1].length > 1) {
    const cur = levels[levels.length - 1]
    const next = []
    for (let i = 0; i < cur.length; i += 2) {
      const left = cur[i]
      const right = i + 1 < cur.length ? cur[i + 1] : cur[i]
      next.push(sha256(left + right))
    }
    levels.push(next)
  }
  return levels
}

/** leaves 可为原始值数组（内部哈希）或已是 hex 哈希字符串数组 */
export function toLeafHashes(leaves) {
  return leaves.map((l) => (typeof l === 'string' && /^[0-9a-f]{64}$/.test(l) ? l : sha256(typeof l === 'string' ? l : JSON.stringify(l))))
}

export function merkleRoot(leaves) {
  if (!leaves || leaves.length === 0) return EMPTY_HASH
  const leafHashes = toLeafHashes(leaves)
  const levels = computeLevels(leafHashes)
  return levels[levels.length - 1][0]
}

/**
 * 生成 index 处叶子的 Merkle 证明。
 * proof 元素：{ hash, position }，position 表示兄弟节点位于当前节点的 left/right。
 */
export function merkleProof(leaves, index) {
  if (!leaves || leaves.length === 0) return []
  const leafHashes = toLeafHashes(leaves)
  if (index < 0 || index >= leafHashes.length) {
    throw new Error(`merkleProof index out of range: ${index}/${leafHashes.length}`)
  }
  const levels = computeLevels(leafHashes)
  const proof = []
  let idx = index
  for (let l = 0; l < levels.length - 1; l++) {
    const level = levels[l]
    const isRight = idx % 2 === 1
    let sibIdx
    if (isRight) {
      sibIdx = idx - 1
    } else {
      sibIdx = idx + 1
      if (sibIdx >= level.length) sibIdx = idx // 奇数末位：自身复制
    }
    proof.push({ hash: level[sibIdx], position: isRight ? 'left' : 'right' })
    idx = Math.floor(idx / 2)
  }
  return proof
}

/** 校验叶子哈希与证明能否推出根 */
export function verifyProof(leafHash, proof, root) {
  if (!leafHash || !root) return false
  let h = leafHash
  for (const p of proof || []) {
    h = p.position === 'left' ? sha256(p.hash + h) : sha256(h + p.hash)
  }
  return h === root
}

import { Router } from 'express'
import { asyncHandler } from '../middleware/error.js'
import { authRequired } from '../middleware/auth.js'
import { chainClient } from '../services/chainClient.js'

const router = Router()

/** Dashboard 聚合数据：链上统计 + 节点状态 + 最新区块 */
router.get('/stats', authRequired, asyncHandler(async (_req, res) => {
  const [stats, nodes, heightInfo] = await Promise.all([
    chainClient.getStats(),
    chainClient.getNodesStatus(),
    chainClient.getHeight(),
  ])
  const h = heightInfo.height
  const recent = await chainClient.getBlocks(Math.max(0, h - 4), h)
  res.json({ stats, nodes, recentBlocks: recent.slice().reverse(), height: h })
}))

export default router

import { Router } from 'express'
import { asyncHandler } from '../middleware/error.js'
import { authRequired } from '../middleware/auth.js'
import { chainClient } from '../services/chainClient.js'

const router = Router()

/** 四节点状态（含在线探测） */
router.get('/nodes', authRequired, asyncHandler(async (_req, res) => {
  res.json(await chainClient.getNodesStatus())
}))

/** 区块列表（分页，倒序返回便于展示） */
router.get('/blocks', authRequired, asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1)
  const size = Math.min(50, Math.max(1, Number(req.query.size) || 10))
  const { height } = await chainClient.getHeight()
  const total = height + 1
  const to = height - (page - 1) * size
  const from = Math.max(0, to - size + 1)
  if (to < 0) return res.json({ blocks: [], total, page, size })
  const blocks = await chainClient.getBlocks(from, to)
  res.json({ blocks: blocks.slice().reverse(), total, page, size })
}))

router.get('/blocks/:height', authRequired, asyncHandler(async (req, res) => {
  res.json(await chainClient.getBlock(Number(req.params.height)))
}))

router.get('/tx/:txId', authRequired, asyncHandler(async (req, res) => {
  res.json(await chainClient.getTx(req.params.txId))
}))

export default router

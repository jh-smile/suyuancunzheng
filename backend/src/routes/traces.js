import { Router } from 'express'
import { asyncHandler, HttpError } from '../middleware/error.js'
import { authRequired, requireRole } from '../middleware/auth.js'
import { chainClient } from '../services/chainClient.js'
import { addAuditLog } from '../db.js'
import { TX_TYPES } from '../../../chain/src/core/types.js'

const router = Router()

function genTraceId() {
  return 'TRACE-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6).toUpperCase()
}

async function doAction(req, res, role, type, traceId, payload) {
  const result = await chainClient.submitTx({ role, type, traceId, payload })
  addAuditLog({
    username: req.user.username,
    org: req.user.org,
    action: type,
    traceId,
    detail: JSON.stringify(payload).slice(0, 200),
  })
  res.json({ ok: true, traceId, txId: result.txId })
}

/** 溯源列表（登录用户可见全部；操作权限按角色隔离） */
router.get('/', authRequired, asyncHandler(async (_req, res) => {
  const list = await chainClient.getTraceList()
  res.json(list)
}))

/** 溯源详情（含链上存证证明） */
router.get('/:traceId', authRequired, asyncHandler(async (req, res) => {
  const trace = await chainClient.getTrace(req.params.traceId)
  let proof = null
  try { proof = await chainClient.getProof(req.params.traceId) } catch { proof = null }
  res.json({ ...trace, proof })
}))

/** 供应商：注册商品批次 */
router.post('/', authRequired, requireRole('supplier'), asyncHandler(async (req, res) => {
  const p = req.body || {}
  if (!p.name) throw new HttpError(400, '商品名称必填')
  const traceId = p.traceId || genTraceId()
  const payload = {
    name: p.name,
    hsCode: p.hsCode || '',
    originCountry: p.originCountry || '',
    quantity: Number(p.quantity) || 0,
    unit: p.unit || '件',
    price: Number(p.price) || 0,
    batchNo: p.batchNo || '',
    supplier: req.user.org,
  }
  await doAction(req, res, 'supplier', TX_TYPES.PRODUCT_REGISTER, traceId, payload)
}))

/** 物流商：上报物流事件 */
router.post('/:traceId/logistics', authRequired, requireRole('logistics'), asyncHandler(async (req, res) => {
  const p = req.body || {}
  await doAction(req, res, 'logistics', TX_TYPES.LOGISTICS_UPDATE, req.params.traceId, {
    event: p.event || 'TRANSIT',
    location: p.location || '',
    temperature: p.temperature != null ? Number(p.temperature) : null,
    note: p.note || '',
  })
}))

/** 海关：申报 */
router.post('/:traceId/declare', authRequired, requireRole('customs'), asyncHandler(async (req, res) => {
  const p = req.body || {}
  await doAction(req, res, 'customs', TX_TYPES.CUSTOMS_DECLARE, req.params.traceId, {
    declarationNo: p.declarationNo || '',
    declareCountry: p.declareCountry || '',
    tariffNo: p.tariffNo || '',
    note: p.note || '',
  })
}))

/** 海关：放行 */
router.post('/:traceId/clear', authRequired, requireRole('customs'), asyncHandler(async (req, res) => {
  const p = req.body || {}
  await doAction(req, res, 'customs', TX_TYPES.CUSTOMS_CLEAR, req.params.traceId, {
    clearNo: p.clearNo || '',
    officer: p.officer || req.user.username,
    note: p.note || '',
  })
}))

/** 监管机构：审计 */
router.post('/:traceId/audit', authRequired, requireRole('regulator'), asyncHandler(async (req, res) => {
  const p = req.body || {}
  await doAction(req, res, 'regulator', TX_TYPES.REGULATOR_AUDIT, req.params.traceId, {
    note: p.note || '',
    result: p.result || 'PASS',
  })
}))

/** 公开查询（消费者，免登录） */
/** 公开溯源列表（免登录，供消费者选择要查询的溯源号） */
router.get('/public/list', asyncHandler(async (_req, res) => {
  const list = await chainClient.getTraceList()
  res.json(list.map((t) => ({ traceId: t.traceId, name: t.name, status: t.status, updatedAt: t.updatedAt })))
}))

router.get('/public/:traceId', asyncHandler(async (req, res) => {
  const trace = await chainClient.getTrace(req.params.traceId)
  let proof = null
  try { proof = await chainClient.getProof(req.params.traceId) } catch { proof = null }
  res.json({ ...trace, proof })
}))

export default router

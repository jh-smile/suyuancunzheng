import { chainClient } from './chainClient.js'
import { TX_TYPES } from '../../../chain/src/core/types.js'

/** 后端首次启动时：若链上无 trace，则自动写入一条走完全流程的演示数据，便于开箱演示 */
export async function runSeed() {
  let ready = false
  for (let i = 0; i < 30; i++) {
    try {
      await chainClient.getHeight()
      ready = true
      break
    } catch {
      await new Promise((r) => setTimeout(r, 1000))
    }
  }
  if (!ready) {
    console.log('[seed] 链不可达，跳过演示数据写入')
    return
  }

  let traces = []
  try {
    traces = await chainClient.getTraceList()
  } catch {
    return
  }
  if (traces && traces.length > 0) {
    console.log('[seed] 链上已有数据，跳过 seed（幂等）')
    return
  }

  const traceId = 'TRACE-DEMO-' + Date.now()
  try {
    await chainClient.submitTx({ role: 'supplier', type: TX_TYPES.PRODUCT_REGISTER, traceId, payload: { name: '海南兴隆咖啡豆', hsCode: '090111', originCountry: '中国海南', quantity: 600, unit: 'kg', price: 128, batchNo: 'HN-2026-001' } })
    await chainClient.submitTx({ role: 'logistics', type: TX_TYPES.LOGISTICS_UPDATE, traceId, payload: { event: 'PICKUP', location: '海口兴隆仓库', temperature: 23, note: '已揽收' } })
    await chainClient.submitTx({ role: 'logistics', type: TX_TYPES.LOGISTICS_UPDATE, traceId, payload: { event: 'DEPART', location: '马村港', temperature: 25, note: '装船离港' } })
    await chainClient.submitTx({ role: 'customs', type: TX_TYPES.CUSTOMS_DECLARE, traceId, payload: { declarationNo: 'CUS-2026-' + Date.now(), declareCountry: '新加坡', tariffNo: '0901.11.00' } })
    await chainClient.submitTx({ role: 'customs', type: TX_TYPES.CUSTOMS_CLEAR, traceId, payload: { clearNo: 'CLR-2026-' + Date.now(), officer: '张关员' } })
    await chainClient.submitTx({ role: 'regulator', type: TX_TYPES.REGULATOR_AUDIT, traceId, payload: { note: '原产地证、检疫证齐全，准予存证公示', result: 'PASS' } })
    const confirmed = await chainClient.waitForTrace(traceId, 25000)
    console.log(`[seed] 演示溯源 ${traceId} 已写入，链上确认=${confirmed}`)
  } catch (e) {
    console.error('[seed] 写入失败:', e.message)
  }
}

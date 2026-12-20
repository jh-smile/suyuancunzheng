import { TX_TYPES } from '../core/types.js'

/** 溯源状态机（存证合约）：维护 traceId → 商品档案 + 事件列表 + 状态。
 *  所有节点以相同规则重放，保证状态一致。 */

export const TRACE_STATUS = {
  REGISTERED: 'REGISTERED',
  IN_TRANSIT: 'IN_TRANSIT',
  DECLARED: 'DECLARED',
  CLEARED: 'CLEARED',
}

/** 各交易类型允许的提交方组织（联盟链权限控制） */
export const ROLE_PER_TX = {
  [TX_TYPES.PRODUCT_REGISTER]: ['supplier'],
  [TX_TYPES.LOGISTICS_UPDATE]: ['logistics'],
  [TX_TYPES.CUSTOMS_DECLARE]: ['customs'],
  [TX_TYPES.CUSTOMS_CLEAR]: ['customs'],
  [TX_TYPES.REGULATOR_AUDIT]: ['regulator'],
  [TX_TYPES.REGULATOR_REJECT]: ['regulator'],
}

export function createState() {
  return { traces: {}, nonces: {} }
}

export function cloneState(state) {
  return JSON.parse(JSON.stringify(state))
}

function nextNonce(state, submitter) {
  const cur = state.nonces[submitter] ?? 0
  state.nonces[submitter] = cur + 1
  return cur
}

/**
 * 校验并应用一笔交易到状态（确定性）。
 * 返回 { ok, traceId, error }；ok=false 时不改变状态。
 */
export function applyTx(state, tx) {
  const allowed = ROLE_PER_TX[tx.type]
  if (!allowed) {
    return { ok: false, error: `unknown tx type: ${tx.type}` }
  }
  if (!allowed.includes(tx.submitter)) {
    return { ok: false, error: `org ${tx.submitter} not allowed for ${tx.type}` }
  }
  if (tx.nonce !== (state.nonces[tx.submitter] ?? 0)) {
    return {
      ok: false,
      error: `invalid nonce for ${tx.submitter}: expected ${state.nonces[tx.submitter] ?? 0}, got ${tx.nonce}`,
    }
  }

  const trace = state.traces[tx.traceId]

  switch (tx.type) {
    case TX_TYPES.PRODUCT_REGISTER: {
      if (trace) return { ok: false, error: `trace ${tx.traceId} already exists` }
      state.traces[tx.traceId] = {
        traceId: tx.traceId,
        product: tx.payload || {},
        status: TRACE_STATUS.REGISTERED,
        audited: false,
        rejected: false,
        events: [],
        createdAt: tx.timestamp,
      }
      break
    }
    case TX_TYPES.LOGISTICS_UPDATE: {
      if (!trace) return { ok: false, error: `trace ${tx.traceId} not found` }
      if (![TRACE_STATUS.REGISTERED, TRACE_STATUS.IN_TRANSIT].includes(trace.status)) {
        return { ok: false, error: `cannot logistics-update trace in status ${trace.status}` }
      }
      trace.status = TRACE_STATUS.IN_TRANSIT
      break
    }
    case TX_TYPES.CUSTOMS_DECLARE: {
      if (!trace) return { ok: false, error: `trace ${tx.traceId} not found` }
      if (![TRACE_STATUS.REGISTERED, TRACE_STATUS.IN_TRANSIT].includes(trace.status)) {
        return { ok: false, error: `cannot declare trace in status ${trace.status}` }
      }
      trace.status = TRACE_STATUS.DECLARED
      break
    }
    case TX_TYPES.CUSTOMS_CLEAR: {
      if (!trace) return { ok: false, error: `trace ${tx.traceId} not found` }
      if (trace.status !== TRACE_STATUS.DECLARED) {
        return { ok: false, error: `cannot clear trace in status ${trace.status} (must be DECLARED)` }
      }
      trace.status = TRACE_STATUS.CLEARED
      break
    }
    case TX_TYPES.REGULATOR_AUDIT: {
      if (!trace) return { ok: false, error: `trace ${tx.traceId} not found` }
      trace.audited = true
      break
    }
    case TX_TYPES.REGULATOR_REJECT: {
      if (!trace) return { ok: false, error: `trace ${tx.traceId} not found` }
      trace.rejected = true
      break
    }
    default:
      return { ok: false, error: `unhandled tx type: ${tx.type}` }
  }

  // 记录事件（所有类型均追加）
  const t = state.traces[tx.traceId]
  t.events.push({
    txId: tx.id,
    type: tx.type,
    submitter: tx.submitter,
    timestamp: tx.timestamp,
    payload: tx.payload || {},
  })
  nextNonce(state, tx.submitter)
  return { ok: true, traceId: tx.traceId }
}

/** 对一组交易按序应用到克隆状态，返回成功应用的交易列表（剔除非法交易） */
export function filterValidTxs(state, txs) {
  const clone = cloneState(state)
  const valid = []
  for (const tx of txs) {
    const res = applyTx(clone, tx)
    if (res.ok) valid.push(tx)
  }
  return valid
}

export function getTrace(state, traceId) {
  return state.traces[traceId] || null
}

export function listTraces(state) {
  return Object.values(state.traces)
}

import { getKeyById } from '../src/core/config.js'
import { createTransaction, signTransaction, TX_TYPES } from '../src/core/types.js'

const NODE = 'http://127.0.0.1:8501'
const keys = {
  supplier: getKeyById('supplier'),
  logistics: getKeyById('logistics'),
  customs: getKeyById('customs'),
  regulator: getKeyById('regulator'),
}
const nonceOf = async (org) => (await (await fetch(`${NODE}/nonce/${org}`)).json()).nonce
const submit = async (tx) => {
  const r = await fetch(`${NODE}/tx`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(tx) })
  return { status: r.status, body: await r.text() }
}

const traceId = 'T-LIFE-' + Date.now()
const steps = [
  { type: TX_TYPES.PRODUCT_REGISTER, org: 'supplier', payload: { name: '自贸港咖啡豆', hsCode: '090111', originCountry: '海南', quantity: 500, unit: 'kg', price: 120 } },
  { type: TX_TYPES.LOGISTICS_UPDATE, org: 'logistics', payload: { event: 'PICKUP', location: '海口仓库', temperature: 22 } },
  { type: TX_TYPES.LOGISTICS_UPDATE, org: 'logistics', payload: { event: 'DEPART', location: '马村港', temperature: 24 } },
  { type: TX_TYPES.CUSTOMS_DECLARE, org: 'customs', payload: { declarationNo: 'CUS-' + Date.now(), country: '新加坡' } },
  { type: TX_TYPES.CUSTOMS_CLEAR, org: 'customs', payload: { clearNo: 'CLR-' + Date.now() } },
  { type: TX_TYPES.REGULATOR_AUDIT, org: 'regulator', payload: { note: '单证齐全，准予存证' } },
]

let pass = true
const check = (n, c) => { console.log(`${c ? 'PASS' : 'FAIL'} - ${n}`); if (!c) pass = false }

for (const s of steps) {
  const nonce = await nonceOf(s.org)
  const tx = createTransaction({ type: s.type, submitter: s.org, traceId, payload: s.payload, nonce })
  signTransaction(tx, keys[s.org].privateKey)
  const res = await submit(tx)
  check(`submit ${s.type} (nonce ${nonce})`, res.status === 200)
}

await new Promise((r) => setTimeout(r, 12000))

const trace = await (await fetch(`${NODE}/trace/${traceId}`)).json()
check('trace found', !!trace.traceId)
check('events count = 6', trace.events && trace.events.length === 6)
check('final status CLEARED', trace.status === 'CLEARED')
check('audited true', trace.audited === true)
check('first event has blockHeight', trace.events[0].blockHeight != null)

const proof = await (await fetch(`${NODE}/trace/${traceId}/proof`)).json()
check('proof returned', !!proof.proof)
check('proof verified on chain', proof.verified === true)

// 独立调用 /verify 复核
const v = await (await fetch(`${NODE}/verify`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ txId: proof.txId, proof: proof.proof, merkleRoot: proof.merkleRoot }) })).json()
check('POST /verify returns verified=true', v.verified === true)

console.log(pass ? '\nLIFECYCLE + PROOF TEST PASS' : '\nSOME CHECKS FAILED')
process.exit(pass ? 0 : 1)

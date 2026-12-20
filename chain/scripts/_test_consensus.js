import { getKeyById } from '../src/core/config.js'
import { createTransaction, signTransaction, TX_TYPES } from '../src/core/types.js'

const supplier = getKeyById('supplier')
const traceId = 'T-CONSENSUS-' + Date.now()
const tx = createTransaction({
  type: TX_TYPES.PRODUCT_REGISTER,
  submitter: 'supplier',
  traceId,
  payload: { name: '共识测试商品', originCountry: '中国海南', quantity: 100 },
  nonce: 0,
})
signTransaction(tx, supplier.privateKey)

const r = await fetch('http://127.0.0.1:8501/tx', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(tx),
})
console.log('submit status:', r.status, await r.text())

await new Promise((res) => setTimeout(res, 4500))

const ports = [8501, 8502, 8503, 8504]
let allHeight = -1, allSig = -1, ok = true
for (const p of ports) {
  const h = await (await fetch(`http://127.0.0.1:${p}/chain/height`)).json()
  const b = await (await fetch(`http://127.0.0.1:${p}/chain/block/${h.height}`)).json()
  const sigs = Object.keys(b.signatures || {}).length
  console.log(`node ${p}: height=${h.height} proposer=${b.proposer} txs=${b.transactions.length} validSignatures=${sigs}`)
  if (allHeight === -1) allHeight = h.height; else if (h.height !== allHeight) ok = false
  if (allSig === -1) allSig = sigs; else if (sigs !== allSig) ok = false
}
console.log(`\nheight consensus: ${allHeight >= 1 ? 'PASS' : 'FAIL'} (all=${allHeight})`)
console.log(`signature quorum (>=3): ${allSig >= 3 ? 'PASS' : 'FAIL'} (all=${allSig})`)
console.log(ok ? 'CONSENSUS TEST PASS' : 'CONSENSUS TEST FAIL')

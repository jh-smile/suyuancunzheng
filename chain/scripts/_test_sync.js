import { getKeyById } from '../src/core/config.js'
import { createTransaction, signTransaction, TX_TYPES } from '../src/core/types.js'

const NODE = 'http://127.0.0.1:8501'
const supplier = getKeyById('supplier')
const nonceOf = async (org) => (await (await fetch(`${NODE}/nonce/${org}`)).json()).nonce
const heightOf = async (port) => (await (await fetch(`http://127.0.0.1:${port}/chain/height`)).json()).height

const before = await Promise.all([8501, 8502, 8503].map(heightOf))
console.log('before heights (8501-8503):', before.join(','))

for (let i = 0; i < 3; i++) {
  const nonce = await nonceOf('supplier')
  const tx = createTransaction({ type: TX_TYPES.PRODUCT_REGISTER, submitter: 'supplier', traceId: 'T-SYNC-' + Date.now() + '-' + i, payload: { name: 'sync-test-' + i }, nonce })
  signTransaction(tx, supplier.privateKey)
  const r = await fetch(`${NODE}/tx`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(tx) })
  console.log(`submit ${i}:`, r.status)
}

await new Promise((r) => setTimeout(r, 9000))

const after = await Promise.all([8501, 8502, 8503].map(heightOf))
console.log('after heights (8501-8503):', after.join(','))
const consensus = after.every((h) => h === after[0]) && after[0] > before[0]
console.log(consensus ? '3-NODE CONSENSUS PASS' : '3-NODE CONSENSUS FAIL')
process.exit(consensus ? 0 : 1)

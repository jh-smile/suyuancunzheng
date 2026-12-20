import { generateKeys, validateKeys } from '../src/core/config.js'

const force = process.argv.includes('--force')
const keys = generateKeys(force)
const ok = validateKeys()
console.log(`Generated/loaded ${keys.length} node key(s): ${keys.map((k) => k.id).join(', ')}`)
console.log(`Key consistency check: ${ok ? 'PASS' : 'FAIL'}`)
if (!ok) process.exit(1)

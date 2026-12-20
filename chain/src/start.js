import { ChainNode } from './node/ChainNode.js'

const indexArg = process.argv[2]
const index = Number(indexArg)

if (!Number.isInteger(index) || index < 0) {
  console.error('Usage: node start.js <nodeIndex>  (0-3)')
  process.exit(1)
}

const node = new ChainNode(index)
await node.start()

function shutdown() {
  node.stop().then(() => process.exit(0))
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)

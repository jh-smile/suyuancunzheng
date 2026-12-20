import fs from 'node:fs'
import path from 'node:path'

const dirs = ['chain/data', 'backend/data', 'frontend/dist']
for (const d of dirs) {
  const p = path.resolve(d)
  if (fs.existsSync(p)) {
    fs.rmSync(p, { recursive: true, force: true })
    console.log('removed', d)
  }
}
console.log('clean done')

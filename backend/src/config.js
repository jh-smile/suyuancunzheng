import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const BACKEND_ROOT = path.resolve(__dirname, '..')
const WORKSPACE_ROOT = path.resolve(BACKEND_ROOT, '..')

export const config = {
  port: Number(process.env.PORT || 3000),
  jwtSecret: process.env.JWT_SECRET || 'ftl-tracechain-dev-secret-change-me',
  jwtExpiresIn: '12h',
  chain: {
    // 角色 → 对应业务方链节点（写入路由到本方节点，体现联盟链多方参与）
    nodes: [
      { id: 'supplier', url: 'http://127.0.0.1:8501', org: '供应商' },
      { id: 'logistics', url: 'http://127.0.0.1:8502', org: '物流商' },
      { id: 'customs', url: 'http://127.0.0.1:8503', org: '海关' },
      { id: 'regulator', url: 'http://127.0.0.1:8504', org: '监管机构' },
    ],
    primary: 'http://127.0.0.1:8501',
    keysFile: path.join(WORKSPACE_ROOT, 'chain', 'config', 'keys.json'),
  },
  dbFile: path.join(BACKEND_ROOT, 'data', 'app.db'),
}

import express from 'express'
import cors from 'cors'
import { config } from './config.js'
import './db.js'
import { errorHandler } from './middleware/error.js'
import authRoutes from './routes/auth.js'
import traceRoutes from './routes/traces.js'
import explorerRoutes from './routes/explorer.js'
import dashboardRoutes from './routes/dashboard.js'
import { runSeed } from './services/seed.js'

const app = express()
app.use(cors())
app.use(express.json({ limit: '2mb' }))

app.get('/api/health', (_req, res) => res.json({ ok: true, ts: Date.now() }))
app.use('/api/auth', authRoutes)
app.use('/api/traces', traceRoutes)
app.use('/api/explorer', explorerRoutes)
app.use('/api/dashboard', dashboardRoutes)
app.use(errorHandler)

app.listen(config.port, () => {
  console.log(`[backend] 自贸港溯源服务已启动: http://127.0.0.1:${config.port}`)
  runSeed()
})

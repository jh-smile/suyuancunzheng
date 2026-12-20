import Database from 'better-sqlite3'
import fs from 'node:fs'
import path from 'node:path'
import { config } from './config.js'
import { hashPassword } from './utils/password.js'

fs.mkdirSync(path.dirname(config.dbFile), { recursive: true })

export const db = new Database(config.dbFile)
db.pragma('journal_mode = WAL')

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    org TEXT,
    role TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT,
    org TEXT,
    action TEXT NOT NULL,
    trace_id TEXT,
    detail TEXT,
    created_at INTEGER NOT NULL
  );
`)

const seedUsers = [
  { username: 'supplier', password: 'supplier123', org: 'supplier', role: 'supplier' },
  { username: 'logistics', password: 'logistics123', org: 'logistics', role: 'logistics' },
  { username: 'customs', password: 'customs123', org: 'customs', role: 'customs' },
  { username: 'regulator', password: 'regulator123', org: 'regulator', role: 'regulator' },
  { username: 'consumer', password: 'consumer123', org: null, role: 'consumer' },
]

const userCount = db.prepare('SELECT COUNT(*) AS c FROM users').get().c
if (userCount === 0) {
  const insert = db.prepare(
    'INSERT INTO users (username, password_hash, org, role, created_at) VALUES (?, ?, ?, ?, ?)'
  )
  const tx = db.transaction((users) => {
    for (const u of users) insert.run(u.username, hashPassword(u.password), u.org, u.role, Date.now())
  })
  tx(seedUsers)
  console.log(`[db] seeded ${seedUsers.length} demo users`)
}

export function getUserByUsername(username) {
  return db.prepare('SELECT * FROM users WHERE username = ?').get(username)
}

export function getUserById(id) {
  return db.prepare('SELECT id, username, org, role FROM users WHERE id = ?').get(id)
}

export function addAuditLog({ username, org, action, traceId, detail }) {
  db.prepare(
    'INSERT INTO audit_log (username, org, action, trace_id, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(username || null, org || null, action, traceId || null, detail || null, Date.now())
}

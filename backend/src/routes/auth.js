import { Router } from 'express'
import { asyncHandler, HttpError } from '../middleware/error.js'
import { authRequired } from '../middleware/auth.js'
import { getUserByUsername, getUserById } from '../db.js'
import { verifyPassword } from '../utils/password.js'
import { signToken } from '../utils/jwt.js'

const router = Router()

router.post('/login', asyncHandler(async (req, res) => {
  const { username, password } = req.body || {}
  if (!username || !password) throw new HttpError(400, '用户名和密码必填')
  const user = getUserByUsername(username)
  if (!user || !verifyPassword(password, user.password_hash)) {
    throw new HttpError(401, '用户名或密码错误')
  }
  const token = signToken(user)
  res.json({ token, user: { id: user.id, username: user.username, org: user.org, role: user.role } })
}))

router.get('/me', authRequired, asyncHandler(async (req, res) => {
  const user = getUserById(req.user.sub)
  if (!user) throw new HttpError(401, '用户不存在')
  res.json(user)
}))

export default router

import { verifyToken } from '../utils/jwt.js'
import { HttpError } from './error.js'

/** 解析 Authorization: Bearer <token>，挂载 req.user */
export function authRequired(req, _res, next) {
  const header = req.headers.authorization
  if (!header || !header.startsWith('Bearer ')) {
    return next(new HttpError(401, '未登录或令牌缺失'))
  }
  try {
    req.user = verifyToken(header.slice(7))
    next()
  } catch {
    next(new HttpError(401, '令牌无效或已过期'))
  }
}

/** 角色守卫：requireRole('supplier','customs') */
export function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user) return next(new HttpError(401, '未登录'))
    if (!roles.includes(req.user.role)) {
      return next(new HttpError(403, '当前角色无权限执行此操作'))
    }
    next()
  }
}

/** 捕获 async 路由抛出的错误，交给统一错误中间件 */
export const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next)

export function errorHandler(err, _req, res, _next) {
  const status = err.status || 500
  if (status >= 500) console.error('[backend error]', err)
  res.status(status).json({ error: err.message || 'internal server error' })
}

/** 业务错误：抛此对象可指定 HTTP 状态码 */
export class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

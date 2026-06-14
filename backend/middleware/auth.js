import { verifyToken } from '../utils.js'

export const authHook = async (request, reply) => {
  const authHeader = request.headers.authorization
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    reply.code(401).send({ code: 401, message: '未登录或登录已过期' })
    return
  }
  const token = authHeader.slice(7)
  const decoded = verifyToken(token)
  if (!decoded) {
    reply.code(401).send({ code: 401, message: 'Token无效或已过期' })
    return
  }
  request.user = decoded
}

export const roleHook = (...roles) => {
  return async (request, reply) => {
    if (!request.user || !roles.includes(request.user.role)) {
      reply.code(403).send({ code: 403, message: '权限不足' })
    }
  }
}

const { getUserByUsername } = require('../services/userService')

function authMiddleware(ctx, next) {
  const username = ctx.headers['x-user-username']
  if (!username) {
    ctx.status = 401
    ctx.body = { error: '未登录，请先选择身份' }
    return
  }

  const user = getUserByUsername(username)
  if (!user) {
    ctx.status = 401
    ctx.body = { error: '用户不存在' }
    return
  }

  ctx.state.user = user
  return next()
}

module.exports = { authMiddleware }

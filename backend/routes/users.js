const Router = require('koa-router')
const { getAllUsers, getUserByUsername } = require('../services/userService')

const router = new Router({ prefix: '/api/users' })

router.get('/', async (ctx) => {
  const users = getAllUsers()
  ctx.body = { success: true, data: users }
})

router.get('/current', async (ctx) => {
  const username = ctx.headers['x-user-username']
  if (!username) {
    ctx.body = { success: true, data: null }
    return
  }
  const user = getUserByUsername(username)
  ctx.body = { success: true, data: user }
})

module.exports = router

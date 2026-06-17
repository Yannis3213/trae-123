const { getDb } = require('../db')

function getUserByUsername(username) {
  const db = getDb()
  return db.prepare('SELECT * FROM users WHERE username = ?').get(username)
}

function getAllUsers() {
  const db = getDb()
  return db.prepare('SELECT * FROM users ORDER BY id').all()
}

function getUsersByRole(role) {
  const db = getDb()
  return db.prepare('SELECT * FROM users WHERE role = ? ORDER BY id').all(role)
}

module.exports = {
  getUserByUsername,
  getAllUsers,
  getUsersByRole
}

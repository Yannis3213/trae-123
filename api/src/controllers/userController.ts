import { Hono } from 'hono';
import { getDb } from '../database/db.js';
import { authMiddleware } from '../middleware/auth.js';

const userController = new Hono();

userController.use('/*', authMiddleware);

userController.get('/', (c) => {
  const db = getDb();
  const role = c.req.query('role');

  let rows: any[];
  if (role) {
    rows = db.prepare('SELECT id, username, name, role FROM users WHERE role = ?').all(role);
  } else {
    rows = db.prepare('SELECT id, username, name, role FROM users').all();
  }

  return c.json(rows);
});

export default userController;

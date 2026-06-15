import { initSchema, getDb } from './schema.js';
import bcrypt from 'bcryptjs';
import { DEMO_USERS } from '../config.js';

initSchema();
const db = getDb();

const insertUser = db.prepare(`
  INSERT OR IGNORE INTO users (username, password, name, role)
  VALUES (?, ?, ?, ?)
`);

for (const user of DEMO_USERS) {
  const hashedPassword = bcrypt.hashSync(user.password, 10);
  insertUser.run(user.username, hashedPassword, user.name, user.role);
  console.log(`初始化用户: ${user.name} (${user.role}) - 账号: ${user.username} / ${user.password}`);
}

console.log('\n数据库初始化完成!');

const fs = require('fs');
const path = require('path');
const db = require('../config/database');

const schemaPath = path.join(__dirname, '../../db/schema.sql');
const schema = fs.readFileSync(schemaPath, 'utf8');

try {
  db.exec(schema);
  console.log('数据库初始化成功！');
  
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
  console.log('已创建的表：', tables.map(t => t.name).join(', '));
  
  process.exit(0);
} catch (error) {
  console.error('数据库初始化失败：', error.message);
  process.exit(1);
}

const fs = require('fs');
const path = require('path');
const { getDb, closeDb } = require('./index');
const { TABLES, INDICES } = require('./schema');

const dataDir = path.join(__dirname, '../../data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const db = getDb();

console.log('开始初始化数据库...');

const transaction = db.transaction(() => {
  Object.values(TABLES).forEach((sql) => {
    db.exec(sql);
    console.log('✓ 表创建成功');
  });

  INDICES.forEach((sql) => {
    db.exec(sql);
    console.log('✓ 索引创建成功');
  });
});

try {
  transaction();
  console.log('\n数据库初始化完成！');
} catch (error) {
  console.error('数据库初始化失败:', error.message);
  process.exit(1);
} finally {
  closeDb();
}

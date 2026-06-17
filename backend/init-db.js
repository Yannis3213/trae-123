const { initTables } = require('./db');

console.log('开始初始化数据库...');
initTables();
console.log('数据库表结构初始化完成！');

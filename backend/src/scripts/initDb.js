const { getDB, saveDatabase } = require('../db');
const fs = require('fs');
const path = require('path');

const initDb = async () => {
  const dataDir = path.join(__dirname, '../../data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  const db = await getDB();

  db.execSQL(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      campus TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS textbooks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      isbn TEXT UNIQUE,
      name TEXT NOT NULL,
      subject TEXT,
      grade TEXT,
      publisher TEXT,
      price REAL DEFAULT 0,
      stock INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS requisitions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      requisition_no TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      campus TEXT,
      grade TEXT,
      class_name TEXT,
      student_count INTEGER DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending',
      source TEXT DEFAULT 'manual',
      batch_no TEXT,
      submitter_id INTEGER,
      submitter_name TEXT,
      handler_id INTEGER,
      handler_name TEXT,
      confirmer_id INTEGER,
      confirmer_name TEXT,
      submit_time DATETIME,
      handle_time DATETIME,
      confirm_time DATETIME,
      due_date DATETIME,
      total_quantity INTEGER DEFAULT 0,
      received_quantity INTEGER DEFAULT 0,
      abnormal_quantity INTEGER DEFAULT 0,
      backorder_quantity INTEGER DEFAULT 0,
      correction_reason TEXT,
      return_opinion TEXT,
      audit_remark TEXT,
      evidence TEXT,
      remark TEXT,
      import_source_data TEXT,
      diff_fields TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS requisition_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      requisition_id INTEGER NOT NULL,
      textbook_id INTEGER,
      textbook_name TEXT NOT NULL,
      isbn TEXT,
      subject TEXT,
      grade TEXT,
      quantity INTEGER NOT NULL DEFAULT 0,
      received_quantity INTEGER DEFAULT 0,
      abnormal_quantity INTEGER DEFAULT 0,
      backorder_quantity INTEGER DEFAULT 0,
      stock_before INTEGER DEFAULT 0,
      stock_after INTEGER DEFAULT 0,
      status TEXT DEFAULT 'pending',
      fail_reason TEXT,
      remark TEXT,
      import_data TEXT,
      diff_fields TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS attachments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      requisition_id INTEGER,
      item_id INTEGER,
      type TEXT NOT NULL,
      filename TEXT NOT NULL,
      original_name TEXT,
      file_path TEXT,
      file_size INTEGER,
      mime_type TEXT,
      uploaded_by INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS process_traces (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      requisition_id INTEGER NOT NULL,
      item_id INTEGER,
      action TEXT NOT NULL,
      from_status TEXT,
      to_status TEXT,
      operator_id INTEGER,
      operator_name TEXT,
      operator_role TEXT,
      comment TEXT,
      correction_reason TEXT,
      return_opinion TEXT,
      audit_remark TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS audit_notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      requisition_id INTEGER,
      item_id INTEGER,
      trace_id INTEGER,
      type TEXT NOT NULL,
      content TEXT NOT NULL,
      operator_id INTEGER,
      operator_name TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS backorders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      requisition_id INTEGER NOT NULL,
      item_id INTEGER NOT NULL,
      textbook_name TEXT,
      quantity INTEGER NOT NULL,
      status TEXT DEFAULT 'pending',
      evidence TEXT,
      handler_id INTEGER,
      handler_name TEXT,
      handle_time DATETIME,
      remark TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS import_batches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_no TEXT UNIQUE NOT NULL,
      filename TEXT,
      total_count INTEGER DEFAULT 0,
      success_count INTEGER DEFAULT 0,
      fail_count INTEGER DEFAULT 0,
      imported_by INTEGER,
      imported_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      remark TEXT
    );
  `);

  const userCount = db.queryOne('SELECT COUNT(*) as count FROM users').count;
  if (userCount === 0) {
    const insertUser = (username, password, name, role, campus) => {
      db.execute(
        'INSERT INTO users (username, password, name, role, campus) VALUES (?, ?, ?, ?, ?)',
        [username, password, name, role, campus]
      );
    };

    insertUser('teacher1', '123456', '张老师', 'teacher', '朝阳校区');
    insertUser('teacher2', '123456', '李老师', 'teacher', '海淀校区');
    insertUser('headteacher1', '123456', '王班主任', 'headteacher', '朝阳校区');
    insertUser('headteacher2', '123456', '赵班主任', 'headteacher', '海淀校区');
    insertUser('principal1', '123456', '刘校长', 'principal', '朝阳校区');
    insertUser('principal2', '123456', '陈校长', 'principal', '海淀校区');
  }

  const textbookCount = db.queryOne('SELECT COUNT(*) as count FROM textbooks').count;
  if (textbookCount === 0) {
    const insertTextbook = (isbn, name, subject, grade, publisher, price, stock) => {
      db.execute(
        'INSERT INTO textbooks (isbn, name, subject, grade, publisher, price, stock) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [isbn, name, subject, grade, publisher, price, stock]
      );
    };

    insertTextbook('9787107123456', '小学语文一年级上册', '语文', '一年级', '人民教育出版社', 12.5, 200);
    insertTextbook('9787107123457', '小学数学一年级上册', '数学', '一年级', '人民教育出版社', 11.8, 180);
    insertTextbook('9787107123458', '小学英语一年级上册', '英语', '一年级', '人民教育出版社', 13.2, 150);
    insertTextbook('9787107123459', '小学语文二年级上册', '语文', '二年级', '人民教育出版社', 12.8, 160);
    insertTextbook('9787107123460', '小学数学二年级上册', '数学', '二年级', '人民教育出版社', 12.0, 170);
    insertTextbook('9787107123461', '小学英语二年级上册', '英语', '二年级', '人民教育出版社', 13.5, 140);
    insertTextbook('9787107123462', '小学语文三年级上册', '语文', '三年级', '人民教育出版社', 13.0, 130);
    insertTextbook('9787107123463', '小学数学三年级上册', '数学', '三年级', '人民教育出版社', 12.5, 120);
    insertTextbook('9787107123464', '初中语文七年级上册', '语文', '七年级', '人民教育出版社', 15.0, 100);
    insertTextbook('9787107123465', '初中数学七年级上册', '数学', '七年级', '人民教育出版社', 14.5, 90);
  }

  const reqCount = db.queryOne('SELECT COUNT(*) as count FROM requisitions').count;
  if (reqCount === 0) {
    const now = new Date().toISOString();
    const dueDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    const insertReq = (
      requisition_no, title, campus, grade, class_name, student_count,
      status, source, batch_no, submitter_id, submitter_name,
      handler_id, handler_name, submit_time, handle_time, confirm_time, due_date,
      total_quantity, received_quantity, abnormal_quantity, remark
    ) => {
      const result = db.execute(`
        INSERT INTO requisitions (
          requisition_no, title, campus, grade, class_name, student_count,
          status, source, batch_no, submitter_id, submitter_name,
          handler_id, handler_name, submit_time, handle_time, confirm_time, due_date,
          total_quantity, received_quantity, abnormal_quantity, remark
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [
        requisition_no, title, campus, grade, class_name, student_count,
        status, source, batch_no, submitter_id, submitter_name,
        handler_id, handler_name, submit_time, handle_time, confirm_time, due_date,
        total_quantity, received_quantity, abnormal_quantity, remark
      ]);
      return result.lastInsertRowid;
    };

    const insertItem = (
      requisition_id, textbook_id, textbook_name, isbn, subject, grade,
      quantity, received_quantity, abnormal_quantity, status, remark
    ) => {
      const result = db.execute(`
        INSERT INTO requisition_items (
          requisition_id, textbook_id, textbook_name, isbn, subject, grade,
          quantity, received_quantity, abnormal_quantity, status, remark
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [
        requisition_id, textbook_id, textbook_name, isbn, subject, grade,
        quantity, received_quantity, abnormal_quantity, status, remark
      ]);
      return result.lastInsertRowid;
    };

    const insertTrace = (
      requisition_id, action, from_status, to_status,
      operator_id, operator_name, operator_role, comment
    ) => {
      db.execute(`
        INSERT INTO process_traces (
          requisition_id, action, from_status, to_status,
          operator_id, operator_name, operator_role, comment
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `, [
        requisition_id, action, from_status, to_status,
        operator_id, operator_name, operator_role, comment
      ]);
    };

    const req1 = insertReq(
      'REQ2024001', '一年级1班秋季教材领用', '朝阳校区', '一年级', '1班', 45,
      'pending', 'manual', null, 1, '张老师',
      3, '王班主任', now, null, null, dueDate,
      135, 0, 0, '开学季教材发放'
    );
    insertItem(req1, 1, '小学语文一年级上册', '9787107123456', '语文', '一年级', 45, 0, 0, 'pending', '');
    insertItem(req1, 2, '小学数学一年级上册', '9787107123457', '数学', '一年级', 45, 0, 0, 'pending', '');
    insertItem(req1, 3, '小学英语一年级上册', '9787107123458', '英语', '一年级', 45, 0, 0, 'pending', '');
    insertTrace(req1, 'submit', null, 'pending', 1, '张老师', 'teacher', '教务老师提交领用申请');

    const req2 = insertReq(
      'REQ2024002', '二年级2班秋季教材领用', '朝阳校区', '二年级', '2班', 42,
      'pending', 'import', 'BATCH2024001', 1, '张老师',
      3, '王班主任', now, null, null, dueDate,
      126, 0, 0, '批量导入'
    );
    insertItem(req2, 4, '小学语文二年级上册', '9787107123459', '语文', '二年级', 42, 0, 0, 'pending', '');
    insertItem(req2, 5, '小学数学二年级上册', '9787107123460', '数学', '二年级', 42, 0, 0, 'pending', '');
    insertItem(req2, 6, '小学英语二年级上册', '9787107123461', '英语', '二年级', 42, 0, 0, 'pending', '');
    insertTrace(req2, 'import', null, 'pending', 1, '张老师', 'teacher', '批量导入生成领用单');

    const req3 = insertReq(
      'REQ2024003', '七年级1班秋季教材领用', '海淀校区', '七年级', '1班', 50,
      'abnormal', 'manual', null, 2, '李老师',
      4, '赵班主任', now, now, null, dueDate,
      100, 85, 15, '存在缺货情况需要补发'
    );
    insertItem(req3, 9, '初中语文七年级上册', '9787107123464', '语文', '七年级', 50, 50, 0, 'completed', '');
    const item2Id = insertItem(req3, 10, '初中数学七年级上册', '9787107123465', '数学', '七年级', 50, 35, 15, 'backorder', '库存不足，缺15本');
    insertTrace(req3, 'submit', null, 'pending', 2, '李老师', 'teacher', '教务老师提交领用申请');
    insertTrace(req3, 'handle', 'pending', 'abnormal', 4, '赵班主任', 'headteacher', '班主任核验，发现数学教材库存不足15本');

    db.execute(`
      INSERT INTO backorders (
        requisition_id, item_id, textbook_name, quantity, status,
        handler_id, handler_name, remark
      ) VALUES (?, ?, ?, ?, 'pending', ?, ?, ?)
    `, [req3, item2Id, '初中数学七年级上册', 15, 4, '赵班主任', '等待补货']);

    db.execute(`
      INSERT INTO audit_notes (requisition_id, type, content, operator_id, operator_name)
      VALUES (?, 'abnormal', ?, ?, ?)
    `, [req3, '异常回传：异常0本，缺货15本', 4, '赵班主任']);

    const handleTime = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
    const confirmTime = new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString();
    const req4 = insertReq(
      'REQ2024004', '三年级1班秋季教材领用', '海淀校区', '三年级', '1班', 38,
      'completed', 'manual', null, 2, '李老师',
      4, '赵班主任', now, handleTime, confirmTime, dueDate,
      76, 76, 0, '已完成签收'
    );
    insertItem(req4, 7, '小学语文三年级上册', '9787107123462', '语文', '三年级', 38, 38, 0, 'completed', '');
    insertItem(req4, 8, '小学数学三年级上册', '9787107123463', '数学', '三年级', 38, 38, 0, 'completed', '');
    insertTrace(req4, 'submit', null, 'pending', 2, '李老师', 'teacher', '教务老师提交领用申请');
    insertTrace(req4, 'handle', 'pending', 'completed', 4, '赵班主任', 'headteacher', '班主任核验通过，全部签收');
    insertTrace(req4, 'confirm', 'completed', 'completed', 6, '陈校长', 'principal', '校长确认归档');

    db.execute(`
      INSERT INTO import_batches (batch_no, filename, total_count, success_count, fail_count, imported_by, remark)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `, ['BATCH2024001', '二年级教材导入.xlsx', 1, 1, 0, 1, '导入成功']);
  }

  await saveDatabase();

  console.log('数据库初始化完成！');
  console.log('演示账号：');
  console.log('  教务老师: teacher1 / 123456 (朝阳校区)');
  console.log('  班主任: headteacher1 / 123456 (朝阳校区)');
  console.log('  校区校长: principal1 / 123456 (朝阳校区)');
  process.exit(0);
};

initDb().catch(err => {
  console.error('初始化失败:', err);
  process.exit(1);
});

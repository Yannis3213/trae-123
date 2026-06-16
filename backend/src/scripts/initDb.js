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
    const overdueDate = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();

    const insertReq = (
      requisition_no, title, campus, grade, class_name, student_count,
      status, source, batch_no, submitter_id, submitter_name,
      handler_id, handler_name, submit_time, handle_time, confirm_time, due_date,
      total_quantity, received_quantity, abnormal_quantity, remark,
      correction_reason, return_opinion, audit_remark, evidence
    ) => {
      const result = db.execute(`
        INSERT INTO requisitions (
          requisition_no, title, campus, grade, class_name, student_count,
          status, source, batch_no, submitter_id, submitter_name,
          handler_id, handler_name, submit_time, handle_time, confirm_time, due_date,
          total_quantity, received_quantity, abnormal_quantity, remark,
          correction_reason, return_opinion, audit_remark, evidence
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [
        requisition_no, title, campus, grade, class_name, student_count,
        status, source, batch_no, submitter_id, submitter_name,
        handler_id, handler_name, submit_time, handle_time, confirm_time, due_date,
        total_quantity, received_quantity, abnormal_quantity, remark,
        correction_reason, return_opinion, audit_remark, evidence
      ]);
      return result.lastInsertRowid;
    };

    const insertItem = (
      requisition_id, textbook_id, textbook_name, isbn, subject, grade,
      quantity, received_quantity, abnormal_quantity, status, remark,
      fail_reason, diff_fields, import_data
    ) => {
      const result = db.execute(`
        INSERT INTO requisition_items (
          requisition_id, textbook_id, textbook_name, isbn, subject, grade,
          quantity, received_quantity, abnormal_quantity, status, remark,
          fail_reason, diff_fields, import_data
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [
        requisition_id, textbook_id, textbook_name, isbn, subject, grade,
        quantity, received_quantity, abnormal_quantity, status, remark,
        fail_reason || null, diff_fields || null, import_data || null
      ]);
      return result.lastInsertRowid;
    };

    const insertTrace = (
      requisition_id, action, from_status, to_status,
      operator_id, operator_name, operator_role, comment,
      correction_reason, return_opinion, audit_remark
    ) => {
      const result = db.execute(`
        INSERT INTO process_traces (
          requisition_id, action, from_status, to_status,
          operator_id, operator_name, operator_role, comment,
          correction_reason, return_opinion, audit_remark
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [
        requisition_id, action, from_status, to_status,
        operator_id, operator_name, operator_role, comment,
        correction_reason || null, return_opinion || null, audit_remark || null
      ]);
      return result.lastInsertRowid;
    };

    const insertAuditNote = (requisition_id, trace_id, type, content, operator_id, operator_name) => {
      db.execute(`
        INSERT INTO audit_notes (requisition_id, trace_id, type, content, operator_id, operator_name)
        VALUES (?, ?, ?, ?, ?, ?)
      `, [requisition_id, trace_id || null, type, content, operator_id, operator_name]);
    };

    const insertAttachment = (requisition_id, item_id, type, filename, original_name, file_size, uploaded_by) => {
      db.execute(`
        INSERT INTO attachments (requisition_id, item_id, type, filename, original_name, file_size, uploaded_by)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `, [requisition_id, item_id || null, type, filename, original_name, file_size || null, uploaded_by]);
    };

    // REQ1: 手工登记 - 待签收（正常场景）
    const req1 = insertReq(
      'REQ2024001', '一年级1班秋季教材领用', '朝阳校区', '一年级', '1班', 45,
      'pending', 'manual', null, 1, '张老师',
      3, '王班主任', now, null, null, dueDate,
      135, 0, 0, '开学季教材发放',
      null, null, null, '领用申请表_一年级1班.pdf'
    );
    insertItem(req1, 1, '小学语文一年级上册', '9787107123456', '语文', '一年级', 45, 0, 0, 'pending', '', null, null, null);
    insertItem(req1, 2, '小学数学一年级上册', '9787107123457', '数学', '一年级', 45, 0, 0, 'pending', '', null, null, null);
    insertItem(req1, 3, '小学英语一年级上册', '9787107123458', '英语', '一年级', 45, 0, 0, 'pending', '', null, null, null);
    const req1Trace = insertTrace(req1, 'submit', null, 'pending', 1, '张老师', 'teacher', '教务老师提交领用申请', null, null, null);
    insertAttachment(req1, null, 'evidence', '领用申请表_一年级1班.pdf', '领用申请表_一年级1班.pdf', 102400, 1);
    insertAttachment(req1, null, 'evidence', '学生人数统计表.xlsx', '学生人数统计表.xlsx', 51200, 1);
    insertAuditNote(req1, req1Trace, 'attachment', '提交附件: 领用申请表_一年级1班.pdf, 学生人数统计表.xlsx', 1, '张老师');

    // REQ2: 批量导入 - 待签收（带差异字段）
    const req2 = insertReq(
      'REQ2024002', '二年级2班秋季教材领用', '朝阳校区', '二年级', '2班', 42,
      'pending', 'import', 'BATCH2024001', 1, '张老师',
      3, '王班主任', now, null, null, dueDate,
      126, 0, 0, '批量导入',
      null, null, '导入数据与系统数据存在差异', null
    );
    const req2Item1 = insertItem(req2, 4, '小学语文二年级上册', '9787107123459', '语文', '二年级', 42, 0, 0, 'pending', '',
      null, JSON.stringify([{ field: 'isbn', label: 'ISBN', import_value: '9787107123499', system_value: '9787107123459' }]),
      JSON.stringify({ '年级': '二年级', '班级': '2班', '教材名称': '小学语文二年级上册', 'ISBN': '9787107123499', '数量': 42 })
    );
    insertItem(req2, 5, '小学数学二年级上册', '9787107123460', '数学', '二年级', 42, 0, 0, 'pending', '', null, null, null);
    insertItem(req2, 6, '小学英语二年级上册', '9787107123461', '英语', '二年级', 42, 0, 0, 'pending', '', null, null, null);
    const req2Trace = insertTrace(req2, 'import', null, 'pending', 1, '张老师', 'teacher', '批量导入生成领用单', null, null, '导入数据与系统数据存在差异');
    insertAuditNote(req2, req2Trace, 'import_diff', '导入数据与系统数据存在差异，请核对', 1, '张老师');
    insertAttachment(req2, null, 'import', 'BATCH2024001.xlsx', '二年级教材导入.xlsx', 204800, 1);
    insertAuditNote(req2, req2Trace, 'attachment', '导入文件: 二年级教材导入.xlsx', 1, '张老师');

    // REQ3: 异常回传 - 缺货补发中（库存不足导致异常）
    const req3 = insertReq(
      'REQ2024003', '七年级1班秋季教材领用', '海淀校区', '七年级', '1班', 50,
      'abnormal', 'manual', null, 2, '李老师',
      4, '赵班主任', now, now, null, dueDate,
      100, 85, 15, '存在缺货情况需要补发',
      null, null, '异常回传：缺货15本', null
    );
    insertItem(req3, 9, '初中语文七年级上册', '9787107123464', '语文', '七年级', 50, 50, 0, 'completed', '', null, null, null);
    const item2Id = insertItem(req3, 10, '初中数学七年级上册', '9787107123465', '数学', '七年级', 50, 35, 15, 'backorder', '库存不足，缺15本', '库存不足，当前库存90本，申请50本', null, null);
    insertTrace(req3, 'submit', null, 'pending', 2, '李老师', 'teacher', '教务老师提交领用申请', null, null, null);
    const req3HandleTrace = insertTrace(req3, 'handle', 'pending', 'abnormal', 4, '赵班主任', 'headteacher', '班主任核验，发现数学教材库存不足15本', null, null, '异常回传：缺货15本');
    insertAuditNote(req3, req3HandleTrace, 'abnormal', '异常回传：异常0本，缺货15本', 4, '赵班主任');
    insertAttachment(req3, null, 'evidence', '库存盘点表_2024.xlsx', '库存盘点表_2024.xlsx', 76800, 4);
    insertAuditNote(req3, req3HandleTrace, 'attachment', '处理时提交附件: 库存盘点表_2024.xlsx', 4, '赵班主任');
    const req3BoId = db.execute(`
      INSERT INTO backorders (
        requisition_id, item_id, textbook_name, quantity, status,
        handler_id, handler_name, remark
      ) VALUES (?, ?, ?, ?, 'pending', ?, ?, ?)
    `, [req3, item2Id, '初中数学七年级上册', 15, 4, '赵班主任', '等待补货']);
    insertAttachment(req3, item2Id, 'backorder_evidence', '补货通知单_数学.pdf', '补货通知单_数学.pdf', 153600, 4);
    insertAuditNote(req3, req3HandleTrace, 'attachment', '补发证据: 补货通知单_数学.pdf', 4, '赵班主任');

    // REQ4: 签收完成 - 正常闭环
    const handleTime = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
    const confirmTime = new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString();
    const req4 = insertReq(
      'REQ2024004', '三年级1班秋季教材领用', '海淀校区', '三年级', '1班', 38,
      'completed', 'manual', null, 2, '李老师',
      4, '赵班主任', now, handleTime, confirmTime, dueDate,
      76, 76, 0, '已完成签收',
      null, null, null, '签收凭证_三年级1班.pdf'
    );
    insertItem(req4, 7, '小学语文三年级上册', '9787107123462', '语文', '三年级', 38, 38, 0, 'completed', '', null, null, null);
    insertItem(req4, 8, '小学数学三年级上册', '9787107123463', '数学', '三年级', 38, 38, 0, 'completed', '', null, null, null);
    insertTrace(req4, 'submit', null, 'pending', 2, '李老师', 'teacher', '教务老师提交领用申请', null, null, null);
    const req4HandleTrace = insertTrace(req4, 'handle', 'pending', 'completed', 4, '赵班主任', 'headteacher', '班主任核验通过，全部签收', null, null, null);
    insertTrace(req4, 'confirm', 'completed', 'completed', 6, '陈校长', 'principal', '校长确认归档', null, null, null);
    insertAttachment(req4, null, 'evidence', '签收凭证_三年级1班.pdf', '签收凭证_三年级1班.pdf', 128000, 4);
    insertAttachment(req4, null, 'evidence', '学生签字表.jpg', '学生签字表.jpg', 256000, 4);
    insertAuditNote(req4, req4HandleTrace, 'attachment', '处理时提交附件: 签收凭证_三年级1班.pdf, 学生签字表.jpg', 4, '赵班主任');

    // REQ5: 缺证据异常 - 班主任处理但未提交证据，被校长退回
    const req5 = insertReq(
      'REQ2024005', '四年级2班秋季教材领用', '朝阳校区', '四年级', '2班', 40,
      'abnormal', 'manual', null, 1, '张老师',
      3, '王班主任', now, now, null, dueDate,
      80, 40, 40, '班主任处理时缺少签收证据',
      '补正签收证据', '缺少签收证据，请补充后重新提交', '缺证据被校长退回', null
    );
    insertItem(req5, 7, '小学语文三年级上册', '9787107123462', '语文', '四年级', 40, 20, 20, 'backorder', '部分签收', null, null, null);
    insertItem(req5, 8, '小学数学三年级上册', '9787107123463', '数学', '四年级', 40, 20, 20, 'backorder', '部分签收', null, null, null);
    insertTrace(req5, 'submit', null, 'pending', 1, '张老师', 'teacher', '教务老师提交领用申请', null, null, null);
    const req5HandleTrace = insertTrace(req5, 'handle', 'pending', 'abnormal', 3, '王班主任', 'headteacher', '班主任处理，部分教材未到，未提交证据', null, null, null);
    const req5ConfirmTrace = insertTrace(req5, 'confirm', 'abnormal', 'abnormal', 5, '刘校长', 'principal', '校长退回：缺少签收证据，请补充后重新提交',
      '补正签收证据', '缺少签收证据，请补充后重新提交', '缺证据被校长退回');
    insertAuditNote(req5, req5ConfirmTrace, 'return_principal', '校长退回：缺少签收证据，请补充后重新提交', 5, '刘校长');
    insertAuditNote(req5, req5HandleTrace, 'missing_evidence', '班主任处理时未提供签收证据', 3, '王班主任');
    insertAttachment(req5, null, 'evidence', '补正签收说明.docx', '补正签收说明.docx', 64000, 3);
    insertAuditNote(req5, req5ConfirmTrace, 'attachment', '补充证据: 补正签收说明.docx', 3, '王班主任');

    // REQ6: 逾期异常 - 超过到期日期未处理
    const req6 = insertReq(
      'REQ2024006', '五年级1班秋季教材领用', '海淀校区', '五年级', '1班', 36,
      'pending', 'manual', null, 2, '李老师',
      4, '赵班主任', new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString(),
      null, null, overdueDate,
      72, 0, 0, '已逾期3天未处理',
      null, null, '逾期未处理，超过到期日期3天', null
    );
    insertItem(req6, 7, '小学语文三年级上册', '9787107123462', '语文', '五年级', 36, 0, 0, 'pending', '', null, null, null);
    insertItem(req6, 8, '小学数学三年级上册', '9787107123463', '数学', '五年级', 36, 0, 0, 'pending', '', null, null, null);
    const req6Trace = insertTrace(req6, 'submit', null, 'pending', 2, '李老师', 'teacher', '教务老师提交领用申请', null, null, null);
    insertAuditNote(req6, req6Trace, 'overdue', '逾期未处理，超过到期日期3天', 2, '李老师');
    insertAttachment(req6, null, 'evidence', '逾期催办通知.pdf', '逾期催办通知.pdf', 89600, 2);
    insertAuditNote(req6, req6Trace, 'attachment', '逾期附件: 逾期催办通知.pdf', 2, '李老师');

    // REQ7: 退回补正 - 班主任退回教务老师补正
    const req7 = insertReq(
      'REQ2024007', '二年级1班秋季教材领用', '朝阳校区', '二年级', '1班', 44,
      'pending', 'manual', null, 1, '张老师',
      3, '王班主任', now, null, null, dueDate,
      132, 0, 0, '被班主任退回要求补正',
      '学生人数有误，实际为42人', '学生人数与实际不符，请核实后重新提交', '退回补正', null
    );
    insertItem(req7, 4, '小学语文二年级上册', '9787107123459', '语文', '二年级', 44, 0, 0, 'pending', '', null, null, null);
    insertItem(req7, 5, '小学数学二年级上册', '9787107123460', '数学', '二年级', 44, 0, 0, 'pending', '', null, null, null);
    insertItem(req7, 6, '小学英语二年级上册', '9787107123461', '英语', '二年级', 44, 0, 0, 'pending', '', null, null, null);
    insertTrace(req7, 'submit', null, 'pending', 1, '张老师', 'teacher', '教务老师提交领用申请', null, null, null);
    const req7ReturnTrace = insertTrace(req7, 'return', 'pending', 'pending', 3, '王班主任', 'headteacher', '退回补正：学生人数与实际不符',
      '学生人数有误，实际为42人', '学生人数与实际不符，请核实后重新提交', '退回补正');
    insertAuditNote(req7, req7ReturnTrace, 'return', '退回补正：学生人数与实际不符，请核实后重新提交', 3, '王班主任');
    insertAttachment(req7, null, 'evidence', '实际学生名册.xlsx', '实际学生名册.xlsx', 43520, 3);
    insertAuditNote(req7, req7ReturnTrace, 'attachment', '退回附件: 实际学生名册.xlsx', 3, '王班主任');

    // REQ8: 状态冲突 - 异常回传状态被校长退回，重新待班主任处理
    const req8 = insertReq(
      'REQ2024008', '八年级1班秋季教材领用', '海淀校区', '八年级', '1班', 48,
      'abnormal', 'manual', null, 2, '李老师',
      4, '赵班主任', now, now, null, dueDate,
      96, 72, 24, '校长退回要求重新处理异常',
      '重新核实签收数量', '异常处理不当，请重新核实后提交', '状态冲突：校长退回重处理', null
    );
    insertItem(req8, 9, '初中语文七年级上册', '9787107123464', '语文', '八年级', 48, 48, 0, 'completed', '', null, null, null);
    const req8Item2 = insertItem(req8, 10, '初中数学七年级上册', '9787107123465', '数学', '八年级', 48, 24, 24, 'backorder', '异常处理', '库存不足，当前库存90本，申请48本', null, null);
    insertTrace(req8, 'submit', null, 'pending', 2, '李老师', 'teacher', '教务老师提交领用申请', null, null, null);
    const req8HandleTrace = insertTrace(req8, 'handle', 'pending', 'abnormal', 4, '赵班主任', 'headteacher', '班主任核验，数学教材缺24本', null, null, null);
    const req8ConfirmTrace = insertTrace(req8, 'confirm', 'abnormal', 'abnormal', 6, '陈校长', 'principal', '校长退回：异常处理不当，请重新核实后提交',
      '重新核实签收数量', '异常处理不当，请重新核实后提交', '状态冲突：校长退回重处理');
    insertAuditNote(req8, req8ConfirmTrace, 'return_principal', '校长退回：异常处理不当，请重新核实后提交', 6, '陈校长');
    insertAuditNote(req8, req8ConfirmTrace, 'status_conflict', '状态冲突：异常回传被校长退回，需重新处理', 6, '陈校长');
    const req8BoId = db.execute(`
      INSERT INTO backorders (
        requisition_id, item_id, textbook_name, quantity, status,
        handler_id, handler_name, remark
      ) VALUES (?, ?, ?, ?, 'pending', ?, ?, ?)
    `, [req8, req8Item2, '初中数学七年级上册', 24, 4, '赵班主任', '等待重新核实']);
    insertAttachment(req8, null, 'evidence', '签收复核记录.doc', '签收复核记录.doc', 112640, 6);
    insertAttachment(req8, req8Item2, 'backorder_evidence', '补货确认单_数学.pdf', '补货确认单_数学.pdf', 179200, 4);
    insertAuditNote(req8, req8ConfirmTrace, 'attachment', '退回附件: 签收复核记录.doc', 6, '陈校长');
    insertAuditNote(req8, req8HandleTrace, 'attachment', '补发证据: 补货确认单_数学.pdf', 4, '赵班主任');

    // REQ9: 权限与异常拦截样例 - 越权尝试、状态冲突、缺少原因的审计记录
    const req9 = insertReq(
      'REQ2024009', '六年级1班秋季教材领用', '朝阳校区', '六年级', '1班', 46,
      'abnormal', 'manual', null, 1, '张老师',
      3, '王班主任', now, now, null, dueDate,
      92, 60, 32, '包含越权尝试/状态冲突/缺原因拦截审计',
      '补正签收数量和证据', '签收数量不符且缺少证据，请重新核对',
      '校长退回后已补正重新提交',
      null
    );
    insertItem(req9, 4, '小学语文二年级上册', '9787107123459', '语文', '六年级', 46, 30, 16, 'backorder', '部分签收，缺16本', null, null, null);
    insertItem(req9, 5, '小学数学二年级上册', '9787107123460', '数学', '六年级', 46, 30, 16, 'backorder', '部分签收，缺16本', null, null, null);
    const req9SubmitT = insertTrace(req9, 'submit', null, 'pending', 1, '张老师', 'teacher', '教务老师提交领用申请', null, null, null);
    const req9HandleT = insertTrace(req9, 'handle', 'pending', 'abnormal', 3, '王班主任', 'headteacher', '班主任处理，部分签收缺32本，未附证据', null, null, null);
    // 海淀校区班主任赵班主任越权尝试处理朝阳校区REQ9
    const req9Block1T = insertTrace(req9, 'handle_blocked', 'abnormal', 'abnormal', 4, '赵班主任', 'headteacher',
      '[拦截-campus_mismatch] 校区不一致：操作人校区=海淀校区，领用单校区=朝阳校区',
      null, null, '校区不一致：操作人校区=海淀校区，领用单校区=朝阳校区');
    insertAuditNote(req9, req9Block1T, 'campus_mismatch', '校区不一致拦截：海淀校区赵班主任尝试处理朝阳校区领用单', 4, '赵班主任');
    // 非指派班主任(如其他朝阳班主任)越权尝试处理
    const req9Block2T = insertTrace(req9, 'handle_blocked', 'abnormal', 'abnormal', 999, '未指派班主任', 'headteacher',
      '[拦截-permission_denied] 越权操作：指派班主任是 ID=3(王班主任)，当前操作人无处理权限',
      null, null, '越权操作：指派班主任是 ID=3(王班主任)，当前操作人无处理权限');
    insertAuditNote(req9, req9Block2T, 'permission_denied', '越权拦截：非指派班主任尝试处理该领用单', 999, '未指派班主任');
    // 朝阳校区校长尝试退回时未填退回意见和补正原因被拦截
    const req9Block3T = insertTrace(req9, 'confirm_blocked', 'abnormal', 'abnormal', 5, '刘校长', 'principal',
      '[拦截-missing_reason] 缺少退回意见：校长退回班主任必须填写退回意见',
      null, null, '缺少退回意见：校长退回班主任必须填写退回意见');
    insertAuditNote(req9, req9Block3T, 'missing_reason', '缺少原因拦截：校长退回时未填写退回意见和补正原因', 5, '刘校长');
    // 班主任尝试在已完成状态重新处理(状态冲突)
    const req9Block4T = insertTrace(req9, 'handle_blocked', 'completed', 'completed', 3, '王班主任', 'headteacher',
      '[拦截-status_conflict] 状态冲突：当前状态=completed，不允许班主任处理，仅允许 pending/abnormal',
      null, null, '状态冲突：当前状态=completed，不允许班主任处理');
    insertAuditNote(req9, req9Block4T, 'status_conflict', '状态冲突拦截：已完成状态下班主任试图重复处理', 3, '王班主任');
    // 校长正常退回
    const req9ReturnT = insertTrace(req9, 'return', 'abnormal', 'abnormal', 5, '刘校长', 'principal',
      '校长退回：签收数量不符且缺少证据，请重新核对',
      '补正签收数量和证据', '签收数量不符且缺少证据，请重新核对',
      '校长退回后已补正重新提交');
    insertAuditNote(req9, req9ReturnT, 'return_principal', '校长退回：签收数量不符且缺少证据，请重新核对', 5, '刘校长');
    // 班主任重新处理但未填补正说明，被拦截
    const req9Block5T = insertTrace(req9, 'handle_blocked', 'abnormal', 'abnormal', 3, '王班主任', 'headteacher',
      '[拦截-missing_reason] 缺少补正原因：校长退回后重新处理必须填写补正说明（针对校长退回意见的回应）',
      null, null, '缺少补正原因：校长退回后重新处理必须填写补正说明');
    insertAuditNote(req9, req9Block5T, 'missing_reason', '缺少补正原因拦截：校长退回后班主任重新处理未填补正说明', 3, '王班主任');
    // 班主任补正后重新处理
    const req9ReHandleT = insertTrace(req9, 'handle', 'abnormal', 'abnormal', 3, '王班主任', 'headteacher',
      '存在异常，待校长确认（校长退回后重新处理）',
      '按校长要求补正了签收说明和学生签字页证据', null,
      '校长退回后已补正重新提交');
    insertAuditNote(req9, req9ReHandleT, 'correction_note', '补正说明（回应校长退回）: 按校长要求补正了签收说明和学生签字页证据', 3, '王班主任');
    insertAttachment(req9, null, 'evidence', '学生签字补正扫描件.pdf', '学生签字补正扫描件.pdf', 204800, 3);
    insertAuditNote(req9, req9ReHandleT, 'attachment', '处理时提交附件: 学生签字补正扫描件.pdf', 3, '王班主任');
    insertAttachment(req9, null, 'evidence', '签收数量核对表.xlsx', '签收数量核对表.xlsx', 86016, 3);
    insertAuditNote(req9, req9ReHandleT, 'attachment', '处理时提交附件: 签收数量核对表.xlsx', 3, '王班主任');

    // REQ10: 校长流转顺序/越权确认拦截样例
    const req10 = insertReq(
      'REQ2024010', '五年级2班秋季教材领用', '海淀校区', '五年级', '2班', 41,
      'pending', 'manual', null, 2, '李老师',
      null, null, now, null, null, dueDate,
      82, 0, 0, '校长试图跳过班主任直接确认，被拦截',
      null, null, null, null
    );
    insertItem(req10, 7, '小学语文三年级上册', '9787107123462', '语文', '五年级', 41, 0, 0, 'pending', '', null, null, null);
    insertItem(req10, 8, '小学数学三年级上册', '9787107123463', '数学', '五年级', 41, 0, 0, 'pending', '', null, null, null);
    const req10SubmitT = insertTrace(req10, 'submit', null, 'pending', 2, '李老师', 'teacher', '教务老师提交领用申请（暂未指派班主任）', null, null, null);
    // 朝阳校区校长越权尝试确认海淀校区REQ10
    const req10Block1T = insertTrace(req10, 'confirm_blocked', 'pending', 'pending', 5, '刘校长', 'principal',
      '[拦截-campus_mismatch] 校区不一致：校长校区=朝阳校区，领用单校区=海淀校区',
      null, null, '校区不一致：校长校区=朝阳校区，领用单校区=海淀校区');
    insertAuditNote(req10, req10Block1T, 'campus_mismatch', '校区不一致拦截：朝阳校区刘校长尝试确认海淀校区领用单', 5, '刘校长');
    // 海淀校区陈校长尝试确认，但该单尚未指派班主任处理，被流转顺序拦截
    const req10Block2T = insertTrace(req10, 'confirm_blocked', 'pending', 'pending', 6, '陈校长', 'principal',
      '[拦截-flow_conflict] 流转冲突：该领用单还没有指派班主任处理，校长无法越权确认',
      null, null, '流转冲突：该领用单还没有指派班主任处理，校长无法越权确认');
    insertAuditNote(req10, req10Block2T, 'flow_conflict', '流转顺序拦截：校长试图在班主任处理前直接确认', 6, '陈校长');
    // 班主任退回教务老师时只填退回意见不填补正原因，被拦截（先更新指派）
    db.execute(`
      UPDATE requisitions SET handler_id = 4, handler_name = '赵班主任' WHERE id = ?
    `, [req10]);
    const req10Reassign = insertTrace(req10, 'update', 'pending', 'pending', 2, '李老师', 'teacher', '已指派赵班主任处理', null, null, null);
    const req10Block3T = insertTrace(req10, 'return_blocked', 'pending', 'pending', 4, '赵班主任', 'headteacher',
      '[拦截-missing_reason] 缺少补正原因：班主任退回时必须告诉教务老师具体需要补正什么',
      null, null, '缺少补正原因：班主任退回时必须告诉教务老师具体需要补正什么');
    insertAuditNote(req10, req10Block3T, 'missing_reason', '缺少补正原因拦截：班主任退回只填退回意见不填补正原因', 4, '赵班主任');

    // 导入批次记录
    db.execute(`
      INSERT INTO import_batches (batch_no, filename, total_count, success_count, fail_count, imported_by, remark)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `, ['BATCH2024001', '二年级教材导入.xlsx', 1, 1, 0, 1, '导入成功，存在ISBN差异']);
  }

  await saveDatabase();

  console.log('数据库初始化完成！');
  console.log('演示账号：');
  console.log('  教务老师: teacher1 / 123456 (朝阳校区)');
  console.log('  班主任: headteacher1 / 123456 (朝阳校区)');
  console.log('  校区校长: principal1 / 123456 (朝阳校区)');
  console.log('');
  console.log('演示数据场景：');
  console.log('  REQ2024001: 手工登记-待签收（正常场景，2个证据附件）');
  console.log('  REQ2024002: 批量导入-待签收（带差异字段+1个导入附件）');
  console.log('  REQ2024003: 异常回传-缺货补发中（1个证据+1个补发证据）');
  console.log('  REQ2024004: 签收完成-正常闭环（2个证据附件）');
  console.log('  REQ2024005: 缺证据异常-被校长退回（1个补充证据附件）');
  console.log('  REQ2024006: 逾期异常-超过到期日期（1个逾期催办附件）');
  console.log('  REQ2024007: 退回补正-班主任退回教务老师（1个退回附件）');
  console.log('  REQ2024008: 状态冲突-校长退回重处理（1个退回+1个补发证据）');
  console.log('  REQ2024009: 权限拦截审计-越权/校区/状态冲突/缺补正原因 共5条拦截审计');
  console.log('  REQ2024010: 流转顺序拦截-校长越权确认/跨校区确认/退回缺原因 共3条拦截审计');
  process.exit(0);
};

initDb().catch(err => {
  console.error('初始化失败:', err);
  process.exit(1);
});

const Router = require('koa-router');
const XLSX = require('xlsx');
const fs = require('fs');
const path = require('path');

const router = new Router();

router.post('/requisitions', async (ctx) => {
  const userId = ctx.state.userId;
  const userRole = ctx.state.userRole;
  const db = ctx.state.db;

  if (!userId || userRole !== 'teacher') {
    ctx.status = 403;
    ctx.body = { success: false, message: '只有教务老师可以批量导入' };
    return;
  }

  const file = ctx.request.files?.file;
  if (!file) {
    ctx.status = 400;
    ctx.body = { success: false, message: '请上传文件' };
    return;
  }

  const user = await db.queryOne(
    'SELECT name, campus FROM users WHERE id = ?',
    [userId]
  );

  let workbook;
  try {
    const fileData = fs.readFileSync(file.filepath || file.path);
    workbook = XLSX.read(fileData, { type: 'buffer' });
  } catch (err) {
    ctx.status = 400;
    ctx.body = { success: false, message: '文件解析失败，请检查文件格式' };
    return;
  }

  const sheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json(worksheet, { defval: '' });

  if (rows.length === 0) {
    ctx.status = 400;
    ctx.body = { success: false, message: '文件内容为空' };
    return;
  }

  const dateNow = new Date();
  const batchNo = 'BATCH' + dateNow.getFullYear() +
    String(dateNow.getMonth() + 1).padStart(2, '0') +
    String(Math.floor(Math.random() * 1000)).padStart(3, '0');

  const batchResult = await db.execute(`
    INSERT INTO import_batches (batch_no, filename, total_count, imported_by, remark)
    VALUES (?, ?, ?, ?, ?)
  `, [batchNo, file.originalFilename || file.name, rows.length, userId, '导入处理中']);
  const batchId = batchResult.lastInsertRowid;

  let importAttachmentId = null;
  if (file.filepath || file.path) {
    const attResult = await db.execute(`
      INSERT INTO attachments (requisition_id, type, filename, original_name, file_path, file_size, uploaded_by)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `, [null, 'import', batchNo + '.xlsx', file.originalFilename || file.name,
      file.filepath || file.path, file.size || 0, userId]);
    importAttachmentId = attResult.lastInsertRowid;
  }

  let successCount = 0;
  let failCount = 0;
  const results = [];

  const grouped = {};
  for (const row of rows) {
    const className = row['班级'] || row['class_name'] || row['班级名称'] || '未命名';
    if (!grouped[className]) {
      grouped[className] = { ...row, items: [] };
    }
    grouped[className].items.push(row);
  }

  for (const [groupKey, group] of Object.entries(grouped)) {
    try {
      const grade = group['年级'] || group['grade'] || '';
      const className = group['班级'] || group['class_name'] || group.className || groupKey;
      const studentCount = parseInt(group['学生人数'] || group['student_count'] || 0);
      const title = grade + className + '教材领用';

      const date = new Date();
      const reqNo = 'REQ' + date.getFullYear() + String(date.getMonth() + 1).padStart(2, '0') +
        String(Math.floor(Math.random() * 1000)).padStart(3, '0');

      const importSource = JSON.stringify(group);

      let totalQty = 0;
      const items = [];

      for (const row of group.items) {
        const textbookName = row['教材名称'] || row['textbook_name'] || row['名称'] || '';
        const isbn = row['ISBN'] || row['isbn'] || '';
        const subject = row['科目'] || row['subject'] || '';
        const quantity = parseInt(row['数量'] || row['quantity'] || 0);

        if (!textbookName || quantity <= 0) continue;

        totalQty += quantity;

        let textbook = null;
        if (isbn) {
          textbook = await db.queryOne(
            'SELECT * FROM textbooks WHERE isbn = ?',
            [isbn]
          );
        }
        if (!textbook && textbookName) {
          textbook = await db.queryOne(
            'SELECT * FROM textbooks WHERE name = ?',
            [textbookName]
          );
        }

        const importData = JSON.stringify(row);
        const diffFields = [];

        if (textbook) {
          if (textbook.name !== textbookName && textbookName) {
            diffFields.push({
              field: 'textbook_name',
              label: '教材名称',
              import_value: textbookName,
              system_value: textbook.name
            });
          }
          if (textbook.isbn !== isbn && isbn) {
            diffFields.push({
              field: 'isbn',
              label: 'ISBN',
              import_value: isbn,
              system_value: textbook.isbn
            });
          }
          if (textbook.grade && textbook.grade !== grade && grade) {
            diffFields.push({
              field: 'grade',
              label: '年级',
              import_value: grade,
              system_value: textbook.grade
            });
          }
          if (textbook.subject && textbook.subject !== subject && subject) {
            diffFields.push({
              field: 'subject',
              label: '科目',
              import_value: subject,
              system_value: textbook.subject
            });
          }
        }

        let failReason = null;
        if (textbook && textbook.stock < quantity) {
          failReason = '库存不足，当前库存' + textbook.stock + '本，申请' + quantity + '本';
        }

        items.push({
          textbook_id: textbook ? textbook.id : null,
          textbook_name: textbook ? textbook.name : textbookName,
          isbn: textbook ? textbook.isbn : isbn,
          subject: subject || (textbook ? textbook.subject : ''),
          grade: grade,
          quantity: quantity,
          import_data: importData,
          diff_fields: diffFields.length > 0 ? JSON.stringify(diffFields) : null,
          fail_reason: failReason
        });
      }

      if (items.length === 0) {
        failCount++;
        results.push({ row: className, success: false, message: '无有效教材明细' });
        continue;
      }

      const hasDiff = items.some(i => i.diff_fields);
      const hasFailure = items.some(i => i.fail_reason);
      const diffSummary = items.filter(i => i.diff_fields).map(i => ({
        item: i.textbook_name,
        diffs: i.diff_fields ? JSON.parse(i.diff_fields) : []
      }));

      let reqAuditRemark = null;
      if (hasDiff) {
        reqAuditRemark = '导入数据与系统数据存在差异';
      }
      if (hasFailure) {
        reqAuditRemark = (reqAuditRemark ? reqAuditRemark + '；' : '') + '部分教材库存不足';
      }

      const reqResult = await db.execute(`
        INSERT INTO requisitions (
          requisition_no, title, campus, grade, class_name, student_count,
          status, source, batch_no, submitter_id, submitter_name,
          submit_time, total_quantity, import_source_data, remark,
          diff_fields, audit_remark
        ) VALUES (?, ?, ?, ?, ?, ?, 'pending', 'import', ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [
        reqNo, title, user.campus, grade, className, studentCount,
        batchNo, userId, user.name,
        new Date().toISOString(), totalQty, importSource, '批量导入',
        hasDiff ? JSON.stringify(diffSummary) : null,
        reqAuditRemark
      ]);

      const reqId = reqResult.lastInsertRowid;

      if (importAttachmentId !== null) {
        await db.execute(`
          INSERT INTO attachments (requisition_id, type, filename, original_name, file_path, file_size, uploaded_by)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `, [reqId, 'import', batchNo + '.xlsx', file.originalFilename || file.name,
          file.filepath || file.path, file.size || 0, userId]);
      }

      for (const item of items) {
        await db.execute(`
          INSERT INTO requisition_items (
            requisition_id, textbook_id, textbook_name, isbn, subject, grade,
            quantity, status, import_data, diff_fields, fail_reason
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)
        `, [
          reqId, item.textbook_id, item.textbook_name,
          item.isbn, item.subject, item.grade,
          item.quantity, item.import_data, item.diff_fields, item.fail_reason
        ]);
      }

      const traceId = await db.execute(`
        INSERT INTO process_traces (
          requisition_id, action, from_status, to_status,
          operator_id, operator_name, operator_role, comment,
          audit_remark
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [reqId, 'import', null, 'pending', userId, user.name, 'teacher', '批量导入生成领用单', reqAuditRemark]);

      if (hasDiff) {
        await db.execute(`
          INSERT INTO audit_notes (requisition_id, trace_id, type, content, operator_id, operator_name)
          VALUES (?, ?, 'import_diff', ?, ?, ?)
        `, [reqId, traceId.lastInsertRowid, '导入数据与系统数据存在差异，请核对', userId, user.name]);
      }

      if (hasFailure) {
        const failItems = items.filter(i => i.fail_reason);
        await db.execute(`
          INSERT INTO audit_notes (requisition_id, trace_id, type, content, operator_id, operator_name)
          VALUES (?, ?, 'stock_shortage', ?, ?, ?)
        `, [reqId, traceId.lastInsertRowid,
          '库存不足: ' + failItems.map(i => i.textbook_name + '(' + i.fail_reason + ')').join('; '),
          userId, user.name]);
      }

      if (importAttachmentId !== null) {
        await db.execute(`
          INSERT INTO audit_notes (requisition_id, trace_id, type, content, operator_id, operator_name)
          VALUES (?, ?, 'attachment', ?, ?, ?)
        `, [reqId, traceId.lastInsertRowid,
          '导入文件: ' + (file.originalFilename || file.name),
          userId, user.name]);
      }

      successCount++;
      results.push({ row: className, success: true, requisition_no: reqNo });
    } catch (err) {
      failCount++;
      results.push({ row: groupKey, success: false, message: err.message });
    }
  }

  await db.execute(`
    UPDATE import_batches SET
      success_count = ?, fail_count = ?, remark = ?
    WHERE id = ?
  `, [successCount, failCount, '成功' + successCount + '条，失败' + failCount + '条', batchId]);

  ctx.body = {
    success: true,
    data: {
      batch_no: batchNo,
      total: rows.length,
      success: successCount,
      fail: failCount,
      results
    },
    message: '导入完成，成功' + successCount + '条，失败' + failCount + '条'
  };
});

router.get('/batches', async (ctx) => {
  const { page = 1, pageSize = 20 } = ctx.query;
  const offset = (page - 1) * pageSize;

  const list = await ctx.state.db.query(`
    SELECT * FROM import_batches
    ORDER BY id DESC
    LIMIT ? OFFSET ?
  `, [parseInt(pageSize), offset]);

  const { total } = await ctx.state.db.queryOne(
    'SELECT COUNT(*) as total FROM import_batches',
    []
  );

  ctx.body = {
    success: true,
    data: {
      list,
      total,
      page: parseInt(page),
      pageSize: parseInt(pageSize)
    }
  };
});

module.exports = router;

import { Hono } from 'hono';
import { ensureDb, dbPrepare, saveDb } from './_db-helper.js';

export const batchRoutes = new Hono();

const VALID_STATUSES = ['待签收', '异常回传', '签收完成'];
const VALID_CATEGORIES = ['公共巡检', '隐患整改', '复查关闭'];
const ROLE_NAMES = { customer_service: '客服管家', maintenance_supervisor: '维修主管', project_manager: '项目经理' };
const ALLOWED_IMPORT_ROLES = ['customer_service', 'maintenance_supervisor'];

function getOperator(c) {
  return {
    username: c.req.header('X-Username') || 'system',
    role: c.req.header('X-Role') || 'customer_service',
    name: decodeURIComponent(c.req.header('X-Name') || '') || '系统用户'
  };
}

function addAuditTrail(db, orderId, action, fromStatus, toStatus, operator, remark, oldVersion, newVersion) {
  const s = dbPrepare(db, `
    INSERT INTO audit_trails (order_id, action, from_status, to_status, operator, operator_role, remark, old_version, new_version)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  s.run(orderId, action, fromStatus || null, toStatus || null,
    operator.username, operator.role, remark || null,
    oldVersion || null, newVersion || null);
  s.free();
}

function addBatchAudit(db, batchId, action, operator, remark) {
  const s = dbPrepare(db, `
    INSERT INTO batch_audits (batch_id, action, operator, operator_role, remark)
    VALUES (?, ?, ?, ?, ?)
  `);
  s.run(batchId, action, operator.username, operator.role, remark || null);
  s.free();
}

function generateOrderNo() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const rand = String(Math.floor(Math.random() * 9000) + 1000);
  return `XJZG${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}${rand}`;
}

function generateBatchNo() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const rand = String(Math.floor(Math.random() * 900) + 100);
  return `BATCH${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}${pad(d.getHours())}${pad(d.getMinutes())}${rand}`;
}

function classifyFailType(errors) {
  const joined = errors.join('；');
  if (joined.includes('越权 -')) return '越权';
  if (joined.includes('缺证据 -') || joined.includes('不可缺证据')) return '缺证据';
  if (joined.includes('批次内重复单号')) return '状态冲突';
  if (joined.includes('旧版本 -') || joined.includes('已存在，属旧版本')) return '旧版本';
  if (joined.includes('非法状态 -') || joined.includes('状态冲突')) return '状态冲突';
  return '校验失败';
}

function validateImportRow(row, index, existingOrderNos, operatorRole) {
  const errors = [];
  const lineNo = index + 1;

  if (!ALLOWED_IMPORT_ROLES.includes(operatorRole)) {
    const roleName = ROLE_NAMES[operatorRole] || operatorRole;
    return {
      errors: [`第${lineNo}行：越权 - ${roleName} 无权批量导入巡检整改单`],
      fail_type: '越权'
    };
  }

  if (!row.title || !String(row.title).trim()) {
    errors.push(`第${lineNo}行：整改单标题（title）不能为空`);
  }
  if (row.status && !VALID_STATUSES.includes(row.status)) {
    errors.push(`第${lineNo}行：非法状态 - 状态必须为 [${VALID_STATUSES.join('/')}]，当前值：${row.status}`);
  }
  if (row.category && !VALID_CATEGORIES.includes(row.category)) {
    errors.push(`第${lineNo}行：类别必须为 [${VALID_CATEGORIES.join('/')}]，当前值：${row.category}`);
  }
  if (row.category === '隐患整改' && !String(row.hidden_danger_summary || '').trim()) {
    errors.push(`第${lineNo}行：缺证据 - 类别为 [隐患整改] 时，隐患摘要（hidden_danger_summary）不可缺证据`);
  }
  if (row.category === '公共巡检' && !String(row.evidence_summary || '').trim()) {
    errors.push(`第${lineNo}行：缺证据 - 类别为 [公共巡检] 时，证据摘要（evidence_summary）不可缺证据`);
  }
  if (row.category === '复查关闭' && !String(row.recheck_summary || '').trim()) {
    errors.push(`第${lineNo}行：缺证据 - 类别为 [复查关闭] 时，复查摘要（recheck_summary）不可缺证据`);
  }
  if (row.order_no && existingOrderNos.has(row.order_no)) {
    errors.push(`第${lineNo}行：旧版本 - 整改单号 [${row.order_no}] 已存在，属旧版本/重复单号冲突`);
  }
  if (row.status === '签收完成' && (!String(row.evidence_summary || '').trim() || !String(row.recheck_summary || '').trim())) {
    errors.push(`第${lineNo}行：缺证据 - 状态为 [签收完成] 时，证据摘要和复查摘要均不可缺证据`);
  }

  const fail_type = errors.length > 0 ? classifyFailType(errors) : null;
  return { errors, fail_type };
}

batchRoutes.post('/import', async (c) => {
  const { db } = await ensureDb();
  const op = getOperator(c);
  const body = await c.req.json();
  const { items = [], remark } = body;

  if (!Array.isArray(items) || items.length === 0) {
    return c.json({ code: 400, message: '批量导入数据不能为空' }, 400);
  }
  if (items.length > 500) {
    return c.json({ code: 400, message: '单次批量导入不能超过500条' }, 400);
  }

  const batch_no = generateBatchNo();
  const iBatch = dbPrepare(db, `
    INSERT INTO batch_imports (batch_no, imported_by, total_count, success_count, fail_count)
    VALUES (?, ?, ?, 0, 0)
  `);
  const batchR = iBatch.run(batch_no, op.username, items.length);
  iBatch.free();
  const batchId = batchR.lastInsertRowid;

  addBatchAudit(db, batchId, '批量导入开始', op, remark || `共导入 ${items.length} 条巡检整改单`);

  const sOrders = dbPrepare(db, 'SELECT order_no FROM inspection_orders');
  const existingOrderNos = new Set(sOrders.all().map(r => r.order_no));
  sOrders.free();
  const batchOrderNos = new Set();

  const iItem = dbPrepare(db, `
    INSERT INTO batch_import_items (batch_id, row_index, order_no, success, fail_reason, fail_type, operator_role, order_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const iOrder = dbPrepare(db, `
    INSERT INTO inspection_orders
    (order_no, title, description, location, category, status, current_handler, version, created_by, evidence_summary, hidden_danger_summary, recheck_summary, audit_remark)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?)
  `);

  let successCount = 0;
  let failCount = 0;
  const results = [];

  try {
    for (let index = 0; index < items.length; index++) {
      const row = items[index];
      const { errors, fail_type } = validateImportRow(row, index, existingOrderNos, op.role);
      const rowOrderNo = row.order_no && String(row.order_no).trim() ? row.order_no : null;

      if (rowOrderNo) {
        if (batchOrderNos.has(rowOrderNo)) {
          errors.push(`第${index + 1}行：状态冲突 - 批次内重复单号 [${rowOrderNo}]`);
        }
        batchOrderNos.add(rowOrderNo);
      }

      const finalFailType = errors.length > 0 ? (fail_type || classifyFailType(errors)) : null;

      if (errors.length > 0) {
        failCount++;
        iItem.run(batchId, index, rowOrderNo, 0, errors.join('；'), finalFailType, op.role, null);
        results.push({ row_index: index, success: false, order_no: rowOrderNo, fail_reason: errors.join('；'), fail_type: finalFailType });
        continue;
      }

      const finalOrderNo = rowOrderNo || generateOrderNo();
      try {
        const status = row.status || '待签收';
        const category = row.category || '公共巡检';

        const orderR = iOrder.run(
          finalOrderNo,
          (row.title || '').trim(),
          row.description || null,
          row.location || null,
          category,
          status,
          row.current_handler || op.username,
          op.username,
          row.evidence_summary || null,
          row.hidden_danger_summary || null,
          row.recheck_summary || null,
          row.audit_remark || remark || null
        );

        const orderId = orderR.lastInsertRowid;
        iItem.run(batchId, index, finalOrderNo, 1, null, null, op.role, orderId);
        addAuditTrail(db, orderId, '批量导入', null, status, op, `批次号 [${batch_no}] 第${index + 1}行导入`, null, 1);

        successCount++;
        existingOrderNos.add(finalOrderNo);
        results.push({ row_index: index, success: true, order_no: finalOrderNo, order_id: orderId });
      } catch (e) {
        failCount++;
        const catchFailType = (e.message || '').includes('UNIQUE') || (e.message || '').includes('unique') ? '旧版本' : '校验失败';
        const reason = catchFailType === '旧版本'
          ? `第${index + 1}行：旧版本/重复单号冲突 - ${e.message}`
          : `第${index + 1}行：${e.message}`;
        iItem.run(batchId, index, finalOrderNo, 0, reason, catchFailType, op.role, null);
        results.push({ row_index: index, success: false, order_no: finalOrderNo, fail_reason: reason, fail_type: catchFailType });
      }
    }

    const uBatch = dbPrepare(db, 'UPDATE batch_imports SET success_count = ?, fail_count = ? WHERE id = ?');
    uBatch.run(successCount, failCount, batchId);
    uBatch.free();

    addBatchAudit(db, batchId, '批量导入完成', op, `成功${successCount}条，失败${failCount}条`);
    saveDb();
  } catch (e) {
    addBatchAudit(db, batchId, '批量导入异常回滚', op, e.message || '未知错误');
    saveDb();
    iItem.free();
    iOrder.free();
    return c.json({ code: 500, message: `批量导入事务失败：${e.message}` }, 500);
  }

  iItem.free();
  iOrder.free();

  return c.json({
    code: 0,
    message: `批量导入完成：成功 ${successCount} 条，失败 ${failCount} 条`,
    data: {
      batch_id: batchId,
      batch_no,
      total_count: items.length,
      success_count: successCount,
      fail_count: failCount,
      results
    }
  });
});

batchRoutes.get('/', async (c) => {
  const { db } = await ensureDb();
  const { page = '1', size = '20', keyword, operator_role, fail_type } = c.req.query();
  const pageNum = parseInt(page) || 1;
  const pageSize = parseInt(size) || 20;
  const offset = (pageNum - 1) * pageSize;

  let where = [];
  let params = [];
  if (keyword) {
    where.push('(batch_no LIKE ? OR imported_by LIKE ?)');
    const kw = `%${keyword}%`;
    params.push(kw, kw);
  }
  if (operator_role) {
    where.push(`id IN (SELECT DISTINCT batch_id FROM batch_import_items WHERE operator_role = ?)`);
    params.push(operator_role);
  }
  if (fail_type) {
    where.push(`id IN (SELECT DISTINCT batch_id FROM batch_import_items WHERE fail_type = ?)`);
    params.push(fail_type);
  }
  const whereClause = where.length ? 'WHERE ' + where.join(' AND ') : '';

  const sT = dbPrepare(db, `SELECT COUNT(*) as c FROM batch_imports ${whereClause}`);
  const total = sT.get(...params)?.c || 0;
  sT.free();
  const sL = dbPrepare(db, `SELECT * FROM batch_imports ${whereClause} ORDER BY id DESC LIMIT ? OFFSET ?`);
  const list = sL.all(...params, pageSize, offset);
  sL.free();

  return c.json({ code: 0, data: { list, total, page: pageNum, size: pageSize } });
});

batchRoutes.get('/:id', async (c) => {
  const { db } = await ensureDb();
  const id = parseInt(c.req.param('id'));
  const sB = dbPrepare(db, 'SELECT * FROM batch_imports WHERE id = ?');
  const batch = sB.get(id);
  sB.free();
  if (!batch) return c.json({ code: 404, message: '批次不存在' }, 404);
  const sI = dbPrepare(db, `
    SELECT bi.*, io.status as order_status, io.current_handler, io.version
    FROM batch_import_items bi
    LEFT JOIN inspection_orders io ON bi.order_id = io.id
    WHERE bi.batch_id = ? ORDER BY bi.row_index
  `);
  const items = sI.all(id);
  sI.free();
  return c.json({ code: 0, data: { ...batch, items } });
});

batchRoutes.get('/:id/failures', async (c) => {
  const { db } = await ensureDb();
  const id = parseInt(c.req.param('id'));
  const s = dbPrepare(db, `SELECT * FROM batch_import_items WHERE batch_id = ? AND success = 0 ORDER BY row_index`);
  const items = s.all(id);
  s.free();
  return c.json({ code: 0, data: items });
});

import { Hono } from 'hono';
import { getDb } from '../db/index.js';

const app = new Hono();

function generateBatchNo(db) {
  const now = new Date();
  const dateStr = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  const last = db.prepare(
    "SELECT batch_no FROM batch_imports WHERE batch_no LIKE ? ORDER BY id DESC LIMIT 1"
  ).get(`BI-${dateStr}-%`);
  let seq = 1;
  if (last) {
    seq = parseInt(last.batch_no.split('-')[2]) + 1;
  }
  return `BI-${dateStr}-${String(seq).padStart(4, '0')}`;
}

function generateOrderNo(db) {
  const year = new Date().getFullYear();
  const last = db.prepare(
    "SELECT order_no FROM requisitions WHERE order_no LIKE ? ORDER BY id DESC LIMIT 1"
  ).get(`RQ-${year}-%`);
  let seq = 1;
  if (last) {
    seq = parseInt(last.order_no.split('-')[2]) + 1;
  }
  return `RQ-${year}-${String(seq).padStart(4, '0')}`;
}

app.post('/import', async (c) => {
  const db = getDb();
  const user = c.get('user');
  if (user.role !== '收样员') {
    return c.json({ error: `权限不足：${user.role}不能批量导入领用单，仅收样员可导入` }, 403);
  }
  const items = await c.req.json();

  if (!Array.isArray(items) || items.length === 0) {
    return c.json({ error: '请提供要导入的领用单数据数组' }, 400);
  }

  const batchNo = generateBatchNo(db);
  let successCount = 0;
  let failCount = 0;
  const details = [];

  const doImport = db.transaction(() => {
    const batchInfo = db.prepare(
      'INSERT INTO batch_imports (batch_no, total_count, operator_id) VALUES (?, ?, ?)'
    ).run(batchNo, items.length, user.id);
    const batchId = batchInfo.lastInsertRowid;

    const insertDetail = db.prepare(
      'INSERT INTO batch_import_details (batch_id, requisition_id, row_data, validation_result, error_message, status) VALUES (?, ?, ?, ?, ?, ?)'
    );

    for (const item of items) {
      const { reagent_name, reagent_spec, quantity, unit, purpose, responsible_person, priority, deadline } = item;
      const errors = [];

      if (!reagent_name) errors.push('试剂名称不能为空');
      if (!reagent_spec) errors.push('试剂规格不能为空');
      if (!quantity || quantity <= 0) errors.push('数量必须大于0');
      if (!unit) errors.push('单位不能为空');

      if (reagent_name && reagent_spec) {
        const inv = db.prepare('SELECT * FROM inventory WHERE reagent_name = ? AND reagent_spec = ?').get(reagent_name, reagent_spec);
        if (!inv) {
          errors.push('试剂不在库存中');
        } else if (quantity && inv.stock_quantity < quantity) {
          errors.push(`库存不足（当前库存：${inv.stock_quantity}）`);
        }
      }

      const rowData = JSON.stringify(item);

      if (errors.length > 0) {
        failCount++;
        insertDetail.run(batchId, null, rowData, '校验失败', errors.join('；'), '导入失败');
        details.push({ row_data: item, result: '校验失败', error: errors.join('；'), requisition_id: null });
      } else {
        const orderNo = generateOrderNo(db);
        const reqInfo = db.prepare(
          `INSERT INTO requisitions (order_no, reagent_name, reagent_spec, quantity, unit, purpose, applicant_id, responsible_person, priority, deadline) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(orderNo, reagent_name, reagent_spec, quantity, unit, purpose || null, user.id, responsible_person || null, priority || '普通', deadline || null);
        const requisitionId = reqInfo.lastInsertRowid;

        const insertAudit = db.prepare(
          'INSERT INTO audit_trails (requisition_id, action, from_status, to_status, operator_id, operator_name, remark) VALUES (?, ?, ?, ?, ?, ?, ?)'
        );
        insertAudit.run(requisitionId, '批量导入创建', null, '待提交', user.id, user.name, `批量导入 ${batchNo}`);

        successCount++;
        insertDetail.run(batchId, requisitionId, rowData, '校验通过', null, '已导入');
        details.push({ row_data: item, result: '校验通过', error: null, requisition_id: requisitionId, order_no: orderNo });
      }
    }

    let batchStatus;
    if (successCount === items.length) batchStatus = '已完成';
    else if (failCount === items.length) batchStatus = '全部失败';
    else batchStatus = '部分成功';

    db.prepare(
      'UPDATE batch_imports SET success_count = ?, fail_count = ?, status = ? WHERE id = ?'
    ).run(successCount, failCount, batchStatus, batchId);
  });

  doImport();

  return c.json({
    batch_no: batchNo,
    total: items.length,
    success: successCount,
    fail: failCount,
    details
  }, 201);
});

app.get('/', (c) => {
  const db = getDb();
  const user = c.get('user');
  const { page = '1', pageSize = '20' } = c.req.query();
  const p = Number(page);
  const ps = Number(pageSize);
  const conditions = [];
  const params = [];

  let scope_note = null;
  if (user.role === '收样员') {
    conditions.push('b.operator_id = ?');
    params.push(user.id);
    scope_note = '仅显示我创建的批量导入批次';
  } else {
    scope_note = '显示全部批量导入批次';
  }

  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';
  const total = db.prepare(`SELECT COUNT(*) as cnt FROM batch_imports b ${where}`).get(...params).cnt;
  const list = db.prepare(
    `SELECT b.*, u.name as operator_name FROM batch_imports b LEFT JOIN users u ON b.operator_id = u.id ${where} ORDER BY b.created_at DESC LIMIT ? OFFSET ?`
  ).all(...params, ps, (p - 1) * ps);

  return c.json({ list, total, page: p, pageSize: ps, scope: user.role, scope_note });
});

app.get('/:batchId', (c) => {
  const db = getDb();
  const user = c.get('user');
  const batchId = Number(c.req.param('batchId'));
  const batch = db.prepare(
    'SELECT b.*, u.name as operator_name FROM batch_imports b LEFT JOIN users u ON b.operator_id = u.id WHERE b.id = ?'
  ).get(batchId);
  if (!batch) return c.json({ error: '批次不存在' }, 404);

  if (user.role === '收样员' && batch.operator_id !== user.id) {
    return c.json({ error: '权限不足：收样员只能查看自己创建的批次' }, 403);
  }

  const details = db.prepare(`
    SELECT d.*, r.order_no, r.status as requisition_status, r.exception_tag, r.applicant_id,
           u.name as applicant_name, r.current_handler_id, u2.name as current_handler_name
    FROM batch_import_details d
    LEFT JOIN requisitions r ON d.requisition_id = r.id
    LEFT JOIN users u ON r.applicant_id = u.id
    LEFT JOIN users u2 ON r.current_handler_id = u2.id
    WHERE d.batch_id = ? ORDER BY d.id ASC
  `).all(batchId);
  return c.json({ batch, details });
});

app.get('/:batchId/audit', (c) => {
  const db = getDb();
  const user = c.get('user');
  const batchId = Number(c.req.param('batchId'));
  const batch = db.prepare('SELECT * FROM batch_imports WHERE id = ?').get(batchId);
  if (!batch) return c.json({ error: '批次不存在' }, 404);

  if (user.role === '收样员' && batch.operator_id !== user.id) {
    return c.json({ error: '权限不足：收样员只能查看自己创建的批次审计' }, 403);
  }

  const details = db.prepare('SELECT requisition_id FROM batch_import_details WHERE batch_id = ? AND requisition_id IS NOT NULL').all(batchId);
  if (details.length === 0) return c.json({ auditTrails: [] });

  const ids = details.map(d => d.requisition_id);
  const placeholders = ids.map(() => '?').join(',');
  const auditTrails = db.prepare(
    `SELECT a.*, r.order_no FROM audit_trails a LEFT JOIN requisitions r ON a.requisition_id = r.id WHERE a.requisition_id IN (${placeholders}) ORDER BY a.created_at DESC`
  ).all(...ids);
  return c.json({ auditTrails });
});

export default app;

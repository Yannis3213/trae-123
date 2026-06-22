import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { cors } from 'hono/cors';
import { initDb, runSql, queryOne, queryAll } from './db';
import type { 
  CheckinRecord, BaggageItem, ProcessingRecord, Attachment, AuditNote, User,
  OverallStatus, HandlerRole, ActionType
} from './types';

initDb();

const app = new Hono();

const FRONTEND_PORT = 3006;
const BACKEND_PORT = 8006;
const CORS_WHITELIST = [
  `http://localhost:${FRONTEND_PORT}`,
  `http://127.0.0.1:${FRONTEND_PORT}`,
];

app.use('*', cors({
  origin: (origin) => {
    if (CORS_WHITELIST.includes(origin) || !origin) {
      return origin;
    }
    return CORS_WHITELIST[0];
  },
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization'],
  credentials: true,
}));

function snakeToCamel(str: string): string {
  return str.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
}

function transformRow<T>(row: Record<string, any>): T {
  if (!row) return row as T;
  const result: Record<string, any> = {};
  for (const key of Object.keys(row)) {
    result[snakeToCamel(key)] = row[key];
  }
  return result as T;
}

function transformRows<T>(rows: Record<string, any>[]): T[] {
  return rows.map(row => transformRow<T>(row));
}

app.get('/api/health', (c) => {
  return c.json({ status: 'ok', message: '航空地服值机记录系统 API 运行正常' });
});

app.post('/api/auth/login', async (c) => {
  const { username, password } = await c.req.json();
  const row = queryOne(
    'SELECT id, username, real_name, role FROM users WHERE username = ? AND password = ?',
    [username, password]
  );
  
  if (!row) {
    return c.json({ success: false, message: '用户名或密码错误' }, 401);
  }
  
  const user = transformRow<User>(row);
  return c.json({ success: true, user });
});

app.get('/api/users', (c) => {
  const rows = queryAll('SELECT id, username, real_name, role FROM users ORDER BY id');
  return c.json(transformRows<User>(rows));
});

app.get('/api/checkin-records', (c) => {
  const role = c.req.query('role');
  const status = c.req.query('status');
  const keyword = c.req.query('keyword');
  
  let sql = 'SELECT * FROM checkin_records WHERE is_deleted = 0';
  const params: any[] = [];
  
  if (role) {
    sql += ' AND current_handler_role = ?';
    params.push(role);
  }
  
  if (status) {
    sql += ' AND overall_status = ?';
    params.push(status);
  }
  
  if (keyword) {
    sql += ' AND (passenger_name LIKE ? OR record_no LIKE ? OR flight_no LIKE ?)';
    const kw = `%${keyword}%`;
    params.push(kw, kw, kw);
  }
  
  sql += ' ORDER BY updated_at DESC';
  
  const rows = queryAll(sql, params);
  return c.json(transformRows<CheckinRecord>(rows));
});

app.get('/api/checkin-records/stats', (c) => {
  const role = c.req.query('role');
  
  let whereClause = 'WHERE is_deleted = 0';
  const params: any[] = [];
  
  if (role) {
    whereClause += ' AND current_handler_role = ?';
    params.push(role);
  }
  
  const rows = queryAll(
    `SELECT overall_status, COUNT(*) as count FROM checkin_records ${whereClause} GROUP BY overall_status`,
    params
  ) as { overall_status: string; count: number }[];
  
  const stats: Record<string, number> = {
    pending_correction: 0,
    pending_baggage_verify: 0,
    pending_review: 0,
    reviewing: 0,
    completed: 0,
    returned_correction: 0,
    timeout: 0,
    status_conflict: 0,
  };
  
  rows.forEach(r => {
    stats[r.overall_status] = r.count;
  });
  
  return c.json(stats);
});

app.get('/api/checkin-records/:id', (c) => {
  const id = Number(c.req.param('id'));
  const row = queryOne('SELECT * FROM checkin_records WHERE id = ? AND is_deleted = 0', [id]);
  
  if (!row) {
    return c.json({ error: '记录不存在' }, 404);
  }
  
  const record = transformRow<CheckinRecord>(row);
  
  const baggageRows = queryAll('SELECT * FROM baggage_items WHERE checkin_record_id = ? ORDER BY id', [id]);
  const processingRows = queryAll('SELECT * FROM processing_records WHERE checkin_record_id = ? ORDER BY id DESC', [id]);
  const attachmentRows = queryAll('SELECT * FROM attachments WHERE checkin_record_id = ? ORDER BY id', [id]);
  const auditRows = queryAll('SELECT * FROM audit_notes WHERE checkin_record_id = ? ORDER BY id DESC', [id]);
  
  return c.json({
    record,
    baggage: transformRows<BaggageItem>(baggageRows),
    processingHistory: transformRows<ProcessingRecord>(processingRows),
    attachments: transformRows<Attachment>(attachmentRows),
    auditNotes: transformRows<AuditNote>(auditRows),
  });
});

app.post('/api/checkin-records', async (c) => {
  const body = await c.req.json();
  const { 
    passengerName, idCardNo, flightNo, departure, destination, departureDate,
    seatNo, gate, boardingTime, handler, handlerRole, baggageItems
  } = body;
  
  const existing = queryOne(
    'SELECT id FROM checkin_records WHERE id_card_no = ? AND flight_no = ? AND departure_date = ? AND is_deleted = 0',
    [idCardNo, flightNo, departureDate]
  );
  
  if (existing) {
    return c.json({ 
      error: '值机记录重复补录拦截',
      reason: '该旅客同一航班同日期已有值机记录，不允许重复录入',
      existingRecordId: existing.id
    }, 409);
  }
  
  const recordNo = `CI${Date.now().toString().slice(-10)}`;
  const hasSeatAndGate = seatNo && gate;
  const hasBaggage = baggageItems && baggageItems.length > 0;
  
  const overallStatus: OverallStatus = hasSeatAndGate ? 'pending_baggage_verify' : 'pending_correction';
  
  const insertSql = `
    INSERT INTO checkin_records 
    (record_no, passenger_name, id_card_no, flight_no, departure, destination, departure_date,
     seat_no, gate, boarding_time, checkin_status, baggage_status, overall_status,
     current_handler_role, last_handler, last_opinion)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;
  
  const result = runSql(insertSql, [
    recordNo, passengerName, idCardNo, flightNo, departure, destination, departureDate,
    seatNo || '', gate || '', boardingTime || '',
    hasSeatAndGate ? 'completed' : 'missing',
    hasBaggage ? 'pending' : 'missing',
    overallStatus,
    'checkin_staff',
    handler,
    hasSeatAndGate ? '值机办理完成，待行李核对' : '值机信息缺项，待补正'
  ]);
  
  const recordId = result.lastInsertRowid;
  
  if (hasBaggage) {
    baggageItems.forEach((b: any) => {
      runSql(
        'INSERT INTO baggage_items (checkin_record_id, baggage_tag, weight, type, is_verified, remark) VALUES (?, ?, ?, ?, 0, ?)',
        [recordId, b.baggageTag, b.weight, b.type || 'checked', b.remark || '']
      );
    });
  }
  
  runSql(
    'INSERT INTO processing_records (checkin_record_id, action, from_status, to_status, handler, handler_role, opinion, evidence, exception_reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [
      recordId, 'create', null, overallStatus,
      handler, handlerRole, 
      hasSeatAndGate ? '值机办理完成' : '值机信息缺项',
      '',
      hasSeatAndGate ? '' : '座位号或登机口缺失'
    ]
  );
  
  return c.json({ id: recordId, recordNo }, 201);
});

app.put('/api/checkin-records/:id/correction', async (c) => {
  const id = Number(c.req.param('id'));
  const body = await c.req.json();
  const { 
    passengerName, idCardNo, flightNo, departure, destination, departureDate,
    seatNo, gate, boardingTime, baggageItems, handler, handlerRole, opinion, evidence, exceptionReason
  } = body;
  
  const existing = queryOne('SELECT * FROM checkin_records WHERE id = ? AND is_deleted = 0', [id]);
  
  if (!existing) {
    return c.json({ error: '记录不存在' }, 404);
  }
  
  if (body.version && body.version !== existing.version) {
    return c.json({
      error: '状态冲突拦截',
      reason: '该记录已被其他用户修改，当前版本与预期版本不一致，请刷新后重试',
      currentVersion: existing.version,
    }, 409);
  }
  
  if (existing.overall_status !== 'pending_correction' && existing.overall_status !== 'returned_correction') {
    return c.json({ error: '当前状态不允许补正操作' }, 400);
  }
  
  const hasSeatAndGate = seatNo && gate;
  const nextStatus: OverallStatus = 'pending_baggage_verify';
  const nextRole: HandlerRole = 'baggage_supervisor';
  
  const updateSql = `
    UPDATE checkin_records SET
      passenger_name = ?, id_card_no = ?, flight_no = ?, departure = ?, destination = ?,
      departure_date = ?, seat_no = ?, gate = ?, boarding_time = ?,
      checkin_status = ?, baggage_status = ?, overall_status = ?,
      current_handler_role = ?, last_handler = ?, last_opinion = ?,
      updated_at = datetime('now'), version = version + 1
    WHERE id = ?
  `;
  
  runSql(updateSql, [
    passengerName, idCardNo, flightNo, departure, destination, departureDate,
    seatNo || '', gate || '', boardingTime || '',
    hasSeatAndGate ? 'completed' : 'missing',
    existing.baggage_status,
    nextStatus,
    nextRole,
    handler,
    opinion || '补正完成，待行李核对',
    id
  ]);
  
  if (baggageItems && baggageItems.length > 0) {
    runSql('DELETE FROM baggage_items WHERE checkin_record_id = ?', [id]);
    baggageItems.forEach((b: any) => {
      runSql(
        'INSERT INTO baggage_items (checkin_record_id, baggage_tag, weight, type, is_verified, remark) VALUES (?, ?, ?, ?, 0, ?)',
        [id, b.baggageTag, b.weight, b.type || 'checked', b.remark || '']
      );
    });
  }
  
  runSql(
    'INSERT INTO processing_records (checkin_record_id, action, from_status, to_status, handler, handler_role, opinion, evidence, exception_reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [
      id, 'correction', existing.overall_status, nextStatus,
      handler, handlerRole, opinion || '', evidence || '', exceptionReason || ''
    ]
  );
  
  return c.json({ success: true, message: '补正成功', nextStatus });
});

app.put('/api/checkin-records/:id/process', async (c) => {
  const id = Number(c.req.param('id'));
  const body = await c.req.json();
  const { handler, handlerRole, opinion, evidence, baggageVerify = true } = body;
  
  const existing = queryOne('SELECT * FROM checkin_records WHERE id = ? AND is_deleted = 0', [id]);
  
  if (!existing) {
    return c.json({ error: '记录不存在' }, 404);
  }
  
  if (body.version && body.version !== existing.version) {
    return c.json({
      error: '状态冲突拦截',
      reason: '该记录已被其他用户修改，当前版本与预期版本不一致，请刷新后重试',
      currentVersion: existing.version,
    }, 409);
  }
  
  if (existing.overall_status !== 'pending_baggage_verify') {
    return c.json({ error: '当前状态不允许办理操作' }, 400);
  }
  
  if (handlerRole !== 'baggage_supervisor') {
    return c.json({ error: '只有行李主管可以执行办理操作' }, 403);
  }
  
  const nextStatus: OverallStatus = 'pending_review';
  const nextRole: HandlerRole = 'station_manager';
  
  const updateSql = `
    UPDATE checkin_records SET
      baggage_status = ?, overall_status = ?,
      current_handler_role = ?, last_handler = ?, last_opinion = ?,
      updated_at = datetime('now'), version = version + 1
    WHERE id = ?
  `;
  
  runSql(updateSql, [
    baggageVerify ? 'verified' : 'missing',
    nextStatus,
    nextRole,
    handler,
    opinion || '行李核对完成，待复核',
    id
  ]);
  
  if (baggageVerify) {
    runSql(
      "UPDATE baggage_items SET is_verified = 1, verified_at = datetime('now'), verified_by = ? WHERE checkin_record_id = ?",
      [handler, id]
    );
  }
  
  runSql(
    'INSERT INTO processing_records (checkin_record_id, action, from_status, to_status, handler, handler_role, opinion, evidence, exception_reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [
      id, 'process', existing.overall_status, nextStatus,
      handler, handlerRole, opinion || '', evidence || '', ''
    ]
  );
  
  return c.json({ success: true, message: '办理成功', nextStatus });
});

app.put('/api/checkin-records/:id/review', async (c) => {
  const id = Number(c.req.param('id'));
  const body = await c.req.json();
  const { handler, handlerRole, opinion, evidence, action, exceptionReason } = body;
  
  const existing = queryOne('SELECT * FROM checkin_records WHERE id = ? AND is_deleted = 0', [id]);
  
  if (!existing) {
    return c.json({ error: '记录不存在' }, 404);
  }
  
  if (body.version && body.version !== existing.version) {
    return c.json({
      error: '状态冲突拦截',
      reason: '该记录已被其他用户修改，当前版本与预期版本不一致，请刷新后重试',
      currentVersion: existing.version,
    }, 409);
  }
  
  if (existing.overall_status !== 'pending_review' && existing.overall_status !== 'reviewing') {
    return c.json({ error: '当前状态不允许复核操作' }, 400);
  }
  
  if (handlerRole !== 'station_manager') {
    return c.json({ error: '只有站点经理可以执行复核操作' }, 403);
  }
  
  let nextStatus: OverallStatus;
  let nextRole: HandlerRole;
  let actionType: ActionType;
  
  if (action === 'approve') {
    nextStatus = 'completed';
    nextRole = 'station_manager';
    actionType = 'complete';
  } else if (action === 'return') {
    nextStatus = 'returned_correction';
    nextRole = 'checkin_staff';
    actionType = 'return';
  } else if (action === 'start') {
    nextStatus = 'reviewing';
    nextRole = 'station_manager';
    actionType = 'review';
  } else {
    return c.json({ error: '无效的复核动作' }, 400);
  }
  
  const updateSql = `
    UPDATE checkin_records SET
      overall_status = ?,
      current_handler_role = ?, last_handler = ?, last_opinion = ?,
      updated_at = datetime('now'), version = version + 1
    WHERE id = ?
  `;
  
  runSql(updateSql, [
    nextStatus,
    nextRole,
    handler,
    opinion || '',
    id
  ]);
  
  runSql(
    'INSERT INTO processing_records (checkin_record_id, action, from_status, to_status, handler, handler_role, opinion, evidence, exception_reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [
      id, actionType, existing.overall_status, nextStatus,
      handler, handlerRole, opinion || '', evidence || '', exceptionReason || ''
    ]
  );
  
  return c.json({ success: true, message: '复核操作成功', nextStatus });
});

app.get('/api/checkin-records/:id/history', (c) => {
  const id = Number(c.req.param('id'));
  
  const recordRow = queryOne(
    'SELECT record_no, version FROM checkin_records WHERE id = ? AND is_deleted = 0',
    [id]
  );
  
  if (!recordRow) {
    return c.json({ error: '记录不存在' }, 404);
  }
  
  const processingRows = queryAll(
    'SELECT pr.* FROM processing_records pr WHERE pr.checkin_record_id = ? ORDER BY pr.id ASC',
    [id]
  );
  
  const auditRows = queryAll(
    'SELECT an.* FROM audit_notes an WHERE an.checkin_record_id = ? ORDER BY an.id ASC',
    [id]
  );
  
  return c.json({
    recordNo: recordRow.record_no,
    currentVersion: recordRow.version,
    processingHistory: transformRows<ProcessingRecord>(processingRows),
    auditNotes: transformRows<AuditNote>(auditRows),
  });
});

app.get('/api/checkin-records/:id/baggage', (c) => {
  const id = Number(c.req.param('id'));
  const rows = queryAll('SELECT * FROM baggage_items WHERE checkin_record_id = ? ORDER BY id', [id]);
  return c.json(transformRows<BaggageItem>(rows));
});

app.post('/api/checkin-records/:id/attachments', async (c) => {
  const id = Number(c.req.param('id'));
  const body = await c.req.json();
  const { fileName, filePath, fileSize, fileType, uploadedBy } = body;
  
  const result = runSql(
    'INSERT INTO attachments (checkin_record_id, file_name, file_path, file_size, file_type, uploaded_by) VALUES (?, ?, ?, ?, ?, ?)',
    [id, fileName, filePath, fileSize || 0, fileType || '', uploadedBy || '']
  );
  
  return c.json({ id: result.lastInsertRowid }, 201);
});

app.get('/api/checkin-records/:id/attachments', (c) => {
  const id = Number(c.req.param('id'));
  const rows = queryAll('SELECT * FROM attachments WHERE checkin_record_id = ? ORDER BY id', [id]);
  return c.json(transformRows<Attachment>(rows));
});

app.delete('/api/attachments/:id', (c) => {
  const id = Number(c.req.param('id'));
  runSql('DELETE FROM attachments WHERE id = ?', [id]);
  return c.json({ success: true });
});

app.post('/api/checkin-records/:id/audit-notes', async (c) => {
  const id = Number(c.req.param('id'));
  const body = await c.req.json();
  const { note, operator, operatorRole } = body;
  
  const result = runSql(
    'INSERT INTO audit_notes (checkin_record_id, note, operator, operator_role) VALUES (?, ?, ?, ?)',
    [id, note, operator, operatorRole]
  );
  
  return c.json({ id: result.lastInsertRowid }, 201);
});

app.get('/api/checkin-records/:id/audit-notes', (c) => {
  const id = Number(c.req.param('id'));
  const rows = queryAll('SELECT * FROM audit_notes WHERE checkin_record_id = ? ORDER BY id DESC', [id]);
  return c.json(transformRows<AuditNote>(rows));
});

app.get('/api/dict/status-list', (c) => {
  return c.json([
    { value: 'pending_correction', label: '待补正', color: 'orange' },
    { value: 'pending_baggage_verify', label: '待行李核对', color: 'blue' },
    { value: 'pending_review', label: '待复核', color: 'purple' },
    { value: 'reviewing', label: '复核中', color: 'purple' },
    { value: 'completed', label: '办结', color: 'green' },
    { value: 'returned_correction', label: '退回补正', color: 'red' },
    { value: 'timeout', label: '超时', color: 'grey' },
    { value: 'status_conflict', label: '状态冲突', color: 'red' },
  ]);
});

app.get('/api/dict/roles', (c) => {
  return c.json([
    { value: 'checkin_staff', label: '值机员' },
    { value: 'baggage_supervisor', label: '行李主管' },
    { value: 'station_manager', label: '站点经理' },
  ]);
});

console.log(`航空地服值机记录系统 API 启动中...`);
console.log(`后端地址: http://localhost:${BACKEND_PORT}`);
console.log(`CORS 白名单: ${CORS_WHITELIST.join(', ')}`);

serve({
  fetch: app.fetch,
  port: BACKEND_PORT,
});

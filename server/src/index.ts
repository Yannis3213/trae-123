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
    seatNo, gate, boardingTime, handler, handlerRole, baggageItems,
    evidence, auditNote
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
  const hasCheckinComplete = seatNo && gate && boardingTime;
  const hasBaggage = baggageItems && baggageItems.length > 0;
  
  let overallStatus: OverallStatus;
  let currentHandlerRole: HandlerRole;
  let checkinStatus: string;
  let baggageStatus: string;
  let lastOpinion: string;
  let exceptionReason: string;
  
  if (hasCheckinComplete && hasBaggage) {
    overallStatus = 'pending_baggage_verify';
    currentHandlerRole = 'baggage_supervisor';
    checkinStatus = 'completed';
    baggageStatus = 'pending';
    lastOpinion = '值机信息完整，行李已登记，待行李主管核对';
    exceptionReason = '';
  } else if (hasCheckinComplete && !hasBaggage) {
    overallStatus = 'pending_correction';
    currentHandlerRole = 'baggage_supervisor';
    checkinStatus = 'completed';
    baggageStatus = 'missing';
    lastOpinion = '值机信息完整，行李缺项，待行李主管补正';
    exceptionReason = '行李托运信息缺项';
  } else if (!hasCheckinComplete && hasBaggage) {
    overallStatus = 'pending_correction';
    currentHandlerRole = 'checkin_staff';
    checkinStatus = 'missing';
    baggageStatus = 'pending';
    lastOpinion = '值机信息缺项，行李已登记，待值机员补正';
    exceptionReason = '座位号、登机口或登机时间缺失';
  } else {
    overallStatus = 'pending_correction';
    currentHandlerRole = 'checkin_staff';
    checkinStatus = 'missing';
    baggageStatus = 'missing';
    lastOpinion = '值机信息和行李信息均缺项，待值机员先补正值机信息';
    exceptionReason = '值机信息和行李托运信息均缺项';
  }
  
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
    checkinStatus,
    baggageStatus,
    overallStatus,
    currentHandlerRole,
    handler,
    lastOpinion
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
  
  const processingResult = runSql(
    'INSERT INTO processing_records (checkin_record_id, action, from_status, to_status, handler, handler_role, opinion, evidence, exception_reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [
      recordId, 'create', null, overallStatus,
      handler, handlerRole, 
      lastOpinion,
      evidence || '',
      exceptionReason
    ]
  );
  const processingRecordId = processingResult.lastInsertRowid;
  
  if (auditNote) {
    runSql(
      'INSERT INTO audit_notes (checkin_record_id, note, operator, operator_role) VALUES (?, ?, ?, ?)',
      [recordId, auditNote, handler, handlerRole]
    );
  }
  
  if (body.attachments && body.attachments.length > 0) {
    body.attachments.forEach((att: any) => {
      runSql(
        'INSERT INTO attachments (checkin_record_id, processing_record_id, file_name, file_path, file_size, file_type, uploaded_by) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [recordId, processingRecordId, att.fileName, att.fileUrl || att.filePath || '', att.size || 0, att.fileType || '', handler]
      );
    });
  }
  
  return c.json({ id: recordId, recordNo, overallStatus, currentHandlerRole }, 201);
});

app.put('/api/checkin-records/:id/correction', async (c) => {
  const id = Number(c.req.param('id'));
  const body = await c.req.json();
  const { 
    passengerName, idCardNo, flightNo, departure, destination, departureDate,
    seatNo, gate, boardingTime, baggageItems, handler, handlerRole, opinion, evidence, exceptionReason, auditNote
  } = body;
  
  const existing = queryOne('SELECT * FROM checkin_records WHERE id = ? AND is_deleted = 0', [id]);
  
  if (!existing) {
    return c.json({ error: '记录不存在' }, 404);
  }
  
  if (!body.version || body.version !== existing.version) {
    return c.json({
      error: '状态冲突拦截',
      reason: '该记录已被其他用户修改，当前版本与预期版本不一致，请刷新后重试',
      currentVersion: existing.version,
    }, 409);
  }
  
  if (existing.overall_status !== 'pending_correction' && existing.overall_status !== 'returned_correction') {
    return c.json({ error: '当前状态不允许补正操作' }, 400);
  }
  
  if (handlerRole !== existing.current_handler_role) {
    const roleLabel = existing.current_handler_role === 'checkin_staff' ? '值机员' : '行李主管';
    return c.json({ 
      error: '角色权限拦截',
      reason: `当前记录应由${roleLabel}处理，当前角色无权限操作`
    }, 403);
  }
  
  const hasCheckinComplete = seatNo && gate && boardingTime;
  const hasBaggageNow = baggageItems && baggageItems.length > 0;
  
  let nextStatus: OverallStatus;
  let nextRole: HandlerRole;
  let nextCheckinStatus: string;
  let nextBaggageStatus: string;
  let autoExceptionReason = '';
  
  if (hasCheckinComplete && hasBaggageNow) {
    nextStatus = 'pending_baggage_verify';
    nextRole = 'baggage_supervisor';
    nextCheckinStatus = 'completed';
    nextBaggageStatus = 'pending';
  } else if (hasCheckinComplete && !hasBaggageNow) {
    nextStatus = 'pending_correction';
    nextRole = 'baggage_supervisor';
    nextCheckinStatus = 'completed';
    nextBaggageStatus = 'missing';
    autoExceptionReason = '行李托运信息仍缺项';
  } else if (!hasCheckinComplete && hasBaggageNow) {
    nextStatus = 'pending_correction';
    nextRole = 'checkin_staff';
    nextCheckinStatus = 'missing';
    nextBaggageStatus = 'pending';
    autoExceptionReason = '值机信息仍缺项';
  } else {
    nextStatus = 'pending_correction';
    nextRole = 'checkin_staff';
    nextCheckinStatus = 'missing';
    nextBaggageStatus = 'missing';
    autoExceptionReason = '值机信息和行李信息仍缺项';
  }
  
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
    nextCheckinStatus,
    nextBaggageStatus,
    nextStatus,
    nextRole,
    handler,
    opinion || (nextStatus === 'pending_baggage_verify' ? '补正完成，待行李核对' : '补正部分信息，仍有缺项待继续处理'),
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
  
  const processingResult = runSql(
    'INSERT INTO processing_records (checkin_record_id, action, from_status, to_status, handler, handler_role, opinion, evidence, exception_reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [
      id, 'correction', existing.overall_status, nextStatus,
      handler, handlerRole, opinion || '', evidence || '', exceptionReason || autoExceptionReason
    ]
  );
  const processingRecordId = processingResult.lastInsertRowid;
  
  if (auditNote) {
    runSql(
      'INSERT INTO audit_notes (checkin_record_id, note, operator, operator_role) VALUES (?, ?, ?, ?)',
      [id, auditNote, handler, handlerRole]
    );
  }
  
  if (body.attachments && body.attachments.length > 0) {
    body.attachments.forEach((att: any) => {
      runSql(
        'INSERT INTO attachments (checkin_record_id, processing_record_id, file_name, file_path, file_size, file_type, uploaded_by) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [id, processingRecordId, att.fileName, att.fileUrl || att.filePath || '', att.size || 0, att.fileType || '', handler]
      );
    });
  }
  
  return c.json({ success: true, message: '补正成功', nextStatus, nextRole });
});

app.put('/api/checkin-records/:id/process', async (c) => {
  const id = Number(c.req.param('id'));
  const body = await c.req.json();
  const { handler, handlerRole, opinion, evidence, baggageVerify = true, exceptionReason, auditNote } = body;
  
  const existing = queryOne('SELECT * FROM checkin_records WHERE id = ? AND is_deleted = 0', [id]);
  
  if (!existing) {
    return c.json({ error: '记录不存在' }, 404);
  }
  
  if (!body.version || body.version !== existing.version) {
    return c.json({
      error: '状态冲突拦截',
      reason: '该记录已被其他用户修改，当前版本与预期版本不一致，请刷新后重试',
      currentVersion: existing.version,
    }, 409);
  }
  
  if (existing.overall_status !== 'pending_baggage_verify') {
    return c.json({ error: '当前状态不允许办理操作' }, 400);
  }
  
  if (handlerRole !== 'baggage_supervisor' || handlerRole !== existing.current_handler_role) {
    return c.json({ 
      error: '角色权限拦截',
      reason: '当前记录应由行李主管处理，当前角色无权限操作'
    }, 403);
  }
  
  const checkinComplete = existing.seat_no && existing.gate && existing.boarding_time;
  const baggageItems = queryAll('SELECT id FROM baggage_items WHERE checkin_record_id = ?', [id]);
  const hasBaggage = baggageItems.length > 0;
  
  let nextStatus: OverallStatus;
  let nextRole: HandlerRole;
  let nextBaggageStatus: string;
  let autoOpinion = '';
  let autoException = '';
  
  if (!baggageVerify) {
    nextBaggageStatus = 'missing';
    if (!checkinComplete) {
      nextStatus = 'pending_correction';
      nextRole = 'checkin_staff';
      autoOpinion = '行李核对发现问题且值机信息有缺项，退回值机员补正';
      autoException = exceptionReason || '行李核对未通过，值机信息也有缺项';
    } else {
      nextStatus = 'pending_correction';
      nextRole = 'baggage_supervisor';
      autoOpinion = '行李核对发现问题，退回行李主管补正';
      autoException = exceptionReason || '行李核对未通过，需重新补正行李信息';
    }
  } else if (!checkinComplete) {
    nextStatus = 'pending_correction';
    nextRole = 'checkin_staff';
    nextBaggageStatus = 'verified';
    autoOpinion = '行李核对通过但值机信息仍有缺项，退回值机员补正';
    autoException = exceptionReason || '值机信息不完整，座位号/登机口/登机时间缺失';
  } else if (!hasBaggage) {
    nextStatus = 'pending_correction';
    nextRole = 'baggage_supervisor';
    nextBaggageStatus = 'missing';
    autoOpinion = '无行李记录，需行李主管补正行李信息';
    autoException = exceptionReason || '行李托运信息缺项';
  } else {
    nextStatus = 'pending_review';
    nextRole = 'station_manager';
    nextBaggageStatus = 'verified';
    autoOpinion = '行李核对完成，待复核';
  }
  
  const updateSql = `
    UPDATE checkin_records SET
      checkin_status = ?, baggage_status = ?, overall_status = ?,
      current_handler_role = ?, last_handler = ?, last_opinion = ?,
      updated_at = datetime('now'), version = version + 1
    WHERE id = ?
  `;
  
  runSql(updateSql, [
    checkinComplete ? 'completed' : 'missing',
    nextBaggageStatus,
    nextStatus,
    nextRole,
    handler,
    opinion || autoOpinion,
    id
  ]);
  
  if (baggageVerify) {
    runSql(
      "UPDATE baggage_items SET is_verified = 1, verified_at = datetime('now'), verified_by = ? WHERE checkin_record_id = ?",
      [handler, id]
    );
  }
  
  const processingResult = runSql(
    'INSERT INTO processing_records (checkin_record_id, action, from_status, to_status, handler, handler_role, opinion, evidence, exception_reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [
      id, 'process', existing.overall_status, nextStatus,
      handler, handlerRole, opinion || '', evidence || '', exceptionReason || autoException
    ]
  );
  const processingRecordId = processingResult.lastInsertRowid;
  
  if (auditNote) {
    runSql(
      'INSERT INTO audit_notes (checkin_record_id, note, operator, operator_role) VALUES (?, ?, ?, ?)',
      [id, auditNote, handler, handlerRole]
    );
  }
  
  if (body.attachments && body.attachments.length > 0) {
    body.attachments.forEach((att: any) => {
      runSql(
        'INSERT INTO attachments (checkin_record_id, processing_record_id, file_name, file_path, file_size, file_type, uploaded_by) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [id, processingRecordId, att.fileName, att.fileUrl || att.filePath || '', att.size || 0, att.fileType || '', handler]
      );
    });
  }
  
  return c.json({ success: true, message: '办理成功', nextStatus, nextRole });
});

app.put('/api/checkin-records/:id/review', async (c) => {
  const id = Number(c.req.param('id'));
  const body = await c.req.json();
  const { handler, handlerRole, opinion, evidence, action, exceptionReason, auditNote, returnType } = body;
  
  const existing = queryOne('SELECT * FROM checkin_records WHERE id = ? AND is_deleted = 0', [id]);
  
  if (!existing) {
    return c.json({ error: '记录不存在' }, 404);
  }
  
  if (!body.version || body.version !== existing.version) {
    return c.json({
      error: '状态冲突拦截',
      reason: '该记录已被其他用户修改，当前版本与预期版本不一致，请刷新后重试',
      currentVersion: existing.version,
    }, 409);
  }
  
  if (existing.overall_status !== 'pending_review' && existing.overall_status !== 'reviewing') {
    return c.json({ error: '当前状态不允许复核操作' }, 400);
  }
  
  if (handlerRole !== 'station_manager' || handlerRole !== existing.current_handler_role) {
    return c.json({ 
      error: '角色权限拦截',
      reason: '当前记录应由站点经理处理，当前角色无权限操作'
    }, 403);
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
    if (returnType === 'baggage_issue') {
      nextRole = 'baggage_supervisor';
    } else {
      nextRole = 'checkin_staff';
    }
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
  
  const returnOpinion = opinion || (returnType === 'baggage_issue' 
    ? '复核退回：行李信息异常，请行李主管补正' 
    : '复核退回：值机信息异常，请值机员补正');
  
  runSql(updateSql, [
    nextStatus,
    nextRole,
    handler,
    action === 'approve' ? (opinion || '复核通过，办结归档') : returnOpinion,
    id
  ]);
  
  const processingResult = runSql(
    'INSERT INTO processing_records (checkin_record_id, action, from_status, to_status, handler, handler_role, opinion, evidence, exception_reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [
      id, actionType, existing.overall_status, nextStatus,
      handler, handlerRole, opinion || '', evidence || '', exceptionReason || ''
    ]
  );
  const processingRecordId = processingResult.lastInsertRowid;
  
  if (auditNote) {
    runSql(
      'INSERT INTO audit_notes (checkin_record_id, note, operator, operator_role) VALUES (?, ?, ?, ?)',
      [id, auditNote, handler, handlerRole]
    );
  }
  
  if (body.attachments && body.attachments.length > 0) {
    body.attachments.forEach((att: any) => {
      runSql(
        'INSERT INTO attachments (checkin_record_id, processing_record_id, file_name, file_path, file_size, file_type, uploaded_by) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [id, processingRecordId, att.fileName, att.fileUrl || att.filePath || '', att.size || 0, att.fileType || '', handler]
      );
    });
  }
  
  return c.json({ success: true, message: '复核操作成功', nextStatus, nextRole });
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

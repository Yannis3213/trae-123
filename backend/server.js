const express = require('express');
const cors = require('cors');
const db = require('./db/database');
const bcrypt = require('bcryptjs');

const app = express();
const PORT = 8006;

app.use(cors({
  origin: ['http://localhost:3006', 'http://127.0.0.1:3006'],
  credentials: true
}));

app.use(express.json());

const roleLabels = {
  registrar: '缺陷处理登记员',
  auditor: '缺陷处理审核主管',
  reviewer: '软件外包项目组复核负责人'
};

const statusLabels = {
  pending_correction: '待补正',
  reviewing: '复核中',
  completed: '办结'
};

const severityLabels = {
  high: '高',
  medium: '中',
  low: '低'
};

const warningLabels = {
  high: '红色预警',
  normal: '黄色预警',
  low: '绿色预警'
};

function getRoleFilter(role) {
  switch (role) {
    case 'registrar':
      return { statuses: ['pending_correction'], handler: null };
    case 'auditor':
      return { statuses: ['reviewing'], handler: 'chenggong' };
    case 'reviewer':
      return { statuses: ['reviewing', 'completed'], handler: null, reviewer: true };
    default:
      return { statuses: [], handler: null };
  }
}

const actionRoleMap = {
  create: ['registrar'],
  submit_review: ['registrar'],
  process: ['auditor'],
  archive: ['reviewer'],
  audit: ['auditor'],
  batch_submit: ['registrar'],
  batch_process: ['auditor'],
  batch_archive: ['reviewer'],
  batch_audit: ['auditor']
};

const actionNameMap = {
  create: '创建',
  submit_review: '提交审核',
  process: '办理',
  archive: '归档',
  audit: '审核',
  batch_submit: '批量提交',
  batch_process: '批量办理',
  batch_archive: '批量归档',
  batch_audit: '批量审核'
};

function validateOperatorPermission(operator, actionType) {
  if (!operator) {
    return { valid: false, message: '缺少操作人信息' };
  }
  
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(operator);
  
  if (!user) {
    return { valid: false, message: '操作人不存在' };
  }
  
  const allowedRoles = actionRoleMap[actionType];
  if (!allowedRoles || !allowedRoles.includes(user.role)) {
    return { 
      valid: false, 
      message: `${roleLabels[user.role]}无权执行${actionNameMap[actionType]}操作` 
    };
  }
  
  return { valid: true, user, role: user.role };
}

function formatDefect(defect) {
  return {
    ...defect,
    status_label: statusLabels[defect.status] || defect.status,
    severity_label: severityLabels[defect.severity] || defect.severity,
    warning_level_label: warningLabels[defect.warning_level] || defect.warning_level
  };
}

app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body;

  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  
  if (!user) {
    return res.status(401).json({ success: false, message: '用户名或密码错误' });
  }

  const isValid = bcrypt.compareSync(password, user.password);
  
  if (!isValid) {
    return res.status(401).json({ success: false, message: '用户名或密码错误' });
  }

  res.json({
    success: true,
    user: {
      id: user.id,
      username: user.username,
      real_name: user.real_name,
      role: user.role,
      role_label: roleLabels[user.role]
    }
  });
});

app.get('/api/defects', (req, res) => {
  const { status, role, keyword, severity, handler, page = 1, pageSize = 10 } = req.query;
  
  let whereClauses = [];
  let params = [];

  if (role) {
    const roleFilter = getRoleFilter(role);
    if (roleFilter.statuses.length > 0) {
      whereClauses.push(`status IN (${roleFilter.statuses.map(() => '?').join(',')})`);
      params.push(...roleFilter.statuses);
    }
    if (roleFilter.handler) {
      whereClauses.push('current_handler = ?');
      params.push(roleFilter.handler);
    }
    if (roleFilter.reviewer) {
      whereClauses.push('(current_handler = ? OR status = ?)');
      params.push('mengxiang', 'completed');
    }
  }

  if (status && status !== 'all') {
    whereClauses.push('status = ?');
    params.push(status);
  }

  if (handler) {
    whereClauses.push('current_handler = ?');
    params.push(handler);
  }

  if (keyword) {
    whereClauses.push('(defect_no LIKE ? OR title LIKE ? OR description LIKE ?)');
    const kw = `%${keyword}%`;
    params.push(kw, kw, kw);
  }

  if (severity && severity !== 'all') {
    whereClauses.push('severity = ?');
    params.push(severity);
  }

  const whereSql = whereClauses.length > 0 ? 'WHERE ' + whereClauses.join(' AND ') : '';
  
  const countResult = db.prepare(`SELECT COUNT(*) as total FROM defect_orders ${whereSql}`).get(...params);
  const total = countResult.total;

  const offset = (page - 1) * pageSize;
  const defects = db.prepare(`
    SELECT * FROM defect_orders ${whereSql}
    ORDER BY created_at DESC
    LIMIT ? OFFSET ?
  `).all(...params, parseInt(pageSize), offset);

  res.json({
    success: true,
    data: defects.map(formatDefect),
    total,
    page: parseInt(page),
    pageSize: parseInt(pageSize)
  });
});

app.get('/api/defects/:id', (req, res) => {
  const { id } = req.params;
  
  const defect = db.prepare('SELECT * FROM defect_orders WHERE id = ?').get(id);
  
  if (!defect) {
    return res.status(404).json({ success: false, message: '缺陷处理单不存在' });
  }

  const audits = db.prepare(`
    SELECT * FROM audit_trails 
    WHERE defect_order_id = ? 
    ORDER BY created_at ASC, id ASC
  `).all(id);

  res.json({
    success: true,
    data: {
      ...formatDefect(defect),
      audits: audits.map(a => ({
        ...a,
        old_status_label: a.old_status ? statusLabels[a.old_status] : null,
        new_status_label: statusLabels[a.new_status] || a.new_status
      }))
    }
  });
});

app.post('/api/defects', (req, res) => {
  const { title, description, severity, module, submitter, due_date, responsible_person } = req.body;

  const permission = validateOperatorPermission(submitter, 'create');
  if (!permission.valid) {
    return res.status(403).json({ success: false, message: permission.message });
  }

  if (!title || !severity || !submitter) {
    return res.status(400).json({ success: false, message: '必填项不能为空' });
  }

  const dateObj = new Date();
  const year = dateObj.getFullYear();
  const month = String(dateObj.getMonth() + 1).padStart(2, '0');
  const countResult = db.prepare("SELECT COUNT(*) as cnt FROM defect_orders WHERE defect_no LIKE ?").get(`DEF-${year}-%`);
  const seqNo = String(countResult.cnt + 1).padStart(3, '0');
  const defectNo = `DEF-${year}-${seqNo}`;

  const warningLevel = severity === 'high' ? 'high' : severity === 'medium' ? 'normal' : 'low';

  const result = db.prepare(`
    INSERT INTO defect_orders 
    (defect_no, title, description, severity, module, status, current_handler, submitter, due_date, responsible_person, warning_level, audit_remark, version)
    VALUES (?, ?, ?, ?, ?, 'pending_correction', ?, ?, ?, ?, ?, '', 1)
  `).run(
    defectNo, title, description || '', severity, module || '', submitter,
    submitter, due_date || null, responsible_person || '', warningLevel
  );

  const defectId = result.lastInsertRowid;

  db.prepare(`
    INSERT INTO audit_trails (defect_order_id, action, old_status, new_status, operator, remark, version)
    VALUES (?, '创建', NULL, 'pending_correction', ?, '创建缺陷处理单', 1)
  `).run(defectId, submitter);

  const defect = db.prepare('SELECT * FROM defect_orders WHERE id = ?').get(defectId);
  
  res.json({
    success: true,
    data: formatDefect(defect),
    message: '缺陷处理单创建成功'
  });
});

app.post('/api/defects/:id/submit-review', (req, res) => {
  const { id } = req.params;
  const { operator, remark } = req.body;

  const permission = validateOperatorPermission(operator, 'submit_review');
  if (!permission.valid) {
    return res.status(403).json({ success: false, message: permission.message });
  }

  const defect = db.prepare('SELECT * FROM defect_orders WHERE id = ?').get(id);
  
  if (!defect) {
    return res.status(404).json({ success: false, message: '缺陷处理单不存在' });
  }

  if (defect.status !== 'pending_correction') {
    return res.status(400).json({ success: false, message: '当前状态不允许提交审核' });
  }

  const newVersion = defect.version + 1;

  db.prepare(`
    UPDATE defect_orders 
    SET status = 'reviewing', current_handler = 'chenggong', version = ?, updated_at = CURRENT_TIMESTAMP, audit_remark = ?
    WHERE id = ?
  `).run(newVersion, remark || defect.audit_remark, id);

  db.prepare(`
    INSERT INTO audit_trails (defect_order_id, action, old_status, new_status, operator, remark, version)
    VALUES (?, '提交审核', 'pending_correction', 'reviewing', ?, ?, ?)
  `).run(id, operator, remark || '信息补正完成，提交审核', newVersion);

  const updated = db.prepare('SELECT * FROM defect_orders WHERE id = ?').get(id);
  
  res.json({
    success: true,
    data: formatDefect(updated),
    message: '提交审核成功'
  });
});

app.post('/api/defects/:id/audit', (req, res) => {
  const { id } = req.params;
  const { operator, result: auditResult, remark } = req.body;

  const permission = validateOperatorPermission(operator, 'audit');
  if (!permission.valid) {
    return res.status(403).json({ success: false, message: permission.message });
  }

  const defect = db.prepare('SELECT * FROM defect_orders WHERE id = ?').get(id);
  
  if (!defect) {
    return res.status(404).json({ success: false, message: '缺陷处理单不存在' });
  }

  if (defect.status !== 'reviewing' || defect.current_handler !== 'chenggong') {
    return res.status(400).json({ success: false, message: '当前状态不允许审核' });
  }

  const newVersion = defect.version + 1;

  if (auditResult === 'pass') {
    db.prepare(`
      UPDATE defect_orders 
      SET current_handler = 'mengxiang', version = ?, updated_at = CURRENT_TIMESTAMP, audit_remark = ?
      WHERE id = ?
    `).run(newVersion, remark || '办理完成，提交复核归档', id);

    db.prepare(`
      INSERT INTO audit_trails (defect_order_id, action, old_status, new_status, operator, remark, version)
      VALUES (?, '审核通过（办理完成）', 'reviewing', 'reviewing', ?, ?, ?)
    `).run(id, operator, remark || '办理完成，提交复核归档', newVersion);
  } else {
    db.prepare(`
      UPDATE defect_orders 
      SET status = 'pending_correction', current_handler = 'zhujun', version = ?, updated_at = CURRENT_TIMESTAMP, audit_remark = ?
      WHERE id = ?
    `).run(newVersion, remark || '需补正信息', id);

    db.prepare(`
      INSERT INTO audit_trails (defect_order_id, action, old_status, new_status, operator, remark, version)
      VALUES (?, '审核驳回', 'reviewing', 'pending_correction', ?, ?, ?)
    `).run(id, operator, remark || '需补正信息', newVersion);
  }

  const updated = db.prepare('SELECT * FROM defect_orders WHERE id = ?').get(id);
  
  res.json({
    success: true,
    data: formatDefect(updated),
    message: auditResult === 'pass' ? '审核通过' : '已驳回'
  });
});

app.post('/api/defects/:id/process', (req, res) => {
  const { id } = req.params;
  const { operator, result: processResult, remark } = req.body;

  const permission = validateOperatorPermission(operator, 'process');
  if (!permission.valid) {
    return res.status(403).json({ success: false, message: permission.message });
  }

  const defect = db.prepare('SELECT * FROM defect_orders WHERE id = ?').get(id);
  
  if (!defect) {
    return res.status(404).json({ success: false, message: '缺陷处理单不存在' });
  }

  if (defect.status !== 'reviewing' || defect.current_handler !== 'chenggong') {
    return res.status(400).json({ success: false, message: '当前状态不允许办理' });
  }

  const newVersion = defect.version + 1;

  if (processResult === 'pass') {
    db.prepare(`
      UPDATE defect_orders 
      SET current_handler = 'mengxiang', version = ?, updated_at = CURRENT_TIMESTAMP, audit_remark = ?
      WHERE id = ?
    `).run(newVersion, remark || '办理完成，提交复核归档', id);

    db.prepare(`
      INSERT INTO audit_trails (defect_order_id, action, old_status, new_status, operator, remark, version)
      VALUES (?, '办理完成', 'reviewing', 'reviewing', ?, ?, ?)
    `).run(id, operator, remark || '办理完成，提交复核归档', newVersion);
  } else {
    db.prepare(`
      UPDATE defect_orders 
      SET status = 'pending_correction', current_handler = 'zhujun', version = ?, updated_at = CURRENT_TIMESTAMP, audit_remark = ?
      WHERE id = ?
    `).run(newVersion, remark || '需补正信息', id);

    db.prepare(`
      INSERT INTO audit_trails (defect_order_id, action, old_status, new_status, operator, remark, version)
      VALUES (?, '办理驳回', 'reviewing', 'pending_correction', ?, ?, ?)
    `).run(id, operator, remark || '需补正信息', newVersion);
  }

  const updated = db.prepare('SELECT * FROM defect_orders WHERE id = ?').get(id);
  
  res.json({
    success: true,
    data: formatDefect(updated),
    message: processResult === 'pass' ? '办理完成，已提交复核归档' : '已驳回，需补正'
  });
});

app.post('/api/defects/:id/archive', (req, res) => {
  const { id } = req.params;
  const { operator, result: archiveResult, remark } = req.body;

  const permission = validateOperatorPermission(operator, 'archive');
  if (!permission.valid) {
    return res.status(403).json({ success: false, message: permission.message });
  }

  const defect = db.prepare('SELECT * FROM defect_orders WHERE id = ?').get(id);
  
  if (!defect) {
    return res.status(404).json({ success: false, message: '缺陷处理单不存在' });
  }

  if (defect.status !== 'reviewing' || defect.current_handler !== 'mengxiang') {
    return res.status(400).json({ success: false, message: '当前状态不允许归档' });
  }

  const newVersion = defect.version + 1;

  if (archiveResult === 'pass') {
    db.prepare(`
      UPDATE defect_orders 
      SET status = 'completed', current_handler = 'mengxiang', version = ?, updated_at = CURRENT_TIMESTAMP, audit_remark = ?, archive_handler = ?, archive_time = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(newVersion, remark || '复核通过，完成归档', operator, id);

    db.prepare(`
      INSERT INTO audit_trails (defect_order_id, action, old_status, new_status, operator, remark, version)
      VALUES (?, '复核归档', 'reviewing', 'completed', ?, ?, ?)
    `).run(id, operator, remark || '复核通过，完成归档', newVersion);
  } else {
    db.prepare(`
      UPDATE defect_orders 
      SET current_handler = 'chenggong', version = ?, updated_at = CURRENT_TIMESTAMP, audit_remark = ?
      WHERE id = ?
    `).run(newVersion, remark || '需重新办理', id);

    db.prepare(`
      INSERT INTO audit_trails (defect_order_id, action, old_status, new_status, operator, remark, version)
      VALUES (?, '打回办理', 'reviewing', 'reviewing', ?, ?, ?)
    `).run(id, operator, remark || '需重新办理', newVersion);
  }

  const updated = db.prepare('SELECT * FROM defect_orders WHERE id = ?').get(id);
  
  res.json({
    success: true,
    data: formatDefect(updated),
    message: archiveResult === 'pass' ? '复核归档完成' : '已打回办理'
  });
});

app.post('/api/defects/batch-submit', (req, res) => {
  const { ids, operator } = req.body;

  const permission = validateOperatorPermission(operator, 'batch_submit');
  if (!permission.valid) {
    return res.status(403).json({ success: false, message: permission.message });
  }

  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    return res.status(400).json({ success: false, message: '请选择要提交的缺陷处理单' });
  }

  const placeholders = ids.map(() => '?').join(',');
  const defects = db.prepare(`
    SELECT * FROM defect_orders 
    WHERE id IN (${placeholders}) AND status = 'pending_correction'
  `).all(...ids);

  let successCount = 0;
  let failCount = 0;
  const results = [];

  const updateStmt = db.prepare(`
    UPDATE defect_orders 
    SET status = 'reviewing', current_handler = 'chenggong', version = version + 1, updated_at = CURRENT_TIMESTAMP
    WHERE id = ? AND status = 'pending_correction'
  `);

  const auditStmt = db.prepare(`
    INSERT INTO audit_trails (defect_order_id, action, old_status, new_status, operator, remark, version)
    VALUES (?, '批量提交审核', 'pending_correction', 'reviewing', ?, '批量提交审核', ?)
  `);

  ids.forEach(id => {
    const defect = defects.find(d => d.id === id);
    if (defect) {
      const result = updateStmt.run(id);
      if (result.changes > 0) {
        auditStmt.run(id, operator, defect.version + 1);
        successCount++;
        results.push({ id, defect_no: defect.defect_no, success: true });
      }
    } else {
      failCount++;
      const d = db.prepare('SELECT defect_no FROM defect_orders WHERE id = ?').get(id);
      results.push({ id, defect_no: d ? d.defect_no : id, success: false, reason: '状态不符合要求' });
    }
  });

  res.json({
    success: true,
    data: {
      success_count: successCount,
      fail_count: failCount,
      total: ids.length,
      results
    },
    message: `批量提交完成：成功 ${successCount} 条，失败 ${failCount} 条`
  });
});

app.post('/api/defects/batch-audit', (req, res) => {
  const { ids, operator, result: auditResult, remark } = req.body;

  const permission = validateOperatorPermission(operator, 'batch_audit');
  if (!permission.valid) {
    return res.status(403).json({ success: false, message: permission.message });
  }

  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    return res.status(400).json({ success: false, message: '请选择要审核的缺陷处理单' });
  }

  const placeholders = ids.map(() => '?').join(',');
  const defects = db.prepare(`
    SELECT * FROM defect_orders 
    WHERE id IN (${placeholders}) AND status = 'reviewing' AND current_handler = 'chenggong'
  `).all(...ids);

  let successCount = 0;
  let failCount = 0;
  const results = [];

  const newStatus = auditResult === 'pass' ? 'reviewing' : 'pending_correction';
  const newHandler = auditResult === 'pass' ? 'mengxiang' : 'zhujun';
  const actionName = auditResult === 'pass' ? '批量审核通过（办理完成）' : '批量审核驳回';
  const remarkText = remark || (auditResult === 'pass' ? '批量办理完成，提交复核归档' : '批量驳回需补正');

  const updateStmt = db.prepare(`
    UPDATE defect_orders 
    SET status = ?, current_handler = ?, version = version + 1, updated_at = CURRENT_TIMESTAMP, audit_remark = ?
    WHERE id = ? AND status = 'reviewing' AND current_handler = 'chenggong'
  `);

  const auditStmt = db.prepare(`
    INSERT INTO audit_trails (defect_order_id, action, old_status, new_status, operator, remark, version)
    VALUES (?, ?, 'reviewing', ?, ?, ?, ?)
  `);

  ids.forEach(id => {
    const defect = defects.find(d => d.id === id);
    if (defect) {
      const result = updateStmt.run(newStatus, newHandler, remarkText, id);
      if (result.changes > 0) {
        auditStmt.run(id, actionName, newStatus, operator, remarkText, defect.version + 1);
        successCount++;
        results.push({ id, defect_no: defect.defect_no, success: true });
      }
    } else {
      failCount++;
      const d = db.prepare('SELECT defect_no FROM defect_orders WHERE id = ?').get(id);
      results.push({ id, defect_no: d ? d.defect_no : id, success: false, reason: '状态不符合要求' });
    }
  });

  res.json({
    success: true,
    data: {
      success_count: successCount,
      fail_count: failCount,
      total: ids.length,
      results
    },
    message: `批量审核完成：成功 ${successCount} 条，失败 ${failCount} 条`
  });
});

app.post('/api/defects/batch-process', (req, res) => {
  const { ids, operator, result: processResult, remark } = req.body;

  const permission = validateOperatorPermission(operator, 'batch_process');
  if (!permission.valid) {
    return res.status(403).json({ success: false, message: permission.message });
  }

  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    return res.status(400).json({ success: false, message: '请选择要办理的缺陷处理单' });
  }

  const placeholders = ids.map(() => '?').join(',');
  const defects = db.prepare(`
    SELECT * FROM defect_orders 
    WHERE id IN (${placeholders}) AND status = 'reviewing' AND current_handler = 'chenggong'
  `).all(...ids);

  let successCount = 0;
  let failCount = 0;
  const results = [];

  const newHandler = processResult === 'pass' ? 'mengxiang' : 'zhujun';
  const newStatus = processResult === 'pass' ? 'reviewing' : 'pending_correction';
  const actionName = processResult === 'pass' ? '批量办理完成' : '批量办理驳回';
  const remarkText = remark || (processResult === 'pass' ? '批量办理完成，提交复核归档' : '批量驳回需补正');

  const updateStmt = db.prepare(`
    UPDATE defect_orders 
    SET status = ?, current_handler = ?, version = version + 1, updated_at = CURRENT_TIMESTAMP, audit_remark = ?
    WHERE id = ? AND status = 'reviewing' AND current_handler = 'chenggong'
  `);

  const auditStmt = db.prepare(`
    INSERT INTO audit_trails (defect_order_id, action, old_status, new_status, operator, remark, version)
    VALUES (?, ?, 'reviewing', ?, ?, ?, ?)
  `);

  ids.forEach(id => {
    const defect = defects.find(d => d.id === id);
    if (defect) {
      const result = updateStmt.run(newStatus, newHandler, remarkText, id);
      if (result.changes > 0) {
        auditStmt.run(id, actionName, newStatus, operator, remarkText, defect.version + 1);
        successCount++;
        results.push({ id, defect_no: defect.defect_no, success: true });
      }
    } else {
      failCount++;
      const d = db.prepare('SELECT defect_no FROM defect_orders WHERE id = ?').get(id);
      results.push({ id, defect_no: d ? d.defect_no : id, success: false, reason: '状态不符合要求' });
    }
  });

  res.json({
    success: true,
    data: {
      success_count: successCount,
      fail_count: failCount,
      total: ids.length,
      results
    },
    message: `批量办理完成：成功 ${successCount} 条，失败 ${failCount} 条`
  });
});

app.post('/api/defects/batch-archive', (req, res) => {
  const { ids, operator, result: archiveResult, remark } = req.body;

  const permission = validateOperatorPermission(operator, 'batch_archive');
  if (!permission.valid) {
    return res.status(403).json({ success: false, message: permission.message });
  }

  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    return res.status(400).json({ success: false, message: '请选择要归档的缺陷处理单' });
  }

  const placeholders = ids.map(() => '?').join(',');
  const defects = db.prepare(`
    SELECT * FROM defect_orders 
    WHERE id IN (${placeholders}) AND status = 'reviewing' AND current_handler = 'mengxiang'
  `).all(...ids);

  let successCount = 0;
  let failCount = 0;
  const results = [];

  const newStatus = archiveResult === 'pass' ? 'completed' : 'reviewing';
  const newHandler = archiveResult === 'pass' ? 'mengxiang' : 'chenggong';
  const actionName = archiveResult === 'pass' ? '批量复核归档' : '批量打回办理';
  const remarkText = remark || (archiveResult === 'pass' ? '批量复核通过，完成归档' : '批量打回需重新办理');

  const updateStmt = db.prepare(`
    UPDATE defect_orders 
    SET status = ?, current_handler = ?, version = version + 1, updated_at = CURRENT_TIMESTAMP, audit_remark = ?, 
        archive_handler = CASE WHEN ? = 'pass' THEN ? ELSE archive_handler END,
        archive_time = CASE WHEN ? = 'pass' THEN CURRENT_TIMESTAMP ELSE archive_time END
    WHERE id = ? AND status = 'reviewing' AND current_handler = 'mengxiang'
  `);

  const auditStmt = db.prepare(`
    INSERT INTO audit_trails (defect_order_id, action, old_status, new_status, operator, remark, version)
    VALUES (?, ?, 'reviewing', ?, ?, ?, ?)
  `);

  ids.forEach(id => {
    const defect = defects.find(d => d.id === id);
    if (defect) {
      const result = updateStmt.run(newStatus, newHandler, remarkText, archiveResult, operator, archiveResult, id);
      if (result.changes > 0) {
        auditStmt.run(id, actionName, newStatus, operator, remarkText, defect.version + 1);
        successCount++;
        results.push({ id, defect_no: defect.defect_no, success: true });
      }
    } else {
      failCount++;
      const d = db.prepare('SELECT defect_no FROM defect_orders WHERE id = ?').get(id);
      results.push({ id, defect_no: d ? d.defect_no : id, success: false, reason: '状态不符合要求' });
    }
  });

  res.json({
    success: true,
    data: {
      success_count: successCount,
      fail_count: failCount,
      total: ids.length,
      results
    },
    message: `批量归档完成：成功 ${successCount} 条，失败 ${failCount} 条`
  });
});

app.get('/api/statistics', (req, res) => {
  const { role } = req.query;

  let whereClauses = [];
  let params = [];

  if (role) {
    const roleFilter = getRoleFilter(role);
    if (roleFilter.statuses.length > 0) {
      whereClauses.push(`status IN (${roleFilter.statuses.map(() => '?').join(',')})`);
      params.push(...roleFilter.statuses);
    }
    if (roleFilter.handler) {
      whereClauses.push('current_handler = ?');
      params.push(roleFilter.handler);
    }
    if (roleFilter.reviewer) {
      whereClauses.push('(current_handler = ? OR status = ?)');
      params.push('mengxiang', 'completed');
    }
  }

  const whereSql = whereClauses.length > 0 ? whereClauses.join(' AND ') : '';

  function countWithFilter(extraWhere = '', extraParams = []) {
    const allParams = [...params, ...extraParams];
    let fullWhere = whereSql;
    if (extraWhere) {
      fullWhere = fullWhere ? `${fullWhere} AND ${extraWhere}` : extraWhere;
    }
    return db.prepare(`SELECT COUNT(*) as count FROM defect_orders ${fullWhere ? 'WHERE ' + fullWhere : ''}`).get(...allParams).count;
  }

  function listWithFilter(extraWhere = '', extraParams = [], limit = 5) {
    const allParams = [...params, ...extraParams];
    let fullWhere = whereSql;
    if (extraWhere) {
      fullWhere = fullWhere ? `${fullWhere} AND ${extraWhere}` : extraWhere;
    }
    const sql = `
      SELECT do.*, 
        u_handler.real_name as handler_real_name,
        u_submitter.real_name as submitter_real_name,
        u_archive.real_name as archive_real_name
      FROM defect_orders do
      LEFT JOIN users u_handler ON do.current_handler = u_handler.username
      LEFT JOIN users u_submitter ON do.submitter = u_submitter.username
      LEFT JOIN users u_archive ON do.archive_handler = u_archive.username
      ${fullWhere ? 'WHERE ' + fullWhere : ''}
      ORDER BY do.due_date ASC
      LIMIT ${limit}
    `;
    return db.prepare(sql).all(...allParams);
  }

  const total = countWithFilter();

  const pendingCount = countWithFilter("status = 'pending_correction'");
  const processingCount = countWithFilter("status = 'reviewing' AND current_handler = 'chenggong'");
  const archivingCount = countWithFilter("status = 'reviewing' AND current_handler = 'mengxiang'");
  const completedCount = countWithFilter("status = 'completed'");

  const highSeverityCount = countWithFilter("severity = 'high'");
  const highWarningCount = countWithFilter("warning_level = 'high'");
  const mediumWarningCount = countWithFilter("warning_level = 'normal'");
  const overdueCount = countWithFilter("due_date IS NOT NULL AND due_date < ?", [new Date().toISOString().split('T')[0]]);

  const responseData = {
    total,
    by_status: {
      pending_correction: pendingCount,
      processing: processingCount,
      archiving: archivingCount,
      completed: completedCount
    },
    by_severity: {
      high: highSeverityCount
    },
    by_warning: {
      high: highWarningCount,
      normal: mediumWarningCount
    },
    overdue: overdueCount
  };

  if (!role || role === 'registrar') {
    responseData.pending_list = listWithFilter("status = 'pending_correction'").map(formatDefect);
  }

  if (!role || role === 'auditor') {
    responseData.processing_list = listWithFilter("status = 'reviewing' AND current_handler = 'chenggong'").map(formatDefect);
  }

  if (!role || role === 'reviewer') {
    responseData.archiving_list = listWithFilter("status = 'reviewing' AND current_handler = 'mengxiang'").map(formatDefect);
    responseData.completed_list = listWithFilter("status = 'completed'").map(formatDefect);
  }

  res.json({
    success: true,
    data: responseData
  });
});

app.get('/api/queue/month-end', (req, res) => {
  const { role, sortBy = 'due_date', sortOrder = 'asc' } = req.query;

  let whereClauses = [];
  let params = [];

  if (role) {
    const roleFilter = getRoleFilter(role);
    if (roleFilter.statuses.length > 0) {
      whereClauses.push(`status IN (${roleFilter.statuses.map(() => '?').join(',')})`);
      params.push(...roleFilter.statuses);
    }
    if (roleFilter.handler) {
      whereClauses.push('current_handler = ?');
      params.push(roleFilter.handler);
    }
    if (roleFilter.reviewer) {
      whereClauses.push('(current_handler = ? OR status = ?)');
      params.push('mengxiang', 'completed');
    }
  }

  const whereSql = whereClauses.length > 0 ? 'WHERE ' + whereClauses.join(' AND ') : '';

  const validSortBy = ['due_date', 'severity', 'warning_level', 'status'].includes(sortBy) ? sortBy : 'due_date';
  const validSortOrder = sortOrder === 'desc' ? 'DESC' : 'ASC';

  const defects = db.prepare(`
    SELECT * FROM defect_orders ${whereSql}
    ORDER BY 
      CASE ? 
        WHEN 'severity' THEN CASE severity WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END
        WHEN 'warning_level' THEN CASE warning_level WHEN 'high' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END
        ELSE 1
      END ${validSortOrder},
      ${validSortBy} ${validSortOrder}
  `).all(...params, validSortBy);

  const result = defects.map(d => ({
    ...formatDefect(d),
    is_overdue: d.due_date && new Date(d.due_date) < new Date() && d.status !== 'completed'
  }));

  res.json({
    success: true,
    data: result
  });
});

app.get('/api/health', (req, res) => {
  res.json({ success: true, message: '服务正常运行', timestamp: new Date().toISOString() });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`后端服务已启动: http://localhost:${PORT}`);
  console.log(`API 基址: http://localhost:${PORT}/api`);
  console.log(`CORS 白名单: http://localhost:3006`);
});

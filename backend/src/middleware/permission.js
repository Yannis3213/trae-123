const db = require('../config/database');

const STATUS_TRANSITIONS = {
  'draft': ['pending_review'],
  'pending_review': ['draft', 'archived'],
  'archived': []
};

const ROLE_PERMISSIONS = {
  'optometrist': ['create', 'submit', 'update_draft'],
  'ophthalmologist': ['verify', 'reject'],
  'operation_supervisor': ['archive', 'return', 'view_all']
};

const PROCESSING_HANDLERS = {
  'draft': 'optometrist',
  'pending_review_verify': 'ophthalmologist',
  'pending_review_archive': 'operation_supervisor'
};

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ 
        code: 403, 
        message: '权限不足，需要以下角色之一：' + roles.join(', ') 
      });
    }
    next();
  };
}

function checkVersionConflict(req, res, next) {
  const { id } = req.params;
  const { version } = req.body;
  
  if (!version) {
    return res.status(400).json({ code: 400, message: '缺少版本号参数' });
  }
  
  const record = db.prepare('SELECT version, status FROM examination_records WHERE id = ?').get(id);
  
  if (!record) {
    return res.status(404).json({ code: 404, message: '记录不存在' });
  }
  
  if (record.version !== version) {
    return res.status(409).json({ 
      code: 409, 
      message: '版本冲突，记录已被其他用户修改',
      currentVersion: record.version,
      currentStatus: record.status
    });
  }
  
  req.record = record;
  next();
}

function checkStatusTransition(fromStatus, toStatus) {
  if (!STATUS_TRANSITIONS[fromStatus]) {
    return { valid: false, message: '无效的源状态' };
  }
  
  if (!STATUS_TRANSITIONS[fromStatus].includes(toStatus)) {
    return { valid: false, message: `不允许从 ${fromStatus} 变更到 ${toStatus}` };
  }
  
  return { valid: true };
}

function checkHandlerRole(req, res, next) {
  const { id } = req.params;
  const record = db.prepare(`
    SELECT er.*, u.role as handler_role 
    FROM examination_records er 
    LEFT JOIN users u ON er.current_handler = u.id 
    WHERE er.id = ?
  `).get(id);
  
  if (!record) {
    return res.status(404).json({ code: 404, message: '记录不存在' });
  }
  
  const userRole = req.user.role;
  const currentStatus = record.status;
  
  if (currentStatus === 'draft') {
    if (userRole !== 'optometrist') {
      return res.status(403).json({ 
        code: 403, 
        message: '草稿状态只能由验光师处理',
        needRole: 'optometrist'
      });
    }
  } else if (currentStatus === 'pending_review') {
    const processingRecord = db.prepare(`
      SELECT to_status, operator_role 
      FROM processing_records 
      WHERE record_id = ? 
      ORDER BY id DESC LIMIT 1
    `).get(id);
    
    let expectedRole = 'ophthalmologist';
    if (processingRecord && processingRecord.operator_role === 'ophthalmologist' && 
        processingRecord.to_status === 'pending_review') {
      expectedRole = 'operation_supervisor';
    }
    
    if (userRole !== expectedRole) {
      return res.status(403).json({ 
        code: 403, 
        message: `待复核状态当前需要${expectedRole === 'ophthalmologist' ? '眼科医生' : '运营主管'}处理`,
        needRole: expectedRole
      });
    }
  }
  
  req.record = record;
  next();
}

function checkRequiredEvidence(action) {
  return (req, res, next) => {
    const { id } = req.params;
    const { evidenceIds } = req.body;
    
    const evidenceRequirements = {
      'submit': ['registration'],
      'verify': ['verification'],
      'archive': ['review']
    };
    
    const requiredTypes = evidenceRequirements[action];
    if (!requiredTypes) {
      return next();
    }
    
    const attachments = db.prepare(`
      SELECT evidence_type FROM attachments WHERE record_id = ?
    `).all(id);
    
    const existingTypes = attachments.map(a => a.evidence_type);
    const missingTypes = requiredTypes.filter(t => !existingTypes.includes(t));
    
    if (missingTypes.length > 0) {
      return res.status(400).json({ 
        code: 400, 
        message: '缺少必填证据材料',
        missingEvidence: missingTypes,
        existingEvidence: existingTypes
      });
    }
    
    next();
  };
}

function checkDuplicateSubmit(req, res, next) {
  const { id } = req.params;
  const { action } = req.body;
  
  const recentRecord = db.prepare(`
    SELECT * FROM processing_records 
    WHERE record_id = ? AND action = ? 
    ORDER BY id DESC LIMIT 1
  `).get(id, action);
  
  if (recentRecord) {
    const now = new Date();
    const recordTime = new Date(recentRecord.created_at);
    const diffSeconds = (now - recordTime) / 1000;
    
    if (diffSeconds < 5) {
      return res.status(429).json({ 
        code: 429, 
        message: '操作过于频繁，请稍后再试' 
      });
    }
  }
  
  next();
}

function checkCrossRoleOperation(req, res, next) {
  const { id } = req.params;
  const { action } = req.body;
  const userRole = req.user.role;
  
  const roleActions = {
    'optometrist': ['create', 'submit', 'update'],
    'ophthalmologist': ['verify', 'reject'],
    'operation_supervisor': ['archive', 'return']
  };
  
  if (!roleActions[userRole]?.includes(action)) {
    return res.status(403).json({ 
      code: 403, 
      message: `${userRole}角色不允许执行${action}操作` 
    });
  }
  
  next();
}

module.exports = {
  requireRole,
  checkVersionConflict,
  checkStatusTransition,
  checkHandlerRole,
  checkRequiredEvidence,
  checkDuplicateSubmit,
  checkCrossRoleOperation,
  STATUS_TRANSITIONS,
  ROLE_PERMISSIONS,
  PROCESSING_HANDLERS
};

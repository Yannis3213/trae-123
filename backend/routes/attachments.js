const express = require('express');
const router = express.Router();
const db = require('../utils/db');
const { authMiddleware } = require('../middleware/auth');
const { ValidationError } = require('../utils/validator');
const { getModuleText } = require('../utils/status');

const VALID_MODULE_TYPES = ['account_period', 'limit_review', 'effective_confirmation'];

const EVIDENCE_TYPE_MAP = {
  account_period: [
    { key: 'BUSINESS_LICENSE', label: '营业执照' },
    { key: 'TAX_CERTIFICATE', label: '税务登记证' },
    { key: 'FINANCIAL_REPORT', label: '财务报表' },
    { key: 'OTHER', label: '其他材料' }
  ],
  limit_review: [
    { key: 'CREDIT_REPORT', label: '征信报告' },
    { key: 'RISK_ASSESSMENT', label: '风险评估表' },
    { key: 'APPROVAL_DOC', label: '审批文件' },
    { key: 'OTHER', label: '其他材料' }
  ],
  effective_confirmation: [
    { key: 'CONTRACT', label: '合同文件' },
    { key: 'APPROVAL_FORM', label: '审批单' },
    { key: 'SIGNATURE_PAGE', label: '签字页' },
    { key: 'OTHER', label: '其他材料' }
  ]
};

function getEvidenceTypeLabel(moduleType, evidenceType) {
  const types = EVIDENCE_TYPE_MAP[moduleType] || [];
  const found = types.find(t => t.key === evidenceType);
  return found ? found.label : evidenceType;
}

function validateUploaderPermission(user, application) {
  if (user.role === 'credit_clerk' && application.created_by !== user.username) {
    throw new ValidationError('授信登记员只能为自己创建的申请上传证据', 'PERMISSION_DENIED');
  }
  if (user.role === 'platform_investment') {
    throw new ValidationError('平台招商角色无上传证据权限', 'PERMISSION_DENIED');
  }
}

function validateStatusForUpload(application) {
  const terminalStatuses = ['EFFECTIVE', 'REJECTED'];
  if (terminalStatuses.includes(application.status)) {
    throw new ValidationError(`当前状态「${application.status_text}」为终态，不可再上传证据`, 'INVALID_STATUS');
  }
}

function validateModuleAndEvidence(moduleType, evidenceType) {
  if (!VALID_MODULE_TYPES.includes(moduleType)) {
    throw new ValidationError(`无效的模块类型: ${moduleType}`, 'INVALID_MODULE_TYPE');
  }
  const validEvidenceTypes = EVIDENCE_TYPE_MAP[moduleType].map(t => t.key);
  if (!validEvidenceTypes.includes(evidenceType)) {
    throw new ValidationError(`无效的证据类型: ${evidenceType}`, 'INVALID_EVIDENCE_TYPE');
  }
}

function validateVersion(application, clientVersion) {
  if (clientVersion !== undefined && clientVersion !== null && application.version !== parseInt(clientVersion)) {
    throw new ValidationError(
      `版本冲突：当前版本v${application.version}，您的版本v${clientVersion}，请刷新后重试`,
      'VERSION_CONFLICT'
    );
  }
}

router.get('/types', authMiddleware, (req, res) => {
  res.json({
    module_types: VALID_MODULE_TYPES.map(k => ({
      key: k,
      label: getModuleText(k)
    })),
    evidence_types: EVIDENCE_TYPE_MAP
  });
});

router.get('/:id/attachments', authMiddleware, (req, res) => {
  const { id } = req.params;
  const user = req.user;

  const application = db.prepare('SELECT * FROM credit_applications WHERE id = ?').get(id);

  if (!application) {
    return res.status(404).json({ error: '授信申请不存在', code: 'NOT_FOUND' });
  }

  if (user.role === 'credit_clerk' && application.created_by !== user.username) {
    return res.status(403).json({ error: '无权查看此申请的附件', code: 'PERMISSION_DENIED' });
  }

  const attachments = db.prepare(`
    SELECT a.*,
      CASE a.module_type
        WHEN 'account_period' THEN '放账期授信'
        WHEN 'limit_review' THEN '额度审核'
        WHEN 'effective_confirmation' THEN '生效确认'
        ELSE a.module_type
      END as module_type_text
    FROM attachments a
    WHERE a.application_id = ?
    ORDER BY a.created_at DESC
  `).all(id).map(a => ({
    ...a,
    evidence_type_text: getEvidenceTypeLabel(a.module_type, a.evidence_type)
  }));

  const summary = {};
  for (const mt of VALID_MODULE_TYPES) {
    summary[mt] = {};
    for (const et of EVIDENCE_TYPE_MAP[mt]) {
      summary[mt][et.key] = attachments.filter(
        a => a.module_type === mt && a.evidence_type === et.key
      ).length;
    }
  }

  res.json({
    attachments,
    summary,
    evidence_map: EVIDENCE_TYPE_MAP
  });
});

router.post('/:id/attachments', authMiddleware, (req, res) => {
  const { id } = req.params;
  const user = req.user;
  const { module_type, evidence_type, file_name, file_url, version } = req.body;

  const application = db.prepare('SELECT * FROM credit_applications WHERE id = ?').get(id);
  if (!application) {
    return res.status(404).json({ error: '授信申请不存在', code: 'NOT_FOUND' });
  }

  try {
    validateUploaderPermission(user, application);
    validateStatusForUpload(application);
    validateModuleAndEvidence(module_type, evidence_type);
    validateVersion(application, version);

    if (!file_name || !file_name.trim()) {
      throw new ValidationError('文件名不能为空', 'MISSING_FILE_NAME');
    }
  } catch (e) {
    if (e instanceof ValidationError) {
      if (e.code !== 'NOT_FOUND') {
        db.prepare(`
          INSERT INTO audit_notes (application_id, action, operator, operator_role, detail)
          VALUES (?, 'UPLOAD_ATTACHMENT_VALIDATION_FAIL', ?, ?, ?)
        `).run(id, user.username, user.role, `[${e.code}] ${e.message}`);
      }
      return res.status(400).json({ error: e.message, code: e.code });
    }
    throw e;
  }

  const uploadTx = db.transaction((appId, modType, evType, fName, fUrl, uUser, uRole) => {
    const finalUrl = fUrl || `/uploads/${Date.now()}_${encodeURIComponent(fName)}`;

    const result = db.prepare(`
      INSERT INTO attachments (application_id, module_type, evidence_type, file_name, file_url, uploaded_by)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(appId, modType, evType, fName, finalUrl, uUser);

    const attachmentId = result.lastInsertRowid;

    const evLabel = getEvidenceTypeLabel(modType, evType);
    const modLabel = getModuleText(modType);

    db.prepare(`
      INSERT INTO audit_notes (application_id, action, operator, operator_role, detail)
      VALUES (?, 'UPLOAD_ATTACHMENT', ?, ?, ?)
    `).run(
      appId,
      uUser,
      uRole,
      `模块[${modLabel}] 证据类型[${evLabel}] 上传文件: ${fName} (ID:${attachmentId})`
    );

    return db.prepare('SELECT * FROM attachments WHERE id = ?').get(attachmentId);
  });

  const attachment = uploadTx(
    id,
    module_type,
    evidence_type,
    file_name.trim(),
    file_url,
    user.username,
    user.role
  );

  res.status(201).json({
    attachment: {
      ...attachment,
      module_type_text: getModuleText(attachment.module_type),
      evidence_type_text: getEvidenceTypeLabel(attachment.module_type, attachment.evidence_type)
    },
    message: '证据上传成功'
  });
});

router.delete('/:id/attachments/:attachmentId', authMiddleware, (req, res) => {
  const { id, attachmentId } = req.params;
  const user = req.user;
  const { version } = req.body;

  const application = db.prepare('SELECT * FROM credit_applications WHERE id = ?').get(id);
  if (!application) {
    return res.status(404).json({ error: '授信申请不存在', code: 'NOT_FOUND' });
  }

  const attachment = db.prepare(
    'SELECT * FROM attachments WHERE id = ? AND application_id = ?'
  ).get(attachmentId, id);

  if (!attachment) {
    return res.status(404).json({ error: '附件不存在', code: 'NOT_FOUND' });
  }

  try {
    validateStatusForUpload(application);
    validateVersion(application, version);

    const isOwner = attachment.uploaded_by === user.username;
    const isReviewer = user.role === 'platform_reviewer';
    const isSupervisor = user.role === 'credit_supervisor';

    if (!isOwner && !isReviewer && !isSupervisor) {
      throw new ValidationError(
        '仅附件上传人、授信审核主管或B2B平台复核负责人可删除此附件',
        'PERMISSION_DENIED'
      );
    }
  } catch (e) {
    if (e instanceof ValidationError) {
      db.prepare(`
        INSERT INTO audit_notes (application_id, action, operator, operator_role, detail)
        VALUES (?, 'DELETE_ATTACHMENT_VALIDATION_FAIL', ?, ?, ?)
      `).run(id, user.username, user.role, `附件ID:${attachmentId} [${e.code}] ${e.message}`);
      return res.status(400).json({ error: e.message, code: e.code });
    }
    throw e;
  }

  const deleteTx = db.transaction((attId, appId, uUser, uRole, att) => {
    db.prepare('DELETE FROM attachments WHERE id = ?').run(attId);

    const evLabel = getEvidenceTypeLabel(att.module_type, att.evidence_type);
    db.prepare(`
      INSERT INTO audit_notes (application_id, action, operator, operator_role, detail)
      VALUES (?, 'DELETE_ATTACHMENT', ?, ?, ?)
    `).run(
      appId,
      uUser,
      uRole,
      `删除附件[${evLabel}]: ${att.file_name} (ID:${attId})`
    );
  });

  deleteTx(attachmentId, id, user.username, user.role, attachment);

  res.json({ message: '附件删除成功' });
});

module.exports = {
  router,
  EVIDENCE_TYPE_MAP,
  VALID_MODULE_TYPES,
  getEvidenceTypeLabel
};

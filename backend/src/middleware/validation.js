import { getDb } from '../db/schema.js';
import { STATUS_FLOW, REQUIRED_EVIDENCE, ROLES } from '../config.js';

export function validateStatusTransition(fromStatus, toStatus) {
  if (toStatus === '退回补正') return { valid: true };
  const allowed = STATUS_FLOW[fromStatus] || [];
  return {
    valid: allowed.includes(toStatus),
    allowedTransitions: [...allowed, '退回补正']
  };
}

export function getMissingEvidence(claimId, module) {
  const db = getDb();
  const required = REQUIRED_EVIDENCE[module] || [];
  const attachments = db.prepare(`
    SELECT evidence_type FROM attachments WHERE claim_id = ?
  `).all(claimId).map(a => a.evidence_type);
  const missing = required.filter(e => !attachments.includes(e));
  return missing;
}

export function preProcessValidation() {
  return async (c, next) => {
    const user = c.get('currentUser');
    const { claimId } = c.req.param();
    
    let data = {};
    try {
      const contentType = c.req.header('content-type') || '';
      if (contentType.includes('application/json')) {
        data = await c.req.json();
      } else if (contentType.includes('multipart/form-data')) {
        const formData = await c.req.parseBody();
        data = Object.fromEntries(formData.entries());
      }
    } catch (e) {
      // 解析失败时使用空对象
    }

    const db = getDb();
    const claim = db.prepare(`
      SELECT pc.*, u.name as handler_name, u2.name as previous_handler_name
      FROM policy_claims pc
      LEFT JOIN users u ON pc.current_handler = u.id
      LEFT JOIN users u2 ON pc.previous_handler = u2.id
      WHERE pc.id = ?
    `).get(claimId);

    if (!claim) {
      return c.json({ error: '政策兑现单不存在', claimId }, 404);
    }

    if (claim.exception_reason && data.action !== 'correction' && data.action !== 'resolve_exception') {
      return c.json({
        error: '存在未处理异常，已停在原队列',
        exceptionType: claim.exception_type,
        exceptionReason: claim.exception_reason,
        claimStatus: claim.status,
        currentModule: claim.current_module
      }, 409);
    }

    if (data.version !== undefined && data.version !== null && Number(data.version) !== claim.version) {
      return c.json({
        error: '版本冲突，当前单据已被更新，请刷新后重试',
        currentVersion: claim.version,
        submittedVersion: Number(data.version)
      }, 409);
    }

    if (user.role === ROLES.SPECIALIST) {
      const allowedActions = ['correction', 'create', 'update_attachment', 'upload'];
      const isCorrectionAction = data.action === 'correction' || claim.status === '退回补正';
      
      if (!isCorrectionAction && claim.status !== '待分派') {
        return c.json({ 
          error: '招商专员只能处理"待分派"或"退回补正"状态的单据',
          currentStatus: claim.status,
          userRole: user.role
        }, 403);
      }
      
      if (claim.status === '待分派' && claim.current_handler && claim.current_handler !== user.id) {
        return c.json({ error: '当前处理人不匹配，越权操作被拦截' }, 403);
      }
    } else if (user.role === ROLES.SUPERVISOR) {
      if (claim.status !== '已转办' || claim.current_module !== '材料核验') {
        return c.json({ 
          error: '招商主管只能处理"材料核验"模块的"已转办"单据',
          currentStatus: claim.status,
          currentModule: claim.current_module,
          userRole: user.role
        }, 403);
      }
      if (claim.current_handler && claim.current_handler !== user.id) {
        return c.json({ error: '当前处理人不匹配，越权操作被拦截' }, 403);
      }
    } else if (user.role === ROLES.DIRECTOR) {
      if (claim.status !== '已转办' || claim.current_module !== '政策兑现') {
        return c.json({ 
          error: '园区负责人只能处理"政策兑现"模块的"已转办"单据',
          currentStatus: claim.status,
          currentModule: claim.current_module,
          userRole: user.role
        }, 403);
      }
      if (claim.current_handler && claim.current_handler !== user.id) {
        return c.json({ error: '当前处理人不匹配，越权操作被拦截' }, 403);
      }
    }

    if (data.action === 'process' || data.toStatus) {
      const toStatus = data.toStatus || getNextStatus(claim.status, user.role);
      if (toStatus && toStatus !== claim.status) {
        const statusCheck = validateStatusTransition(claim.status, toStatus);
        if (!statusCheck.valid) {
          return c.json({
            error: `状态流转不合法: ${claim.status} → ${toStatus}`,
            allowedTransitions: statusCheck.allowedTransitions
          }, 409);
        }
      }
    }

    const module = data.module || claim.current_module;
    if (data.action !== 'correction' && data.action !== 'return' && data.action !== 'upload') {
      const missingEvidence = getMissingEvidence(claim.id, module);
      if (missingEvidence.length > 0) {
        return c.json({
          error: '缺少必填证据，无法进入下一步',
          missingEvidence,
          module,
          required: REQUIRED_EVIDENCE[module]
        }, 422);
      }
    }

    if (data.action === 'correction' && !data.correction_reason) {
      return c.json({ error: '补正操作必须填写补正原因' }, 422);
    }

    if (data.toStatus === '退回补正' || data.action === 'return') {
      if (!data.return_reason) {
        return c.json({ error: '退回操作必须填写退回意见' }, 422);
      }
    }

    if (data.action !== 'correction' && data.action !== 'return' && claim.previous_handler) {
      const lastRecord = db.prepare(`
        SELECT * FROM processing_records
        WHERE claim_id = ? ORDER BY created_at DESC LIMIT 1
      `).get(claim.id);
      if (lastRecord && !lastRecord.has_evidence && lastRecord.action !== '创建并登记' && !lastRecord.action.includes('创建')) {
        return c.json({
          error: '上一处理人未完成必要证据校验，需先补正',
          lastHandler: lastRecord.handler_name,
          lastAction: lastRecord.action
        }, 422);
      }
    }

    c.set('claim', claim);
    c.set('validationData', data);
    await next();
  };
}

function getNextStatus(currentStatus, userRole) {
  if (currentStatus === '待分派' && userRole === ROLES.SPECIALIST) return '已转办';
  if (currentStatus === '已转办' && userRole === ROLES.SUPERVISOR) return '已转办';
  if (currentStatus === '已转办' && userRole === ROLES.DIRECTOR) return '已回访';
  return null;
}

export function checkDuplicateSubmission() {
  return async (c, next) => {
    const data = c.get('validationData') || {};
    const claim = c.get('claim');
    const user = c.get('currentUser');
    const db = getDb();

    const action = data.action || 'process';
    
    const recentRecords = db.prepare(`
      SELECT * FROM processing_records
      WHERE claim_id = ? AND handler_id = ? AND action = ?
      ORDER BY created_at DESC LIMIT 1
    `).get(claim.id, user.id, action);

    if (recentRecords) {
      const timeDiff = (new Date() - new Date(recentRecords.created_at)) / 1000;
      if (timeDiff < 60) {
        return c.json({
          error: '重复提交检测，该操作在60秒内已执行过',
          lastSubmission: recentRecords.created_at
        }, 409);
      }
    }
    await next();
  };
}

export function checkOnlineOfflineConflict() {
  return async (c, next) => {
    const data = c.get('validationData') || {};
    const claim = c.get('claim');
    const db = getDb();
    const user = c.get('currentUser');

    if (data.claim_amount !== undefined && claim.offline_ledger_no) {
      let diffInfo = {};
      try {
        diffInfo = claim.data_diff ? JSON.parse(claim.data_diff || '{}') : {};
      } catch (e) {
        diffInfo = {};
      }
      
      if (diffInfo.offline_amount !== undefined && Math.abs(Number(data.claim_amount) - Number(diffInfo.offline_amount)) > 0.01) {
        const conflictRecord = db.prepare(`
          SELECT * FROM exception_records
          WHERE claim_id = ? AND exception_type = '线上线下冲突' AND resolved = 0
        `).get(claim.id);

        if (!conflictRecord) {
          db.prepare(`
            INSERT INTO exception_records (claim_id, exception_type, exception_reason, detected_by)
            VALUES (?, ?, ?, ?)
          `).run(
            claim.id,
            '线上线下冲突',
            `线上金额(${data.claim_amount})与线下金额(${diffInfo.offline_amount})不一致`,
            user.id
          );
        }
        return c.json({
          error: '线上线下数据冲突，操作被拦截',
          onlineAmount: data.claim_amount,
          offlineAmount: diffInfo.offline_amount,
          offlineLedgerNo: claim.offline_ledger_no
        }, 409);
      }
    }
    await next();
  };
}

export function checkOverwriteRequest() {
  return async (c, next) => {
    const data = c.get('validationData') || {};
    if (data.overwrite === true || data.overwrite === 'true') {
      return c.json({
        error: '覆盖请求被拦截，请使用补正流程'
      }, 403);
    }
    await next();
  };
}

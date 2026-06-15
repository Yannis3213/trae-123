import { getDb } from '../db/schema.js';
import { STATUS_FLOW, REQUIRED_EVIDENCE, ROLES, MODULE_FLOW } from '../config.js';

export function validateStatusTransition(fromStatus, toStatus) {
  if (toStatus === '退回补正') {
    return { valid: true };
  }
  const allowed = STATUS_FLOW[fromStatus] || [];
  const valid = allowed.includes(toStatus);
  return {
    valid,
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
        const formData = await c.req.formData();
        data = {};
        for (const [key, value] of formData.entries()) {
          data[key] = value;
        }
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

    const action = data.action || 'process';

    if (claim.status === '已回访') {
      return c.json({
        error: '单据已完成，无法再操作',
        currentStatus: claim.status
      }, 409);
    }

    if (action !== 'correction' && action !== 'return' && claim.exception_reason && claim.exception_type) {
      return c.json({
        error: '存在未处理异常，已停在原队列，请先处理异常或补正',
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

    if (action === 'correction') {
      if (claim.status !== '退回补正' && claim.status !== '待分派') {
        return c.json({
          error: '只有"退回补正"或"待分派"状态的单据可以补正',
          currentStatus: claim.status
        }, 403);
      }
      if (user.role !== ROLES.SPECIALIST) {
        return c.json({
          error: '只有招商专员可以执行补正操作',
          currentRole: user.role
        }, 403);
      }
      if (!data.correction_reason) {
        return c.json({ error: '补正操作必须填写补正原因' }, 422);
      }
    }

    if (action === 'return') {
      if (claim.status === '退回补正' || claim.status === '已回访') {
        return c.json({
          error: '当前状态无法退回',
          currentStatus: claim.status
        }, 409);
      }
      if (user.role === ROLES.SPECIALIST) {
        return c.json({
          error: '招商专员不能执行退回操作',
          currentRole: user.role
        }, 403);
      }
      if (!data.return_reason) {
        return c.json({ error: '退回操作必须填写退回意见' }, 422);
      }
    }

    if (action === 'process') {
      if (user.role === ROLES.SPECIALIST) {
        if (claim.status !== '待分派') {
          return c.json({
            error: '招商专员只能处理"待分派"状态的单据',
            currentStatus: claim.status,
            userRole: user.role
          }, 403);
        }
        if (claim.current_handler && claim.current_handler !== user.id) {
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

      const nextModule = user.role === ROLES.SPECIALIST 
        ? MODULE_FLOW[claim.current_module] 
        : claim.current_module;
      const checkModule = nextModule || claim.current_module;
      const missingEvidence = getMissingEvidence(claim.id, checkModule);
      
      if (missingEvidence.length > 0) {
        return c.json({
          error: '缺少必填证据，无法进入下一步',
          missingEvidence,
          module: checkModule,
          required: REQUIRED_EVIDENCE[checkModule] || []
        }, 422);
      }
    }

    c.set('claim', claim);
    c.set('validationData', data);
    await next();
  };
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

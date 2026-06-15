const Router = require('koa-router');
const { v4: uuidv4 } = require('uuid');
const db = require('../db/init');

const router = new Router({ prefix: '/api/applications' });

const EVIDENCE_TABLES = {
    loan: 'evidence_loan',
    credit: 'evidence_credit',
    disbursement: 'evidence_disbursement'
};

const EVIDENCE_LABELS = {
    loan: '贷款进件',
    credit: '征信核查',
    disbursement: '放款确认'
};

const EVIDENCE_COLUMNS = {
    loan: ['customer_info', 'loan_amount', 'loan_term', 'material_checklist', 'materials_complete'],
    credit: ['credit_report', 'credit_score', 'check_result', 'abnormal_mark', 'abnormal_reason'],
    disbursement: ['disbursement_conditions', 'approval_opinion', 'confirmed']
};

const REQUIRED_FIELDS = {
    loan: ['customer_info', 'loan_amount', 'loan_term', 'material_checklist'],
    credit: ['credit_report', 'credit_score', 'check_result'],
    disbursement: ['disbursement_conditions', 'approval_opinion']
};

const EDITABLE_BY_STATUS = {
    pending_review: { loan: ['manager', 'supervisor'], credit: [], disbursement: [] },
    credit_checking: { loan: ['supervisor'], credit: ['supervisor'], disbursement: [] },
    pending_confirm: { loan: [], credit: [], disbursement: ['president'] },
    abnormal: { loan: ['president'], credit: ['president'], disbursement: ['president'] },
    returned: { loan: ['manager'], credit: [], disbursement: [] },
    reviewed: { loan: [], credit: [], disbursement: [] },
    disbursed: { loan: [], credit: [], disbursement: [] },
    rejected: { loan: [], credit: [], disbursement: [] }
};

function canEditEvidence(appStatus, evidenceType, userRole) {
    const statusRule = EDITABLE_BY_STATUS[appStatus];
    if (!statusRule) return false;
    const roleList = statusRule[evidenceType];
    if (!roleList) return false;
    return roleList.includes(userRole);
}

function getEditableColumns(appStatus, evidenceType, userRole, userDisplay, currentHandler, currentRole) {
    const allCols = EVIDENCE_COLUMNS[evidenceType] || [];
    if (!canEditEvidence(appStatus, evidenceType, userRole)) {
        return [];
    }
    if (evidenceType === 'loan' && appStatus === 'pending_review') {
        if (userRole === 'manager') {
            return allCols;
        }
        if (userRole === 'supervisor' && userDisplay === currentHandler) {
            return allCols;
        }
        if (userRole === 'supervisor') {
            return [];
        }
        return [];
    }
    if (evidenceType === 'loan' && appStatus === 'returned' && userRole === 'manager' && userDisplay === currentHandler) {
        return allCols;
    }
    if (userRole === currentRole && userDisplay !== currentHandler) {
        return [];
    }
    return allCols;
}

function validateRequired(evidenceType, body) {
    const required = REQUIRED_FIELDS[evidenceType] || [];
    const missing = [];
    for (const field of required) {
        const val = body[field];
        if (val === undefined || val === null || val === '') {
            missing.push(field);
        }
    }
    return missing;
}

function validateEmpty(evidenceType, body) {
    const empty = [];
    for (const field of EVIDENCE_COLUMNS[evidenceType] || []) {
        if (body[field] === undefined) continue;
        const val = body[field];
        if (typeof val === 'string' && val.trim() === '' && field !== 'abnormal_reason' && field !== 'abnormal_mark') {
            empty.push(field);
        }
    }
    return empty;
}

function writeRecord(appId, user, action, fromStatus, toStatus, fromVersion, toVersion, remark, now) {
    const remarkWithVersion = `${remark}${fromVersion !== undefined ? `（v${fromVersion}→v${toVersion}）` : ''}`;
    db.prepare(`
        INSERT INTO process_records (id, application_id, operator, operator_role, action, from_status, to_status, remark, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
        uuidv4(), appId, user.display_name, user.role, action,
        fromStatus, toStatus, remarkWithVersion, now
    );
}

router.get('/:id/evidence/:type', (ctx) => {
    const { id, type } = ctx.params;
    if (!EVIDENCE_TABLES[type]) {
        ctx.status = 400;
        ctx.body = { error: '无效的凭证类型' };
        return;
    }
    const app = db.prepare('SELECT * FROM applications WHERE id = ?').get(id);
    if (!app) {
        ctx.status = 404;
        ctx.body = { error: '申请不存在' };
        return;
    }
    const evidence = db.prepare(`SELECT * FROM ${EVIDENCE_TABLES[type]} WHERE application_id = ?`).get(id);
    if (!evidence) {
        ctx.status = 404;
        ctx.body = { error: '凭证不存在' };
        return;
    }
    ctx.body = evidence;
});

router.put('/:id/evidence/:type', (ctx) => {
    const { id, type } = ctx.params;
    const user = ctx.state.user;
    const { version, ...body } = ctx.request.body;
    const now = new Date().toISOString();
    const label = EVIDENCE_LABELS[type] || '凭证';
    const columns = EVIDENCE_COLUMNS[type] || [];

    if (!EVIDENCE_TABLES[type]) {
        ctx.status = 400;
        ctx.body = { error: '无效的凭证类型' };
        return;
    }

    const app = db.prepare('SELECT * FROM applications WHERE id = ?').get(id);
    if (!app) {
        ctx.status = 404;
        ctx.body = { error: '申请不存在' };
        return;
    }

    if (version === undefined || version === null) {
        writeRecord(id, user, `修改${label}凭证(被拦截)`, app.status, app.status,
            app.version, app.version, `缺少版本号`, now);
        ctx.status = 400;
        ctx.body = { error: '缺少申请版本号，请刷新页面后重试' };
        return;
    }

    if (version !== app.version) {
        writeRecord(id, user, `修改${label}凭证(被拦截)`, app.status, app.status,
            version, app.version, `版本冲突，提交版本v${version}≠当前v${app.version}`, now);
        ctx.status = 409;
        ctx.body = { error: '版本冲突，数据已被修改，请刷新后重试' };
        return;
    }

    if (!canEditEvidence(app.status, type, user.role)) {
        writeRecord(id, user, `修改${label}凭证(被拦截)`, app.status, app.status,
            app.version, app.version,
            `当前状态(${app.status})下${user.role}角色无权修改${label}凭证`, now);
        ctx.status = 403;
        ctx.body = { error: `当前状态(${app.status})下${user.role}角色无权修改${label}凭证` };
        return;
    }

    const editable = getEditableColumns(app.status, type, user.role, user.display_name, app.current_handler, app.current_role);
    if (editable.length === 0) {
        writeRecord(id, user, `修改${label}凭证(被拦截)`, app.status, app.status,
            app.version, app.version, '当前用户不是该申请的处理人', now);
        ctx.status = 403;
        ctx.body = { error: '当前用户不是该申请的处理人，无权修改凭证' };
        return;
    }

    if (type === 'loan' && app.status === 'pending_review' && user.role === 'manager') {
        const creator = db.prepare(
            "SELECT operator FROM process_records WHERE application_id = ? AND action = '提交申请' LIMIT 1"
        ).get(id);
        if (!creator || creator.operator !== user.display_name) {
            writeRecord(id, user, `修改${label}凭证(被拦截)`, app.status, app.status,
                app.version, app.version, '仅进件提交人可修改贷款进件凭证', now);
            ctx.status = 403;
            ctx.body = { error: '仅进件提交人可修改贷款进件凭证' };
            return;
        }
    }

    if (type === 'loan' && app.status === 'returned' && user.role === 'manager') {
        if (user.display_name !== app.current_handler) {
            writeRecord(id, user, `修改${label}凭证(被拦截)`, app.status, app.status,
                app.version, app.version, '当前用户不是该申请的补正处理人', now);
            ctx.status = 403;
            ctx.body = { error: '当前用户不是该申请的补正处理人，无权修改凭证' };
            return;
        }
    }

    const existing = db.prepare(`SELECT * FROM ${EVIDENCE_TABLES[type]} WHERE application_id = ?`).get(id);
    if (!existing) {
        ctx.status = 404;
        ctx.body = { error: '凭证不存在' };
        return;
    }

    const updates = [];
    const values = [];
    const changedFields = [];
    const nonEditable = [];

    for (const col of columns) {
        if (body[col] !== undefined) {
            if (!editable.includes(col)) {
                nonEditable.push(col);
                continue;
            }
        }
    }
    if (nonEditable.length > 0) {
        writeRecord(id, user, `修改${label}凭证(被拦截)`, app.status, app.status,
            app.version, app.version, `字段${nonEditable.join('、')}在当前状态下不可修改`, now);
        ctx.status = 403;
        ctx.body = { error: `字段${nonEditable.join('、')}在当前状态下不可修改` };
        return;
    }

    for (const col of columns) {
        if (body[col] !== undefined) {
            let newVal = body[col];
            if (typeof newVal === 'object' && newVal !== null) {
                newVal = JSON.stringify(newVal);
            }
            const oldVal = existing[col];
            const oldStr = String(oldVal);
            const newStr = String(newVal);
            if (oldStr !== newStr) {
                changedFields.push(col);
            }
            updates.push(`${col} = ?`);
            values.push(newVal);
        }
    }

    if (updates.length === 0) {
        ctx.status = 400;
        ctx.body = { error: '没有提供更新字段' };
        return;
    }

    const missing = validateRequired(type, body);
    if (missing.length > 0) {
        writeRecord(id, user, `修改${label}凭证(被拦截)`, app.status, app.status,
            app.version, app.version, `必填字段缺失：${missing.join('、')}`, now);
        ctx.status = 400;
        ctx.body = { error: `必填字段缺失：${missing.join('、')}` };
        return;
    }

    const emptyFields = validateEmpty(type, body);
    if (emptyFields.length > 0) {
        writeRecord(id, user, `修改${label}凭证(被拦截)`, app.status, app.status,
            app.version, app.version, `字段${emptyFields.join('、')}不能为空值`, now);
        ctx.status = 400;
        ctx.body = { error: `字段${emptyFields.join('、')}不能为空值` };
        return;
    }

    const fromVersion = app.version;
    const toVersion = app.version + 1;

    const transaction = db.transaction(() => {
        values.push(id);
        db.prepare(`UPDATE ${EVIDENCE_TABLES[type]} SET ${updates.join(', ')} WHERE application_id = ?`).run(...values);

        db.prepare(`
            UPDATE applications SET version = version + 1, updated_at = ? WHERE id = ?
        `).run(now, id);

        writeRecord(id, user, `修改${label}凭证`, app.status, app.status,
            fromVersion, toVersion, `修改字段：${changedFields.join('、')}`, now);
    });

    transaction();

    const result = db.prepare(`SELECT * FROM ${EVIDENCE_TABLES[type]} WHERE application_id = ?`).get(id);
    const updatedApp = db.prepare('SELECT * FROM applications WHERE id = ?').get(id);
    result.version = updatedApp.version;

    ctx.body = result;
});

module.exports = router;

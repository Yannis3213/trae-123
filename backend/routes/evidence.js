const Router = require('koa-router');
const { v4: uuidv4 } = require('uuid');
const db = require('../db/init');

const router = new Router({ prefix: '/api/applications' });

const EVIDENCE_TABLES = {
    loan: 'evidence_loan',
    credit: 'evidence_credit',
    disbursement: 'evidence_disbursement'
};

const EVIDENCE_COLUMNS = {
    loan: ['customer_info', 'loan_amount', 'loan_term', 'material_checklist', 'materials_complete'],
    credit: ['credit_report', 'credit_score', 'check_result', 'abnormal_mark', 'abnormal_reason'],
    disbursement: ['disbursement_conditions', 'approval_opinion', 'confirmed']
};

const EVIDENCE_LABELS = {
    loan: '贷款进件',
    credit: '征信核查',
    disbursement: '放款确认'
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

    if (version !== undefined && version !== app.version) {
        ctx.status = 409;
        ctx.body = { error: '版本冲突，数据已被修改，请刷新后重试' };
        return;
    }

    if (!canEditEvidence(app.status, type, user.role)) {
        ctx.status = 403;
        ctx.body = { error: `当前状态(${app.status})下${user.role}角色无权修改${EVIDENCE_LABELS[type]}凭证` };
        return;
    }

    if (user.role === app.current_role && user.display_name !== app.current_handler) {
        ctx.status = 403;
        ctx.body = { error: '当前用户不是该申请的处理人，无权修改凭证' };
        return;
    }

    if (user.role === 'manager' && type === 'loan' && app.status === 'pending_review') {
        const creator = db.prepare(
            "SELECT operator FROM process_records WHERE application_id = ? AND action = '提交申请' LIMIT 1"
        ).get(id);
        if (!creator || creator.operator !== user.display_name) {
            ctx.status = 403;
            ctx.body = { error: '仅进件提交人可修改贷款进件凭证' };
            return;
        }
    }

    if (user.role === 'manager' && type === 'loan' && app.status === 'returned') {
        if (user.display_name !== app.current_handler) {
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

    for (const col of EVIDENCE_COLUMNS[type]) {
        if (body[col] !== undefined) {
            const oldVal = existing[col];
            let newVal = body[col];
            if (typeof newVal === 'object' && newVal !== null) {
                newVal = JSON.stringify(newVal);
            }
            const oldValStr = String(oldVal);
            const newValStr = String(newVal);
            if (oldValStr !== newValStr) {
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

    const now = new Date().toISOString();
    const remark = `修改字段：${changedFields.join('、')}`;

    const transaction = db.transaction(() => {
        values.push(id);
        db.prepare(`UPDATE ${EVIDENCE_TABLES[type]} SET ${updates.join(', ')} WHERE application_id = ?`).run(...values);

        db.prepare(`
            UPDATE applications SET version = version + 1, updated_at = ? WHERE id = ?
        `).run(now, id);

        db.prepare(`
            INSERT INTO process_records (id, application_id, operator, operator_role, action, from_status, to_status, remark, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
            uuidv4(), id, user.display_name, user.role,
            `修改${EVIDENCE_LABELS[type]}凭证`,
            app.status, app.status,
            remark, now
        );
    });

    transaction();

    const result = db.prepare(`SELECT * FROM ${EVIDENCE_TABLES[type]} WHERE application_id = ?`).get(id);
    const updatedApp = db.prepare('SELECT * FROM applications WHERE id = ?').get(id);
    result.version = updatedApp.version;

    ctx.body = result;
});

module.exports = router;

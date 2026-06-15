const Router = require('koa-router');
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

const ROLE_PERMISSIONS = {
    loan: ['manager', 'supervisor'],
    credit: ['supervisor'],
    disbursement: ['president']
};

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

    if (!EVIDENCE_TABLES[type]) {
        ctx.status = 400;
        ctx.body = { error: '无效的凭证类型' };
        return;
    }

    if (!ROLE_PERMISSIONS[type].includes(user.role)) {
        ctx.status = 403;
        ctx.body = { error: `${user.role}角色无权修改${type}凭证` };
        return;
    }

    const app = db.prepare('SELECT * FROM applications WHERE id = ?').get(id);
    if (!app) {
        ctx.status = 404;
        ctx.body = { error: '申请不存在' };
        return;
    }

    const existing = db.prepare(`SELECT * FROM ${EVIDENCE_TABLES[type]} WHERE application_id = ?`).get(id);
    if (!existing) {
        ctx.status = 404;
        ctx.body = { error: '凭证不存在' };
        return;
    }

    const body = ctx.request.body;
    const updates = [];
    const values = [];

    for (const col of EVIDENCE_COLUMNS[type]) {
        if (body[col] !== undefined) {
            updates.push(`${col} = ?`);
            if (typeof body[col] === 'object' && body[col] !== null) {
                values.push(JSON.stringify(body[col]));
            } else {
                values.push(body[col]);
            }
        }
    }

    if (updates.length === 0) {
        ctx.status = 400;
        ctx.body = { error: '没有提供更新字段' };
        return;
    }

    values.push(id);
    db.prepare(`UPDATE ${EVIDENCE_TABLES[type]} SET ${updates.join(', ')} WHERE application_id = ?`).run(...values);

    const result = db.prepare(`SELECT * FROM ${EVIDENCE_TABLES[type]} WHERE application_id = ?`).get(id);
    ctx.body = result;
});

module.exports = router;

const Router = require('koa-router');
const { v4: uuidv4 } = require('uuid');
const db = require('../db/init');
const { requireRole } = require('../middleware/auth');

const router = new Router({ prefix: '/api/applications' });

const VALID_TRANSITIONS = {
    pending_review: { supervisor: ['credit_checking', 'abnormal'] },
    credit_checking: { supervisor: ['pending_confirm', 'abnormal'] },
    pending_confirm: { president: ['disbursed', 'abnormal'] },
    abnormal: { president: ['returned', 'reviewed'] },
    returned: { manager: ['pending_review'] },
    reviewed: {}
};

const STATUS_LABELS = {
    pending_review: '待确认',
    credit_checking: '征信核查中',
    abnormal: '异常',
    returned: '退回补正',
    reviewed: '已复查',
    pending_confirm: '待确认放款',
    disbursed: '已放款',
    rejected: '已拒绝',
};

function getAlertType(app) {
    if (app.status === 'abnormal' || app.status === 'returned') return 'warning';
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const due = new Date(app.due_date);
    due.setHours(0, 0, 0, 0);
    if (now > due && ['pending_review', 'credit_checking', 'pending_confirm'].includes(app.status)) return 'overdue';
    const diffDays = Math.ceil((due - now) / (1000 * 60 * 60 * 24));
    if (diffDays <= 3 && ['pending_review', 'credit_checking', 'pending_confirm'].includes(app.status)) return 'warning';
    return 'normal';
}

router.get('/', (ctx) => {
    const { status, role, alert_type } = ctx.query;
    let sql = 'SELECT * FROM applications WHERE 1=1';
    const params = [];

    if (status) {
        sql += ' AND status = ?';
        params.push(status);
    }
    if (role) {
        sql += ' AND current_role = ?';
        params.push(role);
    }

    sql += ' ORDER BY created_at DESC';
    let apps = db.prepare(sql).all(...params);

    apps = apps.map(app => {
        const a = { ...app };
        a.alert_type = getAlertType(a);
        return a;
    });

    if (alert_type) {
        apps = apps.filter(a => a.alert_type === alert_type);
    }

    ctx.body = apps;
});

router.get('/:id', (ctx) => {
    const app = db.prepare('SELECT * FROM applications WHERE id = ?').get(ctx.params.id);
    if (!app) {
        ctx.status = 404;
        ctx.body = { error: '申请不存在' };
        return;
    }

    const evidence_loan = db.prepare('SELECT * FROM evidence_loan WHERE application_id = ?').get(ctx.params.id);
    const evidence_credit = db.prepare('SELECT * FROM evidence_credit WHERE application_id = ?').get(ctx.params.id);
    const evidence_disbursement = db.prepare('SELECT * FROM evidence_disbursement WHERE application_id = ?').get(ctx.params.id);
    const process_records = db.prepare('SELECT * FROM process_records WHERE application_id = ? ORDER BY created_at').all(ctx.params.id);
    const attachments = db.prepare('SELECT * FROM attachments WHERE application_id = ? ORDER BY uploaded_at').all(ctx.params.id);

    const result = { ...app, alert_type: getAlertType(app) };
    result.evidence_loan = evidence_loan;
    result.evidence_credit = evidence_credit;
    result.evidence_disbursement = evidence_disbursement;
    result.process_records = process_records;
    result.attachments = attachments;

    ctx.body = result;
});

router.post('/', requireRole('manager'), (ctx) => {
    const {
        applicant_name, applicant_id_number, loan_amount, loan_purpose,
        loan_term, customer_info, material_checklist, due_date
    } = ctx.request.body;

    if (!applicant_name || !applicant_id_number || !loan_amount || !loan_purpose || !due_date) {
        ctx.status = 400;
        ctx.body = { error: '缺少必填字段' };
        return;
    }

    const user = ctx.state.user;
    const id = uuidv4();
    const now = new Date().toISOString();

    const supervisor = db.prepare("SELECT display_name FROM users WHERE role = 'supervisor' LIMIT 1").get();
    const handlerName = supervisor ? supervisor.display_name : '';

    const transaction = db.transaction(() => {
        db.prepare(`
            INSERT INTO applications (id, applicant_name, applicant_id_number, loan_amount, loan_purpose, status, current_role, current_handler, version, due_date, abnormal_reason, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, 'pending_review', 'supervisor', ?, 1, ?, NULL, ?, ?)
        `).run(id, applicant_name, applicant_id_number, loan_amount, loan_purpose, handlerName, due_date, now, now);

        db.prepare(`
            INSERT INTO evidence_loan (application_id, customer_info, loan_amount, loan_term, material_checklist, materials_complete)
            VALUES (?, ?, ?, ?, ?, 0)
        `).run(
            id,
            JSON.stringify(customer_info || {}),
            loan_amount,
            loan_term || 12,
            JSON.stringify(material_checklist || []),
        );

        db.prepare(`
            INSERT INTO evidence_credit (application_id, credit_report, credit_score, check_result, abnormal_mark, abnormal_reason)
            VALUES (?, '', 0, '', 0, '')
        `).run(id);

        db.prepare(`
            INSERT INTO evidence_disbursement (application_id, disbursement_conditions, approval_opinion, confirmed)
            VALUES (?, '[]', '', 0)
        `).run(id);

        db.prepare(`
            INSERT INTO process_records (id, application_id, operator, operator_role, action, from_status, to_status, remark, created_at)
            VALUES (?, ?, ?, 'manager', '提交申请', '创建', 'pending_review', ?, ?)
        `).run(uuidv4(), id, user.display_name, '客户提交贷款申请', now);
    });

    transaction();

    const result = db.prepare('SELECT * FROM applications WHERE id = ?').get(id);
    result.alert_type = getAlertType(result);
    ctx.status = 201;
    ctx.body = result;
});

router.put('/:id/status', (ctx) => {
    const { status: targetStatus, version, abnormal_reason, remark } = ctx.request.body;
    const user = ctx.state.user;
    const appId = ctx.params.id;

    if (!targetStatus) {
        ctx.status = 400;
        ctx.body = { error: '缺少目标状态' };
        return;
    }

    const app = db.prepare('SELECT * FROM applications WHERE id = ?').get(appId);
    if (!app) {
        ctx.status = 404;
        ctx.body = { error: '申请不存在' };
        return;
    }

    if (app.status === targetStatus) {
        ctx.status = 409;
        ctx.body = { error: '重复提交，申请已处于该状态' };
        return;
    }

    if (version === undefined || version !== app.version) {
        ctx.status = 409;
        ctx.body = { error: '版本冲突，数据已被修改，请刷新后重试' };
        return;
    }

    if (user.role !== app.current_role) {
        ctx.status = 403;
        ctx.body = { error: `当前用户角色(${user.role})无权处理此申请，需要${app.current_role}角色` };
        return;
    }

    if (user.display_name !== app.current_handler) {
        ctx.status = 403;
        ctx.body = { error: '当前用户不是该申请的处理人' };
        return;
    }

    const allowedTransitions = VALID_TRANSITIONS[app.status];
    if (!allowedTransitions) {
        ctx.status = 400;
        ctx.body = { error: '当前状态不允许状态变更' };
        return;
    }

    const roleAllowed = allowedTransitions[user.role];
    if (!roleAllowed || !roleAllowed.includes(targetStatus)) {
        ctx.status = 400;
        ctx.body = { error: `不允许从${app.status}变更为${targetStatus}` };
        return;
    }

    if (targetStatus === 'abnormal' && !abnormal_reason) {
        ctx.status = 400;
        ctx.body = { error: '标记异常必须提供异常原因' };
        return;
    }

    if (targetStatus === 'returned' && !abnormal_reason) {
        ctx.status = 400;
        ctx.body = { error: '退回修改必须提供退回原因' };
        return;
    }

    if (targetStatus === 'credit_checking') {
        const evidence = db.prepare('SELECT materials_complete FROM evidence_loan WHERE application_id = ?').get(appId);
        if (!evidence || evidence.materials_complete !== 1) {
            ctx.status = 400;
            ctx.body = { error: '贷款凭证材料不完整，无法进入征信核查' };
            return;
        }
    }

    if (targetStatus === 'pending_confirm') {
        const evidence = db.prepare('SELECT check_result FROM evidence_credit WHERE application_id = ?').get(appId);
        if (!evidence || !evidence.check_result) {
            ctx.status = 400;
            ctx.body = { error: '征信核查未完成，无法提交确认' };
            return;
        }
    }

    if (targetStatus === 'disbursed') {
        const evidence = db.prepare('SELECT confirmed FROM evidence_disbursement WHERE application_id = ?').get(appId);
        if (!evidence || evidence.confirmed !== 1) {
            ctx.status = 400;
            ctx.body = { error: '放款条件未确认，无法放款' };
            return;
        }
    }

    let newRole = app.current_role;
    let newHandler = app.current_handler;
    const now = new Date().toISOString();

    if (targetStatus === 'pending_review') {
        newRole = 'supervisor';
        const supervisor = db.prepare("SELECT display_name FROM users WHERE role = 'supervisor' LIMIT 1").get();
        newHandler = supervisor ? supervisor.display_name : '';
    } else if (targetStatus === 'credit_checking') {
        newRole = 'supervisor';
        newHandler = user.display_name;
    } else if (targetStatus === 'pending_confirm') {
        newRole = 'president';
        const president = db.prepare("SELECT display_name FROM users WHERE role = 'president' LIMIT 1").get();
        newHandler = president ? president.display_name : '';
    } else if (targetStatus === 'disbursed') {
        newRole = '';
        newHandler = '';
    } else if (targetStatus === 'abnormal') {
        newRole = 'president';
        const president = db.prepare("SELECT display_name FROM users WHERE role = 'president' LIMIT 1").get();
        newHandler = president ? president.display_name : '';
    } else if (targetStatus === 'returned') {
        newRole = 'manager';
        const manager = db.prepare("SELECT display_name FROM users WHERE role = 'manager' LIMIT 1").get();
        newHandler = manager ? manager.display_name : '';
    } else if (targetStatus === 'reviewed') {
        const lastAbnormalFrom = db.prepare(
            "SELECT from_status FROM process_records WHERE application_id = ? AND to_status = 'abnormal' ORDER BY created_at DESC LIMIT 1"
        ).get(appId);
        if (lastAbnormalFrom && lastAbnormalFrom.from_status) {
            const prevStatus = lastAbnormalFrom.from_status;
            if (prevStatus === 'pending_review') {
                newRole = 'supervisor';
                const supervisor = db.prepare("SELECT display_name FROM users WHERE role = 'supervisor' LIMIT 1").get();
                newHandler = supervisor ? supervisor.display_name : '';
            } else if (prevStatus === 'credit_checking') {
                newRole = 'supervisor';
                const supervisor = db.prepare("SELECT display_name FROM users WHERE role = 'supervisor' LIMIT 1").get();
                newHandler = supervisor ? supervisor.display_name : '';
            } else if (prevStatus === 'pending_confirm') {
                newRole = 'president';
                const president = db.prepare("SELECT display_name FROM users WHERE role = 'president' LIMIT 1").get();
                newHandler = president ? president.display_name : '';
            }
        }
    }

    const actionMap = {
        credit_checking: '初审通过',
        pending_confirm: '征信核查完成',
        disbursed: '审批通过，已放款',
        abnormal: '标记异常',
        returned: '退回修改',
        reviewed: '审核通过，恢复流程',
        pending_review: '修改后重新提交'
    };

    const transaction = db.transaction(() => {
        const newAbnormalReason = targetStatus === 'abnormal' || targetStatus === 'returned' ? abnormal_reason : null;

        db.prepare(`
            UPDATE applications SET status = ?, current_role = ?, current_handler = ?, version = version + 1,
            abnormal_reason = ?, updated_at = ? WHERE id = ?
        `).run(targetStatus, newRole, newHandler, newAbnormalReason, now, appId);

        let processRemark = '';
        if (abnormal_reason) {
            processRemark = abnormal_reason;
        } else if (remark) {
            processRemark = remark;
        } else {
            processRemark = `${app.status}→${targetStatus}`;
        }

        db.prepare(`
            INSERT INTO process_records (id, application_id, operator, operator_role, action, from_status, to_status, remark, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
            uuidv4(), appId, user.display_name, user.role,
            actionMap[targetStatus] || '状态变更', app.status, targetStatus,
            processRemark, now
        );
    });

    transaction();

    const result = db.prepare('SELECT * FROM applications WHERE id = ?').get(appId);
    result.alert_type = getAlertType(result);
    ctx.body = result;
});

router.post('/batch', (ctx) => {
    const { items } = ctx.request.body;
    if (!Array.isArray(items) || items.length === 0) {
        ctx.status = 400;
        ctx.body = { error: '请提供批量操作项' };
        return;
    }

    const user = ctx.state.user;
    const results = [];
    const now = new Date().toISOString();

    const transaction = db.transaction(() => {
        for (const item of items) {
            const { application_id, status: targetStatus, version, abnormal_reason, remark } = item;

            try {
                const app = db.prepare('SELECT * FROM applications WHERE id = ?').get(application_id);
                if (!app) {
                    results.push({ application_id, applicant_name: '', success: false, reason: '申请不存在' });
                    continue;
                }

                const actionMap = {
                    credit_checking: '初审通过',
                    pending_confirm: '征信核查完成',
                    disbursed: '审批通过，已放款',
                    abnormal: '标记异常',
                    returned: '退回修改',
                    reviewed: '审核通过，恢复流程',
                    pending_review: '修改后重新提交'
                };

                const addAudit = (success, reason) => {
                    const actionLabel = success
                        ? `${actionMap[targetStatus] || '状态变更'}(批量)`
                        : '批量推进失败';
                    db.prepare(`
                        INSERT INTO process_records (id, application_id, operator, operator_role, action, from_status, to_status, remark, created_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    `).run(
                        uuidv4(),
                        application_id,
                        user.display_name,
                        user.role,
                        actionLabel,
                        app.status,
                        success ? targetStatus : app.status,
                        success ? `批量操作：${app.status}→${targetStatus}${reason ? ' - ' + reason : ''}` : `拦截原因：${reason}`,
                        now
                    );
                };

                if (app.status === targetStatus) {
                    const reason = '重复提交，申请已处于该状态';
                    addAudit(false, reason);
                    results.push({ application_id, applicant_name: app.applicant_name, success: false, reason });
                    continue;
                }

                if (version === undefined || version !== app.version) {
                    const reason = '版本冲突，数据已被修改';
                    addAudit(false, reason);
                    results.push({ application_id, applicant_name: app.applicant_name, success: false, reason });
                    continue;
                }

                if (user.role !== app.current_role) {
                    const reason = `当前用户角色无权处理，需要${app.current_role}角色`;
                    addAudit(false, reason);
                    results.push({ application_id, applicant_name: app.applicant_name, success: false, reason });
                    continue;
                }

                if (user.display_name !== app.current_handler) {
                    const reason = '当前用户不是该申请的处理人';
                    addAudit(false, reason);
                    results.push({ application_id, applicant_name: app.applicant_name, success: false, reason });
                    continue;
                }

                const allowedTransitions = VALID_TRANSITIONS[app.status];
                if (!allowedTransitions) {
                    const reason = '当前状态不允许状态变更';
                    addAudit(false, reason);
                    results.push({ application_id, applicant_name: app.applicant_name, success: false, reason });
                    continue;
                }

                const roleAllowed = allowedTransitions[user.role];
                if (!roleAllowed || !roleAllowed.includes(targetStatus)) {
                    const reason = `不允许从${app.status}变更为${targetStatus}`;
                    addAudit(false, reason);
                    results.push({ application_id, applicant_name: app.applicant_name, success: false, reason });
                    continue;
                }

                if (targetStatus === 'abnormal' && !abnormal_reason) {
                    const reason = '标记异常必须提供异常原因';
                    addAudit(false, reason);
                    results.push({ application_id, applicant_name: app.applicant_name, success: false, reason });
                    continue;
                }

                if (targetStatus === 'returned' && !abnormal_reason) {
                    const reason = '退回修改必须提供退回原因';
                    addAudit(false, reason);
                    results.push({ application_id, applicant_name: app.applicant_name, success: false, reason });
                    continue;
                }

                if (targetStatus === 'credit_checking') {
                    const evidence = db.prepare('SELECT materials_complete FROM evidence_loan WHERE application_id = ?').get(application_id);
                    if (!evidence || evidence.materials_complete !== 1) {
                        const reason = '贷款凭证材料不完整';
                        addAudit(false, reason);
                        results.push({ application_id, applicant_name: app.applicant_name, success: false, reason });
                        continue;
                    }
                }

                if (targetStatus === 'pending_confirm') {
                    const evidence = db.prepare('SELECT check_result FROM evidence_credit WHERE application_id = ?').get(application_id);
                    if (!evidence || !evidence.check_result) {
                        const reason = '征信核查未完成';
                        addAudit(false, reason);
                        results.push({ application_id, applicant_name: app.applicant_name, success: false, reason });
                        continue;
                    }
                }

                if (targetStatus === 'disbursed') {
                    const evidence = db.prepare('SELECT confirmed FROM evidence_disbursement WHERE application_id = ?').get(application_id);
                    if (!evidence || evidence.confirmed !== 1) {
                        const reason = '放款条件未确认';
                        addAudit(false, reason);
                        results.push({ application_id, applicant_name: app.applicant_name, success: false, reason });
                        continue;
                    }
                }

                const alertType = getAlertType(app);
                if (alertType === 'overdue') {
                    addAudit(false, '申请已逾期，需先处理逾期');
                    results.push({ application_id, applicant_name: app.applicant_name, success: false, reason: '申请已逾期，需先处理逾期' });
                    continue;
                }

                let newRole = app.current_role;
                let newHandler = app.current_handler;

                if (targetStatus === 'pending_review') {
                    newRole = 'supervisor';
                    const supervisor = db.prepare("SELECT display_name FROM users WHERE role = 'supervisor' LIMIT 1").get();
                    newHandler = supervisor ? supervisor.display_name : '';
                } else if (targetStatus === 'credit_checking') {
                    newRole = 'supervisor';
                    newHandler = user.display_name;
                } else if (targetStatus === 'pending_confirm') {
                    newRole = 'president';
                    const president = db.prepare("SELECT display_name FROM users WHERE role = 'president' LIMIT 1").get();
                    newHandler = president ? president.display_name : '';
                } else if (targetStatus === 'disbursed') {
                    newRole = '';
                    newHandler = '';
                } else if (targetStatus === 'abnormal') {
                    newRole = 'president';
                    const president = db.prepare("SELECT display_name FROM users WHERE role = 'president' LIMIT 1").get();
                    newHandler = president ? president.display_name : '';
                } else if (targetStatus === 'returned') {
                    newRole = 'manager';
                    const manager = db.prepare("SELECT display_name FROM users WHERE role = 'manager' LIMIT 1").get();
                    newHandler = manager ? manager.display_name : '';
                } else if (targetStatus === 'reviewed') {
                    const lastAbnormalFrom = db.prepare(
                        "SELECT from_status FROM process_records WHERE application_id = ? AND to_status = 'abnormal' ORDER BY created_at DESC LIMIT 1"
                    ).get(application_id);
                    if (lastAbnormalFrom && lastAbnormalFrom.from_status) {
                        const prevStatus = lastAbnormalFrom.from_status;
                        if (prevStatus === 'pending_review' || prevStatus === 'credit_checking') {
                            newRole = 'supervisor';
                            const supervisor = db.prepare("SELECT display_name FROM users WHERE role = 'supervisor' LIMIT 1").get();
                            newHandler = supervisor ? supervisor.display_name : '';
                        } else if (prevStatus === 'pending_confirm') {
                            newRole = 'president';
                            const president = db.prepare("SELECT display_name FROM users WHERE role = 'president' LIMIT 1").get();
                            newHandler = president ? president.display_name : '';
                        }
                    }
                }

                const newAbnormalReason = targetStatus === 'abnormal' || targetStatus === 'returned' ? abnormal_reason : null;

                db.prepare(`
                    UPDATE applications SET status = ?, current_role = ?, current_handler = ?, version = version + 1,
                    abnormal_reason = ?, updated_at = ? WHERE id = ?
                `).run(targetStatus, newRole, newHandler, newAbnormalReason, now, application_id);

                addAudit(true, remark || '批量操作通过');

                results.push({ application_id, applicant_name: app.applicant_name, success: true, reason: '' });
            } catch (e) {
                results.push({ application_id, applicant_name: '', success: false, reason: e.message });
            }
        }
    });

    try {
        transaction();
    } catch (e) {
        ctx.status = 500;
        ctx.body = { error: '批量处理失败：' + e.message };
        return;
    }

    ctx.body = results;
});

router.post('/:id/attachments', (ctx) => {
    const appId = ctx.params.id;
    const user = ctx.state.user;
    const { name, type, content } = ctx.request.body;

    if (!name || !type) {
        ctx.status = 400;
        ctx.body = { error: '缺少附件名称或类型' };
        return;
    }

    const app = db.prepare('SELECT * FROM applications WHERE id = ?').get(appId);
    if (!app) {
        ctx.status = 404;
        ctx.body = { error: '申请不存在' };
        return;
    }

    if (app.status === 'returned') {
        if (user.role !== 'manager') {
            ctx.status = 403;
            ctx.body = { error: '退回补正状态仅客户经理可上传补正材料' };
            return;
        }
        if (user.display_name !== app.current_handler) {
            ctx.status = 403;
            ctx.body = { error: '当前用户不是该申请的补正处理人' };
            return;
        }
    } else if (app.status === 'pending_review') {
        if (user.role === 'manager') {
            const creator = db.prepare(
                "SELECT operator FROM process_records WHERE application_id = ? AND operator_role = 'manager' AND action = '提交申请' LIMIT 1"
            ).get(appId);
            if (!creator || creator.operator !== user.display_name) {
                ctx.status = 403;
                ctx.body = { error: '仅进件提交人可在此阶段上传附件' };
                return;
            }
        } else if (user.role !== app.current_role || user.display_name !== app.current_handler) {
            ctx.status = 403;
            ctx.body = { error: '当前用户无权在此申请上传附件' };
            return;
        }
    } else {
        if (user.role !== app.current_role || user.display_name !== app.current_handler) {
            ctx.status = 403;
            ctx.body = { error: '当前用户无权在此申请上传附件' };
            return;
        }
    }

    if (app.status === 'disbursed' || app.status === 'reviewed') {
        ctx.status = 400;
        ctx.body = { error: '当前状态不允许上传附件' };
        return;
    }

    const id = uuidv4();
    const now = new Date().toISOString();
    const actionLabel = app.status === 'returned' ? '上传补正材料' : '上传附件';

    const transaction = db.transaction(() => {
        db.prepare(`
            INSERT INTO attachments (id, application_id, name, type, content, uploaded_by, uploaded_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(id, appId, name, type, content || '', user.display_name, now);

        db.prepare(`
            INSERT INTO process_records (id, application_id, operator, operator_role, action, from_status, to_status, remark, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(uuidv4(), appId, user.display_name, user.role, `${actionLabel}：${name}`, app.status, app.status, `附件类型：${type}${content ? '；内容：' + content : ''}`, now);
    });

    transaction();

    const result = db.prepare('SELECT * FROM attachments WHERE id = ?').get(id);
    ctx.status = 201;
    ctx.body = result;
});

router.get('/:id/attachments', (ctx) => {
    const appId = ctx.params.id;
    const attachments = db.prepare('SELECT * FROM attachments WHERE application_id = ? ORDER BY uploaded_at DESC').all(appId);
    ctx.body = attachments;
});

module.exports = router;

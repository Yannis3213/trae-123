const Router = require('koa-router');
const db = require('../db/init');

const router = new Router({ prefix: '/api' });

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

router.get('/stats', (ctx) => {
    const statusCounts = db.prepare(`
        SELECT status, COUNT(*) as count FROM applications GROUP BY status
    `).all();

    const apps = db.prepare('SELECT * FROM applications').all();
    let normal = 0, warning = 0, overdue = 0;
    for (const app of apps) {
        const alert = getAlertType(app);
        if (alert === 'normal') normal++;
        else if (alert === 'warning') warning++;
        else if (alert === 'overdue') overdue++;
    }

    const byRole = db.prepare(`
        SELECT current_role as role, COUNT(*) as count
        FROM applications
        WHERE current_role != '' AND current_role IS NOT NULL
        GROUP BY current_role
    `).all();

    const byHandler = db.prepare(`
        SELECT current_handler as handler, current_role as role, COUNT(*) as count
        FROM applications
        WHERE current_handler != '' AND current_handler IS NOT NULL
        GROUP BY current_handler, current_role
    `).all();

    const byAlertByRole = {};
    for (const app of apps) {
        const alert = getAlertType(app);
        const role = app.current_role || 'none';
        if (!byAlertByRole[role]) {
            byAlertByRole[role] = { normal: 0, warning: 0, overdue: 0 };
        }
        byAlertByRole[role][alert]++;
    }

    const byAlertByHandler = {};
    for (const app of apps) {
        if (!app.current_handler) continue;
        const alert = getAlertType(app);
        const handler = app.current_handler;
        if (!byAlertByHandler[handler]) {
            byAlertByHandler[handler] = { normal: 0, warning: 0, overdue: 0, role: app.current_role };
        }
        byAlertByHandler[handler][alert]++;
    }

    ctx.body = {
        by_status: statusCounts.reduce((acc, row) => { acc[row.status] = row.count; return acc; }, {}),
        by_alert: { normal, warning, overdue },
        by_role: byRole.reduce((acc, row) => { acc[row.role] = row.count; return acc; }, {}),
        by_handler: byHandler.reduce((acc, row) => {
            if (!acc[row.handler]) acc[row.handler] = {};
            acc[row.handler] = { count: row.count, role: row.role };
            return acc;
        }, {}),
        by_alert_by_role: byAlertByRole,
        by_alert_by_handler: byAlertByHandler,
        total: apps.length
    };
});

router.get('/alerts', (ctx) => {
    const apps = db.prepare('SELECT * FROM applications ORDER BY created_at DESC').all();

    const grouped = { normal: [], warning: [], overdue: [] };
    for (const app of apps) {
        const a = { ...app };
        a.alert_type = getAlertType(a);
        grouped[a.alert_type].push(a);
    }

    const byRole = { manager: { normal: [], warning: [], overdue: [] }, supervisor: { normal: [], warning: [], overdue: [] }, president: { normal: [], warning: [], overdue: [] } };
    for (const app of apps) {
        if (!app.current_role || !byRole[app.current_role]) continue;
        const a = { ...app };
        a.alert_type = getAlertType(a);
        byRole[app.current_role][a.alert_type].push(a);
    }

    ctx.body = { ...grouped, by_role: byRole };
});

module.exports = router;

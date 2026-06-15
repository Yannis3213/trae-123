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

    ctx.body = {
        by_status: statusCounts.reduce((acc, row) => { acc[row.status] = row.count; return acc; }, {}),
        by_alert: { normal, warning, overdue },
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

    ctx.body = grouped;
});

module.exports = router;

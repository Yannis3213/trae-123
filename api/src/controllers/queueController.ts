import { Hono } from 'hono';
import { getDb } from '../database/db.js';
import { authMiddleware } from '../middleware/auth.js';

const queue = new Hono();

queue.use('/*', authMiddleware);

queue.get('/', (c) => {
  const db = getDb();
  const responsiblePerson = c.req.query('responsiblePerson');
  const month = c.req.query('month');
  const alertLevel = c.req.query('alertLevel');

  let whereClause = 'WHERE 1=1';
  const params: any[] = [];

  if (responsiblePerson) {
    whereClause += ' AND responsiblePersonName LIKE ?';
    params.push(`%${responsiblePerson}%`);
  }
  if (month) {
    whereClause += ' AND (deadline LIKE ? OR createdAt LIKE ?)';
    params.push(`${month}%`, `${month}%`);
  }
  if (alertLevel) {
    whereClause += ' AND alertLevel = ?';
    params.push(alertLevel);
  }

  const forms = db.prepare(
    `SELECT * FROM calibration_forms ${whereClause} ORDER BY deadline ASC`
  ).all(...params) as any[];

  const items = forms.map((form) => {
    const deadlineDate = new Date(form.deadline);
    const now = new Date();
    const diffMs = now.getTime() - deadlineDate.getTime();
    const daysOverdue = diffMs > 0 ? Math.ceil(diffMs / (1000 * 60 * 60 * 24)) : 0;

    return {
      formId: form.id,
      formNo: form.formNo,
      equipmentName: form.equipmentName,
      responsiblePersonName: form.responsiblePersonName,
      deadline: form.deadline,
      alertLevel: form.alertLevel,
      status: form.status,
      daysOverdue,
    };
  });

  const statusCounts: Record<string, number> = {};
  let overdueCount = 0;

  for (const item of items) {
    statusCounts[item.status] = (statusCounts[item.status] || 0) + 1;
    if (item.daysOverdue > 0) overdueCount++;
  }

  return c.json({
    items,
    summary: {
      pending: statusCounts['待确认'] || 0,
      exception: statusCounts['异常'] || 0,
      reviewed: statusCounts['已复查'] || 0,
      overdueCount,
      total: items.length,
    },
  });
});

export default queue;

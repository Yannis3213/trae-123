import { Hono } from 'hono';
import { getDb } from '../database/db.js';
import { authMiddleware } from '../middleware/auth.js';

const queue = new Hono();

queue.use('/*', authMiddleware);

queue.get('/', (c) => {
  const db = getDb();

  const forms = db.prepare('SELECT * FROM calibration_forms ORDER BY deadline ASC').all() as any[];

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
  const alertLevelCounts: Record<string, number> = {};
  let overdueCount = 0;

  for (const item of items) {
    statusCounts[item.status] = (statusCounts[item.status] || 0) + 1;
    alertLevelCounts[item.alertLevel] = (alertLevelCounts[item.alertLevel] || 0) + 1;
    if (item.daysOverdue > 0) overdueCount++;
  }

  return c.json({
    items,
    summary: {
      statusCounts,
      alertLevelCounts,
      overdueCount,
      total: items.length,
    },
  });
});

export default queue;

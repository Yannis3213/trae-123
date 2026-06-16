import { Hono } from 'hono';
import { getDb } from '../database/db.js';
import { authMiddleware } from '../middleware/auth.js';
import { Context } from 'hono';

const stats = new Hono();

stats.use('/*', authMiddleware);

stats.get('/summary', (c) => {
  const db = getDb();

  const byStatusRows = db.prepare('SELECT status, COUNT(*) as count FROM calibration_forms GROUP BY status').all() as Array<{ status: string; count: number }>;
  const byStatus: Record<string, number> = {};
  for (const row of byStatusRows) {
    byStatus[row.status] = row.count;
  }

  const byResponsibleRows = db.prepare('SELECT responsiblePersonName as name, COUNT(*) as count FROM calibration_forms GROUP BY responsiblePersonName').all() as Array<{ name: string; count: number }>;

  const now = new Date();
  const overdueCount = (db.prepare('SELECT COUNT(*) as count FROM calibration_forms WHERE deadline < ? AND status != ?').get(now.toISOString(), '已复查') as any).count;

  return c.json({
    byStatus,
    byResponsible: byResponsibleRows,
    overdue: overdueCount,
  });
});

stats.get('/export', (c: Context) => {
  const db = getDb();
  const forms = db.prepare('SELECT * FROM calibration_forms ORDER BY createdAt DESC').all() as any[];

  const headers = ['编号', '校准单号', '设备名称', '设备型号', '校准日期', '校准结果', '状态', '预警等级', '责任人', '截止时间', '创建时间', '更新时间'];
  const rows = forms.map((f) => [
    f.id,
    f.formNo,
    f.equipmentName,
    f.equipmentModel,
    f.calibrationDate,
    f.calibrationResult,
    f.status,
    f.alertLevel,
    f.responsiblePersonName,
    f.deadline,
    f.createdAt,
    f.updatedAt,
  ]);

  const csvLines = [headers.join(','), ...rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))];
  const csvContent = '\uFEFF' + csvLines.join('\n');

  return new Response(csvContent, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename=calibration_export.csv',
    },
  });
});

export default stats;

import { Hono } from 'hono';
import { getDb } from '../database/db.js';
import { authMiddleware } from '../middleware/auth.js';
import { Context } from 'hono';

const stats = new Hono();

stats.use('/*', authMiddleware);

stats.get('/summary', (c) => {
  const db = getDb();
  const startDate = c.req.query('startDate');
  const endDate = c.req.query('endDate');

  let dateFilter = '';
  const params: any[] = [];

  if (startDate) {
    dateFilter += ' AND createdAt >= ?';
    params.push(startDate);
  }
  if (endDate) {
    dateFilter += ' AND createdAt <= ?';
    params.push(endDate + 'T23:59:59');
  }

  const byStatusRows = db.prepare(
    `SELECT status, COUNT(*) as count FROM calibration_forms WHERE 1=1 ${dateFilter} GROUP BY status`
  ).all(...params) as Array<{ status: string; count: number }>;
  const byStatus: Record<string, number> = {};
  for (const row of byStatusRows) {
    byStatus[row.status] = row.count;
  }

  const byResponsibleRows = db.prepare(
    `SELECT responsiblePersonName as name, COUNT(*) as count FROM calibration_forms WHERE 1=1 ${dateFilter} GROUP BY responsiblePersonName`
  ).all(...params) as Array<{ name: string; count: number }>;

  const overdueCount = (db.prepare(
    `SELECT COUNT(*) as count FROM calibration_forms WHERE deadline < ? AND status != ? ${dateFilter}`
  ).get(new Date().toISOString(), '已复查', ...params) as any).count;

  return c.json({
    byStatus,
    byResponsible: byResponsibleRows,
    overdue: overdueCount,
  });
});

stats.get('/export', (c: Context) => {
  const db = getDb();
  const startDate = c.req.query('startDate');
  const endDate = c.req.query('endDate');
  const statusFilter = c.req.query('status');

  let whereClause = 'WHERE 1=1';
  const params: any[] = [];

  if (startDate) {
    whereClause += ' AND cf.createdAt >= ?';
    params.push(startDate);
  }
  if (endDate) {
    whereClause += ' AND cf.createdAt <= ?';
    params.push(endDate + 'T23:59:59');
  }
  if (statusFilter) {
    whereClause += ' AND cf.status = ?';
    params.push(statusFilter);
  }

  const forms = db.prepare(
    `SELECT cf.*, (SELECT COUNT(*) FROM process_records WHERE formId = cf.id) as processCount, (SELECT COUNT(*) FROM audit_notes WHERE formId = cf.id) as auditCount FROM calibration_forms cf ${whereClause} ORDER BY cf.createdAt DESC`
  ).all(...params) as any[];

  const headers = ['编号', '校准单号', '设备名称', '设备型号', '校准日期', '校准结果', '状态', '预警等级', '责任人', '截止时间', '创建时间', '更新时间', '处理记录数', '审计备注数'];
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
    f.processCount || 0,
    f.auditCount || 0,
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

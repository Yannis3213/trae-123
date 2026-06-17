import { FastifyInstance } from 'fastify';
import db from '../db.js';
import { authMiddleware } from '../middleware/auth.js';

export default async function exportRoutes(app: FastifyInstance) {
  app.addHook('onRequest', authMiddleware);

  app.get('/preview', async (request) => {
    const { status, complaint_type, start_date, end_date } = request.query as any;

    let whereClause = '1=1';
    const params: any[] = [];

    if (status) {
      whereClause += ' AND c.status = ?';
      params.push(status);
    }

    if (complaint_type) {
      whereClause += ' AND c.complaint_type = ?';
      params.push(complaint_type);
    }

    if (start_date) {
      whereClause += ' AND c.created_at >= ?';
      params.push(start_date);
    }

    if (end_date) {
      whereClause += ' AND c.created_at <= ?';
      params.push(end_date);
    }

    const total = (db.prepare(`SELECT COUNT(*) as count FROM complaints c WHERE ${whereClause}`).get(...params) as any).count;
    return { count: total };
  });

  app.get('/', async (request, reply) => {
    const { status, search, complaint_type, start_date, end_date } = request.query as any;

    let whereClause = '1=1';
    const params: any[] = [];

    if (status) {
      whereClause += ' AND c.status = ?';
      params.push(status);
    }

    if (complaint_type) {
      whereClause += ' AND c.complaint_type = ?';
      params.push(complaint_type);
    }

    if (search) {
      whereClause += ' AND (c.complaint_no LIKE ? OR c.tourist_name LIKE ? OR c.scenic_spot LIKE ?)';
      const keyword = `%${search}%`;
      params.push(keyword, keyword, keyword);
    }

    if (start_date) {
      whereClause += ' AND c.created_at >= ?';
      params.push(start_date);
    }

    if (end_date) {
      whereClause += ' AND c.created_at <= ?';
      params.push(end_date);
    }

    const rows = db.prepare(
      `SELECT c.complaint_no, c.tourist_name, c.tourist_phone, c.scenic_spot, c.complaint_type, c.complaint_content, c.status, c.priority, c.created_at, u.display_name as assigned_name, cb.display_name as creator_name
       FROM complaints c
       LEFT JOIN users u ON c.assigned_to = u.id
       LEFT JOIN users cb ON c.created_by = cb.id
       WHERE ${whereClause}
       ORDER BY c.created_at DESC`
    ).all(...params) as any[];

    const BOM = '\uFEFF';
    const headers = ['工单编号', '游客姓名', '联系电话', '景区名称', '投诉类型', '投诉内容', '状态', '优先级', '创建时间', '处理人', '创建人'];
    const statusMap: Record<string, string> = {
      pending_verify: '待审核',
      verify_failed: '审核未通过',
      verify_passed: '审核通过',
    };
    const priorityMap: Record<string, string> = {
      low: '低',
      normal: '普通',
      high: '高',
      urgent: '紧急',
    };

    const csvRows = [headers.join(',')];
    for (const r of rows) {
      const escapedContent = `"${(r.complaint_content || '').replace(/"/g, '""')}"`;
      const row = [
        r.complaint_no,
        r.tourist_name,
        r.tourist_phone || '',
        r.scenic_spot,
        r.complaint_type,
        escapedContent,
        statusMap[r.status] || r.status,
        priorityMap[r.priority] || r.priority,
        r.created_at,
        r.assigned_name || '',
        r.creator_name || '',
      ];
      csvRows.push(row.join(','));
    }

    const csv = BOM + csvRows.join('\n');

    reply.header('Content-Type', 'text/csv; charset=utf-8');
    reply.header('Content-Disposition', `attachment; filename="complaints_export_${new Date().toISOString().slice(0, 10)}.csv"`);
    return reply.send(csv);
  });
}

import { FastifyInstance } from 'fastify';
import db from '../db.js';
import { authMiddleware } from '../middleware/auth.js';

export default async function statisticsRoutes(app: FastifyInstance) {
  app.addHook('onRequest', authMiddleware);

  app.get('/', async () => {
    const statusCounts = db.prepare(
      `SELECT status, COUNT(*) as count FROM complaints GROUP BY status`
    ).all() as { status: string; count: number }[];

    const typeCounts = db.prepare(
      `SELECT complaint_type, COUNT(*) as count FROM complaints GROUP BY complaint_type`
    ).all() as { complaint_type: string; count: number }[];

    const priorityCounts = db.prepare(
      `SELECT priority, COUNT(*) as count FROM complaints GROUP BY priority`
    ).all() as { priority: string; count: number }[];

    const total = (db.prepare('SELECT COUNT(*) as count FROM complaints').get() as any).count;

    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const sevenDaysAgoStr = sevenDaysAgo.toISOString().replace('T', ' ').slice(0, 19);

    const trend = db.prepare(
      `SELECT DATE(created_at) as date, COUNT(*) as count FROM complaints WHERE created_at >= ? GROUP BY DATE(created_at) ORDER BY date`
    ).all(sevenDaysAgoStr) as { date: string; count: number }[];

    const pendingVerifyCount = statusCounts.find(s => s.status === 'pending_verify')?.count || 0;
    const verifyFailedCount = statusCounts.find(s => s.status === 'verify_failed')?.count || 0;
    const verifyPassedCount = statusCounts.find(s => s.status === 'verify_passed')?.count || 0;

    return {
      total,
      pending_verify: pendingVerifyCount,
      verify_failed: verifyFailedCount,
      verify_passed: verifyPassedCount,
      status_distribution: statusCounts.map(s => ({ status: s.status, count: s.count })),
      type_distribution: typeCounts.map(t => ({ complaint_type: t.complaint_type, count: t.count })),
      priority_distribution: priorityCounts.map(p => ({ priority: p.priority, count: p.count })),
      recent_trend: trend.map(t => ({ date: t.date, count: t.count })),
    };
  });
}

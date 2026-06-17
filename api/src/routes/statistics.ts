import { FastifyInstance } from 'fastify';
import db from '../db.js';
import { authMiddleware } from '../middleware/auth.js';

export default async function statisticsRoutes(app: FastifyInstance) {
  app.addHook('onRequest', authMiddleware);

  app.get('/', async (request) => {
    const statusCounts = db.prepare(
      `SELECT status, COUNT(*) as count FROM complaints GROUP BY status`
    ).all() as { status: string; count: number }[];

    const typeCounts = db.prepare(
      `SELECT complaint_type, COUNT(*) as count FROM complaints GROUP BY complaint_type`
    ).all() as { complaint_type: string; count: number }[];

    const total = (db.prepare('SELECT COUNT(*) as count FROM complaints').get() as any).count;

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const thirtyDaysAgoStr = thirtyDaysAgo.toISOString().replace('T', ' ').slice(0, 19);

    const trend = db.prepare(
      `SELECT DATE(created_at) as date, COUNT(*) as count FROM complaints WHERE created_at >= ? GROUP BY DATE(created_at) ORDER BY date`
    ).all(thirtyDaysAgoStr) as { date: string; count: number }[];

    const pendingVerifyCount = statusCounts.find(s => s.status === 'pending_verify')?.count || 0;
    const verifyFailedCount = statusCounts.find(s => s.status === 'verify_failed')?.count || 0;
    const verifyPassedCount = statusCounts.find(s => s.status === 'verify_passed')?.count || 0;

    const unreadNotifications = (db.prepare(
      `SELECT COUNT(*) as count FROM notifications WHERE user_id = ? AND is_read = 0`
    ).get(request.user.id) as any).count;

    return {
      total,
      statusCounts: {
        pending_verify: pendingVerifyCount,
        verify_failed: verifyFailedCount,
        verify_passed: verifyPassedCount,
      },
      typeCounts,
      trend,
      unreadNotifications,
    };
  });
}

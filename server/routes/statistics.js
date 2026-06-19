const { getDb, get, all } = require("../db");

async function statisticsRoutes(fastify) {
  fastify.get("/api/statistics", async () => {
    await getDb();

    const statusCounts = all("SELECT status, COUNT(*) as count FROM renewal_tasks GROUP BY status");
    const typeCounts = all("SELECT renewal_type, COUNT(*) as count FROM renewal_tasks GROUP BY renewal_type");
    const priorityCounts = all("SELECT priority, COUNT(*) as count FROM renewal_tasks GROUP BY priority");

    const expiringSoon = get(
      "SELECT COUNT(*) as count FROM renewal_tasks WHERE expiry_date <= date('now', '+7 days') AND status != '已关闭'"
    );

    const overdue = get(
      "SELECT COUNT(*) as count FROM renewal_tasks WHERE deadline < date('now') AND status != '已关闭'"
    );

    const batchStats = get(
      `SELECT COUNT(*) as total_batches,
        SUM(success_count) as total_success,
        SUM(fail_count) as total_fail,
        SUM(duplicate_count) as total_duplicate
      FROM batch_imports`
    );

    return {
      statusCounts,
      typeCounts,
      priorityCounts,
      expiringSoon: expiringSoon?.count || 0,
      overdue: overdue?.count || 0,
      batchStats,
    };
  });

  fastify.get("/api/offline-ledger", async (request) => {
    await getDb();
    const { batch_id } = request.query;
    let rows;
    if (batch_id) {
      rows = all("SELECT * FROM offline_ledger WHERE batch_id = ? ORDER BY created_at DESC", [batch_id]);
    } else {
      rows = all("SELECT * FROM offline_ledger ORDER BY created_at DESC");
    }
    const parsedLedger = rows.map((l) => {
      const parsed = { ...l };
      try {
        const p = JSON.parse(l.parsed_data || "{}");
        parsed.diff_details = p.diff_details || [];
        parsed.record = p;
      } catch {
        parsed.diff_details = [];
      }
      return parsed;
    });
    return { ledger: parsedLedger };
  });

  fastify.get("/api/users", async () => {
    await getDb();
    const rows = all("SELECT id, username, name, role FROM users");
    return { users: rows };
  });
}

module.exports = statisticsRoutes;

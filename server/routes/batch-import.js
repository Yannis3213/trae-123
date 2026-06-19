const { getDb, get, all, run } = require("../db");
const { v4: uuidv4 } = require("uuid");

async function batchImportRoutes(fastify) {
  fastify.post("/api/batch-import", async (request, reply) => {
    const { records, source = "批量导入" } = request.body || {};
    if (!records || !Array.isArray(records) || records.length === 0) {
      return reply.code(400).send({ error: "导入记录不能为空" });
    }

    await getDb();
    const batchId = `BATCH-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${uuidv4().slice(0, 6)}`;

    let successCount = 0;
    let failCount = 0;
    let duplicateCount = 0;
    const results = [];

    for (const record of records) {
      const originalText = record.original_text || JSON.stringify(record);
      const parsedData = JSON.stringify(record);

      if (!record.member_name || !record.member_id) {
        failCount++;
        results.push({ record, status: "失败", reason: "缺少必填字段（会员姓名或会员编号）" });
        run(
          `INSERT INTO offline_ledger (batch_id, original_text, parsed_data, source, diff_description, is_duplicate, is_intercepted, interception_reason, task_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [batchId, originalText, parsedData, source, "缺少必填字段", 0, 1, "缺少必填字段", null]
        );
        continue;
      }

      const existing = get("SELECT id FROM renewal_tasks WHERE member_id = ? AND status != '已关闭'", [record.member_id]);
      if (existing) {
        duplicateCount++;
        results.push({ record, status: "重复", reason: `会员${record.member_id}已有未关闭的续费任务`, existingTaskId: existing.id });
        run(
          `INSERT INTO offline_ledger (batch_id, original_text, parsed_data, source, diff_description, is_duplicate, is_intercepted, interception_reason, task_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [batchId, originalText, parsedData, source, "与已有续费任务重复", 1, 1, "重复回填拦截：与已有续费任务重复", existing.id]
        );
        continue;
      }

      const tags = [];
      if (record.expiry_date) {
        const expDate = new Date(record.expiry_date);
        const now = new Date();
        const diffDays = Math.ceil((expDate - now) / 86400000);
        if (diffDays < 0) tags.push("已过期");
        else if (diffDays <= 7) tags.push("即将过期");
      }
      if (record.renewal_type === "优惠") tags.push("优惠待批");

      const taskResult = run(
        `INSERT INTO renewal_tasks (member_name, member_phone, member_id, membership_type, expiry_date, renewal_type, status, priority, responsible_person, deadline, exception_tags, source, batch_id, created_by)
         VALUES (?, ?, ?, ?, ?, ?, '待派发', ?, ?, ?, ?, ?, ?, 1)`,
        [
          record.member_name,
          record.member_phone || null,
          record.member_id,
          record.membership_type || null,
          record.expiry_date || null,
          record.renewal_type || "提醒",
          record.priority || "中",
          record.responsible_person || "张顾问",
          record.deadline || null,
          JSON.stringify(tags),
          source,
          batchId
        ]
      );

      run(
        `INSERT INTO audit_trail (task_id, action, from_status, to_status, operator_id, operator_name, operator_role, comment)
         VALUES (?, '创建续费任务', null, '待派发', 1, '张顾问', 'membership_consultant', ?)`,
        [taskResult.lastInsertRowid, `批量导入创建：${batchId}`]
      );

      run(
        `INSERT INTO offline_ledger (batch_id, original_text, parsed_data, source, diff_description, is_duplicate, is_intercepted, interception_reason, task_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [batchId, originalText, parsedData, source, "无差异", 0, 0, null, taskResult.lastInsertRowid]
      );

      successCount++;
      results.push({ record, status: "成功", taskId: taskResult.lastInsertRowid });
    }

    const batchStatus = failCount > 0 && successCount > 0 ? "部分失败" : failCount > 0 ? "部分失败" : "已完成";
    run(
      `INSERT INTO batch_imports (batch_id, file_name, total_count, success_count, fail_count, duplicate_count, status, source)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [batchId, request.body.file_name || "批量导入", records.length, successCount, failCount, duplicateCount, batchStatus, source]
    );

    return {
      batchId,
      total: records.length,
      success: successCount,
      fail: failCount,
      duplicate: duplicateCount,
      results,
    };
  });

  fastify.get("/api/batch-import", async () => {
    await getDb();
    const rows = all("SELECT * FROM batch_imports ORDER BY created_at DESC");
    return { batches: rows };
  });

  fastify.get("/api/batch-import/:batchId", async (request, reply) => {
    await getDb();
    const batch = get("SELECT * FROM batch_imports WHERE batch_id = ?", [request.params.batchId]);
    if (!batch) return reply.code(404).send({ error: "批次不存在" });

    const tasks = all("SELECT * FROM renewal_tasks WHERE batch_id = ?", [request.params.batchId]);
    const ledger = all("SELECT * FROM offline_ledger WHERE batch_id = ?", [request.params.batchId]);

    return { batch, tasks, ledger };
  });

  fastify.get("/api/batch-import/:batchId/results", async (request) => {
    await getDb();
    const ledger = all("SELECT * FROM offline_ledger WHERE batch_id = ?", [request.params.batchId]);
    const tasks = all("SELECT id, member_name, member_id, status, exception_tags FROM renewal_tasks WHERE batch_id = ?", [request.params.batchId]);
    return { ledger, tasks };
  });
}

module.exports = batchImportRoutes;

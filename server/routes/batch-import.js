const { getDb, get, all, run } = require("../db");
const { v4: uuidv4 } = require("uuid");
const { requireRole } = require("../middleware/authenticate");

const DIFF_FIELDS = [
  { key: "member_id", label: "会员编号", strict: true },
  { key: "member_name", label: "会员姓名", strict: false },
  { key: "member_phone", label: "手机号", strict: false },
  { key: "membership_type", label: "会籍类型", strict: false },
  { key: "expiry_date", label: "到期日", strict: false },
];

function computeFieldDiffs(record, profile) {
  const diffs = [];
  for (const field of DIFF_FIELDS) {
    const importVal = record[field.key];
    const stdVal = profile ? profile[field.key] : null;
    const hasImport = importVal !== undefined && importVal !== null && importVal !== "";
    const hasStd = stdVal !== undefined && stdVal !== null && stdVal !== "";

    if (!hasStd && hasImport) {
      diffs.push({
        field: field.key,
        label: field.label,
        standard: null,
        imported: importVal,
        type: "新增",
      });
    } else if (hasStd && !hasImport) {
      diffs.push({
        field: field.key,
        label: field.label,
        standard: stdVal,
        imported: null,
        type: "缺失",
      });
    } else if (hasStd && hasImport && String(stdVal).trim() !== String(importVal).trim()) {
      diffs.push({
        field: field.key,
        label: field.label,
        standard: stdVal,
        imported: importVal,
        type: "不一致",
      });
    }
  }
  return diffs;
}

function formatDiffDescription(diffs) {
  if (!diffs || diffs.length === 0) return "无差异";
  return diffs
    .map((d) => {
      if (d.type === "新增") return `${d.label}导入值「${d.imported}」（系统无档案）`;
      if (d.type === "缺失") return `${d.label}缺失（系统应为「${d.standard}」）`;
      return `${d.label}不一致：导入「${d.imported}」 vs 系统「${d.standard}」`;
    })
    .join("；");
}

async function batchImportRoutes(fastify) {
  fastify.post("/api/batch-import", {
    preHandler: requireRole(["membership_consultant"]),
  }, async (request, reply) => {
    const { records, source = "批量导入" } = request.body || {};
    if (!records || !Array.isArray(records) || records.length === 0) {
      return reply.code(400).send({ error: "导入记录不能为空" });
    }

    const user = request.user;
    await getDb();
    const batchId = `BATCH-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${uuidv4().slice(0, 6)}`;

    let successCount = 0;
    let failCount = 0;
    let duplicateCount = 0;
    const results = [];

    for (const record of records) {
      const originalText = record.original_text || JSON.stringify(record);

      if (!record.member_name || !record.member_id) {
        failCount++;
        const failDiffs = [{ field: "required", label: "必填字段", type: "缺失" }];
        const parsedWithDiff = {
          ...record,
          diff_details: failDiffs,
        };
        results.push({
          record,
          status: "失败",
          reason: "缺少必填字段（会员姓名或会员编号）",
          diff_details: failDiffs,
        });
        run(
          `INSERT INTO offline_ledger (batch_id, original_text, parsed_data, source, diff_description, is_duplicate, is_intercepted, interception_reason, task_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            batchId,
            originalText,
            JSON.stringify(parsedWithDiff),
            source,
            "缺少必填字段",
            0,
            1,
            "缺少必填字段（会员姓名或会员编号）",
            null,
          ]
        );
        continue;
      }

      const profile = record.member_id
        ? get("SELECT member_id, member_name, member_phone, membership_type, expiry_date FROM member_profiles WHERE member_id = ?", [record.member_id])
        : null;

      const diffs = computeFieldDiffs(record, profile);
      const diffDesc = formatDiffDescription(diffs);
      const parsedWithDiff = { ...record, diff_details: diffs };

      const existing = get(
        "SELECT id, member_name, member_id, status FROM renewal_tasks WHERE member_id = ? AND status != '已关闭'",
        [record.member_id]
      );
      if (existing) {
        duplicateCount++;
        results.push({
          record,
          status: "重复",
          reason: `会员${record.member_id}已有未关闭的续费任务 #${existing.id}`,
          existingTaskId: existing.id,
          diff_details: diffs,
        });
        run(
          `INSERT INTO offline_ledger (batch_id, original_text, parsed_data, source, diff_description, is_duplicate, duplicate_of, is_intercepted, interception_reason, task_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            batchId,
            originalText,
            JSON.stringify(parsedWithDiff),
            source,
            diffDesc,
            1,
            existing.id,
            1,
            `重复回填拦截：会员${record.member_id}已有续费任务 #${existing.id}（状态：${existing.status}）`,
            existing.id,
          ]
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
      if (diffs && diffs.length > 0) tags.push("字段差异");

      const taskResult = run(
        `INSERT INTO renewal_tasks (member_name, member_phone, member_id, membership_type, expiry_date, renewal_type, status, priority, responsible_person, deadline, exception_tags, source, batch_id, created_by)
         VALUES (?, ?, ?, ?, ?, ?, '待派发', ?, ?, ?, ?, ?, ?, ?)`,
        [
          record.member_name,
          record.member_phone || null,
          record.member_id,
          record.membership_type || null,
          record.expiry_date || null,
          record.renewal_type || "提醒",
          record.priority || "中",
          record.responsible_person || user.name,
          record.deadline || null,
          JSON.stringify(tags),
          source,
          batchId,
          user.id,
        ]
      );

      const auditComment =
        `批量导入创建（${batchId}）` +
        (diffs && diffs.length > 0 ? `；差异校验：${diffDesc}` : "；差异校验：无差异");

      run(
        `INSERT INTO audit_trail (task_id, action, from_status, to_status, operator_id, operator_name, operator_role, comment)
         VALUES (?, '创建续费任务', null, '待派发', ?, ?, ?, ?)`,
        [taskResult.lastInsertRowid, user.id, user.name, user.role, auditComment]
      );

      run(
        `INSERT INTO offline_ledger (batch_id, original_text, parsed_data, source, diff_description, is_duplicate, is_intercepted, interception_reason, task_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          batchId,
          originalText,
          JSON.stringify(parsedWithDiff),
          source,
          diffDesc,
          0,
          0,
          null,
          taskResult.lastInsertRowid,
        ]
      );

      successCount++;
      results.push({
        record,
        status: "成功",
        taskId: taskResult.lastInsertRowid,
        diff_details: diffs,
      });
    }

    const batchStatus =
      failCount > 0 && successCount > 0
        ? "部分失败"
        : failCount > 0
        ? "部分失败"
        : duplicateCount > 0
        ? "部分失败"
        : "已完成";
    run(
      `INSERT INTO batch_imports (batch_id, file_name, total_count, success_count, fail_count, duplicate_count, status, source)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        batchId,
        request.body.file_name || "批量导入",
        records.length,
        successCount,
        failCount,
        duplicateCount,
        batchStatus,
        source,
      ]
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

    const parsedLedger = ledger.map((l) => {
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

    return { batch, tasks, ledger: parsedLedger };
  });

  fastify.get("/api/batch-import/:batchId/results", async (request) => {
    await getDb();
    const ledger = all("SELECT * FROM offline_ledger WHERE batch_id = ?", [request.params.batchId]);
    const tasks = all(
      "SELECT id, member_name, member_id, status, exception_tags FROM renewal_tasks WHERE batch_id = ?",
      [request.params.batchId]
    );

    const parsedLedger = ledger.map((l) => {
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

    return { ledger: parsedLedger, tasks };
  });
}

module.exports = batchImportRoutes;

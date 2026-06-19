const { getDb, get, all, run } = require("../db");
const { checkPermission, getStatusActions, ROLE_PERMISSIONS } = require("../middleware/auth");

function getUserFromToken(request) {
  const auth = request.headers.authorization;
  if (!auth || !auth.startsWith("Bearer ")) return null;
  try {
    const decoded = Buffer.from(auth.slice(7), "base64").toString("utf-8");
    const [idStr] = decoded.split(":");
    const id = parseInt(idStr, 10);
    return get("SELECT id, username, name, role FROM users WHERE id = ?", [id]);
  } catch {
    return null;
  }
}

async function renewalTaskRoutes(fastify) {
  fastify.get("/api/renewal-tasks", async (request) => {
    await getDb();
    const { status, renewal_type, priority, handler_id, batch_id, keyword, page = "1", pageSize = "20" } = request.query;
    const p = parseInt(page, 10);
    const ps = parseInt(pageSize, 10);
    const offset = (p - 1) * ps;

    let where = "1=1";
    const params = [];

    if (status) { where += " AND rt.status = ?"; params.push(status); }
    if (renewal_type) { where += " AND rt.renewal_type = ?"; params.push(renewal_type); }
    if (priority) { where += " AND rt.priority = ?"; params.push(priority); }
    if (handler_id) { where += " AND rt.current_handler_id = ?"; params.push(parseInt(handler_id, 10)); }
    if (batch_id) { where += " AND rt.batch_id = ?"; params.push(batch_id); }
    if (keyword) {
      where += " AND (rt.member_name LIKE ? OR rt.member_phone LIKE ? OR rt.member_id LIKE ?)";
      const lk = `%${keyword}%`;
      params.push(lk, lk, lk);
    }

    const countRow = get(`SELECT COUNT(*) as total FROM renewal_tasks rt WHERE ${where}`, params);
    const rows = all(
      `SELECT rt.*, u1.name as created_by_name, u2.name as current_handler_name
       FROM renewal_tasks rt
       LEFT JOIN users u1 ON rt.created_by = u1.id
       LEFT JOIN users u2 ON rt.current_handler_id = u2.id
       WHERE ${where}
       ORDER BY rt.updated_at DESC
       LIMIT ? OFFSET ?`,
      [...params, ps, offset]
    );

    const user = getUserFromToken(request);
    const tasksWithActions = rows.map((row) => {
      const parsed = { ...row };
      try { parsed.exception_tags = JSON.parse(row.exception_tags || "[]"); } catch { parsed.exception_tags = []; }
      try { parsed.attachments = JSON.parse(row.attachments || "[]"); } catch { parsed.attachments = []; }
      parsed.allowedActions = user ? getStatusActions(user, row.status) : [];
      return parsed;
    });

    return { tasks: tasksWithActions, total: countRow?.total || 0, page: p, pageSize: ps };
  });

  fastify.get("/api/renewal-tasks/:id", async (request, reply) => {
    await getDb();
    const row = get(
      `SELECT rt.*, u1.name as created_by_name, u2.name as current_handler_name
       FROM renewal_tasks rt
       LEFT JOIN users u1 ON rt.created_by = u1.id
       LEFT JOIN users u2 ON rt.current_handler_id = u2.id
       WHERE rt.id = ?`,
      [request.params.id]
    );

    if (!row) return reply.code(404).send({ error: "续费任务不存在" });

    const task = { ...row };
    try { task.exception_tags = JSON.parse(row.exception_tags || "[]"); } catch { task.exception_tags = []; }
    try { task.attachments = JSON.parse(row.attachments || "[]"); } catch { task.attachments = []; }

    const user = getUserFromToken(request);
    task.allowedActions = user ? getStatusActions(user, row.status) : [];

    const audits = all(
      `SELECT at.*, u.name as operator_name
       FROM audit_trail at
       LEFT JOIN users u ON at.operator_id = u.id
       WHERE at.task_id = ?
       ORDER BY at.created_at DESC`,
      [request.params.id]
    );

    return { task, auditTrail: audits };
  });

  fastify.post("/api/renewal-tasks", async (request, reply) => {
    const user = getUserFromToken(request);
    if (!user) return reply.code(401).send({ error: "未登录" });
    if (!checkPermission(user, "create")) return reply.code(403).send({ error: "会籍顾问才能创建续费任务" });

    await getDb();
    const data = request.body;
    const result = run(
      `INSERT INTO renewal_tasks (member_name, member_phone, member_id, membership_type, expiry_date, renewal_type, status, priority, responsible_person, deadline, exception_tags, attachments, source, batch_id, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.member_name,
        data.member_phone || null,
        data.member_id || null,
        data.membership_type || null,
        data.expiry_date || null,
        data.renewal_type || "提醒",
        "待派发",
        data.priority || "中",
        data.responsible_person || user.name,
        data.deadline || null,
        JSON.stringify(data.exception_tags || []),
        JSON.stringify(data.attachments || []),
        data.source || "手动创建",
        data.batch_id || null,
        user.id
      ]
    );

    run(
      `INSERT INTO audit_trail (task_id, action, from_status, to_status, operator_id, operator_name, operator_role, comment)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [result.lastInsertRowid, "创建续费任务", null, "待派发", user.id, user.name, user.role, data.comment || "创建续费任务"]
    );

    return { id: result.lastInsertRowid, status: "待派发" };
  });

  fastify.put("/api/renewal-tasks/:id", async (request, reply) => {
    const user = getUserFromToken(request);
    if (!user) return reply.code(401).send({ error: "未登录" });

    await getDb();
    const task = get("SELECT * FROM renewal_tasks WHERE id = ?", [request.params.id]);
    if (!task) return reply.code(404).send({ error: "续费任务不存在" });

    const data = request.body;

    if (user.role === "membership_consultant" && task.status === "待派发") {
      run(
        `UPDATE renewal_tasks SET member_name=COALESCE(?,member_name), member_phone=COALESCE(?,member_phone),
        member_id=COALESCE(?,member_id), membership_type=COALESCE(?,membership_type),
        expiry_date=COALESCE(?,expiry_date), priority=COALESCE(?,priority),
        deadline=COALESCE(?,deadline), exception_tags=COALESCE(?,exception_tags),
        attachments=COALESCE(?,attachments), version=version+1, updated_at=datetime('now','localtime')
        WHERE id=?`,
        [
          data.member_name || null, data.member_phone || null, data.member_id || null,
          data.membership_type || null, data.expiry_date || null, data.priority || null,
          data.deadline || null,
          data.exception_tags ? JSON.stringify(data.exception_tags) : null,
          data.attachments ? JSON.stringify(data.attachments) : null,
          request.params.id
        ]
      );
      run(
        `INSERT INTO audit_trail (task_id, action, from_status, to_status, operator_id, operator_name, operator_role, comment)
         VALUES (?, '补正续费任务', ?, ?, ?, ?, ?, ?)`,
        [task.id, task.status, task.status, user.id, user.name, user.role, data.comment || "补正续费任务信息"]
      );
    } else if (user.role === "pt_supervisor" && task.status === "处理中") {
      run(
        `UPDATE renewal_tasks SET processing_result=COALESCE(?,processing_result),
        discount_approved=COALESCE(?,discount_approved), discount_amount=COALESCE(?,discount_amount),
        payment_confirmed=COALESCE(?,payment_confirmed), payment_amount=COALESCE(?,payment_amount),
        attachments=COALESCE(?,attachments), version=version+1, updated_at=datetime('now','localtime')
        WHERE id=?`,
        [
          data.processing_result || null,
          data.discount_approved !== undefined ? (data.discount_approved ? 1 : 0) : null,
          data.discount_amount !== undefined ? data.discount_amount : null,
          data.payment_confirmed !== undefined ? (data.payment_confirmed ? 1 : 0) : null,
          data.payment_amount !== undefined ? data.payment_amount : null,
          data.attachments ? JSON.stringify(data.attachments) : null,
          request.params.id
        ]
      );
      run(
        `INSERT INTO audit_trail (task_id, action, from_status, to_status, operator_id, operator_name, operator_role, comment)
         VALUES (?, '更新处理结果', ?, ?, ?, ?, ?, ?)`,
        [task.id, task.status, task.status, user.id, user.name, user.role, data.comment || "更新处理结果"]
      );
    } else {
      return reply.code(403).send({ error: "当前角色无权修改此续费任务" });
    }

    return { success: true };
  });

  fastify.put("/api/renewal-tasks/:id/status", async (request, reply) => {
    const user = getUserFromToken(request);
    if (!user) return reply.code(401).send({ error: "未登录" });

    await getDb();
    const task = get("SELECT * FROM renewal_tasks WHERE id = ?", [request.params.id]);
    if (!task) return reply.code(404).send({ error: "续费任务不存在" });

    const { action, comment } = request.body || {};
    const allowed = getStatusActions(user, task.status);
    if (!allowed.includes(action)) {
      return reply.code(403).send({ error: `当前角色不能执行"${action}"操作` });
    }

    let newStatus = task.status;

    switch (action) {
      case "接单处理":
        newStatus = "处理中";
        break;
      case "完成处理":
        newStatus = "处理中";
        break;
      case "复核通过":
        newStatus = "已关闭";
        break;
      case "退回":
        newStatus = "待派发";
        break;
      case "补正":
        newStatus = "待派发";
        break;
      default:
        return reply.code(400).send({ error: "未知操作" });
    }

    run(
      `UPDATE renewal_tasks SET status=?, current_handler=?, current_handler_id=?,
      version=version+1, updated_at=datetime('now','localtime') WHERE id=?`,
      [newStatus, user.name, user.id, task.id]
    );

    if (action === "退回" && request.body.return_reason) {
      run("UPDATE renewal_tasks SET return_reason=? WHERE id=?", [request.body.return_reason, task.id]);
    }

    run(
      `INSERT INTO audit_trail (task_id, action, from_status, to_status, operator_id, operator_name, operator_role, comment)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [task.id, action, task.status, newStatus, user.id, user.name, user.role, comment || `${action}：${task.status} → ${newStatus}`]
    );

    return { success: true, newStatus };
  });
}

module.exports = renewalTaskRoutes;

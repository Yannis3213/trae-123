const { v4: uuidv4 } = require('uuid');

module.exports = async function (fastify, opts) {
  const db = fastify.db;

  function getUser(request) {
    return request.headers['x-user-id'] || request.query?.userId;
  }

  function enrichOrder(order) {
    const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
    let overdueFlag = order.is_overdue === 1;
    if (order.deadline && order.deadline < now) {
      overdueFlag = true;
    }

    const evidenceCount = db.prepare('SELECT COUNT(*) as count FROM order_evidence WHERE order_id = ?').get(order.id).count;
    const materialCount = db.prepare('SELECT COUNT(*) as count FROM material_requisitions WHERE order_id = ?').get(order.id).count;
    const inventoryCount = db.prepare('SELECT COUNT(*) as count FROM inventory_writes WHERE order_id = ?').get(order.id).count;

    const reviewCount = db.prepare(
      `SELECT COUNT(*) as count FROM order_audits
       WHERE order_id = ? AND handler_role = '运维工程师' AND action = 'review' AND to_version = ?`
    ).get(order.id, order.version).count;

    const handler = db.prepare('SELECT name, role FROM users WHERE id = ?').get(order.current_handler_id);
    const creator = db.prepare('SELECT name FROM users WHERE id = ?').get(order.inspector_id);

    return {
      ...order,
      overdue_flag: overdueFlag,
      evidence_count: evidenceCount,
      material_count: materialCount,
      inventory_count: inventoryCount,
      has_engineer_review: reviewCount > 0,
      current_handler_name: handler ? handler.name : '',
      creator_name: creator ? creator.name : '',
    };
  }

  function computeGroups(orders) {
    const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
    let overdue = 0, upcoming = 0, draft = 0, pending = 0, archived = 0;

    for (const order of orders) {
      const isOverdue = order.is_overdue === 1 || (order.deadline && order.deadline < now);
      if (isOverdue) overdue++;
      if (order.deadline && !isOverdue) {
        const deadlineDate = new Date(order.deadline);
        const diffDays = (deadlineDate - new Date()) / (1000 * 60 * 60 * 24);
        if (diffDays <= 3 && diffDays > 0) upcoming++;
      }
      if (order.status === '草稿') draft++;
      if (order.status === '待复核') pending++;
      if (order.status === '已归档') archived++;
    }

    return { overdue, upcoming, draft, pending, archived };
  }

  function hasCurrentVersionReview(orderId, version) {
    return db.prepare(
      `SELECT COUNT(*) as count FROM order_audits
       WHERE order_id = ? AND handler_role = '运维工程师' AND action = 'review' AND to_version = ?`
    ).get(orderId, version).count > 0;
  }

  fastify.get('/', async (request, reply) => {
    const { status, group } = request.query || {};
    const now = new Date().toISOString().slice(0, 19).replace('T', ' ');

    let orders = db.prepare('SELECT * FROM orders ORDER BY updated_at DESC').all();

    if (status) {
      orders = orders.filter(o => o.status === status);
    }

    const allOrders = db.prepare('SELECT * FROM orders ORDER BY updated_at DESC').all();
    const groups = computeGroups(allOrders);

    if (group === 'overdue') {
      orders = allOrders.filter(o => o.is_overdue === 1 || (o.deadline && o.deadline < now));
    } else if (group === 'upcoming') {
      orders = allOrders.filter(o => {
        if (!o.deadline) return false;
        const deadlineDate = new Date(o.deadline);
        const diffDays = (deadlineDate - new Date()) / (1000 * 60 * 60 * 24);
        return diffDays > 0 && diffDays <= 3;
      });
    }

    const enriched = orders.map(enrichOrder);

    return { orders: enriched, groups };
  });

  fastify.get('/:id', async (request, reply) => {
    const { id } = request.params;
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);

    if (!order) {
      return reply.code(404).send({ success: false, message: '工单不存在' });
    }

    const evidence = db.prepare('SELECT * FROM order_evidence WHERE order_id = ? ORDER BY created_at DESC').all(id);
    const materials = db.prepare('SELECT * FROM material_requisitions WHERE order_id = ? ORDER BY created_at DESC').all(id);
    const inventory = db.prepare('SELECT * FROM inventory_writes WHERE order_id = ? ORDER BY created_at DESC').all(id);
    const audits = db.prepare('SELECT a.*, u.name as handler_name FROM order_audits a LEFT JOIN users u ON a.handler_id = u.id WHERE a.order_id = ? ORDER BY a.created_at DESC').all(id);

    return { order: enrichOrder(order), evidence, materials, inventory, audits };
  });

  fastify.post('/', async (request, reply) => {
    const userId = getUser(request);
    const { title, site_name, deadline } = request.body || {};

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    if (!user) {
      return reply.code(401).send({ success: false, message: '用户不存在' });
    }
    if (user.role !== '站点巡检员') {
      return reply.code(403).send({ success: false, message: '仅站点巡检员可创建工单' });
    }

    if (!title || !site_name) {
      return reply.code(400).send({ success: false, message: '标题和站点名称不能为空' });
    }

    const id = uuidv4();
    const now = new Date().toISOString().slice(0, 19).replace('T', ' ');

    db.prepare(
      `INSERT INTO orders (id, title, site_name, inspector_id, status, current_handler_role, current_handler_id, version, is_overdue, is_evidence_missing, deadline, created_at, updated_at) VALUES (?, ?, ?, ?, '草稿', '站点巡检员', ?, 1, 0, 0, ?, ?, ?)`
    ).run(id, title, site_name, userId, userId, deadline || null, now, now);

    db.prepare(
      `INSERT INTO order_audits (id, order_id, action, from_status, to_status, from_version, to_version, handler_id, handler_role, remark, created_at) VALUES (?, ?, 'create', NULL, '草稿', NULL, 1, ?, '站点巡检员', '创建工单', ?)`
    ).run(uuidv4(), id, userId, now);

    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
    return enrichOrder(order);
  });

  fastify.put('/:id', async (request, reply) => {
    const userId = getUser(request);
    const { id } = request.params;
    const { title, site_name, deadline } = request.body || {};

    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
    if (!order) {
      return reply.code(404).send({ success: false, message: '工单不存在' });
    }
    if (order.status !== '草稿') {
      return reply.code(400).send({ success: false, message: '仅草稿状态工单可编辑' });
    }
    if (order.inspector_id !== userId) {
      return reply.code(403).send({ success: false, message: '仅创建人可编辑工单' });
    }

    const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
    const prevVersion = order.version;
    db.prepare(
      `UPDATE orders SET title = COALESCE(?, title), site_name = COALESCE(?, site_name), deadline = COALESCE(?, deadline), version = version + 1, updated_at = ? WHERE id = ?`
    ).run(title || null, site_name || null, deadline || null, now, id);

    db.prepare(
      `INSERT INTO order_audits (id, order_id, action, from_status, to_status, from_version, to_version, handler_id, handler_role, remark, created_at) VALUES (?, ?, 'edit', '草稿', '草稿', ?, ?, ?, '站点巡检员', '编辑工单 v' || ? || '→v' || ?, ?)`
    ).run(uuidv4(), id, prevVersion, prevVersion + 1, userId, prevVersion, prevVersion + 1, now);

    const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
    return enrichOrder(updated);
  });

  fastify.post('/:id/submit', async (request, reply) => {
    const userId = getUser(request);
    const { id } = request.params;

    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
    if (!order) {
      return reply.code(404).send({ success: false, message: '工单不存在' });
    }
    if (order.status !== '草稿') {
      return reply.code(400).send({ success: false, message: '仅草稿状态工单可提交' });
    }
    if (order.inspector_id !== userId) {
      return reply.code(403).send({ success: false, message: '仅创建人可提交工单' });
    }

    const evidenceCount = db.prepare('SELECT COUNT(*) as count FROM order_evidence WHERE order_id = ?').get(id).count;
    let isEvidenceMissing = 0;
    let exceptionType = null;
    let exceptionReason = null;

    if (evidenceCount === 0) {
      isEvidenceMissing = 1;
      exceptionType = 'MISSING_EVIDENCE';
      exceptionReason = '未附证据材料';
    }

    let engineerId = order.engineer_id;
    if (!engineerId) {
      const inspector = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
      const engineer = db.prepare('SELECT * FROM users WHERE role = ? AND region = ?').get('运维工程师', inspector?.region);
      engineerId = engineer ? engineer.id : null;
    }

    const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
    db.prepare(
      `UPDATE orders SET status = '待复核', current_handler_role = '运维工程师', current_handler_id = ?, is_evidence_missing = ?, exception_type = ?, exception_reason = ?, engineer_id = COALESCE(engineer_id, ?), updated_at = ? WHERE id = ?`
    ).run(engineerId || null, isEvidenceMissing, exceptionType, exceptionReason, engineerId || null, now, id);

    db.prepare(
      `INSERT INTO order_audits (id, order_id, action, from_status, to_status, from_version, to_version, handler_id, handler_role, remark, created_at) VALUES (?, ?, 'submit', '草稿', '待复核', ?, ?, ?, '站点巡检员', ?, ?)`
    ).run(uuidv4(), id, order.version, order.version, userId, isEvidenceMissing ? '提交复核（缺少证据 v' + order.version + '）' : '提交复核（v' + order.version + '）', now);

    const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
    return enrichOrder(updated);
  });

  fastify.post('/:id/review', async (request, reply) => {
    const userId = getUser(request);
    const { id } = request.params;
    const { remark } = request.body || {};

    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
    if (!order) {
      return reply.code(404).send({ success: false, message: '工单不存在' });
    }
    if (order.status !== '待复核') {
      return reply.code(400).send({ success: false, message: '仅待复核状态工单可审核', order: enrichOrder(order) });
    }

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    if (!user || user.role !== '运维工程师') {
      return reply.code(403).send({ success: false, message: '仅运维工程师可审核工单', order: enrichOrder(order) });
    }

    const now = new Date().toISOString().slice(0, 19).replace('T', ' ');

    if (!order.engineer_id) {
      db.prepare(`UPDATE orders SET engineer_id = ?, updated_at = ? WHERE id = ?`).run(userId, now, id);
    }

    const reviewRemark = remark || ('已审核（v' + order.version + ' 当前版本）');
    db.prepare(
      `INSERT INTO order_audits (id, order_id, action, from_status, to_status, from_version, to_version, handler_id, handler_role, remark, created_at) VALUES (?, ?, 'review', '待复核', '待复核', ?, ?, ?, '运维工程师', ?, ?)`
    ).run(uuidv4(), id, order.version, order.version, userId, reviewRemark, now);

    db.prepare(`UPDATE orders SET updated_at = ? WHERE id = ?`).run(now, id);

    const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
    return enrichOrder(updated);
  });

  fastify.post('/:id/approve', async (request, reply) => {
    const userId = getUser(request);
    const { id } = request.params;

    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
    if (!order) {
      return reply.code(404).send({ success: false, message: '工单不存在' });
    }
    if (order.status !== '待复核') {
      return reply.code(400).send({
        success: false,
        message: '仅待复核状态工单可审批',
        order: enrichOrder(order)
      });
    }

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    if (!user || user.role !== '区域负责人') {
      return reply.code(403).send({
        success: false,
        message: '仅区域负责人可审批工单',
        order: enrichOrder(order)
      });
    }

    const currentVersion = order.version;
    if (!hasCurrentVersionReview(id, currentVersion)) {
      const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
      db.prepare(
        `UPDATE orders SET exception_type = 'STATUS_CONFLICT', exception_reason = '运维工程师尚未复核当前版本(v' || ? || ')，归档被拒绝', updated_at = ? WHERE id = ?`
      ).run(currentVersion, now, id);
      db.prepare(
        `INSERT INTO order_audits (id, order_id, action, from_status, to_status, from_version, to_version, handler_id, handler_role, remark, created_at) VALUES (?, ?, 'approve_reject', '待复核', '待复核', ?, ?, ?, '区域负责人', '拒绝归档：当前版本 v' || ? || ' 尚未完成工程师复核', ?)`
      ).run(uuidv4(), id, currentVersion, currentVersion, userId, currentVersion, now);
      return reply.code(400).send({
        success: false,
        message: `运维工程师尚未复核当前版本(v${currentVersion})，请先完成工程师复核再归档`,
        order: enrichOrder(db.prepare('SELECT * FROM orders WHERE id = ?').get(id))
      });
    }

    const sitePrefix = order.site_name ? order.site_name.substring(0, 2) : '';
    const inspector = db.prepare('SELECT * FROM users WHERE id = ?').get(order.inspector_id);
    const orderRegion = inspector ? inspector.region : null;
    if (user.region !== orderRegion && sitePrefix !== user.region?.replace('区', '')) {
      const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
      db.prepare(
        `UPDATE orders SET exception_type = 'STATUS_CONFLICT', exception_reason = '区域负责人不具备复核权限', updated_at = ? WHERE id = ?`
      ).run(now, id);
      db.prepare(
        `INSERT INTO order_audits (id, order_id, action, from_status, to_status, from_version, to_version, handler_id, handler_role, remark, created_at) VALUES (?, ?, 'approve_reject', '待复核', '待复核', ?, ?, ?, '区域负责人', '拒绝归档：不具备复核权限', ?)`
      ).run(uuidv4(), id, order.version, order.version, userId, now);

      return reply.code(403).send({
        success: false,
        message: '区域负责人不具备复核权限',
        order: enrichOrder(db.prepare('SELECT * FROM orders WHERE id = ?').get(id))
      });
    }

    const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
    db.prepare(
      `UPDATE orders SET status = '已归档', current_handler_role = '区域负责人', current_handler_id = ?, manager_id = ?, exception_type = NULL, exception_reason = NULL, updated_at = ? WHERE id = ?`
    ).run(userId, userId, now, id);

    db.prepare(
      `INSERT INTO order_audits (id, order_id, action, from_status, to_status, from_version, to_version, handler_id, handler_role, remark, created_at) VALUES (?, ?, 'approve', '待复核', '已归档', ?, ?, ?, '区域负责人', '审批通过（v' || ? || '）', ?)`
    ).run(uuidv4(), id, order.version, order.version, userId, order.version, now);

    const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
    return enrichOrder(updated);
  });

  fastify.post('/:id/return', async (request, reply) => {
    const userId = getUser(request);
    const { id } = request.params;
    const { reason } = request.body || {};

    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
    if (!order) {
      return reply.code(404).send({ success: false, message: '工单不存在' });
    }
    if (order.status !== '待复核') {
      return reply.code(400).send({
        success: false,
        message: '仅待复核状态工单可退回',
        order: enrichOrder(order)
      });
    }

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    if (!user || (user.role !== '运维工程师' && user.role !== '区域负责人')) {
      return reply.code(403).send({
        success: false,
        message: '仅运维工程师或区域负责人可退回工单',
        order: enrichOrder(order)
      });
    }

    const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
    const currentVersion = order.version;

    if (!hasCurrentVersionReview(id, currentVersion)) {
      db.prepare(
        `UPDATE orders SET exception_type = 'STATUS_CONFLICT', exception_reason = '运维工程师尚未复核当前版本(v' || ? || ')，退回被拒绝', updated_at = ? WHERE id = ?`
      ).run(currentVersion, now, id);
      db.prepare(
        `INSERT INTO order_audits (id, order_id, action, from_status, to_status, from_version, to_version, handler_id, handler_role, remark, created_at) VALUES (?, ?, 'return_reject', '待复核', '待复核', ?, ?, ?, ?, '拒绝退回：当前版本 v' || ? || ' 尚未完成工程师复核', ?)`
      ).run(uuidv4(), id, currentVersion, currentVersion, userId, user.role, currentVersion, now);
      return reply.code(400).send({
        success: false,
        message: `运维工程师尚未复核当前版本(v${currentVersion})，无法退回`,
        order: enrichOrder(db.prepare('SELECT * FROM orders WHERE id = ?').get(id))
      });
    }

    if (user.role === '区域负责人') {
      const sitePrefix = order.site_name ? order.site_name.substring(0, 2) : '';
      const inspector = db.prepare('SELECT * FROM users WHERE id = ?').get(order.inspector_id);
      const orderRegion = inspector ? inspector.region : null;
      if (user.region !== orderRegion && sitePrefix !== user.region?.replace('区', '')) {
        db.prepare(
          `UPDATE orders SET exception_type = 'STATUS_CONFLICT', exception_reason = '区域负责人不具备复核权限，退回被拒绝', updated_at = ? WHERE id = ?`
        ).run(now, id);
        db.prepare(
          `INSERT INTO order_audits (id, order_id, action, from_status, to_status, from_version, to_version, handler_id, handler_role, remark, created_at) VALUES (?, ?, 'return_reject', '待复核', '待复核', ?, ?, ?, '区域负责人', '拒绝退回：越权操作', ?)`
        ).run(uuidv4(), id, order.version, order.version, userId, now);
        return reply.code(403).send({
          success: false,
          message: '区域负责人不具备复核权限，无法退回此工单',
          order: enrichOrder(db.prepare('SELECT * FROM orders WHERE id = ?').get(id))
        });
      }
    }

    const nextVersion = currentVersion + 1;
    db.prepare(
      `UPDATE orders SET status = '草稿', current_handler_role = '站点巡检员', current_handler_id = ?, return_reason = ?, exception_type = 'RETURNED_FOR_CORRECTION', exception_reason = ?, version = ?, updated_at = ? WHERE id = ?`
    ).run(order.inspector_id, reason || '', reason || '', nextVersion, now, id);

    db.prepare(
      `INSERT INTO order_audits (id, order_id, action, from_status, to_status, from_version, to_version, handler_id, handler_role, remark, created_at) VALUES (?, ?, 'return', '待复核', '草稿', ?, ?, ?, ?, ?, ?)`
    ).run(uuidv4(), id, currentVersion, nextVersion, userId, user.role, (reason || '退回修改') + `（v${currentVersion}→v${nextVersion}）`, now);

    const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
    return enrichOrder(updated);
  });

  fastify.post('/:id/correct', async (request, reply) => {
    const userId = getUser(request);
    const { id } = request.params;
    const { correction_note, evidence_added, materials_added, inventory_added } = request.body || {};

    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
    if (!order) {
      return reply.code(404).send({ success: false, message: '工单不存在' });
    }

    const isMissingEvidencePending = order.status === '待复核' && order.exception_type === 'MISSING_EVIDENCE';
    const isReturnedDraft = order.status === '草稿' && (order.return_reason || order.exception_type === 'RETURNED_FOR_CORRECTION' || order.exception_type === 'MISSING_EVIDENCE');

    if (!isMissingEvidencePending && !isReturnedDraft) {
      return reply.code(400).send({
        success: false,
        message: order.status !== '草稿' && order.status !== '待复核'
          ? '仅草稿或待复核（缺证据）状态工单可纠正'
          : '此工单无需纠正',
        order: enrichOrder(order)
      });
    }

    if (order.inspector_id !== userId) {
      return reply.code(403).send({
        success: false,
        message: '仅创建人可纠正工单',
        order: enrichOrder(order)
      });
    }

    const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
    const prevVersion = order.version;
    const prevStatus = order.status;
    const correctedVersion = prevVersion + 1;

    db.prepare(
      `UPDATE orders SET return_reason = NULL, exception_type = NULL, exception_reason = NULL, is_evidence_missing = 0, version = ?, current_handler_role = '站点巡检员', current_handler_id = ?, updated_at = ? WHERE id = ?`
    ).run(correctedVersion, userId, now, id);

    let remark = `纠正工单 v${prevVersion}→v${correctedVersion}`;
    if (prevStatus === '待复核') remark += '（缺证据补正，旧版本复核已失效）';
    if (correction_note) remark += `，补正说明：${correction_note}`;
    if (evidence_added) remark += `，补充证据${evidence_added}条`;
    if (materials_added) remark += `，补充领料${materials_added}条`;
    if (inventory_added) remark += `，补充库存回写${inventory_added}条`;

    db.prepare(
      `INSERT INTO order_audits (id, order_id, action, from_status, to_status, from_version, to_version, handler_id, handler_role, remark, created_at) VALUES (?, ?, 'correct', ?, ?, ?, ?, ?, '站点巡检员', ?, ?)`
    ).run(uuidv4(), id, prevStatus, prevStatus, prevVersion, correctedVersion, userId, remark, now);

    const evidenceCount = db.prepare('SELECT COUNT(*) as count FROM order_evidence WHERE order_id = ?').get(id).count;
    let isEvidenceMissing = 0;
    let exceptionType = null;
    let exceptionReason = null;

    if (evidenceCount === 0) {
      isEvidenceMissing = 1;
      exceptionType = 'MISSING_EVIDENCE';
      exceptionReason = '补正后仍未附证据材料';
    }

    let engineerId = order.engineer_id;
    if (!engineerId) {
      const inspector = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
      const engineer = db.prepare('SELECT * FROM users WHERE role = ? AND region = ?').get('运维工程师', inspector?.region);
      engineerId = engineer ? engineer.id : null;
    }

    db.prepare(
      `UPDATE orders SET status = '待复核', current_handler_role = '运维工程师', current_handler_id = ?, is_evidence_missing = ?, exception_type = ?, exception_reason = ?, engineer_id = COALESCE(engineer_id, ?), updated_at = ? WHERE id = ?`
    ).run(engineerId || null, isEvidenceMissing, exceptionType, exceptionReason, engineerId || null, now, id);

    db.prepare(
      `INSERT INTO order_audits (id, order_id, action, from_status, to_status, from_version, to_version, handler_id, handler_role, remark, created_at) VALUES (?, ?, 'submit_after_correct', ?, '待复核', ?, ?, ?, '站点巡检员', ?, ?)`
    ).run(
      uuidv4(), id, prevStatus, correctedVersion, correctedVersion, userId,
      isEvidenceMissing ? `纠正后重新提交（仍缺证据 v${correctedVersion}，需工程师重新复核）` : `纠正后重新提交（证据齐全 v${correctedVersion}，需工程师重新复核）`,
      now
    );

    const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
    return enrichOrder(updated);
  });

  fastify.get('/:id/audits', async (request, reply) => {
    const { id } = request.params;

    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
    if (!order) {
      return reply.code(404).send({ success: false, message: '工单不存在' });
    }

    const audits = db.prepare('SELECT a.*, u.name as handler_name FROM order_audits a LEFT JOIN users u ON a.handler_id = u.id WHERE a.order_id = ? ORDER BY a.created_at DESC').all(id);
    return { audits };
  });
};

const { v4: uuidv4 } = require('uuid');

module.exports = async function (fastify, opts) {
  const db = fastify.db;

  function getUser(request) {
    return request.headers['x-user-id'] || request.query?.userId;
  }

  fastify.get('/:id/evidence', async (request, reply) => {
    const { id } = request.params;

    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
    if (!order) {
      return reply.code(404).send({ success: false, message: '工单不存在' });
    }

    const evidence = db.prepare('SELECT * FROM order_evidence WHERE order_id = ? ORDER BY created_at DESC').all(id);
    return { evidence };
  });

  fastify.post('/:id/evidence', async (request, reply) => {
    const userId = getUser(request);
    const { id } = request.params;
    const { type, description, file_name } = request.body || {};

    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
    if (!order) {
      return reply.code(404).send({ success: false, message: '工单不存在' });
    }

    if (!type) {
      return reply.code(400).send({ success: false, message: '证据类型不能为空' });
    }

    const evidenceId = uuidv4();
    db.prepare(
      `INSERT INTO order_evidence (id, order_id, type, description, file_name, status) VALUES (?, ?, ?, ?, ?, 'pending')`
    ).run(evidenceId, id, type, description || null, file_name || null);

    const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
    db.prepare(`UPDATE orders SET updated_at = ? WHERE id = ?`).run(now, id);

    const evidence = db.prepare('SELECT * FROM order_evidence WHERE id = ?').get(evidenceId);
    return { success: true, evidence };
  });

  fastify.get('/:id/materials', async (request, reply) => {
    const { id } = request.params;

    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
    if (!order) {
      return reply.code(404).send({ success: false, message: '工单不存在' });
    }

    const materials = db.prepare('SELECT * FROM material_requisitions WHERE order_id = ? ORDER BY created_at DESC').all(id);
    return { materials };
  });

  fastify.post('/:id/materials', async (request, reply) => {
    const userId = getUser(request);
    const { id } = request.params;
    const { material_name, quantity, unit } = request.body || {};

    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
    if (!order) {
      return reply.code(404).send({ success: false, message: '工单不存在' });
    }

    if (!material_name || !quantity) {
      return reply.code(400).send({ success: false, message: '材料名称和数量不能为空' });
    }

    const materialId = uuidv4();
    db.prepare(
      `INSERT INTO material_requisitions (id, order_id, material_name, quantity, unit, status) VALUES (?, ?, ?, ?, ?, '待领用')`
    ).run(materialId, id, material_name, quantity, unit || '个');

    const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
    db.prepare(`UPDATE orders SET updated_at = ? WHERE id = ?`).run(now, id);

    const material = db.prepare('SELECT * FROM material_requisitions WHERE id = ?').get(materialId);
    return { success: true, material };
  });

  fastify.get('/:id/inventory', async (request, reply) => {
    const { id } = request.params;

    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
    if (!order) {
      return reply.code(404).send({ success: false, message: '工单不存在' });
    }

    const inventory = db.prepare('SELECT * FROM inventory_writes WHERE order_id = ? ORDER BY created_at DESC').all(id);
    return { inventory };
  });

  fastify.post('/:id/inventory', async (request, reply) => {
    const userId = getUser(request);
    const { id } = request.params;
    const { material_name, quantity } = request.body || {};

    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
    if (!order) {
      return reply.code(404).send({ success: false, message: '工单不存在' });
    }

    if (!material_name || !quantity) {
      return reply.code(400).send({ success: false, message: '材料名称和数量不能为空' });
    }

    const inventoryId = uuidv4();
    db.prepare(
      `INSERT INTO inventory_writes (id, order_id, material_name, quantity, written_back) VALUES (?, ?, ?, ?, 0)`
    ).run(inventoryId, id, material_name, quantity);

    const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
    db.prepare(`UPDATE orders SET updated_at = ? WHERE id = ?`).run(now, id);

    const inventory = db.prepare('SELECT * FROM inventory_writes WHERE id = ?').get(inventoryId);
    return { success: true, inventory };
  });

  fastify.put('/:id/inventory/:iid/write-back', async (request, reply) => {
    const userId = getUser(request);
    const { id, iid } = request.params;

    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
    if (!order) {
      return reply.code(404).send({ success: false, message: '工单不存在' });
    }

    const inventory = db.prepare('SELECT * FROM inventory_writes WHERE id = ? AND order_id = ?').get(iid, id);
    if (!inventory) {
      return reply.code(404).send({ success: false, message: '库存记录不存在' });
    }

    db.prepare(`UPDATE inventory_writes SET written_back = 1 WHERE id = ?`).run(iid);

    const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
    db.prepare(`UPDATE orders SET updated_at = ? WHERE id = ?`).run(now, id);

    const updated = db.prepare('SELECT * FROM inventory_writes WHERE id = ?').get(iid);
    return { success: true, inventory: updated };
  });
};

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { queryOne, queryAll, runExec } from '../db/index.js';
import { getCurrentUser, requireAuth } from './auth.js';
import {
  Requisition,
  RequisitionItem,
  AuditLog,
  statusGroupMap,
  statusLabelMap,
  roleLabelMap,
  RequisitionDiffFields,
  DiffFieldValue,
  DiffFieldName,
  diffFieldLabelMap,
} from '../types.js';

function parseDiffFields(raw: string | null): RequisitionDiffFields {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return normalizeDiffFields(parsed);
  } catch {
    return {};
  }
}

function normalizeDiffFields(raw: any): RequisitionDiffFields {
  if (!raw || typeof raw !== 'object') return {};

  const result: RequisitionDiffFields = {};

  const fieldNames = ['requested_qty', 'specification', 'approved_qty', 'item_name', 'unit'] as const;

  for (const field of fieldNames) {
    const val = raw[field];
    if (!val || typeof val !== 'object') continue;

    const normalized: DiffFieldValue = {
      import: val.import !== undefined ? val.import : null,
      online: val.online !== undefined ? val.online : null,
      online_previous: val.online_previous !== undefined ? val.online_previous : null,
      online_new: val.online_new !== undefined ? val.online_new : null,
      remark: val.remark !== undefined ? val.remark : null,
    };

    if (val.requested && val.approved && field === 'approved_qty') {
      normalized.import = val.requested;
      normalized.online = val.approved;
    }

    (result as any)[field] = normalized;
  }

  if (raw.remark && typeof raw.remark === 'string') {
    result.remark = raw.remark;
  }

  return result;
}

function stringifyDiffFields(fields: RequisitionDiffFields): string | null {
  const keys = Object.keys(fields);
  if (keys.length === 0) return null;
  return JSON.stringify(fields);
}

export async function requisitionRoutes(fastify: FastifyInstance) {
  fastify.addHook('preHandler', async (request, reply) => {
    await requireAuth(request, reply);
  });

  fastify.get('/api/requisitions', async (request) => {
    const { status, group } = request.query as { status?: string; group?: string };

    let query = `
      SELECT r.*, u.name as creator_name
      FROM requisitions r
      LEFT JOIN users u ON r.created_by = u.id
      WHERE 1=1
    `;
    const params: any[] = [];

    if (status) {
      query += ' AND r.status = ?';
      params.push(status);
    }

    if (group) {
      const statuses = Object.entries(statusGroupMap)
        .filter(([, g]) => g === group)
        .map(([s]) => s);
      if (statuses.length > 0) {
        query += ` AND r.status IN (${statuses.map(() => '?').join(',')})`;
        params.push(...statuses);
      }
    }

    query += ' ORDER BY r.created_at DESC';

    const rows = await queryAll(query, params);

    const items = rows.map((row) => ({
      ...row,
      status_label: statusLabelMap[row.status] || row.status,
      creator_name: row.creator_name,
    }));

    const counts = await getStatusCounts();

    return {
      items,
      total: items.length,
      counts,
    };
  });

  fastify.get('/api/requisitions/:id', async (request, reply) => {
    const { id } = request.params as { id: string };

    const req = await queryOne(`
      SELECT r.*, u.name as creator_name
      FROM requisitions r
      LEFT JOIN users u ON r.created_by = u.id
      WHERE r.id = ?
    `, [id]);

    if (!req) {
      return reply.status(404).send({ error: '申领单不存在' });
    }

    const items = await queryAll(
      'SELECT * FROM requisition_items WHERE requisition_id = ? ORDER BY id',
      [id]
    ) as RequisitionItem[];

    const auditLogs = await queryAll(
      'SELECT * FROM audit_logs WHERE requisition_id = ? ORDER BY created_at, id',
      [id]
    ) as AuditLog[];

    const itemsWithDiff = items.map((item) => {
      const parsed = parseDiffFields(item.diff_fields);
      return {
        ...item,
        diff_fields: Object.keys(parsed).length > 0 ? parsed : null,
        has_diff: Object.keys(parsed).some((k) => k !== 'remark'),
        field_labels: diffFieldLabelMap,
      };
    });

    const importData = req.import_data ? JSON.parse(req.import_data) : null;

    return {
      ...req,
      status_label: statusLabelMap[req.status] || req.status,
      items: itemsWithDiff,
      audit_logs: auditLogs.map((log) => ({
        ...log,
        from_status_label: log.from_status ? statusLabelMap[log.from_status] || log.from_status : null,
        to_status_label: log.to_status ? statusLabelMap[log.to_status] || log.to_status : null,
        operator_role_label: roleLabelMap[log.operator_role] || log.operator_role,
      })),
      import_data_parsed: importData,
      has_diff: items.some((item) => item.diff_fields !== null),
    };
  });

  fastify.post('/api/requisitions', async (request, reply) => {
    const user = await getCurrentUser(request);
    if (!user || user.role !== 'optometrist') {
      return reply.status(403).send({ error: '只有验光师可以创建申领单' });
    }

    const body = request.body as any;
    const { items, remark, import_source, import_batch_no, due_date } = body;

    if (!items || items.length === 0) {
      return reply.status(400).send({ error: '申领明细不能为空' });
    }

    const countResult = await queryOne('SELECT COUNT(*) as count FROM requisitions');
    const seq = (countResult?.count || 0) + 1;
    const reqNo = `REQ-${new Date().getFullYear()}-${String(seq).padStart(4, '0')}`;

    const result = await runExec(`
      INSERT INTO requisitions (requisition_no, status, current_handler, version, created_by, due_date, import_source, import_batch_no, import_data, remark, is_overdue)
      VALUES (?, 'draft', 'optometrist', 1, ?, ?, ?, ?, ?, ?, 0)
    `, [
      reqNo,
      user.id,
      due_date || null,
      import_source || null,
      import_batch_no || null,
      null,
      remark || null,
    ]);

    const reqId = result.lastInsertRowid;

    for (const item of items) {
      const inventory = await queryOne('SELECT quantity FROM inventory WHERE item_code = ?', [item.item_code]);
      await runExec(
        `INSERT INTO requisition_items (requisition_id, item_code, item_name, specification, unit, requested_qty, inventory_before, remark)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [reqId, item.item_code, item.item_name, item.specification, item.unit, item.requested_qty, inventory?.quantity || 0, item.remark || null]
      );
    }

    await addAuditLog(reqId, '创建申领单', user, null, 'draft', 1, remark || '新建申领单');

    return { id: reqId, requisition_no: reqNo };
  });

  fastify.post('/api/requisitions/:id/submit', async (request, reply) => {
    const user = await getCurrentUser(request);
    if (!user || user.role !== 'optometrist') {
      return reply.status(403).send({ error: '只有验光师可以提交核验' });
    }

    const { id } = request.params as { id: string };
    const { remark } = request.body as any;

    const req = await queryOne('SELECT * FROM requisitions WHERE id = ?', [id]) as Requisition;
    if (!req) {
      return reply.status(404).send({ error: '申领单不存在' });
    }

    if (!['draft', 'returned_for_correction'].includes(req.status)) {
      return reply.status(400).send({ error: '当前状态不允许提交核验' });
    }

    if (req.status === 'returned_for_correction') {
      const doctorLog = await queryOne(`
        SELECT * FROM audit_logs 
        WHERE requisition_id = ? AND action = '退回补正' 
        ORDER BY created_at DESC LIMIT 1
      `, [id]);
      if (!doctorLog) {
        return reply.status(400).send({ error: '未找到退回记录，无法重新提交' });
      }
    }

    const newVersion = req.version;

    await runExec(`
      UPDATE requisitions 
      SET status = 'pending_verification', current_handler = 'doctor', updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [id]);

    await addAuditLog(req.id, '提交核验', user, req.status, 'pending_verification', newVersion, remark || '提交眼科医生核验');

    return { success: true };
  });

  fastify.post('/api/requisitions/:id/doctor-verify', async (request, reply) => {
    const user = await getCurrentUser(request);
    if (!user || user.role !== 'doctor') {
      return reply.status(403).send({ error: '只有眼科医生可以核验' });
    }

    const { id } = request.params as { id: string };
    const { pass, remark, items } = request.body as any;

    const req = await queryOne('SELECT * FROM requisitions WHERE id = ?', [id]) as Requisition;
    if (!req) {
      return reply.status(404).send({ error: '申领单不存在' });
    }

    if (req.status !== 'pending_verification') {
      return reply.status(400).send({ error: '当前状态不允许核验，请刷新后重试' });
    }

    if (pass === false) {
      await runExec(`
        UPDATE requisitions 
        SET status = 'verification_failed', current_handler = 'optometrist', updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `, [id]);

      await addAuditLog(req.id, '核验失败', user, req.status, 'verification_failed', req.version, remark || '核验不通过');

      return { success: true, status: 'verification_failed' };
    }

    await runExec(`
      UPDATE requisitions 
      SET status = 'doctor_verified', current_handler = 'supervisor', updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [id]);

    if (items && items.length > 0) {
      for (const item of items) {
        const existing = await queryOne('SELECT * FROM requisition_items WHERE id = ? AND requisition_id = ?', [item.id, id]);
        if (!existing) continue;

        let diffFields = parseDiffFields(existing.diff_fields);

        if (item.approved_qty !== undefined && item.approved_qty !== existing.requested_qty) {
          diffFields.approved_qty = {
            ...(diffFields.approved_qty || {}),
            import: existing.requested_qty,
            online: item.approved_qty,
            remark: '医生核定数量',
          };
        }

        await runExec(
          `UPDATE requisition_items 
           SET approved_qty = ?, diff_fields = ?
           WHERE id = ? AND requisition_id = ?`,
          [
            item.approved_qty,
            stringifyDiffFields(diffFields),
            item.id,
            id,
          ]
        );
      }
    }

    await addAuditLog(req.id, '医生核验通过', user, req.status, 'doctor_verified', req.version, remark || '核验通过，提交主管复核');

    return { success: true, status: 'doctor_verified' };
  });

  fastify.post('/api/requisitions/:id/return', async (request, reply) => {
    const user = await getCurrentUser(request);
    if (!user) {
      return reply.status(403).send({ error: '未登录' });
    }

    const { id } = request.params as { id: string };
    const { remark, items } = request.body as any;

    const req = await queryOne('SELECT * FROM requisitions WHERE id = ?', [id]) as Requisition;
    if (!req) {
      return reply.status(404).send({ error: '申领单不存在' });
    }

    if (user.role === 'doctor') {
      if (req.status !== 'pending_verification') {
        return reply.status(400).send({ error: '当前状态不允许退回' });
      }
    } else if (user.role === 'supervisor') {
      if (req.status !== 'doctor_verified') {
        return reply.status(400).send({ error: '当前状态不允许退回' });
      }
    } else {
      return reply.status(403).send({ error: '只有医生或主管可以退回' });
    }

    await runExec(`
      UPDATE requisitions 
      SET status = 'returned_for_correction', current_handler = 'optometrist', updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [id]);

    if (items && items.length > 0) {
      for (const item of items) {
        const existing = await queryOne('SELECT * FROM requisition_items WHERE id = ? AND requisition_id = ?', [item.id, id]);
        if (!existing) continue;

        let diffFields = parseDiffFields(existing.diff_fields);

        if (item.diff_fields) {
          const diffFieldKeys: DiffFieldName[] = ['requested_qty', 'specification', 'approved_qty', 'item_name', 'unit'];
          for (const field of diffFieldKeys) {
            const val = item.diff_fields[field];
            if (val && typeof val === 'object') {
              const prev: DiffFieldValue = diffFields[field] || {};
              diffFields[field] = {
                ...prev,
                import: val.import,
                online: val.online ?? (existing as any)[field],
                remark: val.remark || item.diff_remark || '退回补正说明',
              };
            }
          }
          if (item.diff_remark) {
            diffFields.remark = item.diff_remark;
          }
        }

        await runExec(
          `UPDATE requisition_items 
           SET diff_fields = ?
           WHERE id = ? AND requisition_id = ?`,
          [
            stringifyDiffFields(diffFields),
            item.id,
            id,
          ]
        );
      }
    }

    await addAuditLog(req.id, '退回补正', user, req.status, 'returned_for_correction', req.version, remark || '数据有差异，请补正后重新提交');

    return { success: true, status: 'returned_for_correction' };
  });

  fastify.post('/api/requisitions/:id/resubmit', async (request, reply) => {
    const user = await getCurrentUser(request);
    if (!user || user.role !== 'optometrist') {
      return reply.status(403).send({ error: '只有验光师可以重新提交申领单' });
    }

    const { id } = request.params as { id: string };
    const { remark, items } = request.body as any;

    const req = await queryOne('SELECT * FROM requisitions WHERE id = ?', [id]) as Requisition;
    if (!req) {
      return reply.status(404).send({ error: '申领单不存在' });
    }

    if (req.status !== 'returned_for_correction') {
      return reply.status(400).send({ error: '只有退回补正状态的申领单可以重新提交' });
    }

    const doctorLog = await queryOne(`
      SELECT * FROM audit_logs 
      WHERE requisition_id = ? AND action = '退回补正' 
      ORDER BY created_at DESC LIMIT 1
    `, [id]);
    if (!doctorLog) {
      return reply.status(400).send({ error: '未找到眼科医生的退回记录，无法重新提交' });
    }

    const newVersion = req.version + 1;

    if (items && items.length > 0) {
      for (const item of items) {
        const existing = await queryOne('SELECT * FROM requisition_items WHERE id = ? AND requisition_id = ?', [item.id, id]);
        if (!existing) continue;

        let diffFields = parseDiffFields(existing.diff_fields);

        if (item.requested_qty !== undefined && item.requested_qty !== existing.requested_qty) {
          diffFields.requested_qty = {
            ...(diffFields.requested_qty || {}),
            online_previous: diffFields.requested_qty?.online ?? existing.requested_qty,
            online_new: item.requested_qty,
            remark: diffFields.requested_qty?.remark || '补正后重新提交',
          };
          if (diffFields.requested_qty.import === undefined) {
            diffFields.requested_qty.import = existing.requested_qty;
          }
          if (diffFields.requested_qty.online === undefined) {
            diffFields.requested_qty.online = item.requested_qty;
          }
        }
        if (item.specification && item.specification !== existing.specification) {
          diffFields.specification = {
            ...(diffFields.specification || {}),
            online_previous: diffFields.specification?.online ?? existing.specification,
            online_new: item.specification,
            remark: diffFields.specification?.remark || '补正后重新提交',
          };
          if (diffFields.specification.import === undefined) {
            diffFields.specification.import = existing.specification;
          }
          if (diffFields.specification.online === undefined) {
            diffFields.specification.online = item.specification;
          }
        }

        await runExec(
          `UPDATE requisition_items 
           SET item_name = ?, specification = ?, unit = ?, requested_qty = ?, remark = ?, diff_fields = ?
           WHERE id = ? AND requisition_id = ?`,
          [
            item.item_name || existing.item_name,
            item.specification || existing.specification,
            item.unit || existing.unit,
            item.requested_qty ?? existing.requested_qty,
            item.remark || existing.remark,
            stringifyDiffFields(diffFields),
            item.id,
            id,
          ]
        );
      }
    }

    await runExec(`
      UPDATE requisitions 
      SET status = 'pending_verification', 
          current_handler = 'doctor', 
          version = ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [newVersion, id]);

    await addAuditLog(
      req.id,
      '重新提交核验',
      user,
      'returned_for_correction',
      'pending_verification',
      newVersion,
      remark || '补正完成，重新提交医生核验'
    );

    return { success: true, status: 'pending_verification', version: newVersion };
  });

  fastify.post('/api/requisitions/:id/supervisor-confirm', async (request, reply) => {
    const user = await getCurrentUser(request);
    if (!user || user.role !== 'supervisor') {
      return reply.status(403).send({ error: '只有运营主管可以确认结果' });
    }

    const { id } = request.params as { id: string };
    const { remark } = request.body as any;

    const req = await queryOne('SELECT * FROM requisitions WHERE id = ?', [id]) as Requisition;
    if (!req) {
      return reply.status(404).send({ error: '申领单不存在' });
    }

    if (req.status !== 'doctor_verified') {
      return reply.status(400).send({ error: '当前状态不允许确认，请刷新后重试' });
    }

    const items = await queryAll('SELECT * FROM requisition_items WHERE requisition_id = ?', [id]);

    for (const item of items) {
      const approved = item.approved_qty ?? item.requested_qty;
      const invAfter = (item.inventory_before || 0) - approved;

      await runExec(
        `UPDATE requisition_items 
         SET inventory_after = ?, approved_qty = ?
         WHERE id = ?`,
        [invAfter, approved, item.id]
      );

      const currentInv = await queryOne('SELECT quantity FROM inventory WHERE item_code = ?', [item.item_code]);
      const newQty = currentInv ? Math.max(0, currentInv.quantity - approved) : Math.max(0, invAfter);
      await runExec(
        `UPDATE inventory 
         SET quantity = ?, updated_at = CURRENT_TIMESTAMP
         WHERE item_code = ?`,
        [newQty, item.item_code]
      );
    }

    const newVersion = req.version + 1;

    await runExec(`
      UPDATE requisitions 
      SET status = 'verification_completed', current_handler = NULL, version = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [newVersion, id]);

    await addAuditLog(req.id, '主管复核通过', user, req.status, 'verification_completed', newVersion, remark || '确认完成，库存已扣减');

    return { success: true, status: 'verification_completed' };
  });

  fastify.put('/api/requisitions/:id', async (request, reply) => {
    const user = await getCurrentUser(request);
    if (!user || user.role !== 'optometrist') {
      return reply.status(403).send({ error: '只有验光师可以修改申领单' });
    }

    const { id } = request.params as { id: string };
    const { items, remark, due_date } = request.body as any;

    const req = await queryOne('SELECT * FROM requisitions WHERE id = ?', [id]) as Requisition;
    if (!req) {
      return reply.status(404).send({ error: '申领单不存在' });
    }

    if (!['draft', 'returned_for_correction'].includes(req.status)) {
      return reply.status(400).send({ error: '当前状态不允许修改' });
    }

    const newVersion = req.status === 'returned_for_correction' ? req.version + 1 : req.version;

    await runExec(`
      UPDATE requisitions 
      SET remark = ?, due_date = ?, version = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [remark || req.remark, due_date || req.due_date, newVersion, id]);

    if (items && items.length > 0) {
      for (const item of items) {
        const existing = await queryOne('SELECT * FROM requisition_items WHERE id = ? AND requisition_id = ?', [item.id, id]);
        if (!existing) continue;

        let diffFields = parseDiffFields(existing.diff_fields);

        if (item.requested_qty !== undefined && item.requested_qty !== existing.requested_qty) {
          diffFields.requested_qty = {
            ...(diffFields.requested_qty || {}),
            online_previous: diffFields.requested_qty?.online ?? existing.requested_qty,
            online_new: item.requested_qty,
            remark: diffFields.requested_qty?.remark || '补正修改数量',
          };
          if (diffFields.requested_qty.import === undefined) {
            diffFields.requested_qty.import = existing.requested_qty;
          }
          if (diffFields.requested_qty.online === undefined) {
            diffFields.requested_qty.online = item.requested_qty;
          }
        }
        if (item.specification && item.specification !== existing.specification) {
          diffFields.specification = {
            ...(diffFields.specification || {}),
            online_previous: diffFields.specification?.online ?? existing.specification,
            online_new: item.specification,
            remark: diffFields.specification?.remark || '补正修改规格',
          };
          if (diffFields.specification.import === undefined) {
            diffFields.specification.import = existing.specification;
          }
          if (diffFields.specification.online === undefined) {
            diffFields.specification.online = item.specification;
          }
        }

        await runExec(
          `UPDATE requisition_items 
           SET item_name = ?, specification = ?, unit = ?, requested_qty = ?, remark = ?, diff_fields = ?
           WHERE id = ? AND requisition_id = ?`,
          [
            item.item_name || existing.item_name,
            item.specification || existing.specification,
            item.unit || existing.unit,
            item.requested_qty ?? existing.requested_qty,
            item.remark || existing.remark,
            stringifyDiffFields(diffFields),
            item.id,
            id,
          ]
        );
      }
    }

    await addAuditLog(req.id, '补正修改', user, req.status, req.status, newVersion, remark || '修改申领单内容');

    return { success: true };
  });

  fastify.get('/api/requisitions/:id/evidence', async (request, reply) => {
    const { id } = request.params as { id: string };
    const { type } = request.query as { type: string };

    const req = await queryOne('SELECT * FROM requisitions WHERE id = ?', [id]);
    if (!req) {
      return reply.status(404).send({ error: '申领单不存在' });
    }

    const items = await queryAll('SELECT * FROM requisition_items WHERE requisition_id = ?', [id]);

    if (type === 'requisition') {
      return {
        type: 'requisition',
        title: '耗材申领证据',
        summary: `共 ${items.length} 项耗材，总申领数量 ${items.reduce((s: number, i: any) => s + i.requested_qty, 0)}`,
        items: items.map((item: any) => {
          const diff = parseDiffFields(item.diff_fields);
          const hasDiff = Object.keys(diff).some((k) => k !== 'remark');
          return {
            id: item.id,
            item_code: item.item_code,
            item_name: item.item_name,
            specification: item.specification,
            unit: item.unit,
            requested_qty: item.requested_qty,
            approved_qty: item.approved_qty,
            has_diff: hasDiff,
            diff_fields: hasDiff || diff.remark ? diff : null,
          };
        }),
        import_source: req.import_source,
        import_batch_no: req.import_batch_no,
        field_labels: diffFieldLabelMap,
      };
    }

    if (type === 'inventory') {
      return {
        type: 'inventory',
        title: '库存扣减证据',
        summary: `涉及 ${items.length} 项库存变动`,
        items: items.map((item: any) => ({
          id: item.id,
          item_code: item.item_code,
          item_name: item.item_name,
          specification: item.specification,
          unit: item.unit,
          inventory_before: item.inventory_before,
          inventory_after: item.inventory_after,
          change_qty: item.approved_qty ? -item.approved_qty : null,
          is_deducted: item.inventory_after !== null,
        })),
        status: req.status,
      };
    }

    if (type === 'exception') {
      const auditLogs = await queryAll(`
        SELECT * FROM audit_logs 
        WHERE requisition_id = ? AND (action LIKE '%失败%' OR action LIKE '%退回%' OR action LIKE '%冲突%')
        ORDER BY created_at DESC
      `, [id]);

      const diffItems = items.filter((item: any) => {
        const diff = parseDiffFields(item.diff_fields);
        return Object.keys(diff).some((k) => k !== 'remark');
      });

      return {
        type: 'exception',
        title: '异常复核证据',
        summary: `共 ${auditLogs.length} 条异常记录，${diffItems.length} 项数据差异`,
        audit_logs: auditLogs,
        diff_items: diffItems.map((item: any) => ({
          id: item.id,
          item_code: item.item_code,
          item_name: item.item_name,
          specification: item.specification,
          unit: item.unit,
          requested_qty: item.requested_qty,
          diff_fields: parseDiffFields(item.diff_fields),
          remark: item.remark,
        })),
        field_labels: diffFieldLabelMap,
      };
    }

    return reply.status(400).send({ error: '未知的证据类型' });
  });

  async function getStatusCounts() {
    const rows = await queryAll('SELECT status, COUNT(*) as count FROM requisitions GROUP BY status');

    const counts: Record<string, number> = {
      pending: 0,
      failed: 0,
      completed: 0,
    };

    rows.forEach((row: any) => {
      const group = statusGroupMap[row.status as keyof typeof statusGroupMap];
      if (group) {
        counts[group] += row.count;
      }
    });

    return counts;
  }

  async function addAuditLog(
    requisitionId: number,
    action: string,
    user: { id: number; name: string; role: string },
    fromStatus: string | null,
    toStatus: string,
    version: number,
    remark: string
  ) {
    await runExec(
      `INSERT INTO audit_logs (requisition_id, action, operator_id, operator_name, operator_role, from_status, to_status, version, remark)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        requisitionId,
        action,
        user.id,
        user.name,
        user.role,
        fromStatus,
        toStatus,
        version,
        remark,
      ]
    );
  }
}

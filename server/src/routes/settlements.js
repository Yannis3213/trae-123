const express = require('express');
const { get, all, run } = require('../db');
const { authMiddleware, requireRole } = require('../middleware/auth');

const router = express.Router();

const STATUS_MAP = {
  draft: '草稿',
  pending_review: '待复核',
  archived: '已归档',
};

function parseJSONField(value) {
  if (!value) return null;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

function formatRecord(record) {
  return {
    ...record,
    status_text: STATUS_MAP[record.status] || record.status,
    import_source_data: parseJSONField(record.import_source_data),
    online_verified_data: parseJSONField(record.online_verified_data),
    difference_fields: parseJSONField(record.difference_fields),
  };
}

async function addAuditTrail(recordId, action, fromStatus, toStatus, user, remark = null, evidence = null, exceptionReason = null) {
  await run(
    `INSERT INTO audit_trails (
      record_id, action, from_status, to_status,
      operator_id, operator_name, operator_role,
      remark, evidence, exception_reason
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [recordId, action, fromStatus, toStatus,
      user.id, user.name, user.role,
      remark, evidence, exceptionReason]
  );
}

router.get('/records', authMiddleware, async (req, res) => {
  try {
    const { status, has_difference, ever_had_difference, diff_pending, page = 1, page_size = 20 } = req.query;
    
    let whereClauses = [];
    let params = [];

    if (status) {
      whereClauses.push('sr.status = ?');
      params.push(status);
    }

    if (has_difference !== undefined && has_difference !== '') {
      whereClauses.push('sr.has_difference = ?');
      params.push(has_difference === '1' ? 1 : 0);
    }

    if (ever_had_difference !== undefined && ever_had_difference !== '') {
      whereClauses.push('sr.ever_had_difference = ?');
      params.push(ever_had_difference === '1' ? 1 : 0);
    }

    if (diff_pending === '1') {
      whereClauses.push('sr.has_difference = ? AND sr.status = ?');
      params.push(1, 'pending_review');
    }

    const whereSQL = whereClauses.length > 0 ? 'WHERE ' + whereClauses.join(' AND ') : '';
    
    const totalResult = await get(`SELECT COUNT(*) as count FROM settlement_records sr ${whereSQL}`, params);
    const total = totalResult.count;

    const offset = (page - 1) * page_size;
    const records = await all(
      `SELECT sr.*, u.name as created_by_name, b.batch_no
      FROM settlement_records sr
      LEFT JOIN users u ON sr.created_by = u.id
      LEFT JOIN batch_imports b ON sr.batch_id = b.id
      ${whereSQL}
      ORDER BY sr.created_at DESC
      LIMIT ? OFFSET ?`,
      [...params, parseInt(page_size), offset]
    );

    res.json({
      total,
      page: parseInt(page),
      page_size: parseInt(page_size),
      records: records.map(formatRecord),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '获取收汇记录列表失败' });
  }
});

router.get('/records/stats', authMiddleware, async (req, res) => {
  try {
    const totalRow = await get('SELECT COUNT(*) as count FROM settlement_records');
    const draftRow = await get('SELECT COUNT(*) as count FROM settlement_records WHERE status = ?', ['draft']);
    const pendingRow = await get('SELECT COUNT(*) as count FROM settlement_records WHERE status = ?', ['pending_review']);
    const archivedRow = await get('SELECT COUNT(*) as count FROM settlement_records WHERE status = ?', ['archived']);
    const everDiffRow = await get('SELECT COUNT(*) as count FROM settlement_records WHERE ever_had_difference = ?', [1]);
    const diffRow = await get('SELECT COUNT(*) as count FROM settlement_records WHERE has_difference = ?', [1]);
    const diffPendingRow = await get('SELECT COUNT(*) as count FROM settlement_records WHERE has_difference = ? AND status = ?', [1, 'pending_review']);

    const totalAmtRow = await get('SELECT SUM(amount) as amount FROM settlement_records');
    const draftAmtRow = await get('SELECT SUM(amount) as amount FROM settlement_records WHERE status = ?', ['draft']);
    const pendingAmtRow = await get('SELECT SUM(amount) as amount FROM settlement_records WHERE status = ?', ['pending_review']);
    const archivedAmtRow = await get('SELECT SUM(amount) as amount FROM settlement_records WHERE status = ?', ['archived']);

    res.json({
      total: totalRow.count,
      draft: draftRow.count,
      pending_review: pendingRow.count,
      archived: archivedRow.count,
      ever_diff_count: everDiffRow.count,
      difference_count: diffRow.count,
      diff_pending_count: diffPendingRow.count,
      has_difference: diffRow.count,
      total_amount: totalAmtRow.amount || 0,
      draft_amount: draftAmtRow.amount || 0,
      pending_review_amount: pendingAmtRow.amount || 0,
      archived_amount: archivedAmtRow.amount || 0,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '获取统计数据失败' });
  }
});

router.get('/records/:id', authMiddleware, async (req, res) => {
  try {
    const record = await get(
      `SELECT sr.*, u.name as created_by_name, b.batch_no, b.file_name as batch_file_name
      FROM settlement_records sr
      LEFT JOIN users u ON sr.created_by = u.id
      LEFT JOIN batch_imports b ON sr.batch_id = b.id
      WHERE sr.id = ?`,
      [req.params.id]
    );

    if (!record) {
      return res.status(404).json({ error: '收汇记录不存在' });
    }

    const formatted = formatRecord(record);

    const auditTrails = await all(
      `SELECT * FROM audit_trails
      WHERE record_id = ?
      ORDER BY created_at ASC`,
      [req.params.id]
    );

    const corrections = await all(
      `SELECT c.*, u.name as operator_name
      FROM corrections c
      LEFT JOIN users u ON c.operator_id = u.id
      WHERE c.record_id = ?
      ORDER BY c.created_at DESC`,
      [req.params.id]
    );

    res.json({
      record: formatted,
      audit_trails: auditTrails,
      corrections,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '获取收汇记录详情失败' });
  }
});

router.post('/records', authMiddleware, requireRole('salesman'), async (req, res) => {
  try {
    const {
      record_no, settlement_date, amount, currency = 'USD',
      payer, bank, bank_reference_no, evidence_description,
    } = req.body;

    if (!record_no || !settlement_date || !amount || !payer || !bank) {
      return res.status(400).json({ error: '请填写必填项' });
    }

    const existing = await get('SELECT id FROM settlement_records WHERE record_no = ?', [record_no]);
    if (existing) {
      return res.status(400).json({ error: '收汇编号已存在' });
    }

    const importSourceData = JSON.stringify({
      record_no, settlement_date, amount, currency, payer, bank, bank_reference_no,
    });

    const result = await run(
      `INSERT INTO settlement_records (
        record_no, settlement_date, amount, currency, payer, bank,
        bank_reference_no, status, import_source_data,
        evidence_description, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?)`,
      [
        record_no, settlement_date, amount, currency, payer, bank,
        bank_reference_no, importSourceData,
        evidence_description || null, req.user.id
      ]
    );

    const recordId = result.lastID;

    await addAuditTrail(
      recordId, '创建草稿', null, 'draft',
      req.user, '业务员录入收汇记录', evidence_description || null, null
    );

    const record = await get('SELECT * FROM settlement_records WHERE id = ?', [recordId]);
    res.json(formatRecord(record));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '创建收汇记录失败' });
  }
});

router.put('/records/:id', authMiddleware, requireRole('salesman'), async (req, res) => {
  try {
    const { id } = req.params;
    const record = await get('SELECT * FROM settlement_records WHERE id = ?', [id]);

    if (!record) {
      return res.status(404).json({ error: '收汇记录不存在' });
    }

    if (record.status !== 'draft') {
      return res.status(400).json({ error: '仅草稿状态可编辑' });
    }

    const {
      settlement_date, amount, currency, payer, bank,
      bank_reference_no, evidence_description,
    } = req.body;

    const oldData = parseJSONField(record.import_source_data) || {};
    const newData = {
      ...oldData,
      settlement_date: settlement_date || oldData.settlement_date,
      amount: amount || oldData.amount,
      currency: currency || oldData.currency,
      payer: payer || oldData.payer,
      bank: bank || oldData.bank,
      bank_reference_no: bank_reference_no || oldData.bank_reference_no,
    };

    await run(
      `UPDATE settlement_records
      SET settlement_date = ?, amount = ?, currency = ?, payer = ?, bank = ?,
          bank_reference_no = ?, evidence_description = ?, import_source_data = ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?`,
      [
        settlement_date || record.settlement_date,
        amount || record.amount,
        currency || record.currency,
        payer || record.payer,
        bank || record.bank,
        bank_reference_no || record.bank_reference_no,
        evidence_description || record.evidence_description,
        JSON.stringify(newData),
        id
      ]
    );

    await addAuditTrail(
      id, '编辑草稿', 'draft', 'draft',
      req.user, '业务员编辑收汇记录', evidence_description || null, null
    );

    const updated = await get('SELECT * FROM settlement_records WHERE id = ?', [id]);
    res.json(formatRecord(updated));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '更新收汇记录失败' });
  }
});

router.post('/records/:id/submit', authMiddleware, requireRole('salesman'), async (req, res) => {
  try {
    const { id } = req.params;
    const record = await get('SELECT * FROM settlement_records WHERE id = ?', [id]);

    if (!record) {
      return res.status(404).json({ error: '收汇记录不存在' });
    }

    if (record.status !== 'draft') {
      return res.status(400).json({ error: '仅草稿状态可提交复核' });
    }

    const { remark, evidence } = req.body;

    await run(
      `UPDATE settlement_records
      SET status = 'pending_review', updated_at = CURRENT_TIMESTAMP
      WHERE id = ?`,
      [id]
    );

    await addAuditTrail(
      id, '提交待复核', 'draft', 'pending_review',
      req.user, remark || '提交单证主管复核', evidence || null, null
    );

    const updated = await get('SELECT * FROM settlement_records WHERE id = ?', [id]);
    res.json(formatRecord(updated));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '提交复核失败' });
  }
});

router.post('/records/:id/verify', authMiddleware, requireRole('docs_supervisor'), async (req, res) => {
  try {
    const { id } = req.params;
    const record = await get('SELECT * FROM settlement_records WHERE id = ?', [id]);

    if (!record) {
      return res.status(404).json({ error: '收汇记录不存在' });
    }

    if (record.status !== 'pending_review') {
      return res.status(400).json({ error: '仅待复核状态可核验' });
    }

    const { passed, remark, evidence, exception_reason, online_verified_data, difference_fields } = req.body;

    if (passed === false) {
      await run(
        `UPDATE settlement_records
        SET status = 'draft', evidence_description = ?, exception_reason = ?,
            verified_by = ?, verified_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?`,
        [remark || null, exception_reason || null, req.user.id, id]
      );

      await addAuditTrail(
        id, '核验退回', 'pending_review', 'draft',
        req.user, remark || '核验不通过，退回补正', evidence || null, exception_reason || null
      );
    } else {
      const hasDiff = difference_fields && difference_fields.length > 0;
      const onlineData = online_verified_data || {};

      const updateFields = [
        'online_verified_data = ?',
        'has_difference = ?',
        'ever_had_difference = CASE WHEN ever_had_difference = 1 THEN 1 ELSE ? END',
        'difference_fields = ?',
        'evidence_description = ?',
        'exception_reason = ?',
        'verified_by = ?',
        'verified_at = CURRENT_TIMESTAMP',
        'updated_at = CURRENT_TIMESTAMP',
      ];
      const updateParams = [
        online_verified_data ? JSON.stringify(onlineData) : null,
        hasDiff ? 1 : 0,
        hasDiff ? 1 : 0,
        difference_fields ? JSON.stringify(difference_fields) : null,
        remark || null,
        exception_reason || null,
        req.user.id,
      ];

      if (!hasDiff && onlineData) {
        const mainFields = ['settlement_date', 'amount', 'currency', 'payer', 'bank', 'bank_reference_no'];
        for (const f of mainFields) {
          if (onlineData[f] !== undefined && onlineData[f] !== null && onlineData[f] !== '') {
            updateFields.push(`${f} = ?`);
            updateParams.push(f === 'amount' ? Number(onlineData[f]) : String(onlineData[f]));
          }
        }
      }

      updateParams.push(id);

      await run(
        `UPDATE settlement_records SET ${updateFields.join(', ')} WHERE id = ?`,
        updateParams
      );

      await addAuditTrail(
        id, hasDiff ? '核验发现差异' : '核验通过',
        'pending_review', 'pending_review',
        req.user,
        hasDiff ? '核验发现数据差异，待补正' : (remark || '单证核对无误，提交业务经理确认'),
        evidence || null,
        exception_reason || null
      );
    }

    const updated = await get('SELECT * FROM settlement_records WHERE id = ?', [id]);
    res.json(formatRecord(updated));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '核验处理失败' });
  }
});

router.post('/records/:id/archive', authMiddleware, requireRole('business_manager'), async (req, res) => {
  try {
    const { id } = req.params;
    const record = await get('SELECT * FROM settlement_records WHERE id = ?', [id]);

    if (!record) {
      return res.status(404).json({ error: '收汇记录不存在' });
    }

    if (record.status !== 'pending_review') {
      return res.status(400).json({ error: '仅待复核状态可归档' });
    }

    if (record.has_difference === 1) {
      return res.status(400).json({ error: '存在数据差异，需补正后再归档' });
    }

    const { remark, evidence } = req.body;

    await run(
      `UPDATE settlement_records
      SET status = 'archived', archived_by = ?, archived_at = CURRENT_TIMESTAMP,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?`,
      [req.user.id, id]
    );

    await addAuditTrail(
      id, '完成归档', 'pending_review', 'archived',
      req.user, remark || '业务经理确认，收汇记录已归档', evidence || null, null
    );

    const updated = await get('SELECT * FROM settlement_records WHERE id = ?', [id]);
    res.json(formatRecord(updated));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '归档失败' });
  }
});

router.post('/records/:id/correct', authMiddleware, requireRole('salesman'), async (req, res) => {
  try {
    const { id } = req.params;
    const record = await get('SELECT * FROM settlement_records WHERE id = ?', [id]);

    if (!record) {
      return res.status(404).json({ error: '收汇记录不存在' });
    }

    if (record.has_difference !== 1) {
      return res.status(400).json({ error: '无差异数据需要补正' });
    }

    const { corrections, reason } = req.body;

    if (!corrections || !Array.isArray(corrections) || corrections.length === 0) {
      return res.status(400).json({ error: '请提供补正内容' });
    }

    const sourceData = parseJSONField(record.import_source_data) || {};
    let updatedData = { ...sourceData };
    const onlineData = parseJSONField(record.online_verified_data) || {};
    let updatedOnlineData = { ...onlineData };
    let diffFields = parseJSONField(record.difference_fields) || [];

    const updateFields = [];
    const updateParams = [];

    for (const corr of corrections) {
      await run(
        `INSERT INTO corrections (record_id, correction_type, field_name, old_value, new_value, reason, operator_id)
        VALUES (?, '补正申请', ?, ?, ?, ?, ?)`,
        [id, corr.field, String(corr.old_value), String(corr.new_value), reason || '数据补正', req.user.id]
      );
      updatedData[corr.field] = corr.new_value;
      updatedOnlineData[corr.field] = corr.new_value;
      diffFields = diffFields.filter(f => f !== corr.field);

      if (['settlement_date', 'amount', 'currency', 'payer', 'bank', 'bank_reference_no'].includes(corr.field)) {
        updateFields.push(`${corr.field} = ?`);
        updateParams.push(corr.field === 'amount' ? Number(corr.new_value) : String(corr.new_value));
      }
    }

    const hasRemainingDiff = diffFields.length > 0;

    updateFields.push('import_source_data = ?');
    updateParams.push(JSON.stringify(updatedData));
    updateFields.push('online_verified_data = ?');
    updateParams.push(JSON.stringify(updatedOnlineData));
    updateFields.push('has_difference = ?');
    updateParams.push(hasRemainingDiff ? 1 : 0);
    updateFields.push('difference_fields = ?');
    updateParams.push(hasRemainingDiff ? JSON.stringify(diffFields) : null);
    updateFields.push('exception_reason = ?');
    updateParams.push(hasRemainingDiff ? record.exception_reason : null);
    updateFields.push('updated_at = CURRENT_TIMESTAMP');

    updateParams.push(id);

    await run(
      `UPDATE settlement_records SET ${updateFields.join(', ')} WHERE id = ?`,
      updateParams
    );

    await addAuditTrail(
      id, '数据补正', 'pending_review', 'pending_review',
      req.user, reason || '业务员补正数据差异', null, null
    );

    const updated = await get('SELECT * FROM settlement_records WHERE id = ?', [id]);
    res.json(formatRecord(updated));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '补正失败' });
  }
});

router.get('/records/:id/audit-trails', authMiddleware, async (req, res) => {
  try {
    const trails = await all(
      `SELECT * FROM audit_trails
      WHERE record_id = ?
      ORDER BY created_at ASC`,
      [req.params.id]
    );

    res.json(trails);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '获取审计轨迹失败' });
  }
});

module.exports = router;

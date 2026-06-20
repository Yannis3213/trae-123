const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const XLSX = require('xlsx');
const { get, all, run } = require('../db');
const { authMiddleware, requireRole } = require('../middleware/auth');

const router = express.Router();

const uploadDir = path.join(__dirname, '..', '..', 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const timestamp = Date.now();
    cb(null, `${timestamp}-${file.originalname}`);
  },
});

const upload = multer({ storage });

function generateBatchNo() {
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '');
  const random = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
  return `BATCH${dateStr}${random}`;
}

function generateRecordNo() {
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '');
  const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
  return `SH${dateStr}${random}`;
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

async function getBatchStats(batchId) {
  const stats = await get(`
    SELECT
      COUNT(*) as actual_record_count,
      SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END) as draft_count,
      SUM(CASE WHEN status = 'pending_review' THEN 1 ELSE 0 END) as pending_count,
      SUM(CASE WHEN status = 'archived' THEN 1 ELSE 0 END) as archived_count,
      SUM(CASE WHEN has_difference = 1 THEN 1 ELSE 0 END) as difference_count,
      SUM(CASE WHEN ever_had_difference = 1 THEN 1 ELSE 0 END) as ever_diff_count,
      SUM(CASE WHEN has_difference = 1 AND status = 'pending_review' THEN 1 ELSE 0 END) as diff_pending_count,
      SUM(CASE WHEN verified_by IS NOT NULL THEN 1 ELSE 0 END) as verified_count,
      SUM(CASE WHEN archived_by IS NOT NULL THEN 1 ELSE 0 END) as final_archived_count
    FROM settlement_records WHERE batch_id = ?
  `, [batchId]);
  return {
    actual_record_count: stats.actual_record_count || 0,
    draft_count: stats.draft_count || 0,
    pending_count: stats.pending_count || 0,
    archived_count: stats.archived_count || 0,
    difference_count: stats.difference_count || 0,
    ever_diff_count: stats.ever_diff_count || 0,
    diff_pending_count: stats.diff_pending_count || 0,
    verified_count: stats.verified_count || 0,
    final_archived_count: stats.final_archived_count || 0,
  };
}

router.get('/batches', authMiddleware, async (req, res) => {
  try {
    const batches = await all(`
      SELECT b.*, u.name as imported_by_name
      FROM batch_imports b
      LEFT JOIN users u ON b.imported_by = u.id
      ORDER BY b.imported_at DESC
    `);
    const batchesWithStats = [];
    for (const b of batches) {
      const stats = await getBatchStats(b.id);
      batchesWithStats.push({ ...b, ...stats });
    }
    res.json(batchesWithStats);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '获取批次列表失败' });
  }
});

router.get('/batches/:id', authMiddleware, async (req, res) => {
  try {
    const batch = await get(`
      SELECT b.*, u.name as imported_by_name
      FROM batch_imports b
      LEFT JOIN users u ON b.imported_by = u.id
      WHERE b.id = ?
    `, [req.params.id]);

    if (!batch) {
      return res.status(404).json({ error: '批量导入批次不存在' });
    }

    const records = await all(`
      SELECT sr.*, u.name as created_by_name
      FROM settlement_records sr
      LEFT JOIN users u ON sr.created_by = u.id
      WHERE sr.batch_id = ?
      ORDER BY sr.created_at DESC
    `, [req.params.id]);

    const formattedRecords = records.map(r => ({
      ...r,
      status_text: r.status === 'draft' ? '草稿' : r.status === 'pending_review' ? '待复核' : '已归档',
      import_source_data: r.import_source_data ? JSON.parse(r.import_source_data) : null,
      difference_fields: r.difference_fields ? JSON.parse(r.difference_fields) : null,
      online_verified_data: r.online_verified_data ? JSON.parse(r.online_verified_data) : null,
    }));

    const stats = await getBatchStats(req.params.id);

    res.json({
      batch: { ...batch, ...stats },
      records: formattedRecords,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '获取批次详情失败' });
  }
});

router.get('/batches/:id/records', authMiddleware, async (req, res) => {
  try {
    const records = await all(`
      SELECT sr.*, u.name as created_by_name
      FROM settlement_records sr
      LEFT JOIN users u ON sr.created_by = u.id
      WHERE sr.batch_id = ?
      ORDER BY sr.created_at DESC
    `, [req.params.id]);

    const formattedRecords = records.map(r => ({
      ...r,
      status_text: r.status === 'draft' ? '草稿' : r.status === 'pending_review' ? '待复核' : '已归档',
      import_source_data: r.import_source_data ? JSON.parse(r.import_source_data) : null,
      difference_fields: r.difference_fields ? JSON.parse(r.difference_fields) : null,
    }));

    res.json(formattedRecords);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '获取批次记录失败' });
  }
});

router.post('/batch-import', authMiddleware, requireRole('salesman'), upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: '请上传文件' });
  }

  const batchNo = generateBatchNo();
  const fileName = req.file.originalname;

  try {
    const workbook = XLSX.readFile(req.file.path);
    const sheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];
    const data = XLSX.utils.sheet_to_json(worksheet);

    if (data.length === 0) {
      return res.status(400).json({ error: '文件中没有数据' });
    }

    const batchResult = await run(
      'INSERT INTO batch_imports (batch_no, file_name, total_count, success_count, fail_count, imported_by) VALUES (?, ?, ?, 0, 0, ?)',
      [batchNo, fileName, data.length, req.user.id]
    );
    const batchId = batchResult.lastID;

    let successCount = 0;
    let failCount = 0;
    const results = [];

    for (let i = 0; i < data.length; i++) {
      const row = data[i];
      try {
        const recordNo = row['收汇编号'] || row['record_no'] || generateRecordNo();
        const settlementDate = row['收汇日期'] || row['settlement_date'];
        const amount = parseFloat(row['金额'] || row['amount'] || 0);
        const currency = row['币种'] || row['currency'] || 'USD';
        const payer = row['付款人'] || row['payer'] || '';
        const bank = row['银行'] || row['bank'] || '';
        const bankReferenceNo = row['银行参考号'] || row['bank_reference_no'] || '';

        if (!settlementDate || !amount || !payer || !bank) {
          failCount++;
          results.push({
            row: i + 1,
            success: false,
            error: '缺少必填字段',
          });
          continue;
        }

        const existing = await get('SELECT id FROM settlement_records WHERE record_no = ?', [recordNo]);
        if (existing) {
          failCount++;
          results.push({
            row: i + 1,
            record_no: recordNo,
            success: false,
            error: '收汇编号已存在',
          });
          continue;
        }

        const importSourceData = JSON.stringify({
          record_no: recordNo,
          settlement_date: settlementDate,
          amount,
          currency,
          payer,
          bank,
          bank_reference_no: bankReferenceNo,
        });

        const result = await run(`
          INSERT INTO settlement_records (
            record_no, settlement_date, amount, currency, payer, bank,
            bank_reference_no, status, batch_id, import_source_data, created_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?)
        `, [
          recordNo, settlementDate, amount, currency, payer, bank,
          bankReferenceNo, batchId, importSourceData, req.user.id
        ]);

        await addAuditTrail(
          result.lastID, '批量导入创建', null, 'draft',
          req.user, `从批次 ${batchNo} 导入`, null, null
        );

        successCount++;
        results.push({
          row: i + 1,
          record_no: recordNo,
          success: true,
        });
      } catch (err) {
        failCount++;
        results.push({
          row: i + 1,
          success: false,
          error: err.message,
        });
      }
    }

    await run(
      'UPDATE batch_imports SET success_count = ?, fail_count = ? WHERE id = ?',
      [successCount, failCount, batchId]
    );

    if (req.file.path && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }

    res.json({
      batch_id: batchId,
      batch_no: batchNo,
      total: data.length,
      success: successCount,
      fail: failCount,
      results,
    });
  } catch (err) {
    console.error(err);
    if (req.file.path && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
    res.status(500).json({ error: '文件解析失败: ' + err.message });
  }
});

router.get('/audit-trails', authMiddleware, async (req, res) => {
  try {
    const { record_id, page = 1, page_size = 50 } = req.query;

    let whereClauses = [];
    let params = [];

    if (record_id) {
      whereClauses.push('at.record_id = ?');
      params.push(record_id);
    }

    const whereSQL = whereClauses.length > 0 ? 'WHERE ' + whereClauses.join(' AND ') : '';

    const totalRow = await get(`SELECT COUNT(*) as count FROM audit_trails ${whereSQL}`, params);
    const total = totalRow.count;

    const offset = (page - 1) * page_size;
    const trails = await all(`
      SELECT at.*, sr.record_no
      FROM audit_trails at
      LEFT JOIN settlement_records sr ON at.record_id = sr.id
      ${whereSQL}
      ORDER BY at.created_at DESC
      LIMIT ? OFFSET ?
    `, [...params, parseInt(page_size), offset]);

    res.json({
      total,
      page: parseInt(page),
      page_size: parseInt(page_size),
      trails,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '获取审计轨迹失败' });
  }
});

module.exports = router;

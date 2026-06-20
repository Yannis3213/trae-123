const { get, run, all, initDatabase } = require('./index');

async function seed() {
  await initDatabase();

  console.log('开始填充演示数据...');

  const users = [
    { username: 'sales01', name: '张明', role: 'salesman' },
    { username: 'docs01', name: '李芳', role: 'docs_supervisor' },
    { username: 'manager01', name: '王强', role: 'business_manager' },
  ];

  for (const u of users) {
    const existing = await get('SELECT id FROM users WHERE username = ?', [u.username]);
    if (!existing) {
      await run(
        'INSERT INTO users (username, name, role) VALUES (?, ?, ?)',
        [u.username, u.name, u.role]
      );
    }
  }
  console.log('✓ 演示账号已创建');

  const salesUser = await get('SELECT * FROM users WHERE role = ?', ['salesman']);
  const docsUser = await get('SELECT * FROM users WHERE role = ?', ['docs_supervisor']);
  const managerUser = await get('SELECT * FROM users WHERE role = ?', ['business_manager']);

  const existingBatch = await get('SELECT id FROM batch_imports WHERE batch_no = ?', ['BATCH20250601001']);
  if (!existingBatch) {
    await run(
      'INSERT INTO batch_imports (batch_no, file_name, total_count, success_count, fail_count, imported_by) VALUES (?, ?, ?, ?, ?, ?)',
      ['BATCH20250601001', '收汇明细_202506.xlsx', 9, 9, 0, salesUser.id]
    );
  }
  const batch = await get('SELECT * FROM batch_imports WHERE batch_no = ?', ['BATCH20250601001']);

  const demoRecords = [
    {
      record_no: 'SH20250601001',
      settlement_date: '2025-06-15',
      amount: 50000.00,
      currency: 'USD',
      payer: 'Global Trading Co., Ltd.',
      bank: '中国银行上海分行',
      bank_reference_no: 'BK20250615001',
      status: 'draft',
      has_difference: 0,
      import_source_data: JSON.stringify({ amount: 50000, payer: 'Global Trading Co., Ltd.', bank: '中国银行上海分行' }),
      evidence_description: null,
      exception_reason: null,
      created_at: '2025-06-16 09:30:00',
      updated_at: '2025-06-16 09:30:00',
      stage: '登记',
    },
    {
      record_no: 'SH20250601002',
      settlement_date: '2025-06-14',
      amount: 32500.00,
      currency: 'USD',
      payer: 'Pacific Imports Inc.',
      bank: '招商银行深圳分行',
      bank_reference_no: 'BK20250614002',
      status: 'pending_review',
      has_difference: 0,
      import_source_data: JSON.stringify({ amount: 32500, payer: 'Pacific Imports Inc.', bank: '招商银行深圳分行' }),
      evidence_description: '银行水单已上传，合同号CT-2025-0342',
      exception_reason: null,
      created_at: '2025-06-15 14:20:00',
      updated_at: '2025-06-16 10:00:00',
      stage: '核验',
      from_status: 'draft',
    },
    {
      record_no: 'SH20250601003',
      settlement_date: '2025-06-10',
      amount: 125000.00,
      currency: 'USD',
      payer: 'Atlantic Distributors LLC',
      bank: '工商银行北京分行',
      bank_reference_no: 'BK20250610003',
      status: 'pending_review',
      has_difference: 1,
      ever_had_difference: 1,
      import_source_data: JSON.stringify({ amount: 125000, payer: 'Atlantic Distributors LLC', bank: '工商银行北京分行', bank_reference_no: 'BK20250610003' }),
      online_verified_data: JSON.stringify({ amount: 120000, payer: 'Atlantic Distributors LLC', bank: '工商银行北京分行', bank_reference_no: 'BK20250610003' }),
      difference_fields: JSON.stringify(['amount']),
      evidence_description: '银行水单金额与报关单存在差异',
      exception_reason: '线上核验金额为120,000美元，与导入数据125,000美元不符',
      created_at: '2025-06-11 08:45:00',
      updated_at: '2025-06-15 16:30:00',
      verified_by: docsUser.id,
      verified_at: '2025-06-15 16:30:00',
      stage: '核验',
      from_status: 'draft',
    },
    {
      record_no: 'SH20250601004',
      settlement_date: '2025-06-05',
      amount: 18000.00,
      currency: 'EUR',
      payer: 'Euro Traders GmbH',
      bank: '建设银行广州分行',
      bank_reference_no: 'BK20250605004',
      status: 'archived',
      has_difference: 0,
      import_source_data: JSON.stringify({ amount: 18000, currency: 'EUR', payer: 'Euro Traders GmbH', bank: '建设银行广州分行' }),
      evidence_description: '全套单证齐全，已完成核销',
      exception_reason: null,
      created_at: '2025-06-06 11:00:00',
      updated_at: '2025-06-12 15:00:00',
      verified_by: docsUser.id,
      verified_at: '2025-06-10 14:00:00',
      archived_by: managerUser.id,
      archived_at: '2025-06-12 15:00:00',
      stage: '归档',
      from_status: 'pending_review',
    },
    {
      record_no: 'SH20250601005',
      settlement_date: '2025-06-08',
      amount: 45000.00,
      currency: 'USD',
      payer: 'Sunrise Exports Pte Ltd',
      bank: '农业银行厦门分行',
      bank_reference_no: 'BK20250608005',
      status: 'archived',
      has_difference: 0,
      import_source_data: JSON.stringify({ amount: 45000, payer: 'Sunrise Exports Pte Ltd', bank: '农业银行厦门分行' }),
      evidence_description: '收汇金额与合同一致，单证完整',
      exception_reason: null,
      created_at: '2025-06-09 09:15:00',
      updated_at: '2025-06-14 10:30:00',
      verified_by: docsUser.id,
      verified_at: '2025-06-11 16:20:00',
      archived_by: managerUser.id,
      archived_at: '2025-06-14 10:30:00',
      stage: '归档',
      from_status: 'pending_review',
    },
    {
      record_no: 'SH20250601006',
      settlement_date: '2025-06-12',
      amount: 28000.00,
      currency: 'USD',
      payer: 'Northern Goods Co.',
      bank: '交通银行南京分行',
      bank_reference_no: 'BK20250612006',
      status: 'draft',
      has_difference: 0,
      import_source_data: JSON.stringify({ amount: 28000, payer: 'Northern Goods Co.', bank: '交通银行南京分行' }),
      evidence_description: null,
      exception_reason: null,
      created_at: '2025-06-13 13:45:00',
      updated_at: '2025-06-13 13:45:00',
      stage: '登记',
    },
    {
      record_no: 'SH20250601007',
      settlement_date: '2025-06-03',
      amount: 95000.00,
      currency: 'USD',
      payer: 'Southern Hemisphere Trading',
      bank: '浦发银行上海分行',
      bank_reference_no: 'BK20250603007',
      status: 'pending_review',
      has_difference: 1,
      ever_had_difference: 1,
      import_source_data: JSON.stringify({ amount: 95000, payer: 'Southern Hemisphere Trading', bank: '浦发银行上海分行', bank_reference_no: 'BK20250603007' }),
      online_verified_data: JSON.stringify({ amount: 95000, payer: 'Southern Hemisphere Trading Co.', bank: '浦发银行上海分行', bank_reference_no: 'BK20250603008' }),
      difference_fields: JSON.stringify(['payer', 'bank_reference_no']),
      evidence_description: '付款人名称和银行参考号与线上记录不一致',
      exception_reason: '付款人名称差异（Trading vs Trading Co.）、银行参考号不符',
      created_at: '2025-06-04 10:30:00',
      updated_at: '2025-06-13 11:00:00',
      verified_by: docsUser.id,
      verified_at: '2025-06-13 11:00:00',
      stage: '核验',
      from_status: 'draft',
    },
    {
      record_no: 'SH20250601008',
      settlement_date: '2025-06-01',
      amount: 72000.00,
      currency: 'USD',
      payer: 'Eastern Suppliers Ltd.',
      bank: '中信银行杭州分行',
      bank_reference_no: 'BK20250601008',
      status: 'archived',
      has_difference: 0,
      import_source_data: JSON.stringify({ amount: 72000, payer: 'Eastern Suppliers Ltd.', bank: '中信银行杭州分行' }),
      evidence_description: '已完成外汇核销，材料齐全',
      exception_reason: null,
      created_at: '2025-06-02 08:00:00',
      updated_at: '2025-06-09 16:00:00',
      verified_by: docsUser.id,
      verified_at: '2025-06-07 09:30:00',
      archived_by: managerUser.id,
      archived_at: '2025-06-09 16:00:00',
      stage: '归档',
      from_status: 'pending_review',
    },
    {
      record_no: 'SH20250601009',
      settlement_date: '2025-06-18',
      amount: 65000.00,
      currency: 'USD',
      payer: 'Western Merchants Co., Ltd.',
      bank: '民生银行上海分行',
      bank_reference_no: 'BK20250618009',
      status: 'archived',
      has_difference: 0,
      ever_had_difference: 1,
      import_source_data: JSON.stringify({ settlement_date: '2025-06-18', amount: 68000, currency: 'USD', payer: 'Western Merchants Ltd.', bank: '民生银行上海分行', bank_reference_no: 'BK20250618009' }),
      online_verified_data: JSON.stringify({ settlement_date: '2025-06-18', amount: 65000, currency: 'USD', payer: 'Western Merchants Co., Ltd.', bank: '民生银行上海分行', bank_reference_no: 'BK20250618009' }),
      difference_fields: null,
      evidence_description: '差异补正后复核通过，完成归档。原导入金额误填68000实为65000，付款人名称有误',
      exception_reason: null,
      created_at: '2025-06-19 09:00:00',
      updated_at: '2025-06-20 15:30:00',
      verified_by: docsUser.id,
      verified_at: '2025-06-20 11:00:00',
      archived_by: managerUser.id,
      archived_at: '2025-06-20 15:30:00',
      stage: '闭环归档',
      from_status: 'pending_review',
    },
  ];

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

  for (const rec of demoRecords) {
    const existing = await get('SELECT id FROM settlement_records WHERE record_no = ?', [rec.record_no]);
    if (existing) continue;

    const batchId = batch.id;
    const result = await run(
      `INSERT INTO settlement_records (
        record_no, settlement_date, amount, currency, payer, bank,
        bank_reference_no, status, batch_id, import_source_data,
        online_verified_data, has_difference, ever_had_difference, difference_fields,
        evidence_description, exception_reason,
        created_by, created_at, updated_at,
        verified_by, verified_at, archived_by, archived_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        rec.record_no, rec.settlement_date, rec.amount, rec.currency,
        rec.payer, rec.bank, rec.bank_reference_no, rec.status,
        batchId, rec.import_source_data, rec.online_verified_data || null,
        rec.has_difference, rec.ever_had_difference || 0, rec.difference_fields || null,
        rec.evidence_description, rec.exception_reason,
        salesUser.id, rec.created_at, rec.updated_at,
        rec.verified_by || null, rec.verified_at || null,
        rec.archived_by || null, rec.archived_at || null,
      ]
    );

    const recordId = result.lastID;

    if (rec.stage === '登记') {
      await addAuditTrail(recordId, '创建草稿', null, 'draft', salesUser, '业务员录入收汇记录', null, null);
    } else if (rec.stage === '核验') {
      await addAuditTrail(recordId, '创建草稿', null, 'draft', salesUser, '业务员录入收汇记录', null, null);
      if (rec.has_difference) {
        await addAuditTrail(
          recordId, '核验发现差异', 'draft', 'pending_review',
          docsUser, '核验发现数据差异，待补正', rec.evidence_description, rec.exception_reason
        );
      } else {
        await addAuditTrail(
          recordId, '提交待复核', 'draft', 'pending_review',
          salesUser, '提交单证主管复核', null, null
        );
      }
    } else if (rec.stage === '归档') {
      await addAuditTrail(recordId, '创建草稿', null, 'draft', salesUser, '业务员录入收汇记录', null, null);
      await addAuditTrail(recordId, '提交待复核', 'draft', 'pending_review', salesUser, '提交单证主管复核', null, null);
      await addAuditTrail(
        recordId, '核验通过', 'pending_review', 'pending_review',
        docsUser, '单证核对无误，提交业务经理确认', rec.evidence_description, null
      );
      await addAuditTrail(
        recordId, '完成归档', 'pending_review', 'archived',
        managerUser, '业务经理确认，收汇记录已归档', rec.evidence_description, null
      );
    } else if (rec.stage === '闭环归档') {
      await addAuditTrail(recordId, '创建草稿', null, 'draft', salesUser, '业务员录入收汇记录', null, null);
      await addAuditTrail(recordId, '提交待复核', 'draft', 'pending_review', salesUser, '提交单证主管复核', null, null);
      await addAuditTrail(
        recordId, '核验发现差异', 'pending_review', 'pending_review',
        docsUser, '核验发现数据差异，待补正',
        '线上银行水单显示金额为65,000 USD，付款人为Western Merchants Co., Ltd.，与导入数据不一致',
        '金额差异（68000 → 65000）、付款人名称拼写差异（Ltd. → Co., Ltd.）'
      );
      await addAuditTrail(
        recordId, '数据补正', 'pending_review', 'pending_review',
        salesUser, '业务员补正数据差异，调整金额与付款人名称', null, null
      );
      await addAuditTrail(
        recordId, '核验通过', 'pending_review', 'pending_review',
        docsUser, '补正后复核通过，提交业务经理确认',
        '金额与付款人已补正为线上一致数据，其余信息核对无误',
        null
      );
      await addAuditTrail(
        recordId, '完成归档', 'pending_review', 'archived',
        managerUser, '业务经理确认，收汇记录已归档', rec.evidence_description, null
      );
    }
  }
  console.log('✓ 收汇记录演示数据已创建');
  console.log('✓ 审计轨迹已创建');

  const rec3 = await get('SELECT id FROM settlement_records WHERE record_no = ?', ['SH20250601003']);
  const rec7 = await get('SELECT id FROM settlement_records WHERE record_no = ?', ['SH20250601007']);
  const rec9 = await get('SELECT id FROM settlement_records WHERE record_no = ?', ['SH20250601009']);

  const existingCorr = await get('SELECT id FROM corrections WHERE record_id = ?', [rec3.id]);
  if (!existingCorr) {
    await run(
      'INSERT INTO corrections (record_id, correction_type, field_name, old_value, new_value, reason, operator_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [rec3.id, '补正申请', 'amount', '125000', '120000', '银行实际到账金额为120,000美元，系部分预付款', salesUser.id]
    );
    await run(
      'INSERT INTO corrections (record_id, correction_type, field_name, old_value, new_value, reason, operator_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [rec7.id, '补正申请', 'payer', 'Southern Hemisphere Trading', 'Southern Hemisphere Trading Co.', '付款人全称应包含Co.，系缩写录入错误', salesUser.id]
    );
    await run(
      'INSERT INTO corrections (record_id, correction_type, field_name, old_value, new_value, reason, operator_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [rec9.id, '补正申请', 'amount', '68000', '65000', '银行水单实际到账金额为65,000美元，原批量导入录入错误', salesUser.id]
    );
    await run(
      'INSERT INTO corrections (record_id, correction_type, field_name, old_value, new_value, reason, operator_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [rec9.id, '补正申请', 'payer', 'Western Merchants Ltd.', 'Western Merchants Co., Ltd.', '付款人全称应包含Co., Ltd.，原导入系缩写录入错误', salesUser.id]
    );
  }
  console.log('✓ 补正记录已创建');

  console.log('');
  console.log('=== 演示账号 ===');
  console.log('外贸业务员: sales01 / 张明');
  console.log('单证主管: docs01 / 李芳');
  console.log('业务经理: manager01 / 王强');
  console.log('');
  console.log('=== 演示数据分类 ===');
  console.log('1. 草稿状态（登记线）: 2 条');
  console.log('2. 待复核状态（核验线）: 3 条（含 2 条异常差异，等待补正）');
  console.log('3. 已归档状态（归档线）: 4 条（含 1 条核验出差异→补正→再核验→归档的完整闭环样例 SH20250601009）');
  console.log('4. 批量导入批次: 1 个（9条记录，9条导入成功，其中2条在核验阶段发现数据差异）');
  console.log('');
  console.log('数据填充完成！');

  process.exit(0);
}

seed().catch(err => {
  console.error('数据填充失败:', err);
  process.exit(1);
});

import { initDb, queryOne, queryAll, runExec, saveDb } from './db/index.js';
import bcrypt from 'bcryptjs';

interface SeedRequisitionItem {
  item_code: string;
  item_name: string;
  specification: string;
  unit: string;
  requested_qty: number;
  approved_qty: number | null;
  inventory_before: number | null;
  inventory_after: number | null;
  diff_fields: string | null;
  remark: string;
}

interface SeedAuditLog {
  action: string;
  operator_id: number;
  operator_name: string;
  operator_role: string;
  from_status: string | null;
  to_status: string;
  version: number;
  remark: string;
}

interface SeedRequisition {
  requisition_no: string;
  status: string;
  current_handler: string | null;
  version: number;
  created_by: number;
  due_date: string;
  import_source: string;
  import_batch_no: string;
  import_data: string;
  remark: string;
  is_overdue: number;
  items: SeedRequisitionItem[];
  auditLogs: SeedAuditLog[];
}

interface SeedInventoryItem {
  item_code: string;
  item_name: string;
  specification: string;
  unit: string;
  quantity: number;
}

interface SeedUser {
  username: string;
  password: string;
  role: string;
  name: string;
}

interface SeedImportBatch {
  batch_no: string;
  imported_by: number;
  total_count: number;
  success_count: number;
  fail_count: number;
  file_name: string;
}

async function seed() {
  await initDb();

  console.log('开始种子数据初始化...');

  const salt = bcrypt.genSaltSync(10);

  const users: SeedUser[] = [
    { username: 'optometrist1', password: '123456', role: 'optometrist', name: '张验光师' },
    { username: 'doctor1', password: '123456', role: 'doctor', name: '李医生' },
    { username: 'supervisor1', password: '123456', role: 'supervisor', name: '王主管' },
  ];

  for (const u of users) {
    const existing = await queryOne('SELECT id FROM users WHERE username = ?', [u.username]);
    if (!existing) {
      const hashed = bcrypt.hashSync(u.password, salt);
      await runExec(
        'INSERT INTO users (username, password, role, name) VALUES (?, ?, ?, ?)',
        [u.username, hashed, u.role, u.name]
      );
      console.log(`  用户: ${u.username} (${u.name}) - ${u.role}`);
    } else {
      console.log(`  用户已存在: ${u.username}`);
    }
  }

  const inventoryItems: SeedInventoryItem[] = [
    { item_code: 'CON-001', item_name: '人工晶状体', specification: '单焦点 20D', unit: '个', quantity: 150 },
    { item_code: 'CON-002', item_name: '人工晶状体', specification: '多焦点 22D', unit: '个', quantity: 80 },
    { item_code: 'CON-003', item_name: '隐形眼镜护理液', specification: '360ml', unit: '瓶', quantity: 200 },
    { item_code: 'CON-004', item_name: '验光镜片', specification: '-6.00D', unit: '片', quantity: 50 },
    { item_code: 'CON-005', item_name: '眼压计耗材', specification: '一次性测压头', unit: '个', quantity: 120 },
    { item_code: 'CON-006', item_name: '裂隙灯灯泡', specification: '12V 30W', unit: '个', quantity: 25 },
    { item_code: 'CON-007', item_name: '散瞳眼药水', specification: '托吡卡胺 5ml', unit: '支', quantity: 90 },
    { item_code: 'CON-008', item_name: '人工晶状体', specification: '散光矫正 20D', unit: '个', quantity: 0 },
  ];

  for (const item of inventoryItems) {
    const existing = await queryOne('SELECT id FROM inventory WHERE item_code = ?', [item.item_code]);
    if (!existing) {
      await runExec(
        'INSERT INTO inventory (item_code, item_name, specification, unit, quantity) VALUES (?, ?, ?, ?, ?)',
        [item.item_code, item.item_name, item.specification, item.unit, item.quantity]
      );
    }
  }
  console.log(`  库存商品: ${inventoryItems.length} 种`);

  const optometrist = await queryOne('SELECT id FROM users WHERE username = ?', ['optometrist1']);
  const doctor = await queryOne('SELECT id FROM users WHERE username = ?', ['doctor1']);
  const supervisor = await queryOne('SELECT id FROM users WHERE username = ?', ['supervisor1']);

  const optometristId = optometrist.id;
  const doctorId = doctor.id;
  const supervisorId = supervisor.id;

  const demoTypes: SeedRequisition[] = [
    {
      requisition_no: 'REQ-2026-0001',
      status: 'verification_completed',
      current_handler: null,
      version: 2,
      created_by: optometristId,
      due_date: '2026-06-20',
      import_source: 'HIS系统导入',
      import_batch_no: 'BATCH-20260610-001',
      import_data: JSON.stringify({ source: 'HIS', batchId: 'BATCH-20260610-001', items: 2 }),
      remark: '顺利通过的标准申领单',
      is_overdue: 0,
      items: [
        { item_code: 'CON-001', item_name: '人工晶状体', specification: '单焦点 20D', unit: '个', requested_qty: 10, approved_qty: 10, inventory_before: 150, inventory_after: 140, diff_fields: null, remark: '' },
        { item_code: 'CON-003', item_name: '隐形眼镜护理液', specification: '360ml', unit: '瓶', requested_qty: 20, approved_qty: 20, inventory_before: 200, inventory_after: 180, diff_fields: null, remark: '' },
      ],
      auditLogs: [
        { action: '创建申领单', operator_id: optometristId, operator_name: '张验光师', operator_role: 'optometrist', from_status: null, to_status: 'draft', version: 1, remark: '从HIS系统批量导入' },
        { action: '提交核验', operator_id: optometristId, operator_name: '张验光师', operator_role: 'optometrist', from_status: 'draft', to_status: 'pending_verification', version: 1, remark: '提交眼科医生核验' },
        { action: '医生核验通过', operator_id: doctorId, operator_name: '李医生', operator_role: 'doctor', from_status: 'pending_verification', to_status: 'doctor_verified', version: 1, remark: '耗材规格数量核对无误' },
        { action: '主管复核通过', operator_id: supervisorId, operator_name: '王主管', operator_role: 'supervisor', from_status: 'doctor_verified', to_status: 'verification_completed', version: 2, remark: '库存充足，确认完成扣减' },
      ],
    },
    {
      requisition_no: 'REQ-2026-0002',
      status: 'verification_failed',
      current_handler: 'optometrist',
      version: 1,
      created_by: optometristId,
      due_date: '2026-06-15',
      import_source: 'HIS系统导入',
      import_batch_no: 'BATCH-20260610-001',
      import_data: JSON.stringify({ source: 'HIS', batchId: 'BATCH-20260610-001', items: 2 }),
      remark: '缺料导致核验失败',
      is_overdue: 0,
      items: [
        { item_code: 'CON-008', item_name: '人工晶状体', specification: '散光矫正 20D', unit: '个', requested_qty: 5, approved_qty: 0, inventory_before: 0, inventory_after: 0, diff_fields: null, remark: '库存不足' },
        { item_code: 'CON-006', item_name: '裂隙灯灯泡', specification: '12V 30W', unit: '个', requested_qty: 15, approved_qty: 15, inventory_before: 25, inventory_after: 10, diff_fields: null, remark: '' },
      ],
      auditLogs: [
        { action: '创建申领单', operator_id: optometristId, operator_name: '张验光师', operator_role: 'optometrist', from_status: null, to_status: 'draft', version: 1, remark: '从HIS系统批量导入' },
        { action: '提交核验', operator_id: optometristId, operator_name: '张验光师', operator_role: 'optometrist', from_status: 'draft', to_status: 'pending_verification', version: 1, remark: '提交眼科医生核验' },
        { action: '核验失败', operator_id: doctorId, operator_name: '李医生', operator_role: 'doctor', from_status: 'pending_verification', to_status: 'verification_failed', version: 1, remark: '散光矫正人工晶状体库存为0，无法满足申领需求' },
      ],
    },
    {
      requisition_no: 'REQ-2026-0003',
      status: 'pending_verification',
      current_handler: 'doctor',
      version: 1,
      created_by: optometristId,
      due_date: '2026-06-10',
      import_source: 'Excel导入',
      import_batch_no: 'BATCH-20260608-003',
      import_data: JSON.stringify({ source: 'Excel', batchId: 'BATCH-20260608-003', items: 3 }),
      remark: '超时未处理的申领单',
      is_overdue: 1,
      items: [
        { item_code: 'CON-004', item_name: '验光镜片', specification: '-6.00D', unit: '片', requested_qty: 10, approved_qty: null, inventory_before: 50, inventory_after: null, diff_fields: null, remark: '' },
        { item_code: 'CON-005', item_name: '眼压计耗材', specification: '一次性测压头', unit: '个', requested_qty: 30, approved_qty: null, inventory_before: 120, inventory_after: null, diff_fields: null, remark: '' },
        { item_code: 'CON-007', item_name: '散瞳眼药水', specification: '托吡卡胺 5ml', unit: '支', requested_qty: 15, approved_qty: null, inventory_before: 90, inventory_after: null, diff_fields: null, remark: '' },
      ],
      auditLogs: [
        { action: '创建申领单', operator_id: optometristId, operator_name: '张验光师', operator_role: 'optometrist', from_status: null, to_status: 'draft', version: 1, remark: '从Excel批量导入' },
        { action: '提交核验', operator_id: optometristId, operator_name: '张验光师', operator_role: 'optometrist', from_status: 'draft', to_status: 'pending_verification', version: 1, remark: '提交眼科医生核验，已逾期未处理' },
      ],
    },
    {
      requisition_no: 'REQ-2026-0004',
      status: 'returned_for_correction',
      current_handler: 'optometrist',
      version: 2,
      created_by: optometristId,
      due_date: '2026-06-25',
      import_source: 'HIS系统导入',
      import_batch_no: 'BATCH-20260612-002',
      import_data: JSON.stringify({ source: 'HIS', batchId: 'BATCH-20260612-002', items: 2, originalQty: { 'CON-002': 30, 'CON-006': 10 } }),
      remark: '退回补正的申领单 - 数量与规格需要修正',
      is_overdue: 0,
      items: [
        { item_code: 'CON-002', item_name: '人工晶状体', specification: '多焦点 22D', unit: '个', requested_qty: 20, approved_qty: null, inventory_before: 80, inventory_after: null, diff_fields: JSON.stringify({ requested_qty: { import: 30, online: 20, online_previous: 30, online_new: 20, remark: '导入数据与线上记录不一致，数量有差异' }, remark: '已从30个修正为20个' }), remark: '已从30个修正为20个' },
        { item_code: 'CON-006', item_name: '裂隙灯灯泡', specification: '12V 30W', unit: '个', requested_qty: 10, approved_qty: null, inventory_before: 25, inventory_after: null, diff_fields: null, remark: '' },
      ],
      auditLogs: [
        { action: '创建申领单', operator_id: optometristId, operator_name: '张验光师', operator_role: 'optometrist', from_status: null, to_status: 'draft', version: 1, remark: '从HIS系统批量导入' },
        { action: '提交核验', operator_id: optometristId, operator_name: '张验光师', operator_role: 'optometrist', from_status: 'draft', to_status: 'pending_verification', version: 1, remark: '提交眼科医生核验' },
        { action: '退回补正', operator_id: doctorId, operator_name: '李医生', operator_role: 'doctor', from_status: 'pending_verification', to_status: 'returned_for_correction', version: 1, remark: '导入数据与线上记录不一致，CON-002数量有差异，请核实后重新提交' },
        { action: '补正修改', operator_id: optometristId, operator_name: '张验光师', operator_role: 'optometrist', from_status: 'returned_for_correction', to_status: 'returned_for_correction', version: 2, remark: '已将CON-002数量从30修正为20，待重新提交' },
      ],
    },
    {
      requisition_no: 'REQ-2026-0005',
      status: 'doctor_verified',
      current_handler: 'supervisor',
      version: 1,
      created_by: optometristId,
      due_date: '2026-06-18',
      import_source: 'HIS系统导入',
      import_batch_no: 'BATCH-20260611-004',
      import_data: JSON.stringify({ source: 'HIS', batchId: 'BATCH-20260611-004', items: 2, status: 'pending' }),
      remark: '状态冲突 - 医生已核验但主管认为有问题',
      is_overdue: 0,
      items: [
        { item_code: 'CON-001', item_name: '人工晶状体', specification: '单焦点 20D', unit: '个', requested_qty: 25, approved_qty: 25, inventory_before: 150, inventory_after: 125, diff_fields: JSON.stringify({ specification: { import: '单焦点 21D', online: '单焦点 20D', online_previous: null, online_new: null, remark: '导入规格与线上库存规格不一致' }, remark: '规格有差异，医生已核验通过' }), remark: '规格有差异，医生已核验通过' },
        { item_code: 'CON-003', item_name: '隐形眼镜护理液', specification: '360ml', unit: '瓶', requested_qty: 30, approved_qty: 30, inventory_before: 200, inventory_after: 170, diff_fields: null, remark: '' },
      ],
      auditLogs: [
        { action: '创建申领单', operator_id: optometristId, operator_name: '张验光师', operator_role: 'optometrist', from_status: null, to_status: 'draft', version: 1, remark: '从HIS系统批量导入' },
        { action: '提交核验', operator_id: optometristId, operator_name: '张验光师', operator_role: 'optometrist', from_status: 'draft', to_status: 'pending_verification', version: 1, remark: '提交眼科医生核验' },
        { action: '医生核验通过', operator_id: doctorId, operator_name: '李医生', operator_role: 'doctor', from_status: 'pending_verification', to_status: 'doctor_verified', version: 1, remark: '规格差异属正常调整，核验通过' },
        { action: '状态冲突标记', operator_id: supervisorId, operator_name: '王主管', operator_role: 'supervisor', from_status: 'doctor_verified', to_status: 'doctor_verified', version: 1, remark: '主管注意到规格差异，认为需要进一步确认，但医生已标记通过，存在状态冲突' },
      ],
    },
  ];

  const importBatches: SeedImportBatch[] = [
    { batch_no: 'BATCH-20260610-001', imported_by: optometristId, total_count: 2, success_count: 2, fail_count: 0, file_name: 'HIS导出_20260610.xlsx' },
    { batch_no: 'BATCH-20260608-003', imported_by: optometristId, total_count: 3, success_count: 3, fail_count: 0, file_name: '批量申领_0608.xlsx' },
    { batch_no: 'BATCH-20260612-002', imported_by: optometristId, total_count: 2, success_count: 2, fail_count: 0, file_name: 'HIS导出_20260612.xlsx' },
    { batch_no: 'BATCH-20260611-004', imported_by: optometristId, total_count: 2, success_count: 2, fail_count: 0, file_name: 'HIS导出_20260611.xlsx' },
  ];

  for (const batch of importBatches) {
    const existing = await queryOne('SELECT id FROM import_records WHERE batch_no = ?', [batch.batch_no]);
    if (!existing) {
      await runExec(
        'INSERT INTO import_records (batch_no, imported_by, total_count, success_count, fail_count, file_name, raw_data) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [batch.batch_no, batch.imported_by, batch.total_count, batch.success_count, batch.fail_count, batch.file_name, JSON.stringify({ source: 'HIS', count: batch.total_count })]
      );
    }
  }

  for (const req of demoTypes) {
    const existing = await queryOne('SELECT id FROM requisitions WHERE requisition_no = ?', [req.requisition_no]);
    if (existing) {
      console.log(`  申领单已存在: ${req.requisition_no}`);
      continue;
    }

    const result = await runExec(
      `INSERT INTO requisitions (requisition_no, status, current_handler, version, created_by, due_date, import_source, import_batch_no, import_data, remark, is_overdue)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.requisition_no, req.status, req.current_handler, req.version, req.created_by, req.due_date, req.import_source, req.import_batch_no, req.import_data, req.remark, req.is_overdue]
    );

    const reqId = result.lastInsertRowid;

    for (const item of req.items) {
      await runExec(
        `INSERT INTO requisition_items (requisition_id, item_code, item_name, specification, unit, requested_qty, approved_qty, inventory_before, inventory_after, diff_fields, remark)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [reqId, item.item_code, item.item_name, item.specification, item.unit, item.requested_qty, item.approved_qty, item.inventory_before, item.inventory_after, item.diff_fields || null, item.remark || null]
      );
    }

    for (const log of req.auditLogs) {
      await runExec(
        `INSERT INTO audit_logs (requisition_id, action, operator_id, operator_name, operator_role, from_status, to_status, version, remark)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [reqId, log.action, log.operator_id, log.operator_name, log.operator_role, log.from_status, log.to_status, log.version, log.remark]
      );
    }

    console.log(`  申领单: ${req.requisition_no} (${req.status})`);
  }

  await saveDb();
  console.log('种子数据初始化完成！');
}

seed().catch(console.error);

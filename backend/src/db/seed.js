import { initSchema, getDb } from './schema.js';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { DEMO_USERS } from '../config.js';

initSchema();
const db = getDb();

db.exec('BEGIN TRANSACTION');

try {
  const insertUser = db.prepare(`
    INSERT OR REPLACE INTO users (id, username, password, name, role)
    VALUES (?, ?, ?, ?, ?)
  `);

  const users = {};
  for (let i = 0; i < DEMO_USERS.length; i++) {
    const user = DEMO_USERS[i];
    const hashedPassword = bcrypt.hashSync(user.password, 10);
    const userId = i + 1;
    insertUser.run(userId, user.username, hashedPassword, user.name, user.role);
    users[user.role] = { id: userId, ...user };
    console.log(`用户: ${user.name} (${user.role}) - ${user.username}/${user.password}`);
  }

  const zhuanyuan = users['招商专员'];
  const zhuguan = users['招商主管'];
  const fuzeren = users['园区负责人'];

  const insertBatch = db.prepare(`
    INSERT INTO import_batches (batch_no, filename, source, imported_by, total_count, success_count, fail_count, offline_ledger_ref)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const batchNo = 'BATCH' + Date.now().toString().slice(-8);
  const batchResult = insertBatch.run(
    batchNo,
    '政策兑现单导入模板_2024.xlsx',
    '离线台账导入',
    zhuanyuan.id,
    4,
    4,
    0,
    'OFFLINE-LEDGER-2024-001'
  );
  const batchId = batchResult.lastInsertRowid;
  console.log(`\n导入批次: ${batchNo}`);

  const insertClaim = db.prepare(`
    INSERT INTO policy_claims (
      claim_no, company_name, policy_type, claim_amount, status, current_module,
      current_handler, previous_handler, previous_opinion, previous_remark,
      exception_reason, exception_type, version, batch_id, offline_ledger_no,
      source, data_diff, is_overdue, is_timeout, due_date
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertAttachment = db.prepare(`
    INSERT INTO attachments (claim_id, evidence_type, filename, file_path, uploaded_by)
    VALUES (?, ?, ?, ?, ?)
  `);

  const insertRecord = db.prepare(`
    INSERT INTO processing_records (
      claim_id, module, handler_id, handler_name, handler_role, action,
      from_status, to_status, opinion, remark, correction_reason, return_reason,
      has_evidence, evidence_missing, version
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertException = db.prepare(`
    INSERT INTO exception_records (claim_id, exception_type, exception_reason, detected_by, resolved)
    VALUES (?, ?, ?, ?, ?)
  `);

  const insertAudit = db.prepare(`
    INSERT INTO audit_logs (claim_id, user_id, user_name, action, module, old_value, new_value, batch_no)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const claimTypes = ['高新技术企业补贴', '研发费用加计扣除', '稳岗返还补贴', '产业扶持资金'];
  const companies = ['科技创新有限公司', '智慧园区发展公司', '绿色能源科技公司', '数字经济产业公司'];

  const today = new Date();

  // === 单据1: 正常流转 (处于"已转办"状态) ===
  const claim1No = 'ZC-' + (today.getFullYear()) + '-0001';
  const dueDate1 = new Date(today);
  dueDate1.setDate(today.getDate() + 15);
  const claim1Result = insertClaim.run(
    claim1No, companies[0], claimTypes[0], 500000.00, '已转办', '材料核验',
    zhuguan.id, zhuanyuan.id, '材料初步核验通过，建议进入政策兑现环节', '已完成登记模块审核',
    null, null, 2, batchId, 'OFFLINE-001', '离线台账导入', null, 0, 0, dueDate1.toISOString().split('T')[0]
  );
  const claim1Id = claim1Result.lastInsertRowid;

  insertAttachment.run(claim1Id, 'registration_form', '登记表.pdf', '/uploads/reg_001.pdf', zhuanyuan.id);
  insertAttachment.run(claim1Id, 'id_proof', '企业资质证明.pdf', '/uploads/id_001.pdf', zhuanyuan.id);
  insertAttachment.run(claim1Id, 'material_checklist', '材料清单.pdf', '/uploads/mat_001.pdf', zhuanyuan.id);

  insertRecord.run(
    claim1Id, '政策兑现单登记', zhuanyuan.id, zhuanyuan.name, zhuanyuan.role, '创建并登记',
    '待分派', '待分派', '已完成政策兑现单登记', '材料齐全，符合要求', null, null, 1, null, 1
  );
  insertRecord.run(
    claim1Id, '政策兑现单登记', zhuanyuan.id, zhuanyuan.name, zhuanyuan.role, '转办',
    '待分派', '已转办', '已分派给主管处理', '请李主管审核材料', null, null, 1, null, 2
  );

  insertAudit.run(claim1Id, zhuanyuan.id, zhuanyuan.name, '创建', '政策兑现单登记', null, '待分派', batchNo);
  insertAudit.run(claim1Id, zhuanyuan.id, zhuanyuan.name, '状态变更', '政策兑现单登记', '待分派', '已转办', batchNo);

  console.log(`\n[正常流转] ${claim1No} - ${companies[0]} - 状态: 已转办`);

  // === 单据2: 缺材料 (处于"待分派"状态，缺证据) ===
  const claim2No = 'ZC-' + (today.getFullYear()) + '-0002';
  const dueDate2 = new Date(today);
  dueDate2.setDate(today.getDate() + 10);
  const claim2Result = insertClaim.run(
    claim2No, companies[1], claimTypes[1], 300000.00, '待分派', '材料核验',
    zhuanyuan.id, null, null, null,
    '材料核验缺项: 缺少 verification_report 和 material_checklist', '缺材料', 1, batchId, 'OFFLINE-002', '离线台账导入',
    '系统检测到材料核验模块缺少2项必填证据', 0, 0, dueDate2.toISOString().split('T')[0]
  );
  const claim2Id = claim2Result.lastInsertRowid;

  insertAttachment.run(claim2Id, 'registration_form', '登记表.pdf', '/uploads/reg_002.pdf', zhuanyuan.id);
  insertAttachment.run(claim2Id, 'id_proof', '企业资质证明.pdf', '/uploads/id_002.pdf', zhuanyuan.id);

  insertRecord.run(
    claim2Id, '政策兑现单登记', zhuanyuan.id, zhuanyuan.name, zhuanyuan.role, '创建并登记',
    '待分派', '待分派', '已完成登记', '材料不完整，缺少核验报告和清单', null, null, 0, 'verification_report,material_checklist', 1
  );

  insertException.run(claim2Id, '缺材料', '缺少材料核验必需的2项证据', zhuanyuan.id, 0);
  insertAudit.run(claim2Id, zhuanyuan.id, zhuanyuan.name, '创建', '政策兑现单登记', null, '待分派', batchNo);
  insertAudit.run(claim2Id, zhuanyuan.id, zhuanyuan.name, '异常记录', '材料核验', null, '缺材料', batchNo);

  console.log(`[缺材料] ${claim2No} - ${companies[1]} - 状态: 待分派 - 异常: 缺2项材料`);

  // === 单据3: 超时或逾期 (处于"已转办"状态，已逾期) ===
  const claim3No = 'ZC-' + (today.getFullYear()) + '-0003';
  const dueDate3 = new Date(today);
  dueDate3.setDate(today.getDate() - 5);
  const claim3Result = insertClaim.run(
    claim3No, companies[2], claimTypes[2], 800000.00, '已转办', '政策兑现',
    fuzeren.id, zhuguan.id, '材料核验通过，建议兑现80万补贴', '已完成材料核验，发现逾期但正常办理',
    '该单据已超过办理期限5天，需加急处理', '逾期', 2, batchId, 'OFFLINE-003', '离线台账导入',
    null, 1, 0, dueDate3.toISOString().split('T')[0]
  );
  const claim3Id = claim3Result.lastInsertRowid;

  insertAttachment.run(claim3Id, 'registration_form', '登记表.pdf', '/uploads/reg_003.pdf', zhuanyuan.id);
  insertAttachment.run(claim3Id, 'id_proof', '企业资质证明.pdf', '/uploads/id_003.pdf', zhuanyuan.id);
  insertAttachment.run(claim3Id, 'material_checklist', '材料清单.pdf', '/uploads/mat_003.pdf', zhuguan.id);
  insertAttachment.run(claim3Id, 'verification_report', '核验报告.pdf', '/uploads/ver_003.pdf', zhuguan.id);

  insertRecord.run(
    claim3Id, '政策兑现单登记', zhuanyuan.id, zhuanyuan.name, zhuanyuan.role, '创建并登记',
    '待分派', '待分派', '已完成登记', '已逾期但仍在办理流程中', null, null, 1, null, 1
  );
  insertRecord.run(
    claim3Id, '材料核验', zhuguan.id, zhuguan.name, zhuguan.role, '核验通过',
    '待分派', '已转办', '材料核验通过，已逾期5天', '请主任复核，注意逾期情况', null, null, 1, null, 2
  );

  insertException.run(claim3Id, '逾期', '办理期限已超过5天', zhuguan.id, 0);
  insertAudit.run(claim3Id, zhuanyuan.id, zhuanyuan.name, '创建', '政策兑现单登记', null, '待分派', batchNo);
  insertAudit.run(claim3Id, zhuguan.id, zhuguan.name, '状态变更', '材料核验', '待分派', '已转办', batchNo);

  console.log(`[超时逾期] ${claim3No} - ${companies[2]} - 状态: 已转办 - 已逾期5天`);

  // === 单据4: 退回补正 (处于"退回补正"状态) ===
  const claim4No = 'ZC-' + (today.getFullYear()) + '-0004';
  const dueDate4 = new Date(today);
  dueDate4.setDate(today.getDate() + 20);
  const claim4Result = insertClaim.run(
    claim4No, companies[3], claimTypes[3], 1200000.00, '退回补正', '政策兑现',
    zhuanyuan.id, zhuguan.id, '政策依据不充分，需补充政策文件', '退回补正: 缺少政策文件和审批函',
    '退回补正: 缺少 policy_document 和 approval_letter，状态冲突', '退回补正', 2, batchId, 'OFFLINE-004', '离线台账导入',
    '线上线下数据存在差异: 线下金额为120万，线上原申报为100万', 0, 0, dueDate4.toISOString().split('T')[0]
  );
  const claim4Id = claim4Result.lastInsertRowid;

  insertAttachment.run(claim4Id, 'registration_form', '登记表.pdf', '/uploads/reg_004.pdf', zhuanyuan.id);
  insertAttachment.run(claim4Id, 'id_proof', '企业资质证明.pdf', '/uploads/id_004.pdf', zhuanyuan.id);
  insertAttachment.run(claim4Id, 'material_checklist', '材料清单.pdf', '/uploads/mat_004.pdf', zhuanyuan.id);
  insertAttachment.run(claim4Id, 'verification_report', '核验报告.pdf', '/uploads/ver_004.pdf', zhuguan.id);

  insertRecord.run(
    claim4Id, '政策兑现单登记', zhuanyuan.id, zhuanyuan.name, zhuanyuan.role, '创建并登记',
    '待分派', '待分派', '已完成登记', null, null, null, 1, null, 1
  );
  insertRecord.run(
    claim4Id, '材料核验', zhuguan.id, zhuguan.name, zhuguan.role, '核验通过',
    '待分派', '已转办', '材料核验通过', '请主任复核', null, null, 1, null, 2
  );
  insertRecord.run(
    claim4Id, '政策兑现', fuzeren.id, fuzeren.name, fuzeren.role, '退回补正',
    '已转办', '退回补正', '缺少政策文件和审批函', '状态冲突：线上线下数据不一致',
    '需要补充政策依据文档', '缺少政策文件(approval_letter)和审批函(policy_document)', 0,
    'policy_document,approval_letter', 2
  );

  insertException.run(claim4Id, '退回补正', '缺少政策文件，状态冲突', fuzeren.id, 0);
  insertException.run(claim4Id, '状态冲突', '线上线下数据不一致，线下金额120万与线上100万冲突', fuzeren.id, 0);
  insertAudit.run(claim4Id, zhuanyuan.id, zhuanyuan.name, '创建', '政策兑现单登记', null, '待分派', batchNo);
  insertAudit.run(claim4Id, zhuguan.id, zhuguan.name, '状态变更', '材料核验', '待分派', '已转办', batchNo);
  insertAudit.run(claim4Id, fuzeren.id, fuzeren.name, '退回补正', '政策兑现', '已转办', '退回补正', batchNo);

  console.log(`[退回补正] ${claim4No} - ${companies[3]} - 状态: 退回补正 - 异常: 缺政策文件、状态冲突`);

  db.exec('COMMIT');

  console.log('\n========================================');
  console.log('Seed 数据导入完成!');
  console.log('========================================');
  console.log(`\n导入批次: ${batchNo}`);
  console.log(`\n四类演示单据:`);
  console.log(`  1. ${claim1No} - 正常流转 - 已转办`);
  console.log(`  2. ${claim2No} - 缺材料 - 待分派`);
  console.log(`  3. ${claim3No} - 超时逾期 - 已转办`);
  console.log(`  4. ${claim4No} - 退回补正 - 退回补正`);
  console.log(`\n演示账号:`);
  console.log(`  招商专员: zhuanyuan / 123456`);
  console.log(`  招商主管: zhuguan / 123456`);
  console.log(`  园区负责人: fuzeren / 123456`);
  console.log('\n========================================');

} catch (e) {
  db.exec('ROLLBACK');
  console.error('Seed 数据导入失败:', e);
  process.exit(1);
}

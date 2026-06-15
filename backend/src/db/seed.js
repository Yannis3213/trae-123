import { getDb, initSchema } from './schema.js';
import { v4 as uuidv4 } from 'uuid';
import { REQUIRED_EVIDENCE } from '../config.js';

const year = new Date().getFullYear();

async function seed() {
  const db = getDb();
  console.log('开始导入演示数据...');

  const specialist = db.prepare('SELECT * FROM users WHERE role = ?').get('招商专员');
  const supervisor = db.prepare('SELECT * FROM users WHERE role = ?').get('招商主管');
  const director = db.prepare('SELECT * FROM users WHERE role = ?').get('园区负责人');

  if (!specialist || !supervisor || !director) {
    console.error('请先运行 npm run init-db 初始化用户');
    process.exit(1);
  }

  db.exec('PRAGMA foreign_keys = OFF');
  db.exec('DELETE FROM audit_logs');
  db.exec('DELETE FROM processing_records');
  db.exec('DELETE FROM attachments');
  db.exec('DELETE FROM exception_records');
  db.exec('DELETE FROM policy_claims');
  db.exec('DELETE FROM import_batches');
  db.exec('DELETE FROM batch_operation_results');
  db.exec('PRAGMA foreign_keys = ON');

  const importBatchStmt = db.prepare(`
    INSERT INTO import_batches (batch_no, filename, source, imported_by, total_count, success_count, fail_count)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const claimStmt = db.prepare(`
    INSERT INTO policy_claims (
      claim_no, company_name, policy_type, claim_amount, status, current_module,
      current_handler, previous_handler, previous_opinion, previous_remark,
      exception_reason, exception_type, batch_id, offline_ledger_no, source,
      data_diff, due_date, is_overdue, version
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const attachmentStmt = db.prepare(`
    INSERT INTO attachments (claim_id, evidence_type, filename, file_path, uploaded_by)
    VALUES (?, ?, ?, ?, ?)
  `);

  const processingRecordStmt = db.prepare(`
    INSERT INTO processing_records (
      claim_id, module, handler_id, handler_name, handler_role, action,
      from_status, to_status, opinion, remark, correction_reason, return_reason,
      has_evidence, evidence_missing, version
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const auditLogStmt = db.prepare(`
    INSERT INTO audit_logs (claim_id, user_id, user_name, action, module, old_value, new_value, batch_no)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const exceptionRecordStmt = db.prepare(`
    INSERT INTO exception_records (claim_id, exception_type, exception_reason, detected_by, resolved, resolved_by, resolved_at)
    VALUES (?, ?, ?, ?, 0, NULL, NULL)
  `);

  const batch1 = importBatchStmt.run(
    `BATCH-${year}-001`,
    'demo_import_001.xlsx',
    '离线台账导入',
    specialist.id,
    4, 4, 0
  );
  const batchId = batch1.lastInsertRowid;

  // ==================== 样例1: 正常流转 ====================
  const claim1 = claimStmt.run(
    `ZC-${year}-0001`,
    '科技创新有限公司',
    '高新技术企业补贴',
    500000.00,
    '已转办',
    '材料核验',
    supervisor.id,
    specialist.id,
    '材料齐全，符合申报条件，已转主管核验',
    '企业为国家级高新技术企业，资质齐全',
    null, null,
    batchId,
    `OFFLINE-${year}-0001`,
    '批量导入',
    JSON.stringify({ offline_amount: 500000.00, matched: true }),
    new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    0,
    2
  );
  const claim1Id = claim1.lastInsertRowid;

  const mat1 = REQUIRED_EVIDENCE['材料核验'];
  attachmentStmt.run(claim1Id, '营业执照', '营业执照.pdf', `/uploads/${uuidv4()}_营业执照.pdf`, specialist.id);
  attachmentStmt.run(claim1Id, '申报书', '政策兑现申报书.pdf', `/uploads/${uuidv4()}_申报书.pdf`, specialist.id);
  attachmentStmt.run(claim1Id, '财务报表', '2025年度财务报表.pdf', `/uploads/${uuidv4()}_财务报表.pdf`, specialist.id);
  attachmentStmt.run(claim1Id, '纳税证明', '纳税证明.pdf', `/uploads/${uuidv4()}_纳税证明.pdf`, specialist.id);

  processingRecordStmt.run(
    claim1Id, '政策兑现单登记', specialist.id, specialist.name, specialist.role,
    '创建并登记', '待分派', '待分派',
    '从离线台账导入创建', '批量导入创建',
    null, null, 0,
    JSON.stringify(REQUIRED_EVIDENCE['政策兑现单登记']),
    1
  );

  processingRecordStmt.run(
    claim1Id, '政策兑现单登记', specialist.id, specialist.name, specialist.role,
    '转办', '待分派', '已转办',
    '材料齐全，符合申报条件，已转主管核验',
    '企业为国家级高新技术企业，资质齐全',
    null, null, 1,
    JSON.stringify([]),
    2
  );

  auditLogStmt.run(claim1Id, specialist.id, specialist.name, '批量导入创建', '政策兑现单登记', null, '科技创新有限公司', `BATCH-${year}-001`);
  auditLogStmt.run(claim1Id, specialist.id, specialist.name, '转办', '政策兑现单登记', '待分派', '已转办', null);

  console.log('✅ 样例1: 正常流转 - 科技创新有限公司 (ZC-xxxx-0001) - 材料核验/已转办');

  // ==================== 样例2: 缺材料 ====================
  const claim2 = claimStmt.run(
    `ZC-${year}-0002`,
    '智慧园区发展有限公司',
    '研发费用加计扣除',
    280000.00,
    '待分派',
    '政策兑现单登记',
    specialist.id,
    null, null, null,
    '缺材料: 缺少财务报表、纳税证明',
    '缺材料',
    batchId,
    `OFFLINE-${year}-0002`,
    '批量导入',
    JSON.stringify({ offline_amount: 280000.00, matched: true }),
    new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    0,
    1
  );
  const claim2Id = claim2.lastInsertRowid;

  attachmentStmt.run(claim2Id, '营业执照', '营业执照.pdf', `/uploads/${uuidv4()}_营业执照.pdf`, specialist.id);
  attachmentStmt.run(claim2Id, '申报书', '政策兑现申报书.pdf', `/uploads/${uuidv4()}_申报书.pdf`, specialist.id);

  processingRecordStmt.run(
    claim2Id, '政策兑现单登记', specialist.id, specialist.name, specialist.role,
    '创建并登记', '待分派', '待分派',
    '从离线台账导入创建', '批量导入创建，缺财务报表和纳税证明',
    null, null, 0,
    JSON.stringify(['财务报表', '纳税证明']),
    1
  );

  exceptionRecordStmt.run(
    claim2Id, '缺材料',
    '缺少财务报表、纳税证明，无法进入材料核验环节',
    specialist.id
  );

  auditLogStmt.run(claim2Id, specialist.id, specialist.name, '批量导入创建', '政策兑现单登记', null, '智慧园区发展有限公司', `BATCH-${year}-001`);
  auditLogStmt.run(claim2Id, specialist.id, specialist.name, '异常标记', '政策兑现单登记', '正常', '缺材料', null);

  console.log('✅ 样例2: 缺材料 - 智慧园区发展有限公司 (ZC-xxxx-0002) - 待分派/政策兑现单登记');

  // ==================== 样例3: 超时逾期 ====================
  const claim3 = claimStmt.run(
    `ZC-${year}-0003`,
    '绿色能源科技有限公司',
    '稳岗返还补贴',
    150000.00,
    '已转办',
    '政策兑现',
    director.id,
    supervisor.id,
    '材料核验通过，提交负责人复核兑现',
    '企业社保缴纳人数符合稳岗返还条件',
    null, null,
    batchId,
    `OFFLINE-${year}-0003`,
    '批量导入',
    JSON.stringify({ offline_amount: 150000.00, matched: true }),
    new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    1,
    3
  );
  const claim3Id = claim3.lastInsertRowid;

  const mat3 = REQUIRED_EVIDENCE['政策兑现'];
  attachmentStmt.run(claim3Id, '营业执照', '营业执照.pdf', `/uploads/${uuidv4()}_营业执照.pdf`, specialist.id);
  attachmentStmt.run(claim3Id, '申报书', '政策兑现申报书.pdf', `/uploads/${uuidv4()}_申报书.pdf`, specialist.id);
  attachmentStmt.run(claim3Id, '财务报表', '财务报表.pdf', `/uploads/${uuidv4()}_财务报表.pdf`, specialist.id);
  attachmentStmt.run(claim3Id, '纳税证明', '纳税证明.pdf', `/uploads/${uuidv4()}_纳税证明.pdf`, specialist.id);
  attachmentStmt.run(claim3Id, '政策文件', '稳岗返还政策文件.pdf', `/uploads/${uuidv4()}_政策文件.pdf`, specialist.id);
  attachmentStmt.run(claim3Id, '验收报告', '稳岗情况验收报告.pdf', `/uploads/${uuidv4()}_验收报告.pdf`, specialist.id);

  processingRecordStmt.run(
    claim3Id, '政策兑现单登记', specialist.id, specialist.name, specialist.role,
    '创建并登记', '待分派', '待分派',
    '从离线台账导入创建', '批量导入创建',
    null, null, 0,
    JSON.stringify(REQUIRED_EVIDENCE['政策兑现单登记']),
    1
  );

  processingRecordStmt.run(
    claim3Id, '政策兑现单登记', specialist.id, specialist.name, specialist.role,
    '转办', '待分派', '已转办',
    '材料基本齐全，转主管核验',
    '注意企业可能存在人员变动，需核验社保',
    null, null, 1,
    JSON.stringify([]),
    2
  );

  processingRecordStmt.run(
    claim3Id, '材料核验', supervisor.id, supervisor.name, supervisor.role,
    '材料核验通过', '已转办', '已转办',
    '材料核验通过，提交负责人复核兑现',
    '企业社保缴纳人数符合稳岗返还条件',
    null, null, 1,
    JSON.stringify([]),
    3
  );

  exceptionRecordStmt.run(
    claim3Id, '逾期',
    '已超过到期日5天，需尽快兑现处理',
    supervisor.id
  );

  auditLogStmt.run(claim3Id, specialist.id, specialist.name, '批量导入创建', '政策兑现单登记', null, '绿色能源科技有限公司', `BATCH-${year}-001`);
  auditLogStmt.run(claim3Id, specialist.id, specialist.name, '转办', '政策兑现单登记', '待分派', '已转办', null);
  auditLogStmt.run(claim3Id, supervisor.id, supervisor.name, '材料核验通过', '材料核验', '材料核验', '政策兑现', null);
  auditLogStmt.run(claim3Id, supervisor.id, supervisor.name, '异常标记', '政策兑现', '正常', '逾期', null);

  console.log('✅ 样例3: 超时逾期 - 绿色能源科技有限公司 (ZC-xxxx-0003) - 政策兑现/已转办 - 已逾期5天');

  // ==================== 样例4: 退回补正/状态冲突 ====================
  const claim4 = claimStmt.run(
    `ZC-${year}-0004`,
    '数字经济产业发展有限公司',
    '产业扶持资金',
    800000.00,
    '退回补正',
    '材料核验',
    specialist.id,
    supervisor.id,
    '材料不完整，需补充政策文件和验收报告',
    '退回补正，请补充产业扶持政策文件依据和验收报告',
    '退回补正: 缺少政策文件、验收报告，且线上线下金额不一致',
    '退回补正',
    batchId,
    `OFFLINE-${year}-0004`,
    '批量导入',
    JSON.stringify({ offline_amount: 850000.00, online_amount: 800000.00, matched: false, amount_diff: 50000 }),
    new Date(Date.now() + 20 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    0,
    3
  );
  const claim4Id = claim4.lastInsertRowid;

  attachmentStmt.run(claim4Id, '营业执照', '营业执照.pdf', `/uploads/${uuidv4()}_营业执照.pdf`, specialist.id);
  attachmentStmt.run(claim4Id, '申报书', '政策兑现申报书.pdf', `/uploads/${uuidv4()}_申报书.pdf`, specialist.id);

  processingRecordStmt.run(
    claim4Id, '政策兑现单登记', specialist.id, specialist.name, specialist.role,
    '创建并登记', '待分派', '待分派',
    '从离线台账导入创建', '批量导入创建，注意金额与线下有差异',
    null, null, 0,
    JSON.stringify(['财务报表', '纳税证明', '政策文件', '验收报告']),
    1
  );

  processingRecordStmt.run(
    claim4Id, '政策兑现单登记', specialist.id, specialist.name, specialist.role,
    '转办', '待分派', '已转办',
    '材料基本齐全，转主管核验',
    '注意线下金额85万，线上80万，有5万差异',
    null, null, 0,
    JSON.stringify(['财务报表', '纳税证明', '政策文件', '验收报告']),
    2
  );

  processingRecordStmt.run(
    claim4Id, '材料核验', supervisor.id, supervisor.name, supervisor.role,
    '退回补正', '已转办', '退回补正',
    '退回补正，请补充产业扶持政策文件依据和验收报告',
    '缺少政策文件和验收报告，且线上线下金额不一致，需专员核实',
    null, '缺少政策文件、验收报告，且金额存在线上线下差异',
    0,
    JSON.stringify(['政策文件', '验收报告']),
    3
  );

  exceptionRecordStmt.run(
    claim4Id, '退回补正',
    '缺少政策文件、验收报告，需补充后重新提交',
    supervisor.id
  );

  exceptionRecordStmt.run(
    claim4Id, '状态冲突',
    '线上金额80万与线下台账85万不一致，存在数据冲突',
    supervisor.id
  );

  auditLogStmt.run(claim4Id, specialist.id, specialist.name, '批量导入创建', '政策兑现单登记', null, '数字经济产业发展有限公司', `BATCH-${year}-001`);
  auditLogStmt.run(claim4Id, specialist.id, specialist.name, '转办', '政策兑现单登记', '待分派', '已转办', null);
  auditLogStmt.run(claim4Id, supervisor.id, supervisor.name, '退回补正', '材料核验', '已转办', '退回补正', null);
  auditLogStmt.run(claim4Id, supervisor.id, supervisor.name, '异常标记', '材料核验', '正常', '状态冲突', null);

  console.log('✅ 样例4: 退回补正/状态冲突 - 数字经济产业发展有限公司 (ZC-xxxx-0004) - 退回补正/材料核验');

  const totalClaims = db.prepare('SELECT COUNT(*) as count FROM policy_claims').get().count;
  const totalAttachments = db.prepare('SELECT COUNT(*) as count FROM attachments').get().count;
  const totalRecords = db.prepare('SELECT COUNT(*) as count FROM processing_records').get().count;
  const totalAuditLogs = db.prepare('SELECT COUNT(*) as count FROM audit_logs').get().count;
  const totalExceptions = db.prepare('SELECT COUNT(*) as count FROM exception_records').get().count;

  console.log('\n========================================');
  console.log('演示数据导入完成!');
  console.log('========================================');
  console.log(`政策兑现单: ${totalClaims} 条`);
  console.log(`附件材料: ${totalAttachments} 条`);
  console.log(`处理记录: ${totalRecords} 条`);
  console.log(`审计日志: ${totalAuditLogs} 条`);
  console.log(`异常记录: ${totalExceptions} 条`);
  console.log('========================================');
  console.log('');
  console.log('四类样例流转路径:');
  console.log(`1. ZC-${year}-0001 正常流转: 政策兑现单登记(待分派) → 材料核验(已转办) → 政策兑现(已转办) → 已回访`);
  console.log(`2. ZC-${year}-0002 缺材料: 政策兑现单登记(待分派) → 补正材料 → 材料核验(已转办)`);
  console.log(`3. ZC-${year}-0003 超时逾期: 政策兑现(已转办，已逾期) → 已回访`);
  console.log(`4. ZC-${year}-0004 退回补正/冲突: 退回补正 → 补正 → 重新流转`);
  console.log('');
  console.log('各模块必填证据:');
  console.log(`  政策兑现单登记: ${REQUIRED_EVIDENCE['政策兑现单登记'].join(', ')}`);
  console.log(`  材料核验: ${REQUIRED_EVIDENCE['材料核验'].join(', ')}`);
  console.log(`  政策兑现: ${REQUIRED_EVIDENCE['政策兑现'].join(', ')}`);
}

seed().catch(console.error);

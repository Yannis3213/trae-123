import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';

const dbPath = path.resolve(process.cwd(), 'data', 'loss_records.db');
const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

const users = [
  { id: 'clerk01', username: 'clerk01', displayName: '采购员张三', role: '损耗登记员' },
  { id: 'supervisor01', username: 'supervisor01', displayName: '门店主管李四', role: '损耗审核主管' },
  { id: 'reviewer01', username: 'reviewer01', displayName: '区域督导王五', role: '生鲜超市复核负责人' },
];

function now(): string {
  return new Date().toISOString().replace('T', ' ').substring(0, 19);
}

function futureDate(hours: number): string {
  const d = new Date();
  d.setHours(d.getHours() + hours);
  return d.toISOString().replace('T', ' ').substring(0, 19);
}

function pastDate(hours: number): string {
  const d = new Date();
  d.setHours(d.getHours() - hours);
  return d.toISOString().replace('T', ' ').substring(0, 19);
}

const clerk = users[0];
const supervisor = users[1];
const reviewer = users[2];

const insertRecord = db.prepare(`
  INSERT INTO loss_records (id, record_no, product_name, product_category, loss_quantity, loss_amount, loss_reason, exception_type, status, business_module, current_handler, current_handler_role, created_by, deadline, version, created_at, updated_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

const insertAttachment = db.prepare(`
  INSERT INTO attachments (id, record_id, file_name, file_url, uploaded_by, uploaded_at)
  VALUES (?, ?, ?, ?, ?, ?)
`);

const insertProcessing = db.prepare(`
  INSERT INTO processing_records (id, record_id, handler_name, handler_role, action, opinion, audit_note, created_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)
`);

const insertProcessingAttachment = db.prepare(`
  INSERT INTO processing_attachments (id, processing_id, file_name, file_url, uploaded_by, uploaded_at)
  VALUES (?, ?, ?, ?, ?, ?)
`);

const insertAuditNote = db.prepare(`
  INSERT INTO audit_notes (id, record_id, content, created_by, created_at)
  VALUES (?, ?, ?, ?, ?)
`);

const seed = db.transaction(() => {
  db.prepare(`DELETE FROM processing_attachments`).run();
  db.prepare(`DELETE FROM processing_records`).run();
  db.prepare(`DELETE FROM attachments`).run();
  db.prepare(`DELETE FROM audit_notes`).run();
  db.prepare(`DELETE FROM loss_records`).run();

  const r1Id = uuidv4();
  insertRecord.run(r1Id, 'SH-2026-0001', '进口三文鱼', '海鲜', 15.5, 1240.00, '运输过程中温度异常导致变质', null, '待提交', '损耗登记', clerk.displayName, clerk.role, clerk.id, futureDate(72), 1, now(), now());
  insertAttachment.run(uuidv4(), r1Id, '三文鱼损耗照片.jpg', '/uploads/salmon_loss.jpg', clerk.id, now());

  const r2Id = uuidv4();
  insertRecord.run(r2Id, 'SH-2026-0002', '有机菠菜', '蔬菜', 30.0, 450.00, '存放超保质期', null, '待提交', '盘点复核', clerk.displayName, clerk.role, clerk.id, futureDate(96), 1, now(), now());
  insertAttachment.run(uuidv4(), r2Id, '菠菜盘点表.xlsx', '/uploads/spinach_inventory.xlsx', clerk.id, now());

  const r3Id = uuidv4();
  insertRecord.run(r3Id, 'SH-2026-0003', '澳洲和牛M5', '肉类', 8.0, 3200.00, '冷链设备故障导致肉质变化', null, '待提交', '损耗记录登记', clerk.displayName, clerk.role, clerk.id, futureDate(48), 1, now(), now());

  const r4Id = uuidv4();
  insertRecord.run(r4Id, 'SH-2026-0004', '泰国榴莲', '水果', 12.0, 1800.00, '到货时外包装破损致品质下降', null, '审核中', '损耗登记', supervisor.displayName, supervisor.role, clerk.id, futureDate(72), 2, now(), now());
  insertAttachment.run(uuidv4(), r4Id, '榴莲到货检验报告.pdf', '/uploads/durian_inspection.pdf', clerk.id, now());
  insertAttachment.run(uuidv4(), r4Id, '供应商沟通记录.docx', '/uploads/durian_supplier.docx', clerk.id, now());
  const p4Id = uuidv4();
  insertProcessing.run(p4Id, r4Id, clerk.displayName, clerk.role, '提交', '损耗原因明确，材料齐全', '', now());
  insertProcessingAttachment.run(uuidv4(), p4Id, '提交说明.docx', '/uploads/durian_submit.docx', clerk.id, now());

  const r5Id = uuidv4();
  insertRecord.run(r5Id, 'SH-2026-0005', '鲜牛奶1L装', '乳制品', 50.0, 375.00, '临期下架处理', null, '审核中', '盘点复核', supervisor.displayName, supervisor.role, clerk.id, futureDate(24), 2, now(), now());
  insertAttachment.run(uuidv4(), r5Id, '牛奶临期清单.xlsx', '/uploads/milk_expiry.xlsx', clerk.id, now());
  const p5Id = uuidv4();
  insertProcessing.run(p5Id, r5Id, clerk.displayName, clerk.role, '提交', '临期商品按规定处理', '', now());

  const r6Id = uuidv4();
  insertRecord.run(r6Id, 'SH-2026-0006', '冰鲜虾仁', '海鲜', 20.0, 860.00, '材料缺失', '材料缺失', '已退回', '损耗登记', clerk.displayName, clerk.role, clerk.id, futureDate(48), 3, now(), now());
  insertAttachment.run(uuidv4(), r6Id, '虾仁损耗清单.xlsx', '/uploads/shrimp_list.xlsx', clerk.id, now());
  const p6aId = uuidv4();
  insertProcessing.run(p6aId, r6Id, clerk.displayName, clerk.role, '提交', '损耗已确认', '', now());
  const p6bId = uuidv4();
  insertProcessing.run(p6bId, r6Id, supervisor.displayName, supervisor.role, '退回', '缺少损耗照片证据，请补充后重新提交', '需补充现场照片', now());
  insertAuditNote.run(uuidv4(), r6Id, '缺少现场照片，需要补充损耗区域的照片证据', supervisor.id, now());

  const r7Id = uuidv4();
  insertRecord.run(r7Id, 'SH-2026-0007', '法国鹅肝', '肉类', 5.0, 2500.00, '权限不足', '权限不足', '已退回', '损耗记录登记', clerk.displayName, clerk.role, clerk.id, futureDate(60), 3, now(), now());
  insertAttachment.run(uuidv4(), r7Id, '鹅肝损耗记录.pdf', '/uploads/foie_gras_loss.pdf', clerk.id, now());
  const p7aId = uuidv4();
  insertProcessing.run(p7aId, r7Id, clerk.displayName, clerk.role, '提交', '高价值损耗，已核实', '', now());
  const p7bId = uuidv4();
  insertProcessing.run(p7bId, r7Id, supervisor.displayName, supervisor.role, '退回', '高价值损耗需附上主管审批文件', '审批流程不完整', now());
  insertAuditNote.run(uuidv4(), r7Id, '超过2000元的高价值损耗需要附加门店主管审批文件', supervisor.id, now());

  const r8Id = uuidv4();
  insertRecord.run(r8Id, 'SH-2026-0008', '智利车厘子', '水果', 10.0, 1500.00, '运输挤压损坏', null, '重新提交', '损耗登记', clerk.displayName, clerk.role, clerk.id, futureDate(36), 4, now(), now());
  insertAttachment.run(uuidv4(), r8Id, '车厘子损坏照片.jpg', '/uploads/cherry_damage.jpg', clerk.id, now());
  insertAttachment.run(uuidv4(), r8Id, '补充运输监控截图.png', '/uploads/cherry_monitor.png', clerk.id, now());
  const p8aId = uuidv4();
  insertProcessing.run(p8aId, r8Id, clerk.displayName, clerk.role, '提交', '初步提交', '', now());
  const p8bId = uuidv4();
  insertProcessing.run(p8bId, r8Id, supervisor.displayName, supervisor.role, '退回', '请补充运输环节的证据', '需运输监控截图', now());
  const p8cId = uuidv4();
  insertProcessing.run(p8cId, r8Id, clerk.displayName, clerk.role, '重新提交', '已补充运输监控截图', '', now());
  insertAuditNote.run(uuidv4(), r8Id, '已补充运输监控截图，请重新审核', clerk.id, now());

  const r9Id = uuidv4();
  insertRecord.run(r9Id, 'SH-2026-0009', '日本和牛A5', '肉类', 3.0, 4500.00, '冷链运输异常', null, '复核中', '损耗记录登记', reviewer.displayName, reviewer.role, clerk.id, futureDate(120), 3, now(), now());
  insertAttachment.run(uuidv4(), r9Id, '和牛A5损耗报告.pdf', '/uploads/wagyu_a5_report.pdf', clerk.id, now());
  insertAttachment.run(uuidv4(), r9Id, '温度监控记录.xlsx', '/uploads/wagyu_temp.xlsx', clerk.id, now());
  const p9aId = uuidv4();
  insertProcessing.run(p9aId, r9Id, clerk.displayName, clerk.role, '提交', '高价值损耗，资料齐全', '', now());
  const p9bId = uuidv4();
  insertProcessing.run(p9bId, r9Id, supervisor.displayName, supervisor.role, '审核通过', '损耗原因清晰，金额核实无误', '同意审核', now());
  insertProcessingAttachment.run(uuidv4(), p9bId, '审核意见书.pdf', '/uploads/wagyu_approval.pdf', supervisor.id, now());

  const r10Id = uuidv4();
  insertRecord.run(r10Id, 'SH-2026-0010', '有机蓝莓', '水果', 25.0, 975.00, '仓储温度异常导致霉变', null, '复核中', '盘点复核', reviewer.displayName, reviewer.role, clerk.id, futureDate(8), 3, now(), now());
  insertAttachment.run(uuidv4(), r10Id, '蓝莓霉变照片.jpg', '/uploads/blueberry_mold.jpg', clerk.id, now());
  const p10aId = uuidv4();
  insertProcessing.run(p10aId, r10Id, clerk.displayName, clerk.role, '提交', '霉变损耗，附照片', '', now());
  const p10bId = uuidv4();
  insertProcessing.run(p10bId, r10Id, supervisor.displayName, supervisor.role, '审核通过', '确认霉变，同意上报', '', now());

  const r11Id = uuidv4();
  insertRecord.run(r11Id, 'SH-2026-0011', '阿根廷红虾', '海鲜', 18.0, 1620.00, '运输延迟导致变质', null, '已归档', '损耗登记', reviewer.displayName, reviewer.role, clerk.id, futureDate(168), 4, now(), now());
  insertAttachment.run(uuidv4(), r11Id, '红虾变质照片.jpg', '/uploads/shrimp_spoiled.jpg', clerk.id, now());
  insertAttachment.run(uuidv4(), r11Id, '物流延迟证明.pdf', '/uploads/shrimp_delay.pdf', clerk.id, now());
  const p11aId = uuidv4();
  insertProcessing.run(p11aId, r11Id, clerk.displayName, clerk.role, '提交', '物流延迟致变质，附证明', '', now());
  const p11bId = uuidv4();
  insertProcessing.run(p11bId, r11Id, supervisor.displayName, supervisor.role, '审核通过', '核实无误', '', now());
  const p11cId = uuidv4();
  insertProcessing.run(p11cId, r11Id, reviewer.displayName, reviewer.role, '归档', '确认归档，流程完结', '归档完成', now());
  insertProcessingAttachment.run(uuidv4(), p11cId, '归档确认书.pdf', '/uploads/shrimp_archive.pdf', reviewer.id, now());
  insertAuditNote.run(uuidv4(), r11Id, '流程已完结，损耗金额从月度报表中扣除', reviewer.id, now());

  const r12Id = uuidv4();
  insertRecord.run(r12Id, 'SH-2026-0012', '挪威三文鱼排', '海鲜', 25.0, 3750.00, '时限超期', '时限超期', '审核中', '损耗记录登记', supervisor.displayName, supervisor.role, clerk.id, pastDate(6), 2, pastDate(78), pastDate(6));
  insertAttachment.run(uuidv4(), r12Id, '三文鱼排损耗记录.xlsx', '/uploads/salmon_steak_loss.xlsx', clerk.id, pastDate(78));
  const p12Id = uuidv4();
  insertProcessing.run(p12Id, r12Id, clerk.displayName, clerk.role, '提交', '已超过处理时限提交', '', pastDate(78));

  console.log('Demo data seeded successfully!');
  console.log('Users:', users.map(u => `${u.username} / ${u.displayName} / ${u.role}`).join('\n  '));
  console.log('Records created: 12');
});

seed();
db.close();

import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { getDb, initDbEngine, DB_PATH } from './connection.js';
import { SCHEMA_SQL, EVIDENCE_REQUIREMENTS } from './schema.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const USERS = [
  { id: 'u_cs01', username: 'kefu01', password: '123456', real_name: '张客服', role: 'customer_service' },
  { id: 'u_cs02', username: 'kefu02', password: '123456', real_name: '李坐席', role: 'customer_service' },
  { id: 'u_ss01', username: 'anjian01', password: '123456', real_name: '王主管', role: 'safety_supervisor' },
  { id: 'u_ss02', username: 'anjian02', password: '123456', real_name: '赵安检', role: 'safety_supervisor' },
  { id: 'u_om01', username: 'yunying01', password: '123456', real_name: '陈运营', role: 'operations_manager' },
];

const BATCHES = [
  { id: 'b_2026060101', batch_no: 'BATCH-20260601-001', source: '线下营业厅批量导入', offline_ledger_no: 'LEDGER-2026-0601-A', imported_by: 'u_cs01', total_records: 6, success_records: 6, failed_records: 0, remark: '6月第1批城区换表任务' },
  { id: 'b_2026060201', batch_no: 'BATCH-20260602-001', source: '社区上门收集', offline_ledger_no: 'LEDGER-2026-0602-B', imported_by: 'u_cs02', total_records: 4, success_records: 3, failed_records: 1, remark: '东郊社区换表申请' },
];

const APPLICATIONS = [
  ['app_001','HB20260601001','b_2026060101','孙建国','市区朝阳路128号3栋2单元501','13800138001','G2020010188','G2026050012','G2.5民用膜式表','到期更换(使用满6年)','batch_import','2026-06-20','pending_dispatch',null,null,0,null,null,null,'客服坐席派发至安检主管',1],
  ['app_002','HB20260601002','b_2026060101','周美玲','市区朝阳路128号3栋2单元602','13800138002','G2019120045',null,'G2.5民用膜式表','计量误差超差','batch_import','2026-06-18','material_missing','u_cs01','u_cs01',0,null,null,'缺少客户身份证复印件和房产证明','客服坐席联系客户补齐材料',2],
  ['app_003','HB20260601003','b_2026060101','吴建华','市区人民路56号院1栋1单元101','13800138003','G2018060998','G2026050056','G4商业膜式表','气表漏气报修','batch_import','2026-06-15','processing','u_ss01','u_ss01',0,null,null,null,'安检主管完成施工派单核对后报运营验收',3],
  ['app_004','HB20260601004','b_2026060101','郑雪梅','市区人民路56号院2栋3单元401','13800138004','G2020020011','G2026050033','G2.5民用膜式表','到期更换(使用满6年)','batch_import','2026-06-10','timeout_overdue','u_om01','u_om01',0,null,null,'已超过施工截止日期5天，施工队未按期完成','运营负责人标记超时或协调延期',4],
  ['app_005','HB20260601005','b_2026060101','马志强','市区建设路89号小区7栋1单元202','13800138005','G2019080555','G2026050078','G2.5民用膜式表','智能表升级改造','batch_import','2026-06-05','closed',null,null,1,'2026-06-05 11:20:00','u_ss01',null,null,5],
  ['app_006','HB20260601006','b_2026060101','胡玉兰','市区建设路89号小区7栋2单元303','13800138006','G2019030123',null,'G2.5民用膜式表','外观破损','batch_import','2026-06-22','returned_correction','u_cs01','u_cs01',0,null,null,'安检退回：新气表编号录入错误，与实物不符','客服坐席核实信息后重新提交',3],
  ['app_007','HB20260602001','b_2026060201','林国栋','东郊平安里小区15栋4单元601','13800138007','G2020050222','G2026050045','G2.5民用膜式表','到期更换(使用满6年)','batch_import','2026-06-25','processing','u_ss02','u_ss02',1,'2026-06-10 15:30:00','u_ss02',null,'运营负责人验收确认',3],
  ['app_008','HB20260602002','b_2026060201','黄小芳','东郊平安里小区15栋4单元602','13800138008','G2018110333','G2026050067','G2.5民用膜式表','用户主动申请','batch_import','2026-06-28','pending_dispatch',null,null,0,null,null,null,'客服坐席派发至安检主管',1],
  ['app_009','HB20260602003','b_2026060201','徐德旺','东郊幸福路12号平房3号院','13800138009','G2017060777','G2026050091','G4商业膜式表','使用超期(满8年)','batch_import','2026-06-08','closed',null,null,1,'2026-06-08 09:45:00','u_ss02',null,null,5],
];

const ATTACHMENTS = [
  ['att_001','app_001','customer_application','孙建国-换表申请表.pdf','/uploads/app_001/application.pdf',245000,'u_cs01'],
  ['att_002','app_001','identity_verification','孙建国-身份证正反面.jpg','/uploads/app_001/idcard.jpg',520000,'u_cs01'],
  ['att_003','app_002','customer_application','周美玲-换表申请表.pdf','/uploads/app_002/application.pdf',238000,'u_cs01'],
  ['att_004','app_003','customer_application','吴建华-换表申请表.pdf','/uploads/app_003/application.pdf',251000,'u_cs01'],
  ['att_005','app_003','identity_verification','吴建华-身份证.jpg','/uploads/app_003/idcard.jpg',498000,'u_cs01'],
  ['att_006','app_003','site_survey','吴建华-现场勘查照片.zip','/uploads/app_003/site_photos.zip',2100000,'u_ss01'],
  ['att_007','app_003','meter_replacement','吴建华-气表更换记录单.pdf','/uploads/app_003/meter_replace.pdf',312000,'u_ss01'],
  ['att_008','app_004','customer_application','郑雪梅-换表申请表.pdf','/uploads/app_004/application.pdf',246000,'u_cs01'],
  ['att_009','app_004','identity_verification','郑雪梅-身份证.jpg','/uploads/app_004/idcard.jpg',515000,'u_cs01'],
  ['att_010','app_004','site_survey','郑雪梅-现场勘查.zip','/uploads/app_004/site_photos.zip',1980000,'u_ss01'],
  ['att_011','app_005','customer_application','马志强-换表申请表.pdf','/uploads/app_005/application.pdf',240000,'u_cs01'],
  ['att_012','app_005','identity_verification','马志强-身份证.jpg','/uploads/app_005/idcard.jpg',505000,'u_cs01'],
  ['att_013','app_005','site_survey','马志强-现场勘查.zip','/uploads/app_005/site.zip',2050000,'u_ss01'],
  ['att_014','app_005','meter_replacement','马志强-气表更换单.pdf','/uploads/app_005/meter.pdf',308000,'u_ss01'],
  ['att_015','app_005','construction_dispatch','马志强-施工派工单.pdf','/uploads/app_005/dispatch.pdf',195000,'u_ss01'],
  ['att_016','app_005','acceptance_confirmation','马志强-验收确认单.pdf','/uploads/app_005/acceptance.pdf',288000,'u_om01'],
  ['att_017','app_005','pressure_test','马志强-试压检测报告.pdf','/uploads/app_005/pressure.pdf',342000,'u_om01'],
  ['att_018','app_006','customer_application','胡玉兰-换表申请表.pdf','/uploads/app_006/application.pdf',241000,'u_cs01'],
  ['att_019','app_007','customer_application','林国栋-换表申请表.pdf','/uploads/app_007/application.pdf',244000,'u_cs02'],
  ['att_020','app_007','identity_verification','林国栋-身份证.jpg','/uploads/app_007/idcard.jpg',512000,'u_cs02'],
  ['att_021','app_007','site_survey','林国栋-现场勘查.zip','/uploads/app_007/site.zip',1900000,'u_ss02'],
  ['att_022','app_007','construction_dispatch','林国栋-施工派工单.pdf','/uploads/app_007/dispatch.pdf',199000,'u_ss02'],
  ['att_023','app_008','customer_application','黄小芳-换表申请表.pdf','/uploads/app_008/application.pdf',247000,'u_cs02'],
  ['att_024','app_009','customer_application','徐德旺-换表申请表.pdf','/uploads/app_009/application.pdf',252000,'u_cs02'],
  ['att_025','app_009','identity_verification','徐德旺-身份证.jpg','/uploads/app_009/idcard.jpg',497000,'u_cs02'],
  ['att_026','app_009','site_survey','徐德旺-现场勘查.zip','/uploads/app_009/site.zip',2150000,'u_ss02'],
  ['att_027','app_009','meter_replacement','徐德旺-气表更换单.pdf','/uploads/app_009/meter.pdf',315000,'u_ss02'],
  ['att_028','app_009','construction_dispatch','徐德旺-施工派工单.pdf','/uploads/app_009/dispatch.pdf',198000,'u_ss02'],
  ['att_029','app_009','acceptance_confirmation','徐德旺-验收确认单.pdf','/uploads/app_009/acceptance.pdf',291000,'u_om01'],
  ['att_030','app_009','pressure_test','徐德旺-试压检测报告.pdf','/uploads/app_009/pressure.pdf',338000,'u_om01'],
];

const PROCESSING_RECORDS = [
  ['pr_001','app_001','create',null,'pending_dispatch','u_cs01','customer_service','批量导入创建',null,1],
  ['pr_002','app_002','create',null,'pending_dispatch','u_cs01','customer_service','批量导入创建',null,1],
  ['pr_003','app_002','return_material','pending_dispatch','material_missing','u_cs01','customer_service','发现缺少身份证复印件和房产证明，标记缺材料',1,2],
  ['pr_004','app_003','create',null,'pending_dispatch','u_cs01','customer_service','批量导入创建',null,1],
  ['pr_005','app_003','dispatch','pending_dispatch','processing','u_cs01','customer_service','派发至王主管处理',1,2],
  ['pr_006','app_003','verify_meter','processing','processing','u_ss01','safety_supervisor','已完成气表更换，上传更换记录',2,3],
  ['pr_007','app_004','create',null,'pending_dispatch','u_cs01','customer_service','批量导入创建',null,1],
  ['pr_008','app_004','dispatch','pending_dispatch','processing','u_cs01','customer_service','派发至王主管',1,2],
  ['pr_009','app_004','start_process','processing','processing','u_ss01','safety_supervisor','已现场勘查，等待施工排期',2,3],
  ['pr_010','app_004','mark_timeout','processing','timeout_overdue','u_om01','operations_manager','施工超期未完成，标记超时',3,4],
  ['pr_011','app_005','create',null,'pending_dispatch','u_cs01','customer_service','批量导入创建',null,1],
  ['pr_012','app_005','dispatch','pending_dispatch','processing','u_cs01','customer_service','派发至王主管',1,2],
  ['pr_013','app_005','verify_meter','processing','processing','u_ss01','safety_supervisor','完成气表更换和施工派单核对',2,3],
  ['pr_014','app_005','verify_dispatch','processing','processing','u_ss01','safety_supervisor','施工派单与换表记录一致，已核对',3,4],
  ['pr_015','app_005','close','processing','closed','u_om01','operations_manager','验收确认通过，闭环完成',4,5],
  ['pr_016','app_006','create',null,'pending_dispatch','u_cs01','customer_service','批量导入创建',null,1],
  ['pr_017','app_006','dispatch','pending_dispatch','processing','u_cs01','customer_service','派发至王主管',1,2],
  ['pr_018','app_006','return_correction','processing','returned_correction','u_ss01','safety_supervisor','新表编号错误，退回客服核实',2,3],
  ['pr_019','app_007','create',null,'pending_dispatch','u_cs02','customer_service','批量导入创建',null,1],
  ['pr_020','app_007','dispatch','pending_dispatch','processing','u_cs02','customer_service','派发至赵安检',1,2],
  ['pr_021','app_007','verify_meter','processing','processing','u_ss02','safety_supervisor','完成气表更换，待施工派单核对',2,3],
  ['pr_022','app_008','create',null,'pending_dispatch','u_cs02','customer_service','批量导入创建',null,1],
  ['pr_023','app_009','create',null,'pending_dispatch','u_cs02','customer_service','批量导入创建',null,1],
  ['pr_024','app_009','dispatch','pending_dispatch','processing','u_cs02','customer_service','派发至赵安检',1,2],
  ['pr_025','app_009','verify_dispatch','processing','processing','u_ss02','safety_supervisor','施工派单与换表记录核对一致',2,3],
  ['pr_026','app_009','close','processing','closed','u_om01','operations_manager','验收确认通过，闭环完成',3,5],
];

const AUDIT_NOTES = [
  ['an_001','app_002','u_cs01','customer_service','已电话联系客户，客户承诺6月16日前送齐材料','general'],
  ['an_002','app_003','u_ss01','safety_supervisor','气表已更换，施工队已完成试压自检，待施工派单复核后报验收','general'],
  ['an_003','app_004','u_om01','operations_manager','施工队人员紧缺导致延误，已协调增派人手，预计6月16日前完成','exception'],
  ['an_004','app_006','u_ss01','safety_supervisor','系统录入新表号G2026050088，实物为G2026050089，差一位数，请客服核实后更正','correction'],
];

export async function initDatabase() {
  const db = await getDb();

  db.exec(SCHEMA_SQL);

  for (const u of USERS) {
    try { db.prepare('INSERT OR IGNORE INTO users (id, username, password, real_name, role) VALUES (?, ?, ?, ?, ?)').run(u.id, u.username, u.password, u.real_name, u.role); } catch(e){}
  }
  for (const b of BATCHES) {
    try { db.prepare('INSERT OR IGNORE INTO import_batches (id, batch_no, source, offline_ledger_no, imported_by, total_records, success_records, failed_records, remark) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(b.id, b.batch_no, b.source, b.offline_ledger_no, b.imported_by, b.total_records, b.success_records, b.failed_records, b.remark); } catch(e){}
  }
  const appIns = db.prepare(`INSERT OR IGNORE INTO meter_replace_applications
    (id, application_no, batch_id, customer_name, customer_address, customer_phone, old_meter_no, new_meter_no, meter_type, replace_reason, application_source, deadline_date, current_status, current_handler, assignee, dispatch_verified, dispatch_verified_at, dispatch_verified_by, exception_reason, next_action, version)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  for (const a of APPLICATIONS) { try { appIns.run(...a); } catch(e){} }
  const attIns = db.prepare('INSERT OR IGNORE INTO attachments (id, application_id, evidence_type, file_name, file_url, file_size, uploaded_by) VALUES (?, ?, ?, ?, ?, ?, ?)');
  for (const a of ATTACHMENTS) { try { attIns.run(...a); } catch(e){} }
  const recIns = db.prepare(`INSERT OR IGNORE INTO processing_records
    (id, application_id, action_type, from_status, to_status, operator_id, operator_role, remark, version_before, version_after)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  for (const r of PROCESSING_RECORDS) { try { recIns.run(...r); } catch(e){} }
  const auditIns = db.prepare('INSERT OR IGNORE INTO audit_notes (id, application_id, user_id, user_role, content, note_type) VALUES (?, ?, ?, ?, ?, ?)');
  for (const n of AUDIT_NOTES) { try { auditIns.run(...n); } catch(e){} }
  const reqIns = db.prepare('INSERT OR IGNORE INTO evidence_requirements (status, role, required_evidence) VALUES (?, ?, ?)');
  for (const req of EVIDENCE_REQUIREMENTS) { try { reqIns.run(req.status, req.role, req.required_evidence); } catch(e){} }

  return { users: USERS.length, batches: BATCHES.length, applications: APPLICATIONS.length, attachments: ATTACHMENTS.length, records: PROCESSING_RECORDS.length, audits: AUDIT_NOTES.length };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  (async () => {
    await initDbEngine();
    const result = await initDatabase();
    console.log('数据库初始化完成:', result);
    console.log('数据库文件:', DB_PATH);
    process.exit(0);
  })();
}

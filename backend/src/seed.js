const { db, init } = require('./db');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');

function seed() {
  init();

  const users = [
    { username: 'dispatch', password: '123456', role: 'dispatch_supervisor', name: '张调度' },
    { username: 'operations', password: '123456', role: 'operations_manager', name: '李运营' },
    { username: 'service', password: '123456', role: 'customer_service', name: '王客服' },
    { username: 'admin', password: '123456', role: 'admin', name: '赵管理' }
  ];

  const insertUser = db.prepare('INSERT OR IGNORE INTO users (username, password, role, name) VALUES (?, ?, ?, ?)');
  const getUserId = db.prepare('SELECT id FROM users WHERE username = ?');

  users.forEach(u => {
    const hash = bcrypt.hashSync(u.password, 10);
    insertUser.run(u.username, hash, u.role, u.name);
  });

  const dispatchId = getUserId.get('dispatch').id;
  const operationsId = getUserId.get('operations').id;
  const serviceId = getUserId.get('service').id;
  const adminId = getUserId.get('admin').id;

  const settlements = [
    { settlement_no: 'YS202506001', carrier: '顺达物流', vehicle_no: '京A12345', driver: '刘师傅', total_amount: 5800, status: 'pending_audit', evidence: '', exception_reason: '', version: 1, created_by: dispatchId },
    { settlement_no: 'YS202506002', carrier: '畅通运输', vehicle_no: '沪B67890', driver: '陈师傅', total_amount: 7200, status: 'audited', evidence: '发货单扫描件.jpg', exception_reason: '', version: 2, created_by: dispatchId },
    { settlement_no: 'YS202506003', carrier: '恒运物流', vehicle_no: '粤C11111', driver: '赵师傅', total_amount: 3500, status: 'pending_audit', evidence: '', exception_reason: '缺少签收单', version: 1, created_by: serviceId },
    { settlement_no: 'YS202506004', carrier: '捷运达', vehicle_no: '浙D22222', driver: '孙师傅', total_amount: 9600, status: 'synced', evidence: '全部凭证.pdf', exception_reason: '', version: 3, created_by: dispatchId },
    { settlement_no: 'YS202506005', carrier: '万里物流', vehicle_no: '苏E33333', driver: '周师傅', total_amount: 4200, status: 'pending_audit', evidence: '', exception_reason: '金额与对账不符', version: 1, created_by: serviceId },
    { settlement_no: 'YS202506006', carrier: '恒运物流', vehicle_no: '粤C44444', driver: '吴师傅', total_amount: 6100, status: 'audited', evidence: '回单照片.png', exception_reason: '', version: 1, created_by: dispatchId },
    { settlement_no: 'YS202506007', carrier: '顺达物流', vehicle_no: '京A55555', driver: '郑师傅', total_amount: 2800, status: 'pending_audit', evidence: '', exception_reason: '', version: 1, created_by: dispatchId },
    { settlement_no: 'YS202506008', carrier: '畅通运输', vehicle_no: '沪B66666', driver: '冯师傅', total_amount: 8300, status: 'synced', evidence: '完整凭证包.zip', exception_reason: '', version: 2, created_by: dispatchId }
  ];

  const insertSettlement = db.prepare('INSERT OR IGNORE INTO freight_settlements (settlement_no, carrier, vehicle_no, driver, total_amount, status, evidence, exception_reason, version, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
  settlements.forEach(s => {
    insertSettlement.run(s.settlement_no, s.carrier, s.vehicle_no, s.driver, s.total_amount, s.status, s.evidence, s.exception_reason, s.version, s.created_by);
  });

  const getSettlementId = db.prepare('SELECT id FROM freight_settlements WHERE settlement_no = ?');

  const reconciliations = [
    { reconciliation_no: 'DZ202506001', settlement_no: 'YS202506002', status: 'audited', evidence: '对账确认单.jpg', confirmed_by: operationsId, confirmed_at: '2025-06-02 14:30:00' },
    { reconciliation_no: 'DZ202506002', settlement_no: 'YS202506004', status: 'synced', evidence: '对账同步凭证.pdf', confirmed_by: operationsId, confirmed_at: '2025-06-03 10:15:00' },
    { reconciliation_no: 'DZ202506003', settlement_no: 'YS202506006', status: 'pending_audit', evidence: '', confirmed_by: null, confirmed_at: null },
    { reconciliation_no: 'DZ202506004', settlement_no: 'YS202506008', status: 'synced', evidence: '对账归档资料.zip', confirmed_by: operationsId, confirmed_at: '2025-06-05 16:45:00' }
  ];

  const insertReconciliation = db.prepare('INSERT OR IGNORE INTO reconciliations (reconciliation_no, settlement_id, status, evidence, confirmed_by, confirmed_at) VALUES (?, ?, ?, ?, ?, ?)');
  reconciliations.forEach(r => {
    const sid = getSettlementId.get(r.settlement_no).id;
    insertReconciliation.run(r.reconciliation_no, sid, r.status, r.evidence, r.confirmed_by, r.confirmed_at);
  });

  const getReconciliationId = db.prepare('SELECT id FROM reconciliations WHERE reconciliation_no = ?');

  const payments = [
    { payment_no: 'FK202506001', settlement_no: 'YS202506004', reconciliation_no: 'DZ202506002', status: 'synced', applied_by: operationsId, applied_at: '2025-06-04 09:00:00', archived_by: operationsId, archived_at: '2025-06-06 11:00:00' },
    { payment_no: 'FK202506002', settlement_no: 'YS202506008', reconciliation_no: 'DZ202506004', status: 'audited', applied_by: operationsId, applied_at: '2025-06-07 13:30:00', archived_by: null, archived_at: null },
    { payment_no: 'FK202506003', settlement_no: 'YS202506002', reconciliation_no: 'DZ202506001', status: 'pending_audit', applied_by: null, applied_at: null, archived_by: null, archived_at: null }
  ];

  const insertPayment = db.prepare('INSERT OR IGNORE INTO payment_applications (payment_no, settlement_id, reconciliation_id, status, applied_by, applied_at, archived_by, archived_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  payments.forEach(p => {
    const sid = getSettlementId.get(p.settlement_no).id;
    const rid = p.reconciliation_no ? getReconciliationId.get(p.reconciliation_no).id : null;
    insertPayment.run(p.payment_no, sid, rid, p.status, p.applied_by, p.applied_at, p.archived_by, p.archived_at);
  });

  const insertLog = db.prepare('INSERT INTO operation_logs (settlement_id, type, operator_id, operator_name, detail, old_status, new_status) VALUES (?, ?, ?, ?, ?, ?, ?)');

  const logs = [
    { settlement_no: 'YS202506002', type: 'create', operator_id: dispatchId, operator_name: '张调度', detail: '创建运费结算单', old_status: null, new_status: 'pending_audit' },
    { settlement_no: 'YS202506002', type: 'audit', operator_id: operationsId, operator_name: '李运营', detail: '审核通过', old_status: 'pending_audit', new_status: 'audited' },
    { settlement_no: 'YS202506004', type: 'create', operator_id: dispatchId, operator_name: '张调度', detail: '创建运费结算单', old_status: null, new_status: 'pending_audit' },
    { settlement_no: 'YS202506004', type: 'audit', operator_id: operationsId, operator_name: '李运营', detail: '审核通过', old_status: 'pending_audit', new_status: 'audited' },
    { settlement_no: 'YS202506004', type: 'sync', operator_id: adminId, operator_name: '赵管理', detail: '同步到财务系统', old_status: 'audited', new_status: 'synced' },
    { settlement_no: 'YS202506003', type: 'create', operator_id: serviceId, operator_name: '王客服', detail: '创建运费结算单', old_status: null, new_status: 'pending_audit' },
    { settlement_no: 'YS202506003', type: 'exception', operator_id: operationsId, operator_name: '李运营', detail: '标记异常：缺少签收单', old_status: 'pending_audit', new_status: 'pending_audit' },
    { settlement_no: 'YS202506005', type: 'create', operator_id: serviceId, operator_name: '王客服', detail: '创建运费结算单', old_status: null, new_status: 'pending_audit' },
    { settlement_no: 'YS202506005', type: 'correction', operator_id: serviceId, operator_name: '王客服', detail: '补正：更新金额', old_status: 'pending_audit', new_status: 'pending_audit' },
    { settlement_no: 'YS202506006', type: 'create', operator_id: dispatchId, operator_name: '张调度', detail: '创建运费结算单', old_status: null, new_status: 'pending_audit' },
    { settlement_no: 'YS202506006', type: 'audit', operator_id: operationsId, operator_name: '李运营', detail: '审核通过', old_status: 'pending_audit', new_status: 'audited' },
    { settlement_no: 'YS202506008', type: 'create', operator_id: dispatchId, operator_name: '张调度', detail: '创建运费结算单', old_status: null, new_status: 'pending_audit' },
    { settlement_no: 'YS202506008', type: 'audit', operator_id: operationsId, operator_name: '李运营', detail: '审核通过', old_status: 'pending_audit', new_status: 'audited' },
    { settlement_no: 'YS202506008', type: 'sync', operator_id: adminId, operator_name: '赵管理', detail: '同步到财务系统', old_status: 'audited', new_status: 'synced' }
  ];

  logs.forEach(l => {
    const sid = getSettlementId.get(l.settlement_no).id;
    insertLog.run(sid, l.type, l.operator_id, l.operator_name, l.detail, l.old_status, l.new_status);
  });

  console.log('Seed data inserted successfully!');
  console.log('演示账号:');
  console.log('  调度主管: dispatch / 123456');
  console.log('  运营经理: operations / 123456');
  console.log('  客服专员: service / 123456');
  console.log('  管理员: admin / 123456');
}

if (require.main === module) {
  seed();
}

module.exports = { seed };

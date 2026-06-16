const { initSchema, getDB } = require('./lib/db');

async function seed() {
  await initSchema();
  const db = getDB();

  const userCount = db.prepare('SELECT COUNT(*) as cnt FROM users').get().cnt;
  if (userCount > 0) {
    console.log('数据库已有数据，跳过种子数据初始化');
    return;
  }

  const insertUser = db.prepare(`
    INSERT INTO users (username, password, full_name, role)
    VALUES (?, ?, ?, ?)
  `);

  const users = [
    { username: 'registrar', password: '123456', full_name: '张登记', role: 'registrar' },
    { username: 'supervisor', password: '123456', full_name: '李审核', role: 'supervisor' },
    { username: 'reviewer', password: '123456', full_name: '王复核', role: 'reviewer' }
  ];

  const userIdMap = {};
  users.forEach(u => {
    const info = insertUser.run(u.username, u.password, u.full_name, u.role);
    userIdMap[u.role] = info.lastInsertRowid;
  });

  const insertBatch = db.prepare(`
    INSERT INTO batch_imports (batch_no, filename, total_count, success_count, fail_count, imported_by)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const batchInfo = insertBatch.run('BATCH20260617001', 'complaints_june_batch1.csv', 12, 10, 2, userIdMap.registrar);
  const batchId = batchInfo.lastInsertRowid;

  const insertComplaint = db.prepare(`
    INSERT INTO complaints (
      complaint_no, customer_name, customer_phone, complaint_type,
      product_name, purchase_date, complaint_content, amount,
      status, evidence_count, has_evidence, is_overdue, is_returned,
      return_reason, exception_reason, assigned_to,
      registrar_id, supervisor_id, reviewer_id,
      register_time, verify_time, archive_time, deadline, remark, batch_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertAudit = db.prepare(`
    INSERT INTO audit_trails (complaint_id, user_id, username, action, old_status, new_status, detail)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const insertBatchDetail = db.prepare(`
    INSERT INTO batch_import_details (batch_id, row_number, success, error_message, complaint_id, raw_data)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const now = new Date('2026-06-17T09:00:00');
  const deadline = new Date('2026-06-20T18:00:00');
  const overdueDeadline = new Date('2026-06-10T18:00:00');

  const complaintsData = [
    { no: 'TS20260617001', name: '陈明华', phone: '13800138001', type: '质量问题', product: '有机菠菜', purchase: '2026-06-16', content: '购买的菠菜有黄叶变质，有明显腐败异味', amount: 25.50, status: '待分派', evidence: 3, hasEv: 1, overdue: 0, returned: 0, returnReason: null, exception: null, assigned: null, registrarId: userIdMap.registrar, supervisorId: null, reviewerId: null, regTime: now, verTime: null, arcTime: null, deadline: deadline, remark: '正常流程-待分派', batchRow: 1, batchSuccess: true, audits: [{ user: userIdMap.registrar, uname: 'registrar', action: '批量导入创建', oldS: null, newS: '待分派', detail: '通过批量导入创建投诉工单' }] },
    { no: 'TS20260617002', name: '李淑芬', phone: '13800138002', type: '缺斤少两', product: '进口车厘子', purchase: '2026-06-15', content: '标称500g实际称重只有420g', amount: 88.00, status: '已转办', evidence: 1, hasEv: 1, overdue: 0, returned: 0, returnReason: null, exception: null, assigned: '采购组-刘经理', registrarId: userIdMap.registrar, supervisorId: userIdMap.supervisor, reviewerId: null, regTime: now, verTime: new Date('2026-06-17T14:00:00'), arcTime: null, deadline: deadline, remark: '缺证据样例：只有1张照片', batchRow: 2, batchSuccess: true, audits: [{ user: userIdMap.registrar, uname: 'registrar', action: '批量导入创建', oldS: null, newS: '待分派', detail: '通过批量导入创建投诉工单' }, { user: userIdMap.registrar, uname: 'registrar', action: '发起补正', oldS: '待分派', newS: '待分派', detail: '补充称重照片证据数量不足' }, { user: userIdMap.supervisor, uname: 'supervisor', action: '转办办理', oldS: '待分派', newS: '已转办', detail: '已转办采购组处理' }] },
    { no: 'TS20260617003', name: '王建国', phone: '13800138003', type: '服务态度', product: '生鲜综合', purchase: '2026-06-16', content: '收银台员工态度恶劣', amount: 0, status: '已回访', evidence: 0, hasEv: 0, overdue: 0, returned: 0, returnReason: null, exception: null, assigned: '客服组', registrarId: userIdMap.registrar, supervisorId: userIdMap.supervisor, reviewerId: userIdMap.reviewer, regTime: now, verTime: new Date('2026-06-17T10:30:00'), arcTime: new Date('2026-06-17T16:00:00'), deadline: deadline, remark: '已归档，顺利流程完成', batchRow: 3, batchSuccess: true, audits: [{ user: userIdMap.registrar, uname: 'registrar', action: '批量导入创建', oldS: null, newS: '待分派', detail: '通过批量导入创建投诉工单' }, { user: userIdMap.supervisor, uname: 'supervisor', action: '办理核验通过', oldS: '待分派', newS: '已转办', detail: '已联系当事人核实情况' }, { user: userIdMap.reviewer, uname: 'reviewer', action: '回访归档', oldS: '已转办', newS: '已回访', detail: '客户表示满意，同意归档' }] },
    { no: 'TS20260617004', name: '赵丽娟', phone: '13800138004', type: '过期商品', product: '盒装牛奶', purchase: '2026-06-10', content: '购买牛奶保质期内出现结块', amount: 45.00, status: '已转办', evidence: 5, hasEv: 1, overdue: 1, returned: 0, returnReason: null, exception: '逾期未处理超过办理时限', assigned: '质量部', registrarId: userIdMap.registrar, supervisorId: userIdMap.supervisor, reviewerId: null, regTime: new Date('2026-06-11T09:00:00'), verTime: new Date('2026-06-12T10:00:00'), arcTime: null, deadline: overdueDeadline, remark: '逾期样例：已超过办理期限', batchRow: 4, batchSuccess: true, audits: [{ user: userIdMap.registrar, uname: 'registrar', action: '批量导入创建', oldS: null, newS: '待分派', detail: '通过批量导入创建投诉工单' }, { user: userIdMap.supervisor, uname: 'supervisor', action: '转办办理', oldS: '待分派', newS: '已转办', detail: '转办质量部检测' }, { user: null, uname: 'system', action: '系统标记', oldS: '已转办', newS: '已转办', detail: '系统自动标记为逾期工单' }] },
    { no: 'TS20260617005', name: '孙志强', phone: '13800138005', type: '质量问题', product: '冰鲜三文鱼', purchase: '2026-06-16', content: '三文鱼不新鲜有异味', amount: 168.00, status: '待分派', evidence: 0, hasEv: 0, overdue: 0, returned: 1, returnReason: '缺少购买凭证和商品照片，无法核实，请补充', exception: '退回补正', assigned: null, registrarId: userIdMap.registrar, supervisorId: null, reviewerId: null, regTime: null, verTime: null, arcTime: null, deadline: deadline, remark: '退回补正样例：无证据', batchRow: 5, batchSuccess: true, audits: [{ user: userIdMap.registrar, uname: 'registrar', action: '批量导入创建', oldS: null, newS: '待分派', detail: '通过批量导入创建投诉工单' }, { user: userIdMap.supervisor, uname: 'supervisor', action: '退回补正', oldS: '待分派', newS: '待分派', detail: '缺少购买凭证和商品照片，无法核实，请补正后重新提交' }] },
    { no: 'TS20260617006', name: '周美玲', phone: '13800138006', type: '价格问题', product: '进口牛肉', purchase: '2026-06-15', content: '标价与实际结算价不符', amount: 120.00, status: '待分派', evidence: 4, hasEv: 1, overdue: 0, returned: 0, returnReason: null, exception: '状态冲突：审核与登记状态不一致', assigned: null, registrarId: userIdMap.registrar, supervisorId: null, reviewerId: null, regTime: now, verTime: null, arcTime: null, deadline: deadline, remark: '状态冲突样例', batchRow: 6, batchSuccess: true, audits: [{ user: userIdMap.registrar, uname: 'registrar', action: '批量导入创建', oldS: null, newS: '待分派', detail: '通过批量导入创建投诉工单' }, { user: userIdMap.supervisor, uname: 'supervisor', action: '尝试办理', oldS: '待分派', newS: '待分派', detail: '检测到状态冲突：登记已完成但核验未开始，请先确认补正信息' }] },
    { no: 'TS20260617007', name: '吴海涛', phone: '13800138007', type: '异物问题', product: '散装水饺', purchase: '2026-06-14', content: '水饺中发现异物', amount: 35.00, status: '已回访', evidence: 6, hasEv: 1, overdue: 0, returned: 1, returnReason: '异物照片清晰度不足', exception: null, assigned: '供应商调查组', registrarId: userIdMap.registrar, supervisorId: userIdMap.supervisor, reviewerId: userIdMap.reviewer, regTime: now, verTime: new Date('2026-06-17T11:00:00'), arcTime: new Date('2026-06-17T15:30:00'), deadline: deadline, remark: '退回补正后完成归档', batchRow: 7, batchSuccess: true, audits: [{ user: userIdMap.registrar, uname: 'registrar', action: '批量导入创建', oldS: null, newS: '待分派', detail: '通过批量导入创建投诉工单' }, { user: userIdMap.supervisor, uname: 'supervisor', action: '退回补正', oldS: '待分派', newS: '待分派', detail: '异物照片清晰度不足，请重新拍摄' }, { user: userIdMap.registrar, uname: 'registrar', action: '补正完成', oldS: '待分派', newS: '待分派', detail: '已重新上传清晰照片' }, { user: userIdMap.supervisor, uname: 'supervisor', action: '办理通过', oldS: '待分派', newS: '已转办', detail: '证据齐全，转办调查组' }, { user: userIdMap.reviewer, uname: 'reviewer', action: '回访归档', oldS: '已转办', newS: '已回访', detail: '客户已收到退款，归档完成' }] },
    { no: 'TS20260617008', name: '郑晓燕', phone: '13800138008', type: '配送问题', product: '外卖配送', purchase: '2026-06-16', content: '配送超时2小时，商品变质', amount: 200.00, status: '已转办', evidence: 2, hasEv: 1, overdue: 0, returned: 0, returnReason: null, exception: null, assigned: '物流组', registrarId: userIdMap.registrar, supervisorId: userIdMap.supervisor, reviewerId: null, regTime: now, verTime: new Date('2026-06-17T13:00:00'), arcTime: null, deadline: deadline, remark: '正常流程办理中', batchRow: 8, batchSuccess: true, audits: [{ user: userIdMap.registrar, uname: 'registrar', action: '批量导入创建', oldS: null, newS: '待分派', detail: '通过批量导入创建投诉工单' }, { user: userIdMap.supervisor, uname: 'supervisor', action: '办理中', oldS: '待分派', newS: '已转办', detail: '联系物流核实配送记录' }] },
    { no: 'TS20260617009', name: '马超', phone: '13800138009', type: '质量问题', product: '活虾', purchase: '2026-06-16', content: '虾死亡数量过多', amount: 95.00, status: '待分派', evidence: 2, hasEv: 1, overdue: 0, returned: 0, returnReason: null, exception: null, assigned: null, registrarId: userIdMap.registrar, supervisorId: null, reviewerId: null, regTime: now, verTime: null, arcTime: null, deadline: deadline, remark: '正常待分派', batchRow: 9, batchSuccess: true, audits: [{ user: userIdMap.registrar, uname: 'registrar', action: '批量导入创建', oldS: null, newS: '待分派', detail: '通过批量导入创建投诉工单' }] },
    { no: 'TS20260617010', name: '林小芳', phone: '13800138010', type: '退款问题', product: '充值卡消费', purchase: '2026-06-12', content: '退款迟迟未到账', amount: 500.00, status: '已回访', evidence: 3, hasEv: 1, overdue: 0, returned: 0, returnReason: null, exception: null, assigned: '财务组', registrarId: userIdMap.registrar, supervisorId: userIdMap.supervisor, reviewerId: userIdMap.reviewer, regTime: new Date('2026-06-13T10:00:00'), verTime: new Date('2026-06-14T14:00:00'), arcTime: new Date('2026-06-15T16:00:00'), deadline: new Date('2026-06-18T18:00:00'), remark: '历史归档工单', batchRow: 10, batchSuccess: true, audits: [{ user: userIdMap.registrar, uname: 'registrar', action: '批量导入创建', oldS: null, newS: '待分派', detail: '通过批量导入创建投诉工单' }, { user: userIdMap.supervisor, uname: 'supervisor', action: '办理通过', oldS: '待分派', newS: '已转办', detail: '财务核实退款' }, { user: userIdMap.reviewer, uname: 'reviewer', action: '回访归档', oldS: '已转办', newS: '已回访', detail: '退款已到账，客户确认收到' }] }
  ];

  complaintsData.forEach(c => {
    const info = insertComplaint.run(c.no, c.name, c.phone, c.type, c.product, c.purchase, c.content, c.amount, c.status, c.evidence, c.hasEv, c.overdue, c.returned, c.returnReason, c.exception, c.assigned, c.registrarId, c.supervisorId, c.reviewerId, c.regTime ? c.regTime.toISOString() : null, c.verTime ? c.verTime.toISOString() : null, c.arcTime ? c.arcTime.toISOString() : null, c.deadline ? c.deadline.toISOString() : null, c.remark, batchId);
    const complaintId = info.lastInsertRowid;
    c.audits.forEach(a => { insertAudit.run(complaintId, a.user, a.uname, a.action, a.oldS, a.newS, a.detail); });
    insertBatchDetail.run(batchId, c.batchRow, c.batchSuccess ? 1 : 0, null, complaintId, JSON.stringify({ complaint_no: c.no, customer_name: c.name }));
  });

  const failedRows = [
    { row: 11, error: '顾客手机号格式不正确（11位数字）', data: JSON.stringify({ customer_name: '测试失败1', customer_phone: '123' }) },
    { row: 12, error: '投诉内容为空，必填项缺失', data: JSON.stringify({ customer_name: '测试失败2', customer_phone: '13900139000', complaint_content: '' }) }
  ];
  failedRows.forEach(r => { insertBatchDetail.run(batchId, r.row, 0, r.error, null, r.data); });

  db._save();

  console.log('种子数据初始化完成！');
  console.log('演示账号：');
  console.log('  投诉登记员: registrar / 123456');
  console.log('  投诉审核主管: supervisor / 123456');
  console.log('  生鲜超市复核负责人: reviewer / 123456');
}

if (require.main === module) {
  seed().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1); });
}

module.exports = { seed };

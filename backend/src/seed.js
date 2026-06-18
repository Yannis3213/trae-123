const bcrypt = require('bcryptjs');
const { db, initTables } = require('./db');

function seed() {
  initTables();

  const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get();
  if (userCount.count > 0) {
    console.log('种子数据已存在，跳过初始化');
    return;
  }

  const now = new Date().toISOString();

  const salt = bcrypt.genSaltSync(10);
  const hash = bcrypt.hashSync('123456', salt);

  const insertUser = db.prepare(`
    INSERT OR IGNORE INTO users (username, password_hash, display_name, role, community, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const users = [
    ['community1', hash, '张社工', '社区专干', '阳光社区', now, now],
    ['community2', hash, '李社工', '社区专干', '和平社区', now, now],
    ['street1', hash, '王科员', '街道科员', '民政科', now, now],
    ['leader1', hash, '赵主任', '分管领导', '街道办', now, now],
  ];
  for (const u of users) insertUser.run(...u);

  const insertActivity = db.prepare(`
    INSERT OR IGNORE INTO volunteer_activities (id, title, description, activity_date, location, organizer, status, created_by, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const activities = [
    [1, '社区环境清洁志愿活动', '组织社区居民参与环境卫生清洁，共建美好家园', '2026-06-10', '阳光社区广场', '阳光社区居委会', '已结束', 1, now, now],
    [2, '关爱老人志愿服务', '走访社区独居老人，提供生活帮助和精神慰藉', '2026-06-15', '和平社区活动中心', '和平社区居委会', '进行中', 2, now, now],
    [3, '文明交通劝导志愿活动', '在主要路口进行文明交通劝导，提升市民交通安全意识', '2026-06-20', '人民路与建设路交叉口', '街道办事处', '招募中', 3, now, now],
  ];
  for (const a of activities) insertActivity.run(...a);

  const insertRegistration = db.prepare(`
    INSERT OR IGNORE INTO registration_reviews (id, activity_id, volunteer_name, volunteer_phone, status, review_remark, reviewed_by, reviewed_at, created_by, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const registrations = [
    [1, 1, '陈志远', '13800001001', '已通过', '符合条件', 3, now, 1, now, now],
    [2, 1, '刘美华', '13800001002', '已通过', '符合条件', 3, now, 1, now, now],
    [3, 1, '孙建国', '13800001003', '已拒绝', '时间冲突', 3, now, 1, now, now],
    [4, 2, '周小芳', '13800001004', '已通过', '符合条件', 3, now, 2, now, now],
    [5, 2, '吴大伟', '13800001005', '待审核', null, null, null, 2, now, now],
    [6, 3, '郑明辉', '13800001006', '待审核', null, null, null, 2, now, now],
  ];
  for (const r of registrations) insertRegistration.run(...r);

  const insertVoucher = db.prepare(`
    INSERT OR IGNORE INTO volunteer_service_vouchers
    (id, activity_id, registration_id, volunteer_name, volunteer_id_number, service_hours, service_date, status, exception_reason, correction_note, corrected_by, corrected_at, processed_by, processed_at, reviewed_by, reviewed_at, created_by, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const vouchers = [
    [1,  1, 1, '陈志远', '320102199001011234', 4.0, '2026-06-10', '待确认', null, null, null, null, null, null, null, null, 1, now, now],
    [2,  1, 2, '刘美华', '320102199205052345', 3.5, '2026-06-10', '待确认', null, null, null, null, null, null, null, null, 1, now, now],
    [3,  1, null, '张伟', '320102198803033456', 2.0, '2026-06-10', '异常', '缺材料', null, null, null, null, null, null, null, 1, now, now],
    [4,  2, 4, '周小芳', '320102199506064567', 5.0, '2026-06-15', '异常', '缺材料', null, null, null, null, null, null, null, 2, now, now],
    [5,  2, null, '何丽萍', '320102199107075678', 3.0, '2026-06-15', '异常', '缺材料', null, null, null, null, null, null, null, 2, now, now],
    [6,  1, null, '马国强', '320102198512126789', 4.0, '2026-06-10', '异常', '逾期', null, null, null, null, null, null, null, 1, now, now],
    [7,  2, null, '林小红', '320102199309097890', 2.5, '2026-06-15', '异常', '逾期', null, null, null, null, null, null, null, 2, now, now],
    [8,  1, null, '黄志明', '320102198708088901', 6.0, '2026-06-10', '异常', '逾期', null, null, null, null, null, null, null, 1, now, now],
    [9,  1, null, '杨秀英', '320102199204049012', 3.0, '2026-06-10', '已退回', '信息不完整', null, null, null, 3, now, 4, now, 1, now, now],
    [10, 2, null, '徐海波', '320102198606061123', 4.5, '2026-06-15', '已退回', '信息不完整', null, null, null, 3, now, 4, now, 2, now, now],
    [11, 1, null, '罗小明', '320102199410102234', 3.0, '2026-06-10', '异常', '并发冲突', null, null, null, null, null, null, null, 1, now, now],
    [12, 2, null, '谢丽丽', '320102199312123345', 2.0, '2026-06-15', '异常', '并发冲突', null, null, null, null, null, null, null, 2, now, now],
    [13, 1, null, '钱学森', '320102199104044456', 4.0, '2026-06-10', '已补正', null, '已补充身份证复印件和服务照片', 1, now, null, null, null, null, 1, now, now],
    [14, 1, null, '邓小华', '320102198902025567', 5.0, '2026-06-10', '已办理', null, null, null, null, 3, now, null, null, 1, now, now],
    [15, 2, null, '曹明远', '320102199208086678', 3.5, '2026-06-15', '已办理', null, null, null, null, 3, now, null, null, 2, now, now],
    [16, 1, null, '韩冰', '320102199306067789', 6.0, '2026-06-10', '已复核', null, null, null, null, 3, now, 4, now, 1, now, now],
  ];
  for (const v of vouchers) insertVoucher.run(...v);

  const insertAudit = db.prepare(`
    INSERT OR IGNORE INTO voucher_audit_trail (id, voucher_id, action, old_status, new_status, operator_id, operator_name, operator_role, remark, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const audits = [
    [1,  1, '创建', null, '待确认', 1, '张社工', '社区专干', '创建志愿服务单', now],
    [2,  2, '创建', null, '待确认', 1, '张社工', '社区专干', '创建志愿服务单', now],
    [3,  3, '创建', null, '待确认', 1, '张社工', '社区专干', '创建志愿服务单', now],
    [4,  3, '标记异常', '待确认', '异常', 3, '王科员', '街道科员', '发现缺少必要材料', now],
    [5,  4, '创建', null, '待确认', 2, '李社工', '社区专干', '创建志愿服务单', now],
    [6,  4, '标记异常', '待确认', '异常', 3, '王科员', '街道科员', '发现缺少必要材料', now],
    [7,  5, '创建', null, '待确认', 2, '李社工', '社区专干', '创建志愿服务单', now],
    [8,  5, '标记异常', '待确认', '异常', 3, '王科员', '街道科员', '发现缺少必要材料', now],
    [9,  6, '创建', null, '待确认', 1, '张社工', '社区专干', '创建志愿服务单', now],
    [10, 6, '标记异常', '待确认', '异常', 3, '王科员', '街道科员', '服务单提交逾期', now],
    [11, 7, '创建', null, '待确认', 2, '李社工', '社区专干', '创建志愿服务单', now],
    [12, 7, '标记异常', '待确认', '异常', 3, '王科员', '街道科员', '服务单提交逾期', now],
    [13, 8, '创建', null, '待确认', 1, '张社工', '社区专干', '创建志愿服务单', now],
    [14, 8, '标记异常', '待确认', '异常', 3, '王科员', '街道科员', '服务单提交逾期', now],
    [15, 9, '创建', null, '待确认', 1, '张社工', '社区专干', '创建志愿服务单', now],
    [16, 9, '办理', '待确认', '已办理', 3, '王科员', '街道科员', '审核办理', now],
    [17, 9, '复核退回', '已办理', '已退回', 4, '赵主任', '分管领导', '信息不完整，退回补正', now],
    [18, 10, '创建', null, '待确认', 2, '李社工', '社区专干', '创建志愿服务单', now],
    [19, 10, '办理', '待确认', '已办理', 3, '王科员', '街道科员', '审核办理', now],
    [20, 10, '复核退回', '已办理', '已退回', 4, '赵主任', '分管领导', '信息不完整，退回补正', now],
    [21, 11, '创建', null, '待确认', 1, '张社工', '社区专干', '创建志愿服务单', now],
    [22, 11, '标记异常', '待确认', '异常', 3, '王科员', '街道科员', '检测到并发修改冲突', now],
    [23, 12, '创建', null, '待确认', 2, '李社工', '社区专干', '创建志愿服务单', now],
    [24, 12, '标记异常', '待确认', '异常', 3, '王科员', '街道科员', '检测到并发修改冲突', now],
    [25, 13, '创建', null, '待确认', 1, '张社工', '社区专干', '创建志愿服务单', now],
    [26, 13, '标记异常', '待确认', '异常', 3, '王科员', '街道科员', '缺少材料', now],
    [27, 13, '补正', '异常', '已补正', 1, '张社工', '社区专干', '已补充身份证复印件和服务照片', now],
    [28, 14, '创建', null, '待确认', 1, '张社工', '社区专干', '创建志愿服务单', now],
    [29, 14, '办理', '待确认', '已办理', 3, '王科员', '街道科员', '审核办理通过', now],
    [30, 15, '创建', null, '待确认', 2, '李社工', '社区专干', '创建志愿服务单', now],
    [31, 15, '办理', '待确认', '已办理', 3, '王科员', '街道科员', '审核办理通过', now],
    [32, 16, '创建', null, '待确认', 1, '张社工', '社区专干', '创建志愿服务单', now],
    [33, 16, '办理', '待确认', '已办理', 3, '王科员', '街道科员', '审核办理通过', now],
    [34, 16, '复核通过', '已办理', '已复核', 4, '赵主任', '分管领导', '复核通过', now],
  ];
  for (const a of audits) insertAudit.run(...a);

  const insertBatchRecord = db.prepare(`
    INSERT OR IGNORE INTO batch_import_records
    (id, batch_id, file_name, total_count, success_count, fail_count, conflict_count, overwrite_count, new_count, status, created_by, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertBatchRecord.run(1, 'batch-20260619-001', '志愿服务单导入_20260619.xlsx', 5, 3, 1, 1, 1, 2, '部分成功', 1, now, now);

  const insertBatchDetail = db.prepare(`
    INSERT OR IGNORE INTO batch_import_details
    (id, batch_id, row_number, voucher_data, volunteer_name, volunteer_id_number, import_type, status, failure_reason, retry_count, last_retry_at, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const batchDetails = [
    [1, 'batch-20260619-001', 1, JSON.stringify({activity_id:1, volunteer_name:'赵新建', volunteer_id_number:'320102199501011111', service_hours:3, service_date:'2026-06-10'}), '赵新建', '320102199501011111', '新增', '成功', null, 0, null, now, now],
    [2, 'batch-20260619-001', 2, JSON.stringify({activity_id:2, volunteer_name:'孙丽芳', volunteer_id_number:'320102199302022222', service_hours:4, service_date:'2026-06-15'}), '孙丽芳', '320102199302022222', '新增', '成功', null, 0, null, now, now],
    [3, 'batch-20260619-001', 3, JSON.stringify({activity_id:1, volunteer_name:'陈志远', volunteer_id_number:'320102199001011234', service_hours:5, service_date:'2026-06-10'}), '陈志远', '320102199001011234', '覆盖', '成功', null, 0, null, now, now],
    [4, 'batch-20260619-001', 4, JSON.stringify({activity_id:2, volunteer_name:'周小芳', volunteer_id_number:'320102199506064567', service_hours:6, service_date:'2026-06-15'}), '周小芳', '320102199506064567', '冲突', '失败', '检测到并发修改，数据已被其他用户更改', 0, null, now, now],
    [5, 'batch-20260619-001', 5, JSON.stringify({activity_id:3, volunteer_name:'冯大力', volunteer_id_number:'320102198804043333', service_hours:2, service_date:'2026-06-20'}), '冯大力', '320102198804043333', '新增', '失败', '活动不存在或未开始', 1, now, now, now],
  ];
  for (const d of batchDetails) insertBatchDetail.run(...d);

  const insertAttachment = db.prepare(`
    INSERT OR IGNORE INTO voucher_attachments (id, voucher_id, file_name, file_path, file_type, file_size, uploaded_by, uploaded_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const attachments = [
    [1, 3, '身份证复印件.jpg', './uploads/身份证复印件_3.jpg', 'image/jpeg', 102400, 1, now],
    [2, 3, '服务照片.png', './uploads/服务照片_3.png', 'image/png', 204800, 1, now],
    [3, 13, '身份证复印件_补正.jpg', './uploads/身份证复印件_补正_13.jpg', 'image/jpeg', 98000, 1, now],
    [4, 13, '服务照片_补正.png', './uploads/服务照片_补正_13.png', 'image/png', 185000, 1, now],
    [5, 14, '服务确认书.pdf', './uploads/服务确认书_14.pdf', 'application/pdf', 51200, 1, now],
    [6, 16, '复核通过通知书.pdf', './uploads/复核通过通知书_16.pdf', 'application/pdf', 45000, 4, now],
  ];
  for (const a of attachments) insertAttachment.run(...a);

  console.log('种子数据初始化完成');
}

if (require.main === module) {
  seed();
}

module.exports = seed;

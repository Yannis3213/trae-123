const { initDb, queryOne, run } = require('./db');

async function seed() {
  await initDb();

  run('DELETE FROM appeals');
  run('DELETE FROM audit_trails');
  run('DELETE FROM attachments');
  run('DELETE FROM care_plan_items');
  run('DELETE FROM care_plans');
  run('DELETE FROM users');

  const users = [
    { username: 'registrar', password: '123456', name: '李护理员', role: 'registrar', department: '护理部' },
    { username: 'supervisor', password: '123456', name: '王护士长', role: 'supervisor', department: '护理部' },
    { username: 'reviewer', password: '123456', name: '张主任', role: 'reviewer', department: '院办' },
    { username: 'admin', password: '123456', name: '系统管理员', role: 'admin', department: '信息科' },
  ];

  const userIds = {};
  users.forEach(u => {
    const info = run(
      'INSERT INTO users (username, password, name, role, department) VALUES (?, ?, ?, ?, ?)',
      [u.username, u.password, u.name, u.role, u.department]
    );
    userIds[u.username] = info.lastInsertRowid;
  });

  const now = new Date().toISOString();
  const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString();

  const demoPlans = [
    {
      plan_no: 'CP-2024-0001',
      resident_name: '陈桂芳',
      resident_gender: '女',
      resident_age: 78,
      room_no: '301',
      bed_no: 'A',
      admission_date: '2024-03-15',
      admission_assessment_id: 'AA-2024-0123',
      nursing_level: '三级护理',
      primary_diagnosis: '高血压、糖尿病',
      allergies: '青霉素过敏',
      status: 'pending_verification',
      fail_reason: null,
      created_by: userIds.registrar,
      created_at: daysAgo(2),
      verified_by: null,
      verified_at: null,
      reviewed_by: null,
      reviewed_at: null,
      items: [
        { item_name: '血压监测', item_type: '监测', frequency: '每日2次', dosage: '', status: 'pending' },
        { item_name: '二甲双胍', item_type: '用药', frequency: '每日2次', dosage: '0.5g', status: 'pending' },
        { item_name: '血糖监测', item_type: '监测', frequency: '每日1次', dosage: '', status: 'pending' },
      ],
    },
    {
      plan_no: 'CP-2024-0002',
      resident_name: '王建国',
      resident_gender: '男',
      resident_age: 82,
      room_no: '205',
      bed_no: 'B',
      admission_date: '2024-01-20',
      admission_assessment_id: 'AA-2024-0045',
      nursing_level: '一级护理',
      primary_diagnosis: '脑梗塞后遗症、冠心病',
      allergies: '无',
      status: 'verification_failed',
      fail_reason: '护理措施与入住评估不符，缺少康复训练项目；用药剂量需核对',
      created_by: userIds.registrar,
      created_at: daysAgo(5),
      verified_by: userIds.supervisor,
      verified_at: daysAgo(3),
      reviewed_by: null,
      reviewed_at: null,
      items: [
        { item_name: '心电监护', item_type: '监测', frequency: '持续', dosage: '', status: 'failed', fail_reason: '监测频率未明确' },
        { item_name: '阿司匹林肠溶片', item_type: '用药', frequency: '每日1次', dosage: '100mg', status: 'failed', fail_reason: '需确认是否与其他药物冲突' },
        { item_name: '肢体康复训练', item_type: '康复', frequency: '缺失', dosage: '', status: 'failed', fail_reason: '缺少康复训练计划' },
      ],
    },
    {
      plan_no: 'CP-2024-0003',
      resident_name: '刘秀英',
      resident_gender: '女',
      resident_age: 75,
      room_no: '108',
      bed_no: 'A',
      admission_date: '2024-02-10',
      admission_assessment_id: 'AA-2024-0078',
      nursing_level: '二级护理',
      primary_diagnosis: '骨质疏松、关节炎',
      allergies: '磺胺类药物过敏',
      status: 'verification_completed',
      fail_reason: null,
      created_by: userIds.registrar,
      created_at: daysAgo(10),
      verified_by: userIds.supervisor,
      verified_at: daysAgo(8),
      reviewed_by: userIds.reviewer,
      reviewed_at: daysAgo(6),
      items: [
        { item_name: '钙片补充', item_type: '用药', frequency: '每日1次', dosage: '600mg', status: 'completed' },
        { item_name: '关节活动训练', item_type: '康复', frequency: '每日2次', dosage: '', status: 'completed' },
        { item_name: '防跌倒护理', item_type: '护理', frequency: '持续', dosage: '', status: 'completed' },
      ],
    },
    {
      plan_no: 'CP-2024-0004',
      resident_name: '赵德胜',
      resident_gender: '男',
      resident_age: 85,
      room_no: '402',
      bed_no: 'A',
      admission_date: '2023-12-01',
      admission_assessment_id: 'AA-2023-0234',
      nursing_level: '特护',
      primary_diagnosis: '阿尔茨海默病、高血压、糖尿病',
      allergies: '无',
      status: 'pending_verification',
      fail_reason: null,
      created_by: userIds.registrar,
      created_at: daysAgo(1),
      verified_by: null,
      verified_at: null,
      reviewed_by: null,
      reviewed_at: null,
      items: [
        { item_name: '认知训练', item_type: '康复', frequency: '每日2次', dosage: '', status: 'pending' },
        { item_name: '美金刚', item_type: '用药', frequency: '每日2次', dosage: '10mg', status: 'pending' },
        { item_name: '防走失监护', item_type: '护理', frequency: '24小时', dosage: '', status: 'pending' },
        { item_name: '血糖监测', item_type: '监测', frequency: '每日2次', dosage: '', status: 'pending' },
        { item_name: '血压监测', item_type: '监测', frequency: '每日2次', dosage: '', status: 'pending' },
      ],
    },
  ];

  const planIds = {};

  demoPlans.forEach(plan => {
    const info = run(
      `INSERT INTO care_plans (
        plan_no, resident_name, resident_gender, resident_age,
        room_no, bed_no, admission_date, admission_assessment_id,
        nursing_level, primary_diagnosis, allergies, status,
        fail_reason, created_by, created_at, verified_by, verified_at,
        reviewed_by, reviewed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        plan.plan_no, plan.resident_name, plan.resident_gender, plan.resident_age,
        plan.room_no, plan.bed_no, plan.admission_date, plan.admission_assessment_id,
        plan.nursing_level, plan.primary_diagnosis, plan.allergies, plan.status,
        plan.fail_reason || '', plan.created_by, plan.created_at, plan.verified_by, plan.verified_at,
        plan.reviewed_by, plan.reviewed_at
      ]
    );
    const planId = info.lastInsertRowid;
    planIds[plan.plan_no] = planId;

    plan.items.forEach(item => {
      run(
        'INSERT INTO care_plan_items (care_plan_id, item_name, item_type, frequency, dosage, notes, status, fail_reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [planId, item.item_name, item.item_type || '', item.frequency || '', item.dosage || '', item.notes || '', item.status, item.fail_reason || '']
      );
    });

    run(
      `INSERT INTO audit_trails (
        care_plan_id, action, status_from, status_to,
        user_id, user_name, user_role, reason, remark
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [planId, 'create', null, 'pending_verification', userIds.registrar, '李护理员', 'registrar', '创单', '护理计划单创建']
    );

    if (plan.status === 'verification_failed') {
      run(
        `INSERT INTO audit_trails (
          care_plan_id, action, status_from, status_to,
          user_id, user_name, user_role, reason, remark
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [planId, 'verify_fail', 'pending_verification', 'verification_failed', userIds.supervisor, '王护士长', 'supervisor', plan.fail_reason, '核验不通过']
      );
    }

    if (plan.status === 'verification_completed') {
      run(
        `INSERT INTO audit_trails (
          care_plan_id, action, status_from, status_to,
          user_id, user_name, user_role, reason, remark
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [planId, 'verify_pass', 'pending_verification', 'verifying', userIds.supervisor, '王护士长', 'supervisor', '核验通过', '进入复核阶段']
      );
      run(
        `INSERT INTO audit_trails (
          care_plan_id, action, status_from, status_to,
          user_id, user_name, user_role, reason, remark
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [planId, 'review_pass', 'verifying', 'verification_completed', userIds.reviewer, '张主任', 'reviewer', '复核通过', '归档完成']
      );
    }

    const attachmentsData = [
      { filename: `admission_${plan.plan_no}.pdf`, original_name: `入住评估报告_${plan.resident_name}.pdf`, file_type: 'application/pdf', file_size: 102400 + planId * 500, source: 'admission_assessment', uploaded_by: userIds.registrar, uploaded_at: plan.created_at },
      { filename: `careplan_${plan.plan_no}.pdf`, original_name: `护理计划单_${plan.resident_name}.pdf`, file_type: 'application/pdf', file_size: 204800 + planId * 600, source: 'care_plan', uploaded_by: userIds.registrar, uploaded_at: plan.created_at },
    ];
    if (plan.status === 'verification_completed') {
      attachmentsData.push({ filename: `family_${plan.plan_no}.jpg`, original_name: `家属确认签字_${plan.resident_name}.jpg`, file_type: 'image/jpeg', file_size: 512000 + planId * 1000, source: 'family_confirmation', uploaded_by: userIds.reviewer, uploaded_at: plan.reviewed_at });
    }
    attachmentsData.forEach(att => {
      run(
        `INSERT INTO attachments (
          care_plan_id, filename, original_name, file_type, file_size,
          source, uploaded_by, uploaded_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [planId, att.filename, att.original_name, att.file_type, att.file_size, att.source, att.uploaded_by, att.uploaded_at]
      );
    });
  });

  const appealCarePlanId = planIds['CP-2024-0002'];
  run(
    `INSERT INTO appeals (
      care_plan_id, appeal_no, status, submitter_id, submitter_name,
      appeal_reason, handler_id, handler_name, handle_remark,
      correction_content, submitted_at, handled_at, resubmitted_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      appealCarePlanId, 'AP-2024-0001', 'pending_correction',
      userIds.registrar, '李护理员',
      '康复训练项目已补充，请重新核验',
      userIds.supervisor, '王护士长',
      '请补充具体康复训练内容和频次',
      null,
      daysAgo(3), daysAgo(2), null
    ]
  );

  run(
    `INSERT INTO audit_trails (
      care_plan_id, action, status_from, status_to,
      user_id, user_name, user_role, reason, remark
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [appealCarePlanId, 'appeal_submit', 'verification_failed', 'verification_failed', userIds.registrar, '李护理员', 'registrar', '异常申诉提交', '康复训练项目已补充，请重新核验']
  );
  run(
    `INSERT INTO audit_trails (
      care_plan_id, action, status_from, status_to,
      user_id, user_name, user_role, reason, remark
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [appealCarePlanId, 'appeal_reject_correction', 'verification_failed', 'verification_failed', userIds.supervisor, '王护士长', 'supervisor', '驳回补正', '请补充具体康复训练内容和频次']
  );

  console.log('Seed data inserted successfully!');
  console.log('Demo accounts:');
  console.log('  护理计划登记员: registrar / 123456');
  console.log('  护理计划审核主管: supervisor / 123456');
  console.log('  养老护理院复核负责人: reviewer / 123456');
  console.log('  系统管理员: admin / 123456');
  console.log('Care plans seeded: 4 (四类演示数据: 待核验、核验失败、核验完成、复杂病例)');
}

if (require.main === module) {
  seed().catch(console.error);
}

module.exports = { seed };

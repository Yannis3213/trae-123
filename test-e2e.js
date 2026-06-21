const BASE_URL = 'http://localhost:8001/api';

const USERS = {
  registrar: { username: 'registrar', password: '123456' },
  supervisor: { username: 'supervisor', password: '123456' },
  reviewer: { username: 'reviewer', password: '123456' },
  admin: { username: 'admin', password: '123456' },
};

const EXPECTED_SCOPE = {
  registrar: ['pending_verification', 'verification_failed'],
  supervisor: ['pending_verification', 'verification_failed', 'verifying'],
  reviewer: ['verifying', 'verification_completed'],
  admin: ['pending_verification', 'verifying', 'verification_failed', 'verification_completed'],
};

const EXPECTED_APPEAL_SCOPE = {
  registrar: ['submitted', 'pending_correction', 'resubmitted'],
  supervisor: ['submitted', 'accepted', 'pending_correction', 'resubmitted', 'completed'],
  reviewer: ['submitted', 'accepted', 'pending_correction', 'resubmitted', 'completed'],
  admin: ['submitted', 'accepted', 'pending_correction', 'resubmitted', 'completed', 'rejected'],
};

const tokens = {};
let allPassed = true;

async function login(role) {
  const res = await fetch(`${BASE_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(USERS[role]),
  });
  const data = await res.json();
  if (!data.token) throw new Error(`${role} login failed: ${JSON.stringify(data)}`);
  tokens[role] = data.token;
  console.log(`✅ ${role} login success (user: ${data.user.name})`);
}

async function request(role, path, options = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${tokens[role]}`,
      ...(options.headers || {}),
    },
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

function check(cond, msg) {
  if (cond) {
    console.log(`  ✅ ${msg}`);
  } else {
    console.log(`  ❌ ${msg}`);
    allPassed = false;
  }
}

async function testCarePlansList() {
  console.log('\n=== 测试：护理计划单列表 - 按角色状态范围约束 ===');
  for (const role of Object.keys(USERS)) {
    const { status, data } = await request(role, '/care-plans');
    check(status === 200, `${role} 列表接口状态 200`);
    check(data.role_scope.role === role, `${role} 返回 role_scope.role 正确`);
    check(
      JSON.stringify(data.role_scope.allowed_statuses.sort()) === JSON.stringify(EXPECTED_SCOPE[role].sort()),
      `${role} 允许状态范围正确: ${data.role_scope.allowed_statuses.join(',')}`
    );
    check(data.stats !== undefined, `${role} 返回 stats`);
    check(data.list !== undefined, `${role} 返回 list`);
    for (const plan of data.list || []) {
      check(
        EXPECTED_SCOPE[role].includes(plan.status),
        `${role} 列表中 ${plan.plan_no} 状态 ${plan.status} 在允许范围内`
      );
    }
  }
}

async function testAppealsList() {
  console.log('\n=== 测试：申诉列表 - 按角色状态范围约束 ===');
  for (const role of Object.keys(USERS)) {
    const { status, data } = await request(role, '/appeals');
    check(status === 200, `${role} 申诉列表状态 200`);
    check(data.role_scope.role === role, `${role} 返回 role_scope.role 正确`);
    check(
      JSON.stringify(data.role_scope.allowed_statuses.sort()) === JSON.stringify(EXPECTED_APPEAL_SCOPE[role].sort()),
      `${role} 申诉允许状态范围正确: ${data.role_scope.allowed_statuses.join(',')}`
    );
    check(data.stats !== undefined, `${role} 申诉返回 stats`);
    for (const appeal of data.list || []) {
      check(
        EXPECTED_APPEAL_SCOPE[role].includes(appeal.status),
        `${role} 申诉列表中 ${appeal.appeal_no} 状态 ${appeal.status} 在允许范围内`
      );
    }
  }
}

async function testCarePlansDetail() {
  console.log('\n=== 测试：护理计划单详情 - 附件分组、审计轨迹、权限口径 ===');
  const { data } = await request('admin', '/care-plans?pageSize=100');
  const plans = data.list || [];
  check(plans.length > 0, 'admin 能看到至少一条数据');

  for (const plan of plans.slice(0, 5)) {
    const res = await request('admin', `/care-plans/${plan.id}`);
    check(res.status === 200, `详情接口 ${plan.plan_no} 状态 200`);
    const d = res.data;
    check(d.plan !== undefined, `${plan.plan_no} 返回 plan`);
    check(d.items.length > 0, `${plan.plan_no} 有护理项目 (${d.items.length})`);
    check(Array.isArray(d.auditTrails), `${plan.plan_no} 返回 auditTrails (${d.auditTrails.length} 条)`);
    check(d.attachments_grouped !== undefined, `${plan.plan_no} 返回 attachments_grouped`);
    check(Array.isArray(d.attachments_grouped.admission_assessment), `${plan.plan_no} 入住评估附件数组存在 (${d.attachments_grouped.admission_assessment?.length || 0})`);
    check(Array.isArray(d.attachments_grouped.care_plan), `${plan.plan_no} 护理计划附件数组存在 (${d.attachments_grouped.care_plan?.length || 0})`);
    check(
      d.attachments_grouped.admission_assessment.length > 0,
      `${plan.plan_no} 入住评估附件数据存在 (入口证据)`
    );
    check(
      d.attachments_grouped.care_plan.length > 0,
      `${plan.plan_no} 护理计划附件数据存在 (过程证据)`
    );
    if (plan.status === 'verification_completed') {
      check(
        d.attachments_grouped.family_confirmation.length > 0,
        `${plan.plan_no} 已归档 → 家属确认附件存在 (${d.attachments_grouped.family_confirmation.length} 个)`
      );
    }
    check(d.permissions !== undefined, `${plan.plan_no} 返回 permissions 对象`);
    check(typeof d.permissions.can_verify === 'boolean', `${plan.plan_no} permissions.can_verify`);
    check(typeof d.permissions.can_review === 'boolean', `${plan.plan_no} permissions.can_review`);
    check(typeof d.permissions.can_correct === 'boolean', `${plan.plan_no} permissions.can_correct`);
    check(typeof d.permissions.can_appeal === 'boolean', `${plan.plan_no} permissions.can_appeal`);
    check(typeof d.permissions.can_batch_verify === 'boolean', `${plan.plan_no} permissions.can_batch_verify`);
    check(d.role_scope !== undefined, `${plan.plan_no} 返回 role_scope`);
  }

  // 越权测试：registrar 看 verification_completed 状态应 403
  const completedPlan = plans.find(p => p.status === 'verification_completed');
  if (completedPlan) {
    const regRes = await request('registrar', `/care-plans/${completedPlan.id}`);
    check(regRes.status === 403, `registrar 访问已归档 ${completedPlan.plan_no} 返回 403 (越权拦截)`);
  } else {
    console.log('  ⚠️  没有已归档的计划单用于越权测试');
  }
}

async function testAuditTrailsAndAppeals() {
  console.log('\n=== 测试：审计轨迹、申诉记录完整性 ===');
  const { data } = await request('admin', '/care-plans?pageSize=100');
  const plans = data.list || [];

  let hasAppealPlan = null;
  for (const plan of plans) {
    const res = await request('admin', `/care-plans/${plan.id}`);
    const d = res.data;

    // 检查每个计划单至少有 create 轨迹
    const hasCreate = d.auditTrails.some(t => t.action === 'create');
    check(hasCreate, `${plan.plan_no} 至少有 create 审计轨迹`);

    // 检查状态流转：带状态流转的轨迹
    const withTransitions = d.auditTrails.filter(t => t.status_from || t.status_to);
    if (plan.status !== 'pending_verification') {
      check(withTransitions.length > 0, `${plan.plan_no} (状态:${plan.status}) 有状态流转轨迹`);
    }

    // 申诉联动
    if (d.appeals && d.appeals.length > 0) {
      hasAppealPlan = plan;
      check(d.appeals.length > 0, `${plan.plan_no} 有申诉记录 (${d.appeals.length})`);
      const hasAppealTrail = d.auditTrails.some(t => t.action.startsWith('appeal_'));
      check(hasAppealTrail, `${plan.plan_no} 有申诉相关审计轨迹`);
    }
  }

  // 申诉列表字段完整性
  const appealRes = await request('admin', '/appeals?pageSize=100');
  check(appealRes.status === 200, '申诉列表接口正常');
  const appeals = appealRes.data.list || [];
  if (appeals.length > 0) {
    const a = appeals[0];
    check(a.submitter_name !== undefined, `申诉 ${a.appeal_no} 有 submitter_name`);
    check(a.handler_name !== undefined, `申诉 ${a.appeal_no} 有 handler_name (可能为空字符串)`);
    check(a.plan_no !== undefined, `申诉 ${a.appeal_no} 关联 plan_no`);
    check(a.plan_status_label !== undefined, `申诉 ${a.appeal_no} 关联 plan_status_label`);
  }
}

async function main() {
  console.log('========== 养老护理院护理计划单系统 - 端到端验证 ==========\n');
  try {
    for (const role of Object.keys(USERS)) {
      await login(role);
    }
    await testCarePlansList();
    await testAppealsList();
    await testCarePlansDetail();
    await testAuditTrailsAndAppeals();
  } catch (e) {
    console.error('\n❌ 测试异常中断:', e.message);
    allPassed = false;
  }
  console.log(`\n========== ${allPassed ? '✅ 全部测试通过' : '❌ 存在失败项'} ==========`);
  process.exit(allPassed ? 0 : 1);
}

main();

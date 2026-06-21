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
const userInfos = {};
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
  userInfos[role] = data.user;
  console.log(`✅ ${role} login success (user: ${data.user.name}, id: ${data.user.id})`);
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

  // rejected 申诉仅 admin 可见
  console.log('\n  --- rejected 申诉越权检查 ---');
  const regRes = await request('registrar', '/appeals?pageSize=100');
  const rejReg = (regRes.data.list || []).filter(a => a.status === 'rejected');
  check(rejReg.length === 0, 'registrar 看不到 rejected 状态申诉');

  const supRes = await request('supervisor', '/appeals?pageSize=100');
  const rejSup = (supRes.data.list || []).filter(a => a.status === 'rejected');
  check(rejSup.length === 0, 'supervisor 看不到 rejected 状态申诉');

  const revRes = await request('reviewer', '/appeals?pageSize=100');
  const rejRev = (revRes.data.list || []).filter(a => a.status === 'rejected');
  check(rejRev.length === 0, 'reviewer 看不到 rejected 状态申诉');

  const admRes = await request('admin', '/appeals?pageSize=100');
  const rejAdm = (admRes.data.list || []).filter(a => a.status === 'rejected');
  check(rejAdm.length >= 1, `admin 可以看到 rejected 状态申诉 (${rejAdm.length})`);

  // registrar 只能看自己提交的
  const regList = regRes.data.list || [];
  const regSelf = regList.every(a => a.submitter_name === userInfos.registrar.name);
  check(regSelf, `registrar 申诉列表中所有申诉 submitter_name 都是 ${userInfos.registrar.name}`);
}

async function testAppealDetailAuth() {
  console.log('\n=== 测试：申诉详情 GET /:id 权限校验 ===');
  const adminAppeals = (await request('admin', '/appeals?pageSize=100')).data.list;
  const rejected = adminAppeals.find(a => a.status === 'rejected');
  const accepted = adminAppeals.find(a => a.status === 'accepted');
  const pending = adminAppeals.find(a => a.status === 'pending_correction');

  if (rejected) {
    const resReg = await request('registrar', `/appeals/${rejected.id}`);
    check(resReg.status === 403, `registrar 访问 rejected 申诉 ${rejected.appeal_no} → 403`);
    const resSup = await request('supervisor', `/appeals/${rejected.id}`);
    check(resSup.status === 403, `supervisor 访问 rejected 申诉 ${rejected.appeal_no} → 403`);
    const resAdm = await request('admin', `/appeals/${rejected.id}`);
    check(resAdm.status === 200, `admin 访问 rejected 申诉 ${rejected.appeal_no} → 200`);
  } else {
    console.log('  ⚠️  没有 rejected 申诉用于测试');
  }

  if (accepted) {
    const resReg = await request('registrar', `/appeals/${accepted.id}`);
    check(resReg.status === 403, `registrar 访问 accepted 申诉 ${accepted.appeal_no} → 403 (不在 allowed scope)`);
  }

  if (pending) {
    const resReg = await request('registrar', `/appeals/${pending.id}`);
    check(resReg.status === 200, `registrar 访问自己的 pending_correction 申诉 ${pending.appeal_no} → 200`);
  }
}

async function testAppealCreateAndResubmitAuth() {
  console.log('\n=== 测试：申诉创建 / 再次提交 权限校验 ===');
  // 找一个 pending_verification 的计划单，发起申诉应失败
  const adminPlans = (await request('admin', '/care-plans?pageSize=100')).data.list;
  const pendingPlan = adminPlans.find(p => p.status === 'pending_verification');
  if (pendingPlan) {
    const res = await request('registrar', '/appeals', {
      method: 'POST',
      body: JSON.stringify({ care_plan_id: pendingPlan.id, appeal_reason: 'test' }),
    });
    check(res.status === 400, `registrar 对 pending_verification 状态计划单发起申诉 → 400 (只有 verification_failed 可申诉)`);
    check(res.data?.error?.includes('核验失败'), `错误信息包含"核验失败": ${res.data?.error}`);
  }

  // 找一个 verification_completed 的计划单，发起申诉应失败
  const completedPlan = adminPlans.find(p => p.status === 'verification_completed');
  if (completedPlan) {
    const res = await request('registrar', '/appeals', {
      method: 'POST',
      body: JSON.stringify({ care_plan_id: completedPlan.id, appeal_reason: 'test' }),
    });
    check(res.status === 400, `registrar 对 verification_completed 状态计划单发起申诉 → 400`);
  }

  // 非 registrar 角色再次提交申诉应失败
  const pendingAppeal = (await request('admin', '/appeals?pageSize=100')).data.list.find(a => a.status === 'pending_correction');
  if (pendingAppeal) {
    const res = await request('supervisor', `/appeals/${pendingAppeal.id}/resubmit`, {
      method: 'POST',
      body: JSON.stringify({ correction_content: 'test' }),
    });
    check(res.status === 403, `supervisor 尝试 resubmit 申诉 → 403 (只有 registrar/admin 有权限)`);
  }
}

async function testCarePlansDetail() {
  console.log('\n=== 测试：护理计划单详情 - 附件分组、审计轨迹、权限口径、appeals 过滤 ===');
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
        `${plan.plan_no} 已归档 → 家属确认附件存在`
      );
    }
    check(d.permissions !== undefined, `${plan.plan_no} 返回 permissions 对象`);
    check(typeof d.permissions.can_verify === 'boolean', `${plan.plan_no} permissions.can_verify`);
    check(d.role_scope !== undefined, `${plan.plan_no} 返回 role_scope`);

    // appeals 按角色过滤：registrar 看不到 rejected，看不到别人的
    if (plan.status === 'verification_failed') {
      const resReg = await request('registrar', `/care-plans/${plan.id}`);
      const regAppeals = resReg.data?.appeals || [];
      const hasRejected = regAppeals.some(a => a.status === 'rejected');
      check(!hasRejected, `${plan.plan_no} registrar 详情中 appeals 无 rejected`);
      const allMine = regAppeals.every(a => a.submitter_id === userInfos.registrar.id);
      check(allMine, `${plan.plan_no} registrar 详情中 appeals 都是自己提交的`);
    }
  }

  // 越权测试
  const completedPlan = plans.find(p => p.status === 'verification_completed');
  if (completedPlan) {
    const regRes = await request('registrar', `/care-plans/${completedPlan.id}`);
    check(regRes.status === 403, `registrar 访问已归档 ${completedPlan.plan_no} 返回 403 (越权拦截)`);
  }
}

async function testAuditTrailsAndAppeals() {
  console.log('\n=== 测试：审计轨迹、申诉记录完整性（6 种申诉状态）===');
  const { data } = await request('admin', '/care-plans?pageSize=100');
  const plans = data.list || [];

  const adminAppeals = (await request('admin', '/appeals?pageSize=100')).data.list;
  const statusSet = new Set(adminAppeals.map(a => a.status));
  const needStatuses = ['submitted', 'accepted', 'pending_correction', 'resubmitted', 'completed', 'rejected'];
  check(
    needStatuses.every(s => statusSet.has(s)),
    `申诉覆盖全部 6 种状态: ${[...statusSet].join(',')}`
  );

  for (const plan of plans) {
    const res = await request('admin', `/care-plans/${plan.id}`);
    const d = res.data;

    const hasCreate = d.auditTrails.some(t => t.action === 'create');
    check(hasCreate, `${plan.plan_no} 至少有 create 审计轨迹`);

    if (plan.status !== 'pending_verification') {
      const withTransitions = d.auditTrails.filter(t => t.status_from || t.status_to);
      check(withTransitions.length > 0, `${plan.plan_no} (状态:${plan.status}) 有状态流转轨迹`);
    }

    if (d.appeals && d.appeals.length > 0) {
      const hasAppealTrail = d.auditTrails.some(t => t.action.startsWith('appeal_'));
      check(hasAppealTrail, `${plan.plan_no} 有申诉相关审计轨迹 (${d.auditTrails.filter(t => t.action.startsWith('appeal_')).length} 条)`);
    }
  }

  // 申诉列表字段
  if (adminAppeals.length > 0) {
    const a = adminAppeals[0];
    check(a.submitter_name !== undefined, `申诉 ${a.appeal_no} 有 submitter_name`);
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
    await testAppealDetailAuth();
    await testAppealCreateAndResubmitAuth();
    await testCarePlansDetail();
    await testAuditTrailsAndAppeals();
  } catch (e) {
    console.error('\n❌ 测试异常中断:', e.message, e.stack);
    allPassed = false;
  }
  console.log(`\n========== ${allPassed ? '✅ 全部测试通过' : '❌ 存在失败项'} ==========`);
  process.exit(allPassed ? 0 : 1);
}

main();

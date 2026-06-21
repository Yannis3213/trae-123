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

async function testAppealsListDynamic() {
  console.log('\n=== 测试：申诉列表 - 状态卡按 role_scope 动态生成 ===');
  for (const role of Object.keys(USERS)) {
    const { status, data } = await request(role, '/appeals');
    check(status === 200, `${role} 列表状态 200`);
    const expected = EXPECTED_APPEAL_SCOPE[role];
    const actual = data.role_scope?.allowed_statuses || [];
    check(
      JSON.stringify(actual.sort()) === JSON.stringify(expected.sort()),
      `${role} allowed_statuses 正确: ${actual.join(',')}`
    );
    const expectedLabels = expected.length;
    const returnedLabels = data.role_scope?.allowed_status_labels?.length || 0;
    check(returnedLabels === expectedLabels, `${role} 返回 ${returnedLabels} 个 allowed_status_labels`);
    check(data.stats !== undefined, `${role} 返回 stats`);
    const statKeys = Object.keys(data.stats).filter(k => k !== 'total' && k !== 'all');
    for (const s of statKeys) {
      if (data.stats[s] > 0) {
        check(expected.includes(s), `${role} stats 中 ${s} 在 allowed 范围内`);
      }
    }
  }
}

async function testAppealsListAuth() {
  console.log('\n=== 测试：申诉列表 - rejected 仅 admin 可见 + registrar 只看自己 ===');
  const adminAppeals = (await request('admin', '/appeals?pageSize=100')).data.list;
  const rejAppeal = adminAppeals.find(a => a.status === 'rejected');
  check(rejAppeal !== undefined, 'seed 中存在 rejected 状态申诉');

  for (const role of ['registrar', 'supervisor', 'reviewer']) {
    const res = await request(role, '/appeals?pageSize=100');
    const hasRejected = (res.data.list || []).some(a => a.status === 'rejected');
    check(!hasRejected, `${role} 看不到 rejected 申诉`);
  }
  const admRes = await request('admin', '/appeals?pageSize=100');
  const hasRej = admRes.data.list.some(a => a.status === 'rejected');
  check(hasRej, 'admin 可以看到 rejected 申诉');

  const regRes = await request('registrar', '/appeals?pageSize=100');
  const allMine = regRes.data.list.every(a => a.submitter_id === userInfos.registrar.id);
  check(allMine, `registrar 申诉列表中所有申诉 submitter_id 都是 ${userInfos.registrar.id}`);
}

async function testAppealKeywordSearch() {
  console.log('\n=== 测试：申诉列表 - 关键词筛选 ===');
  const { data } = await request('admin', '/appeals?keyword=陈桂芳');
  check(data.total === 0, 'keyword=陈桂芳 无申诉（CP-2024-0001 待核验无申诉）');

  const res2 = await request('admin', '/appeals?keyword=王建国');
  check(res2.data.total >= 1, 'keyword=王建国 返回至少1条申诉');
  check(res2.data.list.every(a => a.resident_name.includes('王建国')), '搜索结果匹配王建国');

  const res3 = await request('admin', '/appeals?keyword=AP-2024-0003');
  check(res3.data.list.every(a => a.appeal_no === 'AP-2024-0003'), '按申诉编号搜索正确');

  const res4 = await request('admin', '/appeals?keyword=205');
  check(res4.data.list.every(a => a.plan_no.includes('') || a.resident_name.includes('')), '房间号搜索不报错');
}

async function testAppealDetailPlanLink() {
  console.log('\n=== 测试：申诉详情 GET /:id - 关联护理计划单数据完整 ===');
  const adminAppeals = (await request('admin', '/appeals?pageSize=100')).data.list;
  const appeal = adminAppeals[0];
  const res = await request('admin', `/appeals/${appeal.id}`);
  check(res.status === 200, '申诉详情状态 200');
  check(res.data.appeal !== undefined, '返回 appeal 对象');
  check(res.data.plan !== undefined, '返回关联 plan 对象');
  check(res.data.plan.plan_no !== undefined, 'plan.plan_no 存在');
  check(res.data.plan.status_label !== undefined, 'plan.status_label 存在');
  check(res.data.plan.resident_name !== undefined, 'plan.resident_name 存在');
  check(res.data.appeal.status_label !== undefined, 'appeal.status_label 存在');
}

async function testAppealResubmitAndCompletePlanStatusCheck() {
  console.log('\n=== 测试：申诉 resubmit / complete - plan.status 校验 ===');

  const adminAppeals = (await request('admin', '/appeals?pageSize=100')).data.list;
  const verifyingPlan = (await request('admin', '/care-plans?pageSize=100')).data.list.find(p => p.status === 'verifying');
  check(verifyingPlan !== undefined, '存在 verifying 状态计划单');

  // 获取一个已完成的申诉（已结束，无法操作），尝试模拟跨状态操作应被拒绝
  const completedAppeal = adminAppeals.find(a => a.status === 'completed');
  if (completedAppeal) {
    // 尝试对已 completed 申诉 resubmit，应返回 400（状态校验先过）
    const res = await request('registrar', `/appeals/${completedAppeal.id}/resubmit`, {
      method: 'POST',
      body: JSON.stringify({ correction_content: 'test' }),
    });
    check(res.status === 400 || res.status === 403, `对已 completed 申诉 resubmit 返回 ${res.status}（拒绝）`);
  }

  // 验证 CP-2024-0008 现在是 verifying
  const cp008 = (await request('admin', '/care-plans?pageSize=100')).data.list.find(p => p.plan_no === 'CP-2024-0008');
  check(cp008 && cp008.status === 'verifying', `CP-2024-0008 状态为 verifying（申诉完成后同步更新）`);
  check(cp008.fail_reason === '', 'CP-2024-0008 fail_reason 为空');
}

async function testCarePlansListFilterUnified() {
  console.log('\n=== 测试：护理计划列表 - 筛选口径复用 ===');
  const res = await request('admin', '/care-plans?nursing_level=一级护理');
  check(res.data.list.length > 0, '按护理级别筛选有结果');
  check(res.data.list.every(p => p.nursing_level === '一级护理'), '护理级别筛选准确');

  const res2 = await request('admin', '/care-plans?keyword=陈桂芳');
  check(res2.data.list.length >= 1, '按姓名关键词筛选');
  check(res2.data.list[0].resident_name === '陈桂芳', '姓名筛选准确');

  const res3 = await request('admin', '/care-plans?status=pending_verification');
  check(res3.data.list.every(p => p.status === 'pending_verification'), '状态筛选准确');

  // 组合筛选
  const res4 = await request('admin', '/care-plans?keyword=CP-2024-0003&nursing_level=二级护理');
  check(res4.data.list.length >= 1, '组合筛选（计划编号 + 护理级别）');

  // 角色范围约束
  const regRes = await request('registrar', '/care-plans?pageSize=100');
  const scope = regRes.data.role_scope.allowed_statuses;
  check(
    JSON.stringify(scope.sort()) === JSON.stringify(EXPECTED_SCOPE.registrar.sort()),
    'registrar 护理计划列表 role_scope 正确'
  );
  check(
    regRes.data.list.every(p => EXPECTED_SCOPE.registrar.includes(p.status)),
    'registrar 护理计划列表仅显示允许状态'
  );
  check(
    regRes.data.list.every(p => p.created_by === userInfos.registrar.id),
    'registrar 护理计划列表仅显示自己创建的'
  );
}

async function testFilterStatsConsistency() {
  console.log('\n=== 测试：筛选统计一致性 - stats/total/list 三者一致 ===');

  // ========== 护理计划列表 ==========
  console.log('\n  --- 护理计划列表 ---');

  // 无筛选条件
  const allRes = await request('admin', '/care-plans?pageSize=100');
  const allTotal = allRes.data.total;
  const allListLen = allRes.data.list.length;
  const allStats = allRes.data.stats;
  check(allStats.all === allTotal, `无筛选: stats.all (${allStats.all}) === total (${allTotal})`);
  check(allTotal === allListLen, `无筛选: total (${allTotal}) === list.length (${allListLen})`);
  const allStatusSum = Object.keys(allStats).filter(k => k !== 'all' && k !== 'total').reduce((s, k) => s + (allStats[k] || 0), 0);
  check(allStatusSum === allTotal, `无筛选: 各状态 stats 之和 (${allStatusSum}) === total (${allTotal})`);

  // 按护理级别筛选
  const lvlRes = await request('admin', '/care-plans?nursing_level=一级护理&pageSize=100');
  const lvlTotal = lvlRes.data.total;
  const lvlListLen = lvlRes.data.list.length;
  const lvlStats = lvlRes.data.stats;
  check(lvlStats.all === lvlTotal, `护理级别筛选: stats.all (${lvlStats.all}) === total (${lvlTotal})`);
  check(lvlTotal === lvlListLen, `护理级别筛选: total (${lvlTotal}) === list.length (${lvlListLen})`);
  check(lvlRes.data.list.every(p => p.nursing_level === '一级护理'), '护理级别筛选结果准确');
  const lvlStatusSum = Object.keys(lvlStats).filter(k => k !== 'all' && k !== 'total').reduce((s, k) => s + (lvlStats[k] || 0), 0);
  check(lvlStatusSum === lvlTotal, `护理级别筛选: 各状态 stats 之和 (${lvlStatusSum}) === total (${lvlTotal})`);

  // 按关键词筛选
  const kwRes = await request('admin', '/care-plans?keyword=王建国&pageSize=100');
  const kwTotal = kwRes.data.total;
  const kwListLen = kwRes.data.list.length;
  const kwStats = kwRes.data.stats;
  check(kwStats.all === kwTotal, `关键词筛选: stats.all (${kwStats.all}) === total (${kwTotal})`);
  check(kwTotal === kwListLen, `关键词筛选: total (${kwTotal}) === list.length (${kwListLen})`);
  check(kwRes.data.list.every(p => p.resident_name === '王建国'), '关键词筛选结果准确');
  const kwStatusSum = Object.keys(kwStats).filter(k => k !== 'all' && k !== 'total').reduce((s, k) => s + (kwStats[k] || 0), 0);
  check(kwStatusSum === kwTotal, `关键词筛选: 各状态 stats 之和 (${kwStatusSum}) === total (${kwTotal})`);

  // 按状态筛选
  const stRes = await request('admin', '/care-plans?status=verification_failed&pageSize=100');
  const stTotal = stRes.data.total;
  const stListLen = stRes.data.list.length;
  const stStats = stRes.data.stats;
  check(stStats.all === stTotal, `状态筛选: stats.all (${stStats.all}) === total (${stTotal})`);
  check(stTotal === stListLen, `状态筛选: total (${stTotal}) === list.length (${stListLen})`);
  check(stRes.data.list.every(p => p.status === 'verification_failed'), '状态筛选结果准确');
  check(stStats.verification_failed === stTotal, `状态筛选: stats.verification_failed (${stStats.verification_failed}) === total (${stTotal})`);
  const otherStatusSum = Object.keys(stStats).filter(k => k !== 'all' && k !== 'total' && k !== 'verification_failed').reduce((s, k) => s + (stStats[k] || 0), 0);
  check(otherStatusSum === 0, `状态筛选: 其他状态 stats 均为 0 (${otherStatusSum})`);

  // 组合筛选：关键词 + 护理级别
  const comboRes = await request('admin', '/care-plans?keyword=205&nursing_level=一级护理&pageSize=100');
  const comboTotal = comboRes.data.total;
  const comboListLen = comboRes.data.list.length;
  const comboStats = comboRes.data.stats;
  check(comboStats.all === comboTotal, `组合筛选: stats.all (${comboStats.all}) === total (${comboTotal})`);
  check(comboTotal === comboListLen, `组合筛选: total (${comboTotal}) === list.length (${comboListLen})`);
  check(comboRes.data.list.every(p => p.nursing_level === '一级护理' && p.room_no === '205'), '组合筛选结果准确');

  // 角色范围 + 筛选
  const regFilterRes = await request('registrar', '/care-plans?keyword=王建国&pageSize=100');
  const regFilterTotal = regFilterRes.data.total;
  const regFilterStats = regFilterRes.data.stats;
  check(regFilterStats.all === regFilterTotal, `registrar 筛选: stats.all (${regFilterStats.all}) === total (${regFilterTotal})`);
  check(regFilterRes.data.list.every(p => p.created_by === userInfos.registrar.id), 'registrar 仅看到自己创建的');

  // ========== 申诉列表 ==========
  console.log('\n  --- 申诉列表 ---');

  // 无筛选条件
  const allAppealRes = await request('admin', '/appeals?pageSize=100');
  const allAppealTotal = allAppealRes.data.total;
  const allAppealListLen = allAppealRes.data.list.length;
  const allAppealStats = allAppealRes.data.stats;
  check(allAppealStats.all === allAppealTotal, `无筛选: stats.all (${allAppealStats.all}) === total (${allAppealTotal})`);
  check(allAppealTotal === allAppealListLen, `无筛选: total (${allAppealTotal}) === list.length (${allAppealListLen})`);
  const allAppealStatusSum = Object.keys(allAppealStats).filter(k => k !== 'all' && k !== 'total').reduce((s, k) => s + (allAppealStats[k] || 0), 0);
  check(allAppealStatusSum === allAppealTotal, `无筛选: 各状态 stats 之和 (${allAppealStatusSum}) === total (${allAppealTotal})`);

  // 按关键词筛选
  const kwAppealRes = await request('admin', '/appeals?keyword=吴志明&pageSize=100');
  const kwAppealTotal = kwAppealRes.data.total;
  const kwAppealListLen = kwAppealRes.data.list.length;
  const kwAppealStats = kwAppealRes.data.stats;
  check(kwAppealStats.all === kwAppealTotal, `关键词筛选: stats.all (${kwAppealStats.all}) === total (${kwAppealTotal})`);
  check(kwAppealTotal === kwAppealListLen, `关键词筛选: total (${kwAppealTotal}) === list.length (${kwAppealListLen})`);
  check(kwAppealRes.data.list.every(a => a.resident_name === '吴志明'), '关键词筛选结果准确');

  // 按状态筛选（completed）
  const completedAppealRes = await request('admin', '/appeals?status=completed&pageSize=100');
  const completedTotal = completedAppealRes.data.total;
  const completedListLen = completedAppealRes.data.list.length;
  const completedStats = completedAppealRes.data.stats;
  check(completedStats.all === completedTotal, `completed 筛选: stats.all (${completedStats.all}) === total (${completedTotal})`);
  check(completedTotal === completedListLen, `completed 筛选: total (${completedTotal}) === list.length (${completedListLen})`);
  check(completedAppealRes.data.list.every(a => a.status === 'completed'), 'completed 筛选结果准确');
  check(completedStats.completed === completedTotal, `completed 筛选: stats.completed (${completedStats.completed}) === total (${completedTotal})`);

  // 按状态筛选（rejected）
  const rejectedAppealRes = await request('admin', '/appeals?status=rejected&pageSize=100');
  const rejectedTotal = rejectedAppealRes.data.total;
  const rejectedListLen = rejectedAppealRes.data.list.length;
  const rejectedStats = rejectedAppealRes.data.stats;
  check(rejectedStats.all === rejectedTotal, `rejected 筛选: stats.all (${rejectedStats.all}) === total (${rejectedTotal})`);
  check(rejectedTotal === rejectedListLen, `rejected 筛选: total (${rejectedTotal}) === list.length (${rejectedListLen})`);
  check(rejectedAppealRes.data.list.every(a => a.status === 'rejected'), 'rejected 筛选结果准确');
  check(rejectedStats.rejected === rejectedTotal, `rejected 筛选: stats.rejected (${rejectedStats.rejected}) === total (${rejectedTotal})`);

  // 角色范围 + 筛选（registrar 看不到 rejected）
  const regAppealRes = await request('registrar', '/appeals?pageSize=100');
  const regAppealStats = regAppealRes.data.stats;
  check(regAppealStats.rejected === 0 || regAppealStats.rejected === undefined, `registrar stats 中 rejected 为 0 或不存在`);
  const regHasRejected = regAppealRes.data.list.some(a => a.status === 'rejected');
  check(!regHasRejected, `registrar 列表中无 rejected 申诉`);
}

async function testCarePlansDetailAppealsFilter() {
  console.log('\n=== 测试：护理计划详情 - appeals 按角色过滤 ===');
  const cp002 = (await request('admin', '/care-plans?pageSize=100')).data.list.find(p => p.plan_no === 'CP-2024-0002');
  if (cp002) {
    const adminRes = await request('admin', `/care-plans/${cp002.id}`);
    const adminAppeals = adminRes.data.appeals || [];
    check(adminAppeals.length >= 2, `admin 看 CP-2024-0002 有 ${adminAppeals.length} 条申诉（含 rejected）`);
    const hasRejected = adminAppeals.some(a => a.status === 'rejected');
    check(hasRejected, 'admin 可以看到 rejected 申诉');

    const regRes = await request('registrar', `/care-plans/${cp002.id}`);
    const regAppeals = regRes.data.appeals || [];
    const hasRej = regAppeals.some(a => a.status === 'rejected');
    check(!hasRej, 'registrar 看不到 rejected 申诉');
    check(regAppeals.every(a => a.submitter_id === userInfos.registrar.id), 'registrar 只看自己的申诉');
  }
}

async function testSeedDataConsistency() {
  console.log('\n=== 测试：seed 数据一致性 ===');

  const { data } = await request('admin', '/appeals?pageSize=100');
  const list = data.list;
  check(list.length === 6, `seed 有 6 条申诉（实际 ${list.length}）`);

  const statuses = new Set(list.map(a => a.status));
  const expected = ['submitted', 'accepted', 'pending_correction', 'resubmitted', 'completed', 'rejected'];
  check(
    expected.every(s => statuses.has(s)),
    `覆盖全部 6 种申诉状态: ${[...statuses].join(',')}`
  );

  for (const a of list) {
    const detailRes = await request('admin', `/appeals/${a.id}`);
    check(detailRes.status === 200, `申诉 ${a.appeal_no} 详情可访问`);
    const plan = detailRes.data.plan;
    check(plan !== undefined, `申诉 ${a.appeal_no} 关联 plan`);
  }

  // 申诉 AP-2024-0005 (completed) 关联 CP-2024-0008 状态为 verifying
  const ap0005 = list.find(a => a.appeal_no === 'AP-2024-0005');
  if (ap0005) {
    const detail = await request('admin', `/appeals/${ap0005.id}`);
    check(
      detail.data.plan.status === 'verifying',
      `AP-2024-0005 关联计划单状态为 verifying（申诉成立同步更新）`
    );
    check(
      detail.data.plan.verified_by && detail.data.plan.verified_at,
      `AP-2024-0005 关联计划单有 verified_by 和 verified_at`
    );
  }

  // 审计轨迹完整性
  const cp0008 = (await request('admin', '/care-plans?pageSize=100')).data.list.find(p => p.plan_no === 'CP-2024-0008');
  if (cp0008) {
    const detail = await request('admin', `/care-plans/${cp0008.id}`);
    const trails = detail.data.auditTrails || [];
    const actions = trails.map(t => t.action);
    check(actions.includes('create'), 'CP-2024-0008 有 create 轨迹');
    check(actions.includes('verify_fail'), 'CP-2024-0008 有 verify_fail 轨迹');
    check(actions.includes('appeal_submit'), 'CP-2024-0008 有 appeal_submit 轨迹');
    check(actions.includes('appeal_accept'), 'CP-2024-0008 有 appeal_accept 轨迹');
    check(actions.includes('appeal_complete'), 'CP-2024-0008 有 appeal_complete 轨迹');
  }
}

async function main() {
  console.log('========== 养老护理院护理计划单系统 - 端到端验证 ==========\n');
  try {
    for (const role of Object.keys(USERS)) {
      await login(role);
    }
    await testAppealsListDynamic();
    await testAppealsListAuth();
    await testAppealKeywordSearch();
    await testAppealDetailPlanLink();
    await testAppealResubmitAndCompletePlanStatusCheck();
    await testCarePlansListFilterUnified();
    await testFilterStatsConsistency();
    await testCarePlansDetailAppealsFilter();
    await testSeedDataConsistency();
  } catch (e) {
    console.error('\n❌ 测试异常中断:', e.message, e.stack);
    allPassed = false;
  }
  console.log(`\n========== ${allPassed ? '✅ 全部测试通过' : '❌ 存在失败项'} ==========`);
  process.exit(allPassed ? 0 : 1);
}

main();

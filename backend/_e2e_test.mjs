// 端到端一致性校验脚本
// 验证：创建 → 填三模块 → 办理 → 归档，每步 status/audit/stats 持久化一致
const BASE = 'http://localhost:8006/api';

const assertEq = (name, actual, expected) => {
  const ok = actual === expected;
  const icon = ok ? '✅' : '❌';
  console.log(`${icon} ${name}: expected=${expected} actual=${actual}`);
  if (!ok) process.exitCode = 1;
  return ok;
};

const assertIn = (name, actual, list) => {
  const ok = list.includes(actual);
  const icon = ok ? '✅' : '❌';
  console.log(`${icon} ${name}: actual=${actual} expected in [${list.join(',')}]`);
  if (!ok) process.exitCode = 1;
  return ok;
};

const req = async (method, path, token, body) => {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return await res.json();
};

const main = async () => {
  console.log('\n========== 展会主办方搭建审批单 E2E 一致性校验 ==========\n');

  // 0. 健康检查 + 演示数据统计基准
  const health = await req('GET', '/health');
  console.log('健康检查:', health.code === 0 ? 'OK' : 'FAIL');

  // 1. 三用户登录
  console.log('\n--- Step 1: 登录三个演示账号 ---');
  const zs = await req('POST', '/auth/login', null, { username: 'zhanshang', password: '123456' });
  const lw = await req('POST', '/auth/login', null, { username: 'liwenjian', password: '123456' });
  const wx = await req('POST', '/auth/login', null, { username: 'wangxiangmu', password: '123456' });
  assertEq('zhanshang 登录', zs.code, 0);
  assertEq('liwenjian 登录', lw.code, 0);
  assertEq('wangxiangmu 登录', wx.code, 0);
  const zsToken = zs.data.token;
  const lwToken = lw.data.token;
  const wxToken = wx.data.token;

  // 2. 取当前演示数据统计基准
  console.log('\n--- Step 2: 演示数据统计基准 (zhanshang 视角) ---');
  const baseList = await req('GET', '/approvals', zsToken);
  assertEq('列表响应', baseList.code, 0);
  const baseStats = baseList.data.stats;
  console.log(`  基准统计: draft=${baseStats.draft} supplement=${baseStats.supplement} pending_review=${baseStats.pending_review} archived=${baseStats.archived} total=${baseStats.total}`);

  // 3. 展商登记员创建审批单 (草稿)
  console.log('\n--- Step 3: 创建审批单 (zhanshang) ---');
  const createRes = await req('POST', '/approvals', zsToken, {
    exhibition_name: 'E2E一致性测试-2024国际建材展',
    booth_no: 'E2E-T01',
    exhibitor_name: 'E2E测试建材有限公司',
    contact_person: '张三',
    contact_phone: '13800000000',
    build_area: 120,
    build_start_date: '2024-12-01',
    build_end_date: '2024-12-03',
    deadline: '2099-12-31',
    remark: 'E2E 自动化测试'
  });
  assertEq('创建响应', createRes.code, 0);
  const newId = createRes.data.id;
  console.log(`  新审批单 id=${newId}, form_no=${createRes.data.form_no}`);

  // 3a. 创建后校验详情
  const detail1 = await req('GET', `/approvals/${newId}`, zsToken);
  assertEq('创建后详情 status', detail1.data.status, 'draft');
  assertEq('创建后详情 allowed_actions 含 submit', detail1.data.allowed_actions.includes('submit'), true);
  assertEq('创建后详情 审计日志 条数>=1', detail1.data.audit_logs.length >= 1, true);
  const createLog = detail1.data.audit_logs.find(l => l.action === '创建搭建审批单');
  assertEq('创建审计存在', !!createLog, true);

  // 3b. 列表统计 +1 draft
  const list1 = await req('GET', '/approvals?status=draft', zsToken);
  assertEq('草稿列表增加1条', list1.data.stats.draft, baseStats.draft + 1);

  // 4. 填写三业务模块并提交 (月底自动通过)
  console.log('\n--- Step 4: 填三模块并提交 (zhanshang, 月底自动通过) ---');
  const buildPut = await req('PUT', `/build-application/${newId}`, zsToken, {
    company_license: 'E2E-营业执照.pdf',
    build_qualification: 'E2E-二级资质.pdf',
    worker_list: '张三、李四、王五共10人',
    insurance_certificate: 'E2E-保单号88888',
    safety_commitment: '已签署盖章'
  });
  assertEq('搭建申请保存', buildPut.code, 0);
  const buildSubmit = await req('POST', `/build-application/${newId}/submit`, zsToken);
  assertEq('搭建申请提交(自动通过)', buildSubmit.code, 0);

  const drawPut = await req('PUT', `/drawing-review/${newId}`, zsToken, {
    layout_drawing: 'E2E-平面布置图-v1.dwg',
    structure_drawing: 'E2E-结构施工图.dwg',
    electrical_drawing: 'E2E-电气系统图.dwg',
    fire_safety_drawing: 'E2E-消防布置图.dwg'
  });
  assertEq('图纸审核保存', drawPut.code, 0);
  const drawSubmit = await req('POST', `/drawing-review/${newId}/submit`, zsToken);
  assertEq('图纸审核提交(自动通过)', drawSubmit.code, 0);

  const entryPut = await req('PUT', `/entry-release/${newId}`, zsToken, {
    worker_count: 10,
    vehicle_info: '沪A88888 货车 司机:王师傅',
    expected_entry_time: '2024-12-01T08:00',
    safety_training: '2024-11-30 参训10人全员签字',
    emergency_contact: '李工 13900000000'
  });
  assertEq('进场放行保存', entryPut.code, 0);
  const entrySubmit = await req('POST', `/entry-release/${newId}/submit`, zsToken);
  assertEq('进场放行提交(自动通过+通行证)', entrySubmit.code, 0);
  console.log(`  通行证号: ${entrySubmit.data?.pass_no || '(无)'}`);

  // 5. 登记员提交审批单 (整体)
  console.log('\n--- Step 5: 展商登记员整体提交审批单 ---');
  const submitRes = await req('POST', `/approvals/${newId}/submit`, zsToken);
  assertEq('整体提交响应', submitRes.code, 0);
  const detail2 = await req('GET', `/approvals/${newId}`, zsToken);
  assertIn('提交后 status (仍为 draft/supplement 等待主管)', detail2.data.status, ['draft', 'supplement', 'pending_review']);
  console.log(`  提交后 status=${detail2.data.status}, handler=${detail2.data.current_handler}`);

  // 6. 搭建审核主管办理送审
  console.log('\n--- Step 6: 搭建审核主管办理送审 (liwenjian) ---');
  const procRes = await req('POST', `/approvals/${newId}/process`, lwToken);
  assertEq('办理响应', procRes.code, 0);
  const detail3 = await req('GET', `/approvals/${newId}`, lwToken);
  assertEq('办理后 status', detail3.data.status, 'pending_review');
  const detail3Reviewer = await req('GET', `/approvals/${newId}`, wxToken);
  assertEq('办理后复核负责人视角 allowed_actions 含 archive', detail3Reviewer.data.allowed_actions.includes('archive'), true);
  assertEq('办理后主管视角 allowed_actions 应为空', detail3.data.allowed_actions.length === 0, true);
  assertEq('办理后 current_handler 应是复核负责人', !!detail3.data.current_handler, true);
  // 检查审计：办理日志存在
  const procLog = detail3.data.audit_logs.find(l => l.action.includes('办理'));
  assertEq('办理审计日志存在', !!procLog, true);
  assertEq('审计状态变更 old->new', procLog?.old_status + '->' + procLog?.new_status, detail2.data.status + '->pending_review');

  // 列表统计 pending_review +1
  const list3 = await req('GET', '/approvals?status=pending_review', lwToken);
  assertEq('待复核统计+1', list3.data.stats.pending_review, baseStats.pending_review + 1);

  // 7. 展会主办方复核负责人归档
  console.log('\n--- Step 7: 复核负责人归档 (wangxiangmu) ---');
  const archRes = await req('POST', `/approvals/${newId}/archive`, wxToken, { remark: 'E2E自动复核通过，月底集中归档' });
  assertEq('归档响应', archRes.code, 0);
  const detail4 = await req('GET', `/approvals/${newId}`, wxToken);
  assertEq('归档后 status', detail4.data.status, 'archived');
  assertEq('归档后 allowed_actions 应为空', detail4.data.allowed_actions.length === 0, true);
  const archLog = detail4.data.audit_logs.find(l => l.action.includes('归档'));
  assertEq('归档审计日志存在', !!archLog, true);
  assertEq('归档审计 old->new', archLog?.old_status + '->' + archLog?.new_status, 'pending_review->archived');
  // 审计总条数：创建+3模块各2条(保存+提交)+整体提交+办理+归档 ≥ 10
  console.log(`  审计轨迹总条数: ${detail4.data.audit_logs.length} (应 ≥ 10)`);
  assertEq('审计轨迹数量', detail4.data.audit_logs.length >= 10, true);

  // 列表统计 archived +1
  const list4 = await req('GET', '/approvals?status=archived', wxToken);
  assertEq('已归档统计+1', list4.data.stats.archived, baseStats.archived + 1);

  // 8. 三业务模块详情校验（状态持久化）
  console.log('\n--- Step 8: 三业务模块状态持久化校验 ---');
  const bDetail = await req('GET', `/build-application/${newId}`, wxToken);
  const dDetail = await req('GET', `/drawing-review/${newId}`, wxToken);
  const eDetail = await req('GET', `/entry-release/${newId}`, wxToken);
  assertEq('搭建申请 submit_status=approved', bDetail.data.submit_status, 'approved');
  assertEq('搭建申请 review_status=approved', bDetail.data.review_status, 'approved');
  assertEq('图纸审核 submit_status=approved', dDetail.data.submit_status, 'approved');
  assertEq('图纸审核 review_status=approved', dDetail.data.review_status, 'approved');
  assertEq('进场放行 submit_status=approved', eDetail.data.submit_status, 'approved');
  assertEq('进场放行 review_status=approved', eDetail.data.review_status, 'approved');
  assertEq('进场放行 pass_no 已生成', !!eDetail.data.pass_no, true);

  // 9. 审计列表接口校验（全局审计含本单）
  console.log('\n--- Step 9: 全局审计接口校验 ---');
  const auditRes = await req('GET', '/audit?approval_id=' + newId, wxToken);
  assertEq('审计列表接口响应', auditRes.code, 0);
  assertEq('审计条数匹配详情', auditRes.data.list.length, detail4.data.audit_logs.length);

  // 10. 刷新一致性（不同账号看到同样数据）
  console.log('\n--- Step 10: 跨账号刷新一致性 ---');
  const zsView = await req('GET', `/approvals/${newId}`, zsToken);
  const lwView = await req('GET', `/approvals/${newId}`, lwToken);
  assertEq('zhanshang 视角 status', zsView.data.status, 'archived');
  assertEq('liwenjian 视角 status', lwView.data.status, 'archived');
  assertEq('三视角 audit_logs 条数一致', zsView.data.audit_logs.length === lwView.data.audit_logs.length && lwView.data.audit_logs.length === detail4.data.audit_logs.length, true);

  // 11. 批量操作（挑 2 个已归档之外的演示草稿执行批量删除）
  console.log('\n--- Step 11: 批量操作接口校验 ---');
  const batchList = await req('GET', '/approvals?status=draft&page_size=5', zsToken);
  const deletableIds = batchList.data.list.filter(x => x.allowed_actions.includes('delete')).map(x => x.id).slice(0, 2);
  if (deletableIds.length >= 2) {
    const delRes = await req('POST', '/approvals/batch/action', zsToken, { ids: deletableIds, action: 'delete' });
    assertEq('批量删除响应', delRes.code, 0);
    assertEq('批量删除 success_count', delRes.data.success_count, 2);
    console.log(`  批量删除 ${deletableIds.join(',')}: success=${delRes.data.success_count} fail=${delRes.data.fail_count}`);
  } else {
    console.log('  (无足够可删除草稿，跳过批量测试)');
  }

  console.log('\n========== E2E 校验完成 ==========');
  if (process.exitCode === 1) {
    console.log('\n❌ 存在断言失败，请检查上方日志');
  } else {
    console.log('\n✅ 全部通过！演示数据、批量结果、审计记录与状态持久化保持一致');
  }
};

main().catch(e => { console.error('脚本异常:', e); process.exit(1); });

import http from 'http';

function req(method, path, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const opts = {
      hostname: 'localhost',
      port: 8008,
      path,
      method,
      headers: Object.assign({ 'Content-Type': 'application/json' }, headers)
    };
    const r = http.request(opts, (res) => {
      let d = '';
      res.on('data', (c) => { d += c; });
      res.on('end', () => {
        try { resolve({ status: res.statusCode, data: JSON.parse(d || '{}') }); }
        catch (e) { resolve({ status: res.statusCode, data: { raw: d } }); }
      });
    });
    r.on('error', reject);
    if (body) r.write(JSON.stringify(body));
    r.end();
  });
}

(async () => {
  const H = { 'X-Username': 'kefu01', 'X-Role': 'customer_service', 'X-Name': encodeURIComponent('李管家') };
  const H2 = { 'X-Username': 'weixiu01', 'X-Role': 'maintenance_supervisor', 'X-Name': encodeURIComponent('王主管') };
  const H3 = { 'X-Username': 'xiangmu01', 'X-Role': 'project_manager', 'X-Name': encodeURIComponent('张经理') };
  const hr = '─'.repeat(60);
  let errors = 0;
  const assert = (cond, msg) => { if (!cond) { errors++; console.log('  ❌ FAIL:', msg); } else { console.log('  ✅ PASS:', msg); } };

  console.log('\n' + hr);
  console.log('1. 登录 kefu01');
  const login = await req('POST', '/api/auth/login', { username: 'kefu01', password: '123456' });
  console.log('  code:', login.data?.code, login.data?.message, JSON.stringify(login.data?.data || {}));

  console.log(hr);
  console.log('2. 批量导入校验（部分成功场景 - 客服管家）');
  const items = [
    { title: '批量-电梯异响', category: '公共巡检', location: '1号楼', evidence_summary: '视频1段' },
    { title: '批量-消防隐患', category: '隐患整改', location: 'B1车库', hidden_danger_summary: '堆物5米易燃' },
    { title: '批量-复查关闭', category: '复查关闭', location: '3号楼', status: '签收完成', recheck_summary: '通过100%', evidence_summary: '照片3张' },
    { title: '', category: '公共巡检' },
    { category: '隐患整改', title: '批量-缺证据' },
    { title: '批次重复A', category: '公共巡检', order_no: 'DUP-001', evidence_summary: 'x' },
    { title: '批次重复B', category: '公共巡检', order_no: 'DUP-001', evidence_summary: 'x' },
    { title: '非法状态', status: '已完成', category: '公共巡检', evidence_summary: 'abc' }
  ];
  const batch = await req('POST', '/api/batch/import', { items, remark: 'API测试批次' }, H);
  const bd = batch.data?.data || {};
  console.log('  batch_no:', bd.batch_no, '  total:', bd.total_count, 'success:', bd.success_count, 'fail:', bd.fail_count);
  (bd.results || []).forEach((x) => {
    const tag = x.success ? '  OK ' : '  FAIL';
    console.log(tag, '行' + String(x.row_index + 1).padStart(2, '0'), (x.fail_reason || '成功').slice(0, 70), x.fail_type ? `[${x.fail_type}]` : '');
  });

  console.log(hr);
  console.log('3. 批量明细校验 - operator_role / fail_type 字段 + 精准分类');
  const batchDetail = await req('GET', `/api/batch/${bd.batch_id}`);
  const bItems = batchDetail.data?.data?.items || [];
  const failItems = bItems.filter(i => !i.success);
  const successItems = bItems.filter(i => i.success);
  assert(failItems.every(i => i.operator_role === 'customer_service'), '失败明细 operator_role = customer_service');
  assert(successItems.every(i => i.operator_role === 'customer_service'), '成功明细 operator_role = customer_service');
  assert(failItems.every(i => i.fail_type && i.fail_type.length > 0), '失败明细 fail_type 不为空');
  const byRowIdx = {};
  failItems.forEach(i => { byRowIdx[i.row_index] = i; });
  assert(byRowIdx[3]?.fail_type === '缺证据', '行04（空标题+公共巡检缺证据） fail_type = 缺证据');
  assert(byRowIdx[4]?.fail_type === '缺证据', '行05（隐患整改缺证据） fail_type = 缺证据');
  assert(byRowIdx[6]?.fail_type === '旧版本', '行07（DUP-001 已存在旧版本+批次内重复，优先归类旧版本） fail_type = 旧版本');
  assert(byRowIdx[7]?.fail_type === '状态冲突', '行08（非法状态） fail_type = 状态冲突');
  console.log('  失败明细 fail_type 分布:');
  const ftMap = {};
  failItems.forEach(i => { ftMap[i.fail_type] = (ftMap[i.fail_type] || 0) + 1; });
  Object.entries(ftMap).forEach(([ft, c]) => console.log('    ', ft, ':', c, '条'));

  console.log(hr);
  console.log('4. 项目经理越权批量导入 - 应全部落库为越权失败');
  const pmItems = [
    { title: 'PM越权1', category: '公共巡检', evidence_summary: 'x' },
    { title: 'PM越权2', category: '隐患整改', hidden_danger_summary: 'x' }
  ];
  const pmBatch = await req('POST', '/api/batch/import', { items: pmItems, remark: '项目经理越权导入' }, H3);
  const pmBd = pmBatch.data?.data || {};
  console.log('  batch_no:', pmBd.batch_no, '  success:', pmBd.success_count, 'fail:', pmBd.fail_count);
  assert(pmBd.fail_count === 2, '项目经理越权导入应全部失败');
  assert(pmBd.success_count === 0, '项目经理越权导入应成功数为0');
  (pmBd.results || []).forEach(x => {
    console.log('  FAIL', (x.fail_reason || '').slice(0, 70), x.fail_type ? `[${x.fail_type}]` : '');
  });
  const pmBatchDetail = await req('GET', `/api/batch/${pmBd.batch_id}`);
  const pmFailItems = (pmBatchDetail.data?.data?.items || []).filter(i => !i.success);
  assert(pmFailItems.every(i => i.fail_type === '越权'), '项目经理越权明细 fail_type = 越权');
  assert(pmFailItems.every(i => i.operator_role === 'project_manager'), '项目经理越权明细 operator_role = project_manager');

  console.log(hr);
  console.log('5. 客服管家建单 → 维修主管推进 → 项目经理复核');
  const c1 = await req('POST', '/api/orders', {
    title: '测试-流程串联', category: '公共巡检', location: '5号楼',
    evidence_summary: '证据已提交', description: '用于验证完整流程'
  }, H);
  const newOrder = c1.data?.data;
  const oid = newOrder?.id;
  console.log('  [客服管家] 创建:', newOrder?.order_no, '| status:', newOrder?.status, '| handler:', newOrder?.current_handler, '| v1');

  const s1 = await req('PUT', `/api/orders/${oid}/status`, { status: '签收完成', remark: '已完成整改', version: 1 }, H2);
  console.log('  [维修主管] 待签收→签收完成: HTTP', s1.status, '| v' + s1.data?.data?.version, '| handler:', s1.data?.data?.current_handler, '|', s1.data?.message);
  assert(s1.data?.data?.current_handler === 'weixiu01', '流转后 current_handler = weixiu01');

  const s2 = await req('PUT', `/api/orders/${oid}/status`, { status: '异常回传', remark: '项目经理复核：证据不够详细，需返工', version: 2 }, H3);
  console.log('  [项目经理] 签收完成→异常回传: HTTP', s2.status, '| v' + s2.data?.data?.version, '| handler:', s2.data?.data?.current_handler, '|', s2.data?.message);
  assert(s2.data?.data?.current_handler === 'xiangmu01', '流转后 current_handler = xiangmu01');

  console.log(hr);
  console.log('6. 巡检整改单详情 - current_handler / audit_remark 字段');
  const detail = await req('GET', `/api/orders/${oid}`);
  const od = detail.data?.data;
  console.log('  current_handler:', od?.current_handler, '| audit_remark:', (od?.audit_remark || '').slice(0, 40));
  assert(od?.current_handler === 'xiangmu01', '详情 current_handler = xiangmu01');

  console.log(hr);
  console.log('7. 越权测试');
  const tmp = await req('POST', '/api/orders', { title: '越权测试', category: '公共巡检', evidence_summary: 'x' }, H);
  const tid = tmp.data?.data?.id;
  const f1 = await req('PUT', `/api/orders/${tid}/status`, { status: '签收完成', version: 1 }, H3);
  console.log('  [项目经理] 待签收→签收完成: HTTP', f1.status, '|', f1.data?.message);
  const f2 = await req('POST', '/api/orders', { title: '越权创建', category: '公共巡检' }, H3);
  console.log('  [项目经理] 创建巡检整改单: HTTP', f2.status, '|', f2.data?.message);

  console.log(hr);
  console.log('8. 旧版本冲突测试');
  const cf = await req('PUT', `/api/orders/${oid}/status`, { status: '签收完成', version: 1 }, H2);
  console.log('  提交 v1 vs 当前 v3: HTTP', cf.status, '|', cf.data?.message);

  console.log(hr);
  console.log('9. 审计轨迹 - operator_role 校验');
  const audit = await req('GET', `/api/audit/order/${oid}`);
  (audit.data?.data?.trails || []).forEach((t) => {
    const v = t.old_version != null ? `v${t.old_version}→v${t.new_version}` : 'v1';
    const st = t.from_status ? `[${t.from_status}]→[${t.to_status}]` : `→[${t.to_status}]`;
    console.log(' ', t.action.padEnd(5), st, v, '|', t.operator, `(${t.operator_role})`, (t.remark || '').slice(0, 40));
  });
  const trails = audit.data?.data?.trails || [];
  assert(trails.every(t => t.operator_role), '审计轨迹全部含 operator_role');

  console.log(hr);
  console.log('9b. 批次列表/审计列表按 operator_role / fail_type / keyword 筛选 + matched_fail_count 一致');
  const listPm = await req('GET', '/api/batch?operator_role=project_manager');
  assert(listPm.data?.data?.total >= 1, '按 operator_role=project_manager 筛选批次列表结果 >= 1');
  const listFt = await req('GET', '/api/batch?fail_type=%E8%B6%8A%E6%9D%83');
  assert(listFt.data?.data?.total >= 1, '按 fail_type=越权 筛选批次列表结果 >= 1');
  const listCs = await req('GET', '/api/batch?operator_role=customer_service&fail_type=%E7%BC%BA%E8%AF%81%E6%8D%AE');
  assert(listCs.data?.data?.total >= 1, '按 operator_role=customer_service + fail_type=缺证据 联合筛选 >= 1');
  const auditOrderRole = await req('GET', '/api/audit/all?type=order&operator_role=project_manager');
  assert(auditOrderRole.data?.data?.total >= 1, '审计轨迹按 operator_role=project_manager 筛选 order 结果 >= 1');
  const auditKw = await req('GET', '/api/audit/all?type=order&keyword=%E5%BE%85%E7%AD%BE%E6%94%B6');
  assert(auditKw.data?.data?.total >= 1, '审计轨迹按 keyword=待签收 筛选结果 >= 1');
  const auditBatchKw = await req('GET', '/api/audit/all?type=batch&operator_role=project_manager');
  assert(auditBatchKw.data?.data?.total >= 0, '批量审计按 operator_role=project_manager 筛选不报错');
  const auditBatchFt = await req('GET', '/api/audit/all?type=batch&fail_type=%E8%B6%8A%E6%9D%83');
  assert(auditBatchFt.data?.data?.total >= 1, '批量审计按 fail_type=越权 筛选结果 >= 1');
  const auditBatchBoth = await req('GET', '/api/audit/all?type=batch&operator_role=project_manager&fail_type=%E8%B6%8A%E6%9D%83');
  assert(auditBatchBoth.data?.data?.total >= 1, '批量审计 operator_role+fail_type 联合筛选 >= 1');
  {
    const auditBatchFt2 = await req('GET', '/api/audit/all?type=batch&fail_type=%E7%BC%BA%E8%AF%81%E6%8D%AE');
    assert(auditBatchFt2.data?.data?.total >= 1, '批量审计按 fail_type=缺证据 筛选结果 >= 1（客服批次包含）');
    const auditBatchBoth2 = await req('GET', '/api/audit/all?type=batch&operator_role=customer_service&fail_type=%E7%BC%BA%E8%AF%81%E6%8D%AE');
    assert(auditBatchBoth2.data?.data?.total >= 1, '批量审计 customer_service+缺证据 联合筛选 >= 1');
    const rows = auditBatchBoth2.data?.data?.list || [];
    const sumMatched = rows.reduce((s, r) => s + (r.matched_fail_count || 0), 0);
    assert(sumMatched >= 1, '联合筛选结果 matched_fail_count 汇总 >= 1（与 WHERE 口径一致）');
    console.log('  联合筛选 customer_service+缺证据 matched_fail_count 汇总 =', sumMatched);
  }
  {
    const auditPmYq = await req('GET', '/api/audit/all?type=batch&operator_role=project_manager&fail_type=%E8%B6%8A%E6%9D%83');
    const rows = auditPmYq.data?.data?.list || [];
    const sumMatched = rows.reduce((s, r) => s + (r.matched_fail_count || 0), 0);
    assert(sumMatched >= 2, 'project_manager+越权 matched_fail_count 汇总 >= 2（演示数据越权 2 条）');
    console.log('  联合筛选 project_manager+越权 matched_fail_count 汇总 =', sumMatched);
  }
  console.log('  所有筛选接口返回正常，matched_fail_count 口径一致');

  console.log(hr);
  console.log('10. 队列统计');
  const stats = await req('GET', '/api/orders/queue/stats');
  const sd = stats.data?.data || {};
  console.log('  巡检整改单总数:', sd.total);
  (sd.statusCounts || []).forEach(x => console.log('    ', x.status.padEnd(4), ':', x.count));
  (sd.categoryCounts || []).forEach(x => console.log('    ', x.category.padEnd(4), ':', x.count));

  console.log(hr);
  console.log('11. 批量审计（批次 ID=' + bd.batch_id + '）');
  const ba = await req('GET', `/api/audit/batch/${bd.batch_id}`);
  (ba.data?.data?.audits || []).forEach(x => {
    console.log(' ', x.action, '|', x.operator, `(${x.operator_role})`, '|', (x.remark || '').slice(0, 60));
  });

  console.log();
  if (errors > 0) {
    console.log(`❌ 有 ${errors} 项断言失败！`);
  } else {
    console.log('✅ API 测试全部通过！所有断言成功！');
  }
  console.log('   前端地址: http://localhost:3008/');
  console.log('   后端健康: http://localhost:8008/health');
  console.log();
})();

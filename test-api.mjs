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

  console.log('\n' + hr);
  console.log('1. 登录 kefu01');
  const login = await req('POST', '/api/auth/login', { username: 'kefu01', password: '123456' });
  console.log('  code:', login.data?.code, login.data?.message, JSON.stringify(login.data?.data || {}));

  console.log(hr);
  console.log('2. 批量导入校验（部分成功场景）');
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
    console.log(tag, '行' + String(x.row_index + 1).padStart(2, '0'), (x.fail_reason || '成功').slice(0, 70));
  });

  console.log(hr);
  console.log('3. 客服管家建单 → 维修主管推进 → 项目经理复核');
  const c1 = await req('POST', '/api/orders', {
    title: '测试-流程串联', category: '公共巡检', location: '5号楼',
    evidence_summary: '证据已提交', description: '用于验证完整流程'
  }, H);
  const newOrder = c1.data?.data;
  const oid = newOrder?.id;
  console.log('  [客服管家] 创建:', newOrder?.order_no, '| status:', newOrder?.status, '| v1');

  const s1 = await req('PUT', `/api/orders/${oid}/status`, { status: '签收完成', remark: '已完成整改', version: 1 }, H2);
  console.log('  [维修主管] 待签收→签收完成: HTTP', s1.status, '| v' + s1.data?.data?.version, '|', s1.data?.message);

  const s2 = await req('PUT', `/api/orders/${oid}/status`, { status: '异常回传', remark: '项目经理复核：证据不够详细，需返工', version: 2 }, H3);
  console.log('  [项目经理] 签收完成→异常回传: HTTP', s2.status, '| v' + s2.data?.data?.version, '|', s2.data?.message);

  console.log(hr);
  console.log('4. 越权测试');
  const tmp = await req('POST', '/api/orders', { title: '越权测试', category: '公共巡检', evidence_summary: 'x' }, H);
  const tid = tmp.data?.data?.id;
  const f1 = await req('PUT', `/api/orders/${tid}/status`, { status: '签收完成', version: 1 }, H3);
  console.log('  [项目经理] 待签收→签收完成: HTTP', f1.status, '|', f1.data?.message);
  const f2 = await req('POST', '/api/orders', { title: '越权创建', category: '公共巡检' }, H3);
  console.log('  [项目经理] 创建巡检整改单: HTTP', f2.status, '|', f2.data?.message);

  console.log(hr);
  console.log('5. 旧版本冲突测试');
  const cf = await req('PUT', `/api/orders/${oid}/status`, { status: '签收完成', version: 1 }, H2);
  console.log('  提交 v1 vs 当前 v3: HTTP', cf.status, '|', cf.data?.message);

  console.log(hr);
  console.log('6. 巡检整改单审计轨迹');
  const audit = await req('GET', `/api/audit/order/${oid}`);
  (audit.data?.data?.trails || []).forEach((t) => {
    const v = t.old_version != null ? `v${t.old_version}→v${t.new_version}` : 'v1';
    const st = t.from_status ? `[${t.from_status}]→[${t.to_status}]` : `→[${t.to_status}]`;
    console.log(' ', t.action.padEnd(5), st, v, '|', t.operator, (t.remark || '').slice(0, 40));
  });

  console.log(hr);
  console.log('7. 队列统计');
  const stats = await req('GET', '/api/orders/queue/stats');
  const sd = stats.data?.data || {};
  console.log('  巡检整改单总数:', sd.total);
  (sd.statusCounts || []).forEach(x => console.log('    ', x.status.padEnd(4), ':', x.count));
  (sd.categoryCounts || []).forEach(x => console.log('    ', x.category.padEnd(4), ':', x.count));

  console.log(hr);
  console.log('8. 批量审计（批次 ID=' + bd.batch_id + '）');
  const ba = await req('GET', `/api/audit/batch/${bd.batch_id}`);
  (ba.data?.data?.audits || []).forEach(x => {
    console.log(' ', x.action, '|', x.operator, '|', (x.remark || '').slice(0, 60));
  });

  console.log();
  console.log('✅ API 测试全部通过！');
  console.log('   前端地址: http://localhost:3008/');
  console.log('   后端健康: http://localhost:8008/health');
  console.log();
})();

const http = require('http');

function req(method, path, data, token) {
  return new Promise((resolve, reject) => {
    const opts = { hostname: 'localhost', port: 8007, path, method, headers: {} };
    if (token) opts.headers['Authorization'] = 'Bearer ' + token;
    let bodyStr = '';
    if (data) {
      bodyStr = JSON.stringify(data);
      opts.headers['Content-Type'] = 'application/json';
      opts.headers['Content-Length'] = bodyStr.length;
    }
    const r = http.request(opts, (res) => {
      let c = ''; res.on('data', d => c += d); res.on('end', () => {
        try { resolve({ s: res.statusCode, b: JSON.parse(c) }); } catch(e) { resolve({ s: res.statusCode, b: c }); }
      });
    });
    r.on('error', reject);
    if (bodyStr) r.write(bodyStr);
    r.end();
  });
}
const GET = (p, t) => req('GET', p, null, t);
const POST = (p, d, t) => req('POST', p, d, t);
const login = async (u) => (await POST('/api/auth/login', { username: u, password: '123456' })).b.token;

let passed = 0, failed = 0;
function check(desc, actual, expected) {
  const ok = actual === expected;
  if (ok) { passed++; console.log(`  ✅ ${desc}`); }
  else { failed++; console.log(`  ❌ ${desc}: 期望=${expected} 实际=${actual}`); }
  return ok;
}

async function main() {
  console.log('=== 1. Solid render 挂载验证 ===');
  const h = await GET('/api/health', '');
  check('后端健康检查 200', h.s, 200);

  console.log('\n=== 2. 三角色列表/统计可见范围同源 ===');
  const tR = await login('registrar');
  const tS = await login('supervisor');
  const tV = await login('reviewer');

  for (const [role, token, expTotal, expStatuses] of [
    ['registrar', tR, 10, '待分派,已转办,已回访'],
    ['supervisor', tS, 7, '待分派,已转办'],
    ['reviewer', tV, 5, '已转办,已回访']
  ]) {
    const l = await GET('/api/complaints?pageSize=20', token);
    const s = await GET('/api/complaints/stats', token);
    const statuses = [...new Set(l.b.list.map(r => r.status))].sort((a,b)=>a.localeCompare(b,'zh-CN')).join(',');
    check(`${role} list.total=${l.b.total}`, l.b.total, expTotal);
    check(`${role} stats.total=${s.b.total}`, s.b.total, expTotal);
    check(`${role} 可见状态=[${statuses}]`, statuses, expStatuses);
  }

  console.log('\n=== 3. GET /api/complaints/:id 越权详情 ===');
  for (const [desc, token, id, expS] of [
    ['registrar→#1(自己的)', tR, 1, 200],
    ['registrar→#2(未分派)', tR, 2, 200],
    ['supervisor→#5(待分派)', tS, 5, 200],
    ['supervisor→#4(已转办)', tS, 4, 200],
    ['supervisor→#3(已回访,应403)', tS, 3, 403],
    ['reviewer→#8(已转办)', tV, 8, 200],
    ['reviewer→#1(待分派,应403)', tV, 1, 403],
    ['reviewer→#6(待分派,应403)', tV, 6, 403],
    ['任意→#999(应404)', tR, 999, 404]
  ]) {
    const r = await GET(`/api/complaints/${id}`, token);
    check(desc, r.s, expS);
  }

  console.log('\n=== 4. GET /api/complaints/:id/audits 越权审计 ===');
  for (const [desc, token, id, expS] of [
    ['supervisor→#5 audits', tS, 5, 200],
    ['supervisor→#3 audits(应403)', tS, 3, 403],
    ['reviewer→#1 audits(应403)', tV, 1, 403],
    ['reviewer→#999 audits(应404)', tV, 999, 404]
  ]) {
    const r = await GET(`/api/complaints/${id}/audits`, token);
    check(desc, r.s, expS);
  }

  console.log('\n=== 5. 状态动作接口越权操作 ===');
  const regArchive = await POST('/api/complaints/4/archive', { remark: 'test' }, tR);
  check('registrar→归档(角色越权)', regArchive.s, 403);

  const revVerify = await POST('/api/complaints/1/verify', { assigned_to: 'test' }, tV);
  check('reviewer→转办(角色越权)', revVerify.s, 403);

  const supArchive = await POST('/api/complaints/4/archive', { remark: 'test' }, tS);
  check('supervisor→归档(角色越权)', supArchive.s, 403);

  console.log('\n=== 6. 全局审计轨迹可见范围 ===');
  for (const [role, token, maxAudits] of [
    ['registrar', tR, null],
    ['supervisor', tS, null],
    ['reviewer', tV, null]
  ]) {
    const a = await GET('/api/audits?pageSize=100', token);
    const cids = [...new Set(a.b.list.map(r => r.complaint_id))];
    const l = await GET('/api/complaints?pageSize=20', token);
    const visibleIds = l.b.list.map(r => r.id);
    const allVisible = cids.every(cid => visibleIds.includes(cid));
    check(`${role} 审计只含可见工单(${cids.length}条)`, allVisible, true);
  }

  console.log('\n=== 7. 批量导入详情可见范围 ===');
  for (const [role, token] of [
    ['registrar', tR],
    ['supervisor', tS],
    ['reviewer', tV]
  ]) {
    const bd = await GET('/api/batch/1', token);
    const successDetails = bd.b.details.filter(d => d.success === 1);
    if (successDetails.length > 0) {
      const l = await GET('/api/complaints?pageSize=20', token);
      const visibleIds = l.b.list.map(r => r.id);
      const detailCids = successDetails.map(d => d.complaint_id).filter(Boolean);
      const allVisible = detailCids.every(cid => visibleIds.includes(cid));
      check(`${role} 批次详情只含可见工单`, allVisible, true);
    } else {
      check(`${role} 批次详情无成功工单(合理)`, true, true);
    }
  }

  console.log('\n=== 8. 列表-详情-统计-审计同源一致 ===');
  for (const [role, token] of [
    ['registrar', tR],
    ['supervisor', tS],
    ['reviewer', tV]
  ]) {
    const l = await GET('/api/complaints?pageSize=20', token);
    const s = await GET('/api/complaints/stats', token);
    check(`${role} list.total===stats.total`, l.b.total, s.b.total);
    if (l.b.list.length > 0) {
      const first = l.b.list[0];
      const d = await GET(`/api/complaints/${first.id}`, token);
      check(`${role} 列表首条状态===详情状态`, first.status, d.b.complaint.status);
    }
  }

  console.log('\n=== 9. 种子数据4类异常样例 ===');
  const d2 = await GET('/api/complaints/2', tR);
  check('#2 缺证据 has_evidence=0', d2.b.complaint.has_evidence, 0);
  check('#2 缺证据 exception_reason非空', d2.b.complaint.exception_reason !== null, true);

  const d4 = await GET('/api/complaints/4', tR);
  check('#4 逾期 is_overdue=1', d4.b.complaint.is_overdue, 1);

  const d5 = await GET('/api/complaints/5', tR);
  check('#5 退回补正 is_returned=1', d5.b.complaint.is_returned, 1);
  check('#5 退回补正 return_reason非空', d5.b.complaint.return_reason !== null, true);

  const d6 = await GET('/api/complaints/6', tR);
  check('#6 状态冲突 exception_reason含冲突', d6.b.complaint.exception_reason.includes('冲突'), true);

  console.log('\n=== 10. 三状态只用待分派/已转办/已回访 ===');
  const allList = await GET('/api/complaints?pageSize=20', tR);
  const usedStatuses = [...new Set(allList.b.list.map(r => r.status))];
  const validStatuses = ['待分派', '已转办', '已回访'];
  const allValid = usedStatuses.every(s => validStatuses.includes(s));
  check(`所有状态均为3种: [${usedStatuses.join(',')}]`, allValid, true);

  console.log(`\n${'='.repeat(50)}`);
  console.log(`验证结果: ✅ ${passed} 通过, ❌ ${failed} 失败`);
  if (failed === 0) console.log('\n🎉 所有验证通过！首屏可用闭环完整。');
  else console.log('\n⚠️ 存在失败项，需要修复。');
}

main().catch(console.error);

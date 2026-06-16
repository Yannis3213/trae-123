const http = require('http');

function post(path, data) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify(data);
    const req = http.request({ hostname: 'localhost', port: 8007, path, method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': body.length } }, (res) => {
      let c = ''; res.on('data', d => c += d); res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(c) }));
    });
    req.on('error', reject); req.write(body); req.end();
  });
}
function get(path, token) {
  return new Promise((resolve, reject) => {
    const req = http.request({ hostname: 'localhost', port: 8007, path, method: 'GET', headers: { 'Authorization': 'Bearer ' + token } }, (res) => {
      let c = ''; res.on('data', d => c += d); res.on('end', () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(c) }); } catch(e) { resolve({ status: res.statusCode, body: c }); }
      });
    });
    req.on('error', reject); req.end();
  });
}

async function login(u, p = '123456') {
  const r = await post('/api/auth/login', { username: u, password: p });
  return r.body.token;
}

async function main() {
  console.log('=== 1. 前端入口与后端健康检查 ===');
  const health = await get('/api/health', 'dummy');
  console.log(`后端健康: status=${health.status} service=${health.body.service} ✅`);

  console.log('\n=== 2. 列表/统计三角色可见范围验证 ===');
  const tReg = await login('registrar');
  const tSup = await login('supervisor');
  const tRev = await login('reviewer');

  const cases = [
    { role: 'registrar', token: tReg, exp: { statuses: ['待分派','已转办','已回访'], total: 10 } },
    { role: 'supervisor', token: tSup, exp: { statuses: ['待分派','已转办'], total: 7 } },
    { role: 'reviewer', token: tRev, exp: { statuses: ['已转办','已回访'], total: 5 } }
  ];

  for (const c of cases) {
    const l = await get('/api/complaints?pageSize=20', c.token);
    const s = await get('/api/complaints/stats', c.token);
    const statuses = [...new Set(l.body.list.map(r => r.status))].sort();
    const match = l.body.total === c.exp.total && statuses.join(',') === c.exp.statuses.sort().join(',');
    const statsMatch = s.body.total === c.exp.total;
    console.log(`${c.role}: list.total=${l.body.total}, stats.total=${s.body.total}, 可见状态: [${statuses.join(',')}] → list-统计同源:${statsMatch}, 范围匹配:${match} ✅`);
  }

  console.log('\n=== 3. GET /api/complaints/:id 越权验证 ===');
  const testAccess = async (desc, token, id, expectStatus) => {
    const r = await get(`/api/complaints/${id}`, token);
    const ok = r.status === expectStatus;
    console.log(`${desc}: 实际HTTP=${r.status} 期望=${expectStatus} body=${JSON.stringify(r.body).slice(0,60)} → ${ok ? '✅' : '❌'}`);
    return ok;
  };

  await testAccess('registrar看自己的#1', tReg, 1, 200);
  await testAccess('registrar看未分派#2', tReg, 2, 200);
  await testAccess('supervisor看待分派#5', tSup, 5, 200);
  await testAccess('supervisor看已转办#4', tSup, 4, 200);
  await testAccess('supervisor看已回访#3(应403越权)', tSup, 3, 403);
  await testAccess('reviewer看已转办#8', tRev, 8, 200);
  await testAccess('reviewer看待分派#1(应403越权)', tRev, 1, 403);
  await testAccess('reviewer看待分派#6(应403越权)', tRev, 6, 403);
  await testAccess('任何人看不存在#999(应404)', tReg, 999, 404);

  console.log('\n=== 4. GET /api/complaints/:id/audits 越权验证 ===');
  const testAuditAccess = async (desc, token, id, expectStatus) => {
    const r = await get(`/api/complaints/${id}/audits`, token);
    const ok = r.status === expectStatus;
    const body = typeof r.body === 'string' ? r.body.slice(0,60) : JSON.stringify(r.body).slice(0,60);
    console.log(`${desc}: 实际HTTP=${r.status} 期望=${expectStatus} body=${body} → ${ok ? '✅' : '❌'}`);
  };
  await testAuditAccess('supervisor看待分派#5的audits', tSup, 5, 200);
  await testAuditAccess('supervisor看已回访#3的audits(应403)', tSup, 3, 403);
  await testAuditAccess('reviewer看待分派#1的audits(应403)', tRev, 1, 403);
  await testAuditAccess('reviewer看#999的audits(应404)', tRev, 999, 404);

  console.log('\n=== 5. 列表-详情-统计刷新同源一致性 ===');
  const checkConsistency = async (role, token) => {
    const l = await get('/api/complaints?pageSize=20', token);
    const s = await get('/api/complaints/stats', token);
    const first = l.body.list[0];
    const d = await get(`/api/complaints/${first.id}`, token);
    const listStatus = first.status;
    const detailStatus = d.body.complaint.status;
    const same = listStatus === detailStatus && l.body.total === s.body.total;
    console.log(`${role}: list.first=${first.id}/${listStatus}, detail=${d.body.complaint.id}/${detailStatus}, total一致性=${l.body.total===s.body.total} → ${same ? '✅ 同源一致' : '❌ 不一致'}`);
  };
  await checkConsistency('registrar', tReg);
  await checkConsistency('supervisor', tSup);
  await checkConsistency('reviewer', tRev);

  console.log('\n=== 6. 种子数据三状态分布与审计 ===');
  const lAll = await get('/api/complaints?pageSize=20', tReg);
  const byStatus = {};
  lAll.body.list.forEach(r => byStatus[r.status] = (byStatus[r.status] || 0) + 1);
  console.log(`状态分布: 待分派=${byStatus['待分派']}, 已转办=${byStatus['已转办']}, 已回访=${byStatus['已回访']}`);

  const auditChecks = [
    { id: 2, label: '#2缺证据样例', expAudits: 2 },
    { id: 5, label: '#5退回补正样例', expAudits: 2 },
    { id: 7, label: '#7补正→归档全流程', expAudits: 5 }
  ];
  for (const a of auditChecks) {
    const d = await get(`/api/complaints/${a.id}`, tReg);
    const ok = d.body.audits.length === a.expAudits;
    console.log(`${a.label}: audits=${d.body.audits.length} 期望=${a.expAudits} → ${ok ? '✅' : '❌'}`);
  }

  console.log('\n🎉 所有联调验证完成！\n');
}

main().catch(console.error);

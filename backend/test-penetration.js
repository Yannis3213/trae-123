const http = require('http');

function request(options, data = null) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', (chunk) => body += chunk);
      res.on('end', () => {
        try {
          resolve({
            status: res.statusCode,
            data: body ? JSON.parse(body) : null
          });
        } catch (e) {
          resolve({ status: res.statusCode, data: body });
        }
      });
    });
    req.on('error', reject);
    if (data) req.write(JSON.stringify(data));
    req.end();
  });
}

function log(title, result) {
  console.log(`\n=== ${title} ===`);
  console.log(`  Status: ${result.status}`);
  console.log(`  Response:`, JSON.stringify(result.data, null, 2));
}

async function main() {
  const baseOpts = {
    hostname: 'localhost',
    port: 18010,
    headers: { 'Content-Type': 'application/json' }
  };

  console.log('========================================');
  console.log('  眼科诊所检查记录系统 - 穿透测试');
  console.log('========================================');

  console.log('\n--- 步骤1: 登录获取Token ---');
  const [optRes, docRes, opsRes] = await Promise.all([
    request({ ...baseOpts, path: '/api/auth/login', method: 'POST' }, { username: 'yanguangshi', password: '123456' }),
    request({ ...baseOpts, path: '/api/auth/login', method: 'POST' }, { username: 'yanke', password: '123456' }),
    request({ ...baseOpts, path: '/api/auth/login', method: 'POST' }, { username: 'yunying', password: '123456' })
  ]);
  log('验光师登录', optRes);
  log('眼科医生登录', docRes);
  log('运营主管登录', opsRes);

  const optToken = optRes.data?.data?.token;
  const docToken = docRes.data?.data?.token;
  const opsToken = opsRes.data?.data?.token;

  if (!optToken || !docToken || !opsToken) {
    console.log('\n❌ 登录失败，终止测试');
    return;
  }

  console.log('\n--- 步骤2: 获取检查记录列表 ---');
  const listRes = await request({
    ...baseOpts,
    path: '/api/records?status=pending_review',
    method: 'GET',
    headers: { ...baseOpts.headers, 'Authorization': `Bearer ${optToken}` }
  });
  log('验光师获取待复核列表', listRes);
  const records = listRes.data?.data?.list || [];
  console.log('  获取到记录数量:', records.length);

  if (records.length === 0) {
    console.log('\n❌ 没有可用的测试记录');
    return;
  }

  const testRecord = records[0];
  const recordId = testRecord.id;
  console.log('\n  使用测试记录 ID:', recordId, '状态:', testRecord.status, '版本:', testRecord.version);

  console.log('\n--- 步骤3: 获取预警队列 ---');
  const queueRes = await request({
    ...baseOpts,
    path: '/api/dashboard/queue',
    method: 'GET',
    headers: { ...baseOpts.headers, 'Authorization': `Bearer ${docToken}` }
  });
  log('眼科医生获取预警队列', queueRes);

  console.log('\n--- 步骤4: 获取记录详情 ---');
  const detailRes = await request({
    ...baseOpts,
    path: `/api/records/${recordId}`,
    method: 'GET',
    headers: { ...baseOpts.headers, 'Authorization': `Bearer ${docToken}` }
  });
  log('获取记录详情', detailRes);
  const currentVersion = detailRes.data?.data?.version || testRecord.version;
  console.log('  当前版本号:', currentVersion);

  console.log('\n--- 步骤5: 越权测试 (验光师尝试归档) ---');
  const authzRes = await request({
    ...baseOpts,
    path: `/api/records/${recordId}/process`,
    method: 'POST',
    headers: { ...baseOpts.headers, 'Authorization': `Bearer ${optToken}` }
  }, { action: 'archive', version: currentVersion });
  log('验光师尝试归档(应403)', authzRes);

  console.log('\n--- 步骤6: 版本冲突测试 (使用旧版本号) ---');
  const conflictRes = await request({
    ...baseOpts,
    path: `/api/records/${recordId}/process`,
    method: 'POST',
    headers: { ...baseOpts.headers, 'Authorization': `Bearer ${docToken}` }
  }, { action: 'verify', version: 999 });
  log('旧版本号提交(应409)', conflictRes);

  console.log('\n--- 步骤7: 状态顺序测试 (草稿状态尝试归档) ---');
  const draftRecords = listRes.data?.data?.list || [];
  if (draftRecords.length > 0) {
    const draftId = testRecord.id;
    const wrongOrderRes = await request({
      ...baseOpts,
      path: `/api/records/${draftId}/process`,
      method: 'POST',
      headers: { ...baseOpts.headers, 'Authorization': `Bearer ${opsToken}` }
    }, { action: 'archive', version: 1 });
    log('运营主管在非待归档状态尝试归档(应400)', wrongOrderRes);
  }

  console.log('\n--- 步骤8: 获取审计轨迹 ---');
  const auditRes = await request({
    ...baseOpts,
    path: `/api/records/${recordId}/audit`,
    method: 'GET',
    headers: { ...baseOpts.headers, 'Authorization': `Bearer ${optToken}` }
  });
  log('获取审计轨迹', auditRes);

  console.log('\n--- 步骤9: 获取异常原因列表 ---');
  const reasonRes = await request({
    ...baseOpts,
    path: '/api/exception-reasons',
    method: 'GET',
    headers: { ...baseOpts.headers, 'Authorization': `Bearer ${docToken}` }
  });
  log('获取异常原因列表', reasonRes);

  console.log('\n========================================');
  console.log('  穿透测试完成！');
  console.log('========================================');
}

main().catch(console.error);

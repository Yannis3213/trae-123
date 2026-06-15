const API = 'http://localhost:8010';

async function t(name, method, path, token, body) {
  console.log('---', name, '---');
  const res = await fetch(API + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'x-auth-token': token || '',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  console.log('status:', res.status);
  console.log(JSON.stringify(data, null, 2).slice(0, 600));
  console.log();
  return { status: res.status, data };
}

async function main() {
  await t(
    '1. registrar 创建跟进单',
    'POST', '/api/followup', 'token-registrar',
    {
      customer_name: '测试客户',
      loan_id: 'LNTEST001',
      loan_amount: 100000,
      followup_type: 'return_visit',
      urgency: 'normal',
      title: '测试发起跟进单',
      description: '测试描述',
      responsible_person: 'U001',
      deadline: '2026-06-30 18:00:00',
      opinion: '发起意见',
      audit_note: '发起审计备注',
    }
  );

  await t('2. registrar 查看草稿 F202606009', 'GET', '/api/followup/F202606009', 'token-registrar');
  await t('3. supervisor 越权查看草稿 F202606009', 'GET', '/api/followup/F202606009', 'token-supervisor');
  await t('4. reviewer 查看草稿 F202606009', 'GET', '/api/followup/F202606009', 'token-reviewer');

  await t(
    '5. 草稿提交（缺字段）',
    'POST', '/api/followup/F202606009/submit', 'token-registrar',
    { opinion: '', audit_note: '' }
  );

  await t(
    '6. 草稿提交（正常）',
    'POST', '/api/followup/F202606009/submit', 'token-registrar',
    {
      opinion: '草稿提交意见',
      audit_note: '草稿提交审计',
      responsible_person: 'U001',
      deadline: '2026-06-30 18:00:00',
      version: 1,
    }
  );

  await t('7. registrar 越权查看复核中 F202606002', 'GET', '/api/followup/F202606002', 'token-registrar');
}

main();

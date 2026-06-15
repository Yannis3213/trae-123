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
  console.log(JSON.stringify(data, null, 2).slice(0, 400));
  console.log();
  return { status: res.status, data };
}

async function main() {
  await t(
    '1. registrar 创建跟进单（正确字段 loan_no）',
    'POST', '/api/followup', 'token-registrar',
    {
      customer_name: '测试客户',
      loan_no: 'LNTEST001',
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

  await t(
    '2. supervisor 尝试创建跟进单（越权）',
    'POST', '/api/followup', 'token-supervisor',
    {
      customer_name: '测试',
      loan_no: 'LNTEST002',
      loan_amount: 1000,
      followup_type: 'return_visit',
      title: 't',
      responsible_person: 'U002',
      deadline: '2026-06-30 18:00:00',
      opinion: 'o',
      audit_note: 'a',
    }
  );

  await t('3. 列表（registrar）', 'GET', '/api/followup', 'token-registrar');
}

main();

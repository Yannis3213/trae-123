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
    '1. 创建缺 opinion（预期 400 missing_opinion）',
    'POST', '/api/followup', 'token-registrar',
    {
      customer_name: '测试客户', loan_no: 'LNTEST01', loan_amount: 100000,
      followup_type: 'return_visit', title: '测试', responsible_person: 'U001',
      deadline: '2026-06-30 18:00:00', audit_note: '审计备注',
    }
  );

  const create = await t(
    '2. 创建完整（预期 200 返回新 ID）',
    'POST', '/api/followup', 'token-registrar',
    {
      customer_name: '测试客户A', loan_no: 'LNTEST02', loan_amount: 200000,
      followup_type: 'return_visit', urgency: 'normal', title: '测试发起A',
      description: '测试描述内容',
      responsible_person: 'U004', deadline: '2026-06-30 18:00:00',
      opinion: '发起意见：客户还款正常，材料齐全', audit_note: '审计备注：登记员发起，流程合规',
      attachments: [
        { name: '客户身份证.pdf', type: 'document' },
        { name: '回访记录表.xlsx', type: 'spreadsheet' },
      ],
    }
  );

  if (create.status === 200 && create.data.id) {
    const newId = create.data.id;
    await t(`3. 查看新单据详情（含处理记录、审计备注、附件）`, 'GET', `/api/followup/${newId}`, 'token-registrar');
    await t(
      '4. 草稿提交审核（完整字段）',
      'POST', `/api/followup/${newId}/submit`, 'token-registrar',
      {
        opinion: '提交意见：材料已齐全，提交审核',
        audit_note: '审计备注：已核验所有附件',
        responsible_person: 'U004',
        deadline: '2026-06-30 18:00:00',
        version: 1,
      }
    );
  }

  await t(
    '5. supervisor 查看草稿 F202606009（越权 403）',
    'GET', '/api/followup/F202606009', 'token-supervisor'
  );

  await t(
    '6. reviewer 查看草稿 F202606009（有权 200）',
    'GET', '/api/followup/F202606009', 'token-reviewer'
  );

  const d = await t('7. 查看 F202606009 草稿详情', 'GET', '/api/followup/F202606009', 'token-registrar');
  if (d.status === 200) {
    console.log('附件数量:', d.data.attachments?.length);
    console.log('处理记录 opinion:', d.data.records?.[0]?.opinion);
  }
}

main();

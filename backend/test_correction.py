import urllib.request
import json

def api_request(url, method='GET', data=None, token=None):
    headers = {'Content-Type': 'application/json'}
    if token:
        headers['Authorization'] = f'Bearer {token}'
    
    body = json.dumps(data).encode() if data else None
    req = urllib.request.Request(url, data=body, headers=headers, method=method)
    
    try:
        resp = urllib.request.urlopen(req)
        return resp.status, json.loads(resp.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read())

print("=" * 70)
print("   冷链物流仓系统 - 补正证据和权限闭环测试")
print("=" * 70)

# 登录
print("\n【测试 1】登录所有角色")
print("-" * 70)
users = {}
for role_info in [
    ('warehouse_keeper', '123456', '仓管员'),
    ('temp_supervisor', '123456', '温控主管'),
    ('warehouse_manager', '123456', '仓储经理'),
]:
    status, result = api_request(
        'http://localhost:8010/api/auth/login',
        method='POST',
        data={'username': role_info[0], 'password': role_info[1]}
    )
    users[role_info[2]] = result['access_token']
    print(f"✓ {role_info[2]} 登录成功")

keeper_token = users['仓管员']
supervisor_token = users['温控主管']
manager_token = users['仓储经理']

# 先获取单据当前版本
print("\n【准备】获取单据当前版本")
print("-" * 70)
status, detail2 = api_request(
    'http://localhost:8010/api/cold-chain-outbound-orders/2',
    token=keeper_token
)
status, detail4 = api_request(
    'http://localhost:8010/api/cold-chain-outbound-orders/4',
    token=keeper_token
)
version2 = detail2['version'] if status == 200 else 1
version4 = detail4['version'] if status == 200 else 1
print(f"单据2版本: v{version2}")
print(f"单据4版本: v{version4}")

# 测试2: 派发缺材料单据时不带补正说明 - 应该被拒绝
print("\n【测试 2】派发缺材料单据不带补正说明 - 强制校验")
print("-" * 70)
status, result = api_request(
    'http://localhost:8010/api/cold-chain-outbound-orders/transition',
    method='POST',
    data={
        'order_id': 2,
        'current_version': version2,
        'action': '派发',
        'to_status': '处理中',
        'next_handler': '李主管',
    },
    token=keeper_token
)
if status == 400 and '必须提交补正说明' in result.get('detail', ''):
    print(f"✓ 正确拦截不带补正说明的派发: {result.get('detail', '')}")
else:
    print(f"✗ 未正确拦截，状态码: {status}, 结果: {result}")

# 测试3: 派发缺材料单据时带补正说明但缺附件 - 应该被拒绝（附件校验先触发）
print("\n【测试 3】派发缺材料单据带补正说明但缺附件 - 附件校验")
print("-" * 70)
# 重新获取版本（因为上一个请求可能改变了版本）
status, detail2 = api_request(
    'http://localhost:8010/api/cold-chain-outbound-orders/2',
    token=keeper_token
)
version2 = detail2['version'] if status == 200 else version2

status, result = api_request(
    'http://localhost:8010/api/cold-chain-outbound-orders/transition',
    method='POST',
    data={
        'order_id': 2,
        'current_version': version2,
        'action': '派发',
        'to_status': '处理中',
        'next_handler': '李主管',
        'correction_note': '质检报告已上传，产品质量合格'
    },
    token=keeper_token
)
if status == 400 and '补正未完成' in result.get('detail', ''):
    print(f"✓ 正确拦截缺附件的派发: {result.get('detail', '')}")
else:
    print(f"  结果: 状态码={status}, {result.get('detail', '')}")

# 测试4: 批量派发缺材料单据不带补正说明 - 应该被拦截
print("\n【测试 4】批量派发缺材料单据不带补正说明 - 强制校验")
print("-" * 70)
# 重新获取版本
status, detail2 = api_request(
    'http://localhost:8010/api/cold-chain-outbound-orders/2',
    token=keeper_token
)
version2 = detail2['version'] if status == 200 else version2

status, result = api_request(
    'http://localhost:8010/api/cold-chain-outbound-orders/batch-process',
    method='POST',
    data={
        'items': [
            {
                'order_id': 2,
                'current_version': version2,
                'action': '派发',
                'to_status': '处理中',
                'next_handler': '李主管',
            }
        ]
    },
    token=keeper_token
)
if status == 200 or status == 201:
    batch_item = result['results'][0]
    if not batch_item['success'] and '必须提交补正说明' in batch_item['message']:
        print(f"✓ 批量处理正确拦截不带补正说明的派发")
        print(f"  失败消息: {batch_item['message'][:80]}...")
        print(f"  失败留痕 - 状态: {batch_item.get('status')}, 版本: v{batch_item.get('version')}")
    else:
        print(f"  结果: 成功={batch_item['success']}, 消息={batch_item['message']}")
else:
    print(f"  状态码: {status}")

# 测试5: 验证失败留痕 - 检查处理记录和审计备注
print("\n【测试 5】验证失败留痕 - 处理记录和审计备注")
print("-" * 70)
status, detail = api_request(
    'http://localhost:8010/api/cold-chain-outbound-orders/2',
    token=keeper_token
)
if status == 200:
    processing_records = detail.get('processing_records', [])
    audit_remarks = detail.get('audit_remarks', [])
    
    has_batch_intercept = any('批量' in r.get('action', '') for r in processing_records)
    has_batch_audit = any('批量' in a.get('remark', '') for a in audit_remarks)
    
    print(f"处理记录数: {len(processing_records)}")
    print(f"审计备注数: {len(audit_remarks)}")
    print(f"批量拦截记录: {'✓' if has_batch_intercept else '✗'}")
    print(f"批量审计备注: {'✓' if has_batch_audit else '✗'}")
    
    # 打印最新的处理记录
    if processing_records:
        latest = processing_records[0]
        print(f"\n最新处理记录:")
        print(f"  动作: {latest['action']}")
        print(f"  节点: {latest['node']}")
        print(f"  处理人: {latest['handler']} ({latest.get('handler_role', '')})")
        if latest.get('exception_tag'):
            print(f"  异常标签: {latest['exception_tag']}")
        if latest.get('result'):
            print(f"  结果: {latest['result'][:80]}...")
    
    if audit_remarks:
        latest = audit_remarks[0]
        print(f"\n最新审计备注:")
        print(f"  创建人: {latest['created_by']} ({latest.get('created_by_role', '')})")
        print(f"  备注: {latest['remark'][:80]}...")

# 测试6: 验证异常历史补正留痕
print("\n【测试 6】验证异常历史补正留痕 - resolved_by/resolved_at/correction_note")
print("-" * 70)
status, detail = api_request(
    'http://localhost:8010/api/cold-chain-outbound-orders/1',
    token=supervisor_token
)
if status == 200:
    exception_reasons = detail.get('exception_reasons', [])
    print(f"正常流转单据异常历史数: {len(exception_reasons)}")
    for e in exception_reasons:
        if e['resolved']:
            has_all_fields = all([
                e.get('resolved_by'),
                e.get('resolved_at'),
                e.get('correction_note')
            ])
            print(f"  异常: {e['exception_tag']}")
            print(f"  解决人: {e.get('resolved_by', 'N/A')} {'✓' if e.get('resolved_by') else '✗'}")
            print(f"  解决时间: {e.get('resolved_at', 'N/A')} {'✓' if e.get('resolved_at') else '✗'}")
            print(f"  补正说明: {e.get('correction_note', 'N/A')} {'✓' if e.get('correction_note') else '✗'}")
            print(f"  补正留痕完整: {'✓' if has_all_fields else '✗'}")

# 测试7: 权限闭环 - 详情/附件/审计备注接口按角色限制
print("\n【测试 7】权限闭环 - 详情/附件/审计备注接口按角色限制")
print("-" * 70)

# 仓管员访问处理中单据详情 - 拒绝
status, result = api_request(
    'http://localhost:8010/api/cold-chain-outbound-orders/1',
    token=keeper_token
)
if status == 403:
    print(f"✓ 仓管员访问处理中单据详情被拒绝: {result.get('detail', '')}")
else:
    print(f"✗ 仓管员访问处理中单据详情未被拒绝，状态码: {status}")

# 仓管员添加审计备注到处理中单据 - 拒绝
status, result = api_request(
    'http://localhost:8010/api/cold-chain-outbound-orders/1/audit-remarks',
    method='POST',
    data={'remark': '测试备注'},
    token=keeper_token
)
if status == 403:
    print(f"✓ 仓管员添加审计备注到处理中单据被拒绝")
else:
    print(f"  审计备注权限测试结果: 状态码={status}, 结果={result.get('detail', '')}")

# 测试8: 数据一致性 - 列表/详情/批量结果
print("\n【测试 8】数据一致性 - 列表/详情/批量结果")
print("-" * 70)

# 获取仓管员列表
status, list_result = api_request(
    'http://localhost:8010/api/cold-chain-outbound-orders',
    token=keeper_token
)
list_orders = {o['id']: o for o in list_result['items']}

all_consistent = True
for oid, list_order in list_orders.items():
    status, detail = api_request(
        f'http://localhost:8010/api/cold-chain-outbound-orders/{oid}',
        token=keeper_token
    )
    if status == 200:
        consistent = True
        fields = ['status', 'version', 'warning_level', 'current_handler', 'exception_tag']
        for field in fields:
            lv = list_order.get(field)
            dv = detail.get(field)
            if lv != dv:
                print(f"✗ 单据 {list_order['order_no']} {field} 不一致: 列表={lv}, 详情={dv}")
                consistent = False
                all_consistent = False
        if consistent:
            print(f"✓ 单据 {list_order['order_no']}: 列表与详情一致")

if all_consistent:
    print("\n✓ 所有单据在列表和详情中的状态/版本/预警/处理人/异常标签保持一致")

# 测试9: 派发退回补正单据 - 验证补正说明和附件都必须
print("\n【测试 9】派发退回补正单据不带补正说明 - 强制校验")
print("-" * 70)
# 重新获取版本
status, detail4 = api_request(
    'http://localhost:8010/api/cold-chain-outbound-orders/4',
    token=keeper_token
)
version4 = detail4['version'] if status == 200 else version4

status, result = api_request(
    'http://localhost:8010/api/cold-chain-outbound-orders/transition',
    method='POST',
    data={
        'order_id': 4,
        'current_version': version4,
        'action': '派发',
        'to_status': '处理中',
        'next_handler': '李主管',
    },
    token=keeper_token
)
if status == 400 and '必须提交补正说明' in result.get('detail', ''):
    print(f"✓ 正确拦截退回补正单据不带补正说明的派发: {result.get('detail', '')}")
else:
    print(f"  结果: 状态码={status}, {result.get('detail', '')}")

print("\n" + "=" * 70)
print("测试完成！")
print("=" * 70)

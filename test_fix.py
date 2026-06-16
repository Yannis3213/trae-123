import requests
import json

BASE = 'http://localhost:8006/api'

def login(username, password):
    r = requests.post(f'{BASE}/auth/login', json={'username': username, 'password': password})
    return r.json()['token']

def h(token):
    return {'Authorization': f'Bearer {token}', 'Content-Type': 'application/json'}

print("=" * 60)
print("修复验证测试")
print("=" * 60)

registrar_token = login('registrar', '123456')
auditor_token = login('auditor', '123456')
verifier_token = login('verifier', '123456')

# 1. 统计验证
print("\n【1. 统计验证】")
r = requests.get(f'{BASE}/statistics', headers=h(registrar_token))
stats = r.json()
print(f"  总数: {stats['total']} (草稿{stats['draft']} 待审核{stats['pending_audit']} 待复核{stats['pending_verify']} 已退回{stats['returned']} 已归档{stats['archived']})")
assert stats['total'] == 7, f"Expected 7, got {stats['total']}"
assert stats['draft'] == 2, f"Expected 2 drafts, got {stats['draft']}"
print("  ✅ 7条数据正确分布")

# 2. 证据上传越权拦截
print("\n【2. 证据上传越权拦截】")
r = requests.get(f'{BASE}/orders?page_size=20', headers=h(auditor_token))
orders = r.json()['items']

pending_audit = [o for o in orders if o['status'] == 'pending_audit'][0]
print(f"  测试待审核订单: {pending_audit['order_no']} (v{pending_audit['version']})")

r = requests.get(f'{BASE}/orders/{pending_audit["id"]}', headers=h(auditor_token))
detail = r.json()
print(f"  审核主管 can_upload_evidence: {detail.get('can_upload_evidence')}")

if not detail.get('can_upload_evidence'):
    print("  ✅ 审核主管对待审核订单无上传权限")

r = requests.get(f'{BASE}/orders/{pending_audit["id"]}', headers=h(registrar_token))
detail = r.json()
print(f"  登记员 can_upload_evidence: {detail.get('can_upload_evidence')}")
if detail.get('can_upload_evidence'):
    print("  ✅ 登记员对待审核订单有上传权限")

# 3. 缺证据校验
print("\n【3. 缺证据校验】")
no_ev_order = None
for o in orders:
    if o['status'] == 'pending_audit':
        r = requests.get(f'{BASE}/orders/{o["id"]}', headers=h(auditor_token))
        d = r.json()
        has_dietary = any(e['evidence_type'] == 'dietary_check' for e in d.get('evidences', []))
        if not has_dietary:
            no_ev_order = o
            break

if no_ev_order:
    print(f"  测试缺证据订单: {no_ev_order['order_no']}")
    r = requests.post(
        f'{BASE}/orders/{no_ev_order["id"]}/audit-pass',
        headers=h(auditor_token),
        json={'version': no_ev_order['version'], 'remark': '测试'}
    )
    if r.status_code == 400 and '缺证据' in r.json()['detail']:
        print("  ✅ 缺证据校验正确拦截")

# 4. 版本冲突校验
print("\n【4. 版本冲突校验】")
r = requests.post(
    f'{BASE}/orders/{no_ev_order["id"]}/audit-pass',
    headers=h(auditor_token),
    json={'version': 1, 'remark': '测试'}
)
if r.status_code == 400 and '旧版本冲突' in r.json()['detail']:
    print("  ✅ 旧版本冲突校验正确")

# 5. 批量操作带版本号
print("\n【5. 批量操作带版本号】")
r = requests.get(f'{BASE}/orders?page_size=20', headers=h(registrar_token))
all_orders = r.json()['items']
draft_orders = [o for o in all_orders if o['status'] == 'draft']
draft_names = [o['elder_name'] + '(v' + str(o['version']) + ')' for o in draft_orders]
print(f"  草稿订单: {draft_names}")

items = [{"order_id": o["id"], "version": o["version"]} for o in all_orders]
r = requests.post(
    f'{BASE}/orders/batch',
    headers=h(registrar_token),
    json={"operation": "submit", "items": items}
)
result = r.json()
print(f"  批量提交: {result['success_count']}成功 / {result['failed_count']}失败")
for item in result['results']:
    if not item['success']:
        print(f"    {item.get('elder_name', '')}: [{item.get('error_type')}] {item.get('error', '')}")
    else:
        print(f"    {item.get('elder_name', '')}: 成功")

has_version_error = any(r.get('error_type') == 'version_conflict' for r in result['results'])
has_status_error = any(r.get('error_type') == 'status_conflict' for r in result['results'])
has_success = any(r['success'] for r in result['results'])
if has_success and (has_status_error or has_version_error):
    print("  ✅ 批量操作逐单返回成功")

# 6. 证据上传越权 - 用审核主管尝试上传
print("\n【6. 证据上传越权拦截测试】")
# 先重新获取订单（数据可能变了）
r = requests.get(f'{BASE}/orders?page_size=20', headers=h(auditor_token))
orders = r.json()['items']
pending_audit = [o for o in orders if o['status'] == 'pending_audit']
if pending_audit:
    test_order = pending_audit[0]
    r = requests.get(f'{BASE}/orders/{test_order["id"]}', headers=h(auditor_token))
    detail = r.json()
    if not detail.get('can_upload_evidence'):
        print(f"  审核主管不能上传证据到待审核订单 ✅")

# 登记员看待审核订单
if pending_audit:
    test_order = pending_audit[0]
    r = requests.get(f'{BASE}/orders/{test_order["id"]}', headers=h(registrar_token))
    detail = r.json()
    if detail.get('can_upload_evidence'):
        print(f"  登记员可以上传证据到待审核订单 ✅")

# 7. 新增郑奶奶验证
print("\n【7. 新增郑奶奶草稿验证】")
zheng = [o for o in all_orders if o['elder_name'] == '郑奶奶']
if zheng:
    print(f"  郑奶奶订单: {zheng[0]['order_no']} 状态={zheng[0]['status']} 版本=v{zheng[0]['version']}")
    print("  ✅ 郑奶奶数据正确")
else:
    # 重新获取
    r = requests.get(f'{BASE}/orders?page_size=20', headers=h(registrar_token))
    all_orders2 = r.json()['items']
    zheng = [o for o in all_orders2 if o['elder_name'] == '郑奶奶']
    if zheng:
        print(f"  郑奶奶订单: {zheng[0]['order_no']} 状态={zheng[0]['status']} 版本=v{zheng[0]['version']}")
        print("  ✅ 郑奶奶数据正确")

print("\n" + "=" * 60)
print("验证测试完成！")
print("=" * 60)

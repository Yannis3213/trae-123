import requests
import json
import io

BASE = 'http://localhost:8006/api'

def login(username, password):
    r = requests.post(f'{BASE}/auth/login', json={'username': username, 'password': password})
    return r.json()['token']

def h(token):
    return {'Authorization': f'Bearer {token}', 'Content-Type': 'application/json'}

print("=" * 60)
print("完整闭环验证测试")
print("=" * 60)

registrar_token = login('registrar', '123456')
auditor_token = login('auditor', '123456')
verifier_token = login('verifier', '123456')

print("\n【1. 统计验证 - 7条演示数据】")
r = requests.get(f'{BASE}/statistics', headers=h(registrar_token))
stats = r.json()
print(f"  总数: {stats['total']} (草稿{stats['draft']} 待审核{stats['pending_audit']} 待复核{stats['pending_verify']} 已退回{stats['returned']} 已归档{stats['archived']})")
assert stats['total'] == 7, f"Expected 7, got {stats['total']}"
assert stats['draft'] == 2
assert stats['pending_audit'] == 2
assert stats['pending_verify'] == 1
assert stats['returned'] == 1
assert stats['archived'] == 1
print("  ✅ 7条数据正确分布")

r = requests.get(f'{BASE}/orders?page_size=20', headers=h(registrar_token))
all_orders = r.json()['items']

draft_orders = [o for o in all_orders if o['status'] == 'draft']
pending_audit_orders = [o for o in all_orders if o['status'] == 'pending_audit']
pending_verify_orders = [o for o in all_orders if o['status'] == 'pending_verify']
returned_orders = [o for o in all_orders if o['status'] == 'returned']
archived_orders = [o for o in all_orders if o['status'] == 'archived']

print("\n【2. 前端详情页提交携带版本号 - submit API 接受 version】")
draft_order = draft_orders[0]
print(f"  测试草稿订单: {draft_order['elder_name']} {draft_order['order_no']} v{draft_order['version']}")
r = requests.post(
    f'{BASE}/orders/{draft_order["id"]}/submit',
    headers=h(registrar_token),
    json={'version': draft_order['version']}
)
if r.status_code == 200:
    print("  ✅ 提交成功（携带正确版本号）")
    updated = r.json()
    assert updated['version'] == draft_order['version'] + 1
    print(f"  ✅ 版本号从 v{draft_order['version']} 升级到 v{updated['version']}")
else:
    print(f"  ❌ 提交失败: {r.json()}")

print("\n【3. 提交版本冲突校验】")
draft_order2 = draft_orders[1]
r = requests.post(
    f'{BASE}/orders/{draft_order2["id"]}/submit',
    headers=h(registrar_token),
    json={'version': 999}
)
if r.status_code == 400 and '旧版本冲突' in r.json()['detail']:
    print("  ✅ 提交旧版本冲突校验正确（v999 vs v1）")
else:
    print(f"  ❌ 预期版本冲突，实际: {r.status_code} {r.json()}")

print("\n【4. 证据上传 FormData 与后端 multipart 对齐】")
r = requests.get(f'{BASE}/orders?page_size=20', headers=h(registrar_token))
all_orders = r.json()['items']
remaining_draft = [o for o in all_orders if o['status'] == 'draft']
if remaining_draft:
    test_order = remaining_draft[0]
    r = requests.get(f'{BASE}/orders/{test_order["id"]}', headers=h(registrar_token))
    detail = r.json()
    assert detail['can_upload_evidence'] == True
    print(f"  登记员对草稿订单可上传证据: can_upload_evidence={detail['can_upload_evidence']}")

    fake_file = io.BytesIO(b"test evidence content")
    r = requests.post(
        f'{BASE}/orders/{test_order["id"]}/evidences',
        headers={'Authorization': f'Bearer {registrar_token}'},
        files={'file': ('test_evidence.pdf', fake_file, 'application/pdf')},
        data={
            'evidence_type': 'meal_arrangement',
            'title': '测试餐食安排证据',
            'remark': '验证FormData对齐',
        }
    )
    if r.status_code == 200:
        print("  ✅ 证据上传成功（FormData字段与后端multipart完全对齐）")
        ev = r.json()
        assert ev['evidence_type'] == 'meal_arrangement'
        assert ev['title'] == '测试餐食安排证据'
        assert ev['remark'] == '验证FormData对齐'
        print(f"  ✅ 返回数据一致: type={ev['evidence_type']}, title={ev['title']}")
    else:
        print(f"  ❌ 上传失败: {r.status_code} {r.json()}")

print("\n【5. 证据上传越权拦截 + 操作记录】")
pending_audit = [o for o in all_orders if o['status'] == 'pending_audit']
if pending_audit:
    pa_order = pending_audit[0]
    r = requests.get(f'{BASE}/orders/{pa_order["id"]}', headers=h(auditor_token))
    detail = r.json()
    print(f"  审核主管对待审核订单 can_upload_evidence: {detail['can_upload_evidence']}")
    assert detail['can_upload_evidence'] == False

    fake_file2 = io.BytesIO(b"unauthorized upload")
    r = requests.post(
        f'{BASE}/orders/{pa_order["id"]}/evidences',
        headers={'Authorization': f'Bearer {auditor_token}'},
        files={'file': ('unauthorized.pdf', fake_file2, 'application/pdf')},
        data={
            'evidence_type': 'dietary_check',
            'title': '越权测试',
            'remark': '',
        }
    )
    if r.status_code == 403:
        print("  ✅ 审核主管上传证据被越权拦截（403）")
    else:
        print(f"  ❌ 预期403，实际: {r.status_code} {r.json()}")

    r = requests.get(f'{BASE}/orders/{pa_order["id"]}', headers=h(registrar_token))
    detail = r.json()
    assert detail['can_upload_evidence'] == True
    fake_file3 = io.BytesIO(b"authorized upload")
    r = requests.post(
        f'{BASE}/orders/{pa_order["id"]}/evidences',
        headers={'Authorization': f'Bearer {registrar_token}'},
        files={'file': ('dietary_check.pdf', fake_file3, 'application/pdf')},
        data={
            'evidence_type': 'dietary_check',
            'title': '禁忌校验证据-登记员上传',
            'remark': '补充证据',
        }
    )
    if r.status_code == 200:
        print("  ✅ 登记员上传证据到待审核订单成功")

        r = requests.get(f'{BASE}/orders/{pa_order["id"]}', headers=h(registrar_token))
        logs = r.json()['operation_logs']
        upload_log = [l for l in logs if l['operation_type'] == 'evidence_upload']
        if upload_log:
            print(f"  ✅ 操作记录已写入: {upload_log[0]['operation_desc']}")
        else:
            print("  ❌ 操作记录未找到")
    else:
        print(f"  ❌ 登记员上传失败: {r.status_code} {r.json()}")

print("\n【6. 缺证据校验 - 审核被拦截】")
r = requests.get(f'{BASE}/orders?page_size=20', headers=h(registrar_token))
all_orders = r.json()['items']
pending_audit = [o for o in all_orders if o['status'] == 'pending_audit']
if pending_audit:
    for pa in pending_audit:
        r = requests.get(f'{BASE}/orders/{pa["id"]}', headers=h(auditor_token))
        d = r.json()
        has_dietary = any(e['evidence_type'] == 'dietary_check' for e in d.get('evidences', []))
        if not has_dietary:
            r = requests.post(
                f'{BASE}/orders/{pa["id"]}/audit-pass',
                headers=h(auditor_token),
                json={'version': pa['version'], 'remark': '测试缺证据'}
            )
            if r.status_code == 400 and '缺证据' in r.json()['detail']:
                print(f"  ✅ {pa['elder_name']} 缺禁忌校验证据被正确拦截")
            break

print("\n【7. 审核版本冲突校验】")
if pending_audit:
    pa = pending_audit[0]
    r = requests.post(
        f'{BASE}/orders/{pa["id"]}/audit-pass',
        headers=h(auditor_token),
        json={'version': 1, 'remark': '旧版本测试'}
    )
    if r.status_code == 400 and '旧版本冲突' in r.json()['detail']:
        print(f"  ✅ 审核旧版本冲突校验正确")
    else:
        print(f"  结果: {r.status_code} {r.json()}")

print("\n【8. 批量提交带版本号（含版本冲突）】")
r = requests.get(f'{BASE}/orders?page_size=20', headers=h(registrar_token))
all_orders = r.json()['items']
items = [{"order_id": o["id"], "version": o["version"]} for o in all_orders]
items_with_conflict = [{"order_id": o["id"], "version": 999} for o in all_orders]

r = requests.post(
    f'{BASE}/orders/batch',
    headers=h(registrar_token),
    json={"operation": "submit", "items": items_with_conflict}
)
result = r.json()
version_conflicts = [r for r in result['results'] if r.get('error_type') == 'version_conflict']
status_conflicts = [r for r in result['results'] if r.get('error_type') == 'status_conflict']
print(f"  批量提交（全旧版本）: {len(version_conflicts)} 版本冲突 / {len(status_conflicts)} 状态冲突")
if version_conflicts:
    print(f"  ✅ 批量提交版本冲突逐单返回")
    sample = version_conflicts[0]
    print(f"    示例: {sample['elder_name']} [{sample['error_type']}] {sample['error']}")

print("\n【9. 批量审核带版本号（审核主管）】")
r = requests.get(f'{BASE}/orders?page_size=20', headers=h(auditor_token))
all_orders = r.json()['items']
pending_audit = [o for o in all_orders if o['status'] == 'pending_audit']
if pending_audit:
    items = [{"order_id": o["id"], "version": o["version"]} for o in pending_audit]
    r = requests.post(
        f'{BASE}/orders/batch',
        headers=h(auditor_token),
        json={"operation": "audit_pass", "items": items}
    )
    result = r.json()
    print(f"  批量审核: {result['success_count']}成功 / {result['failed_count']}失败")
    for item in result['results']:
        if item['success']:
            print(f"    ✅ {item['elder_name']}: 审核通过")
        else:
            print(f"    ❌ {item['elder_name']}: [{item.get('error_type')}] {item.get('error', '')}")

print("\n【10. 批量复核带版本号（复核负责人）】")
r = requests.get(f'{BASE}/orders?page_size=20', headers=h(verifier_token))
all_orders = r.json()['items']
pending_verify = [o for o in all_orders if o['status'] == 'pending_verify']
if pending_verify:
    items = [{"order_id": o["id"], "version": o["version"]} for o in pending_verify]
    r = requests.post(
        f'{BASE}/orders/batch',
        headers=h(verifier_token),
        json={"operation": "verify_pass", "items": items}
    )
    result = r.json()
    print(f"  批量复核: {result['success_count']}成功 / {result['failed_count']}失败")
    for item in result['results']:
        if item['success']:
            print(f"    ✅ {item['elder_name']}: 复核通过")
        else:
            print(f"    ❌ {item['elder_name']}: [{item.get('error_type')}] {item.get('error', '')}")

print("\n【11. 越权批量操作拦截】")
r = requests.get(f'{BASE}/orders?page_size=20', headers=h(registrar_token))
all_orders = r.json()['items']
draft_orders = [o for o in all_orders if o['status'] == 'draft']
if draft_orders:
    items = [{"order_id": o["id"], "version": o["version"]} for o in draft_orders]
    r = requests.post(
        f'{BASE}/orders/batch',
        headers=h(auditor_token),
        json={"operation": "submit", "items": items}
    )
    result = r.json()
    permission_errors = [r for r in result['results'] if r.get('error_type') == 'permission']
    if permission_errors:
        print(f"  ✅ 审核主管批量提交被越权拦截（{len(permission_errors)}条）")
        sample = permission_errors[0]
        print(f"    示例: {sample['elder_name']} [{sample['error_type']}] {sample['error']}")

print("\n" + "=" * 60)
print("完整闭环验证完成！")
print("=" * 60)

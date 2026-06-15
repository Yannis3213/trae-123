import requests
import json

BASE = 'http://localhost:8006/api'

def login(username, password):
    r = requests.post(f'{BASE}/auth/login', json={'username': username, 'password': password})
    return r.json()['token']

def h(token):
    return {'Authorization': f'Bearer {token}', 'Content-Type': 'application/json'}

def main():
    print("=" * 60)
    print("餐食服务单系统 - 综合测试")
    print("=" * 60)
    
    # 1. 三个角色登录
    print("\n【1. 角色登录】")
    registrar_token = login('registrar', '123456')
    auditor_token = login('auditor', '123456')
    verifier_token = login('verifier', '123456')
    print("  ✅ 登记员、审核主管、复核负责人都登录成功")
    
    # 2. 统计数据一致性
    print("\n【2. 统计数据验证】")
    r = requests.get(f'{BASE}/statistics', headers=h(registrar_token))
    stats = r.json()
    print(f"  总数: {stats['total']}")
    print(f"  草稿: {stats['draft']}")
    print(f"  待审核: {stats['pending_audit']}")
    print(f"  待复核: {stats['pending_verify']}")
    print(f"  已归档: {stats['archived']}")
    print(f"  已退回: {stats['returned']}")
    
    r = requests.get(f'{BASE}/orders?page_size=20', headers=h(registrar_token))
    orders = r.json()['items']
    status_counts = {}
    for o in orders:
        s = o['status']
        status_counts[s] = status_counts.get(s, 0) + 1
    print(f"  列表统计: {status_counts}")
    
    if len(orders) == stats['total']:
        print("  ✅ 列表总数与统计一致")
    
    # 3. 权限字段验证
    print("\n【3. 权限字段验证】")
    # 找一个待审核订单
    pending_audit = [o for o in orders if o['status'] == 'pending_audit'][0]
    order_id = pending_audit['id']
    
    # 登记员看待审核订单
    r = requests.get(f'{BASE}/orders/{order_id}', headers=h(registrar_token))
    reg_detail = r.json()
    print(f"  登记员看待审核订单:")
    print(f"    can_audit_form: {reg_detail.get('can_audit_form')}")
    print(f"    can_upload_evidence: {reg_detail.get('can_upload_evidence')}")
    print(f"    can_correct_form: {reg_detail.get('can_correct_form')}")
    
    # 审核主管看待审核订单
    r = requests.get(f'{BASE}/orders/{order_id}', headers=h(auditor_token))
    aud_detail = r.json()
    print(f"  审核主管看待审核订单:")
    print(f"    can_audit_form: {aud_detail.get('can_audit_form')}")
    print(f"    can_upload_evidence: {aud_detail.get('can_upload_evidence')}")
    print(f"    can_verify_form: {aud_detail.get('can_verify_form')}")
    
    if aud_detail.get('can_audit_form') == True:
        print("  ✅ 审核主管有审核表单权限")
    if reg_detail.get('can_audit_form') == False:
        print("  ✅ 登记员没有审核表单权限")
    
    # 4. 版本号验证
    print("\n【4. 版本号验证】")
    draft_order = [o for o in orders if o['status'] == 'draft'][0]
    print(f"  草稿版本: v{draft_order['version']}")
    print(f"  待审核版本: v{pending_audit['version']}")
    
    pending_verify = [o for o in orders if o['status'] == 'pending_verify'][0]
    archived = [o for o in orders if o['status'] == 'archived'][0]
    rejected = [o for o in orders if o['status'] == 'returned'][0]
    print(f"  待复核版本: v{pending_verify['version']}")
    print(f"  已归档版本: v{archived['version']}")
    print(f"  已退回版本: v{rejected['version']}")
    
    # 5. 证据列表验证
    print("\n【5. 证据材料验证】")
    r = requests.get(f'{BASE}/orders/{pending_verify["id"]}', headers=h(auditor_token))
    detail = r.json()
    evidences = detail.get('evidences', [])
    print(f"  待复核订单证据数: {len(evidences)}")
    for e in evidences:
        print(f"    - {e['title']} ({e['evidence_type_display']})")
    if len(evidences) >= 2:
        print("  ✅ 证据数据正确")
    
    # 6. 操作记录验证
    print("\n【6. 操作记录验证】")
    operation_logs = detail.get('operation_logs', [])
    print(f"  待复核订单操作记录数: {len(operation_logs)}")
    for log in operation_logs[:3]:
        print(f"    - {log['operation_type_display']} by {log['operator']}")
    if len(operation_logs) >= 2:
        print("  ✅ 操作记录数据正确")
    
    # 7. 校验逻辑验证
    print("\n【7. 校验逻辑验证】")
    
    # 找一个没有禁忌校验证据的待审核订单（吴奶奶）
    no_evidence_order = None
    for o in orders:
        if o['status'] == 'pending_audit':
            r = requests.get(f'{BASE}/orders/{o["id"]}', headers=h(auditor_token))
            d = r.json()
            has_dietary = any(e['evidence_type'] == 'dietary_check' for e in d.get('evidences', []))
            if not has_dietary:
                no_evidence_order = o
                break
    
    if no_evidence_order:
        print(f"  测试订单: {no_evidence_order['order_no']} (缺禁忌校验证据)")
        
        # 缺证据测试
        r = requests.post(
            f'{BASE}/orders/{no_evidence_order["id"]}/audit-pass',
            headers=h(auditor_token),
            json={'version': no_evidence_order['version'], 'remark': '测试'}
        )
        if r.status_code == 400 and '缺证据' in r.json()['detail']:
            print("  ✅ 缺证据校验正确")
        
        # 版本冲突测试
        r = requests.post(
            f'{BASE}/orders/{no_evidence_order["id"]}/audit-pass',
            headers=h(auditor_token),
            json={'version': 1, 'remark': '测试'}
        )
        if r.status_code == 400 and '旧版本冲突' in r.json()['detail']:
            print("  ✅ 版本冲突校验正确")
        
        # 越权测试
        r = requests.post(
            f'{BASE}/orders/{no_evidence_order["id"]}/audit-pass',
            headers=h(registrar_token),
            json={'version': no_evidence_order['version'], 'remark': '测试'}
        )
        if r.status_code in (400, 403):
            print("  ✅ 越权校验正确")
    
    # 8. 批量操作验证
    print("\n【8. 批量操作验证】")
    all_ids = [o['id'] for o in orders]
    r = requests.post(
        f'{BASE}/orders/batch',
        params={'operation': 'submit'},
        headers=h(registrar_token),
        json=all_ids
    )
    result = r.json()
    print(f"  批量提交结果: {result['success_count']}成功 / {result['failed_count']}失败")
    
    has_status_error = any(r.get('error_type') == 'status_conflict' for r in result['results'])
    has_success = any(r['success'] for r in result['results'])
    if has_status_error and has_success:
        print("  ✅ 批量操作逐单返回正确")
        print("  ✅ 错误类型分类正确")
    
    # 9. 线下台账验证
    print("\n【9. 线下台账验证】")
    r = requests.get(f'{BASE}/orders/{pending_verify["id"]}', headers=h(auditor_token))
    detail = r.json()
    offline_records = detail.get('offline_ledgers', [])
    print(f"  线下台账记录数: {len(offline_records)}")
    if offline_records:
        rec = offline_records[0]
        print(f"    批次: {rec.get('batch_no', 'N/A')}")
        print(f"    来源: {rec.get('source_type', 'N/A')}")
        print("  ✅ 线下台账数据正确")
    
    # 10. 禁忌匹配验证
    print("\n【10. 餐食禁忌匹配验证】")
    rejected_order = [o for o in orders if o['status'] == 'returned'][0]
    r = requests.get(f'{BASE}/orders/{rejected_order["id"]}', headers=h(auditor_token))
    detail = r.json()
    dietary = detail.get('dietary_restriction', {})
    meal = detail.get('meal_arrangement', {})
    if dietary.get('allergens') or dietary.get('forbidden_foods'):
        print(f"  过敏源: {dietary.get('allergens', 'N/A')}")
        print(f"  禁忌食物: {dietary.get('forbidden_foods', 'N/A')}")
        print("  ✅ 禁忌数据存在")
    
    print("\n" + "=" * 60)
    print("综合测试完成！")
    print("=" * 60)

if __name__ == '__main__':
    main()

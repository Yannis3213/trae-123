import requests
import json

BASE = 'http://localhost:8006/api'

def test_login(username, password):
    print(f"\n{'='*60}")
    print(f"测试用户: {username}")
    print('='*60)
    
    r = requests.post(f'{BASE}/auth/login', json={'username': username, 'password': password})
    token = r.json()['token']
    headers = {'Authorization': f'Bearer {token}'}
    user = r.json()['user']
    print(f"角色: {user['role_display']}")
    
    r = requests.get(f'{BASE}/orders', headers=headers)
    orders = r.json()['items']
    print(f"服务单总数: {len(orders)}")
    
    r = requests.get(f'{BASE}/statistics', headers=headers)
    stats = r.json()
    print(f"统计: 总数{stats['total']} | 草稿{stats['draft']} | 待审核{stats['pending_audit']} | 待复核{stats['pending_verify']} | 已退回{stats['returned']} | 已归档{stats['archived']}")
    
    if orders:
        order = orders[0]
        r = requests.get(f'{BASE}/orders/{order["id"]}', headers=headers)
        detail = r.json()
        print(f"\n第一个订单详情: {detail['order_no']} ({detail['elder_name']})")
        print(f"  状态: {detail['status_display']} | 版本: v{detail['version']}")
        print(f"  证据数: {len(detail['evidences'])}")
        print(f"  操作记录: {len(detail['operation_logs'])}")
        print(f"  线下台账: {len(detail['offline_ledgers'])}")
        print(f"  权限: submit={detail['can_submit']} audit_pass={detail['can_audit_pass']}")
        print(f"        verify_pass={detail['can_verify_pass']} correct={detail['can_correct']}")
        print(f"        upload_evidence={detail['can_upload_evidence']}")
        print(f"        delete_evidence={detail['can_delete_evidence']}")
        print(f"        audit_form={detail['can_audit_form']}")
        print(f"        verify_form={detail['can_verify_form']}")
        print(f"        correct_form={detail['can_correct_form']}")
    
    return headers

print("养老护理院餐食服务单系统 - API测试")
print()

test_login('registrar', '123456')
test_login('auditor', '123456')
test_login('verifier', '123456')

print(f"\n{'='*60}")
print("测试完成")
print('='*60)

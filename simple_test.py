import requests
import sys

BASE = 'http://localhost:8006/api'

def login(username, password):
    r = requests.post(f'{BASE}/auth/login', json={'username': username, 'password': password})
    return r.json()['token']

def main():
    print("=== 简单API测试 ===")
    
    auditor_token = login('auditor', '123456')
    auditor_headers = {
        'Authorization': f'Bearer {auditor_token}',
        'Content-Type': 'application/json'
    }
    
    r = requests.get(f'{BASE}/orders', headers=auditor_headers)
    orders = r.json()['items']
    pending = [o for o in orders if o['status'] == 'pending_audit']
    order = pending[0]
    
    print(f"订单: {order['order_no']}")
    print(f"版本: v{order['version']}")
    print()
    
    print("测试1: 缺证据审核")
    r = requests.post(
        f'{BASE}/orders/{order["id"]}/audit-pass',
        headers=auditor_headers,
        json={'version': order['version'], 'remark': '测试'}
    )
    print(f"  状态码: {r.status_code}")
    if r.status_code != 200:
        try:
            print(f"  错误: {r.json()['detail']}")
        except:
            print(f"  响应: {r.text}")
    print()
    
    print("测试2: 旧版本冲突")
    r = requests.post(
        f'{BASE}/orders/{order["id"]}/audit-pass',
        headers=auditor_headers,
        json={'version': 1, 'remark': '测试'}
    )
    print(f"  状态码: {r.status_code}")
    if r.status_code != 200:
        try:
            print(f"  错误: {r.json()['detail']}")
        except:
            print(f"  响应: {r.text}")
    print()
    
    registrar_token = login('registrar', '123456')
    registrar_headers = {
        'Authorization': f'Bearer {registrar_token}',
        'Content-Type': 'application/json'
    }
    
    print("测试3: 越权 - 登记员审核")
    r = requests.post(
        f'{BASE}/orders/{order["id"]}/audit-pass',
        headers=registrar_headers,
        json={'version': order['version'], 'remark': '测试'}
    )
    print(f"  状态码: {r.status_code}")
    if r.status_code != 200:
        try:
            print(f"  错误: {r.json()['detail']}")
        except:
            print(f"  响应: {r.text}")
    print()
    
    print("测试4: 批量操作逐单返回")
    all_ids = [o['id'] for o in orders[:4]]
    r = requests.post(
        f'{BASE}/orders/batch?operation=submit',
        headers=registrar_headers,
        json=all_ids
    )
    result = r.json()
    print(f"  总数: {result['total_count']}")
    print(f"  成功: {result['success_count']}")
    print(f"  失败: {result['failed_count']}")
    print("  逐条结果:")
    for item in result['results']:
        status = "成功" if item['success'] else "失败"
        err_type = item.get('error_type', '')
        err = item.get('error', '')
        print(f"    {item['order_no']}: {status} [{err_type}] {err}")
    
    print()
    print("=== 测试完成 ===")

if __name__ == '__main__':
    main()

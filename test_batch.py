import requests
import json

BASE = 'http://localhost:8006/api'

r = requests.post(f'{BASE}/auth/login', json={'username': 'registrar', 'password': '123456'})
token = r.json()['token']
headers = {'Authorization': f'Bearer {token}', 'Content-Type': 'application/json'}

r = requests.get(f'{BASE}/orders', headers=headers)
orders = r.json()['items']
print(f"获取到 {len(orders)} 个订单")

order_ids = [o['id'] for o in orders]
print(f"订单IDs: {order_ids}")

print()
print("测试批量提交...")
payload = order_ids
print(f"请求体: {json.dumps(payload)}")

r = requests.post(
    f'{BASE}/orders/batch',
    params={'operation': 'submit'},
    headers=headers,
    json=payload
)
print(f"状态码: {r.status_code}")
print(f"响应头: {dict(r.headers)}")
print(f"响应内容: {r.text}")

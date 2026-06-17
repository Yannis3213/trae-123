import requests

BASE = 'http://127.0.0.1:8006'
r = requests.post(f'{BASE}/api/auth/login', json={'username':'agent01','password':'agent123'})
tok = r.json()['accessToken']
h = {'Authorization': f'Bearer {tok}'}
r = requests.get(f'{BASE}/api/complaints', headers=h)
data = r.json()
items = data.get('all_items', [])
print(f'Total: {len(items)}')
status_counts = {}
for c in items:
    s = c.get('status', 'unknown')
    status_counts[s] = status_counts.get(s, 0) + 1
print(f'Status counts: {status_counts}')
for c in items:
    name = c.get('customer_name', '')
    if '高批量' in name or '审计赔付' in name:
        print(f'  {c.get("complaint_no")} | {name} | status={c.get("status")} | comp={c.get("compensation_amount")}')

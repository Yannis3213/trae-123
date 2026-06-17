import requests
import json

BASE = 'http://127.0.0.1:8006'

r = requests.post(f'{BASE}/api/auth/login', json={'username':'mgr01','password':'mgr123'})
tok = r.json()['accessToken']
h = {'Authorization': f'Bearer {tok}'}
r = requests.get(f'{BASE}/api/complaints', headers=h)
data = r.json()
print(f"Keys: {data.keys()}")
for k, v in data.items():
    if isinstance(v, list):
        print(f"  {k}: {len(v)} items")
        for item in v[:2]:
            print(f"    - status={item.get('status')}, customer={item.get('customer_name')}")
    else:
        print(f"  {k}: {v}")

# Check all_items
all_items = data.get('all_items', [])
if not all_items:
    all_items = data.get('items', [])
print(f"\nAll items count: {len(all_items)}")
statuses = {}
for c in all_items:
    s = c.get('status', 'unknown')
    statuses[s] = statuses.get(s, 0) + 1
print(f"Statuses: {statuses}")

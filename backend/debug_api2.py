import requests
BASE = 'http://127.0.0.1:8006'
r = requests.post(f'{BASE}/api/auth/login', json={'username':'mgr01','password':'mgr123'})
tok = r.json()['accessToken']
h = {'Authorization': f'Bearer {tok}'}
r = requests.get(f'{BASE}/api/complaints', headers=h)
data = r.json()
print("Full keys:")
for k, v in data.items():
    if isinstance(v, list):
        print(f"  {k}: {len(v)} items")
    else:
        print(f"  {k}: {v}")
print("\nFirst pending_review item if exists:")
pr = data.get('pending_review')
if pr and len(pr) > 0:
    print(f"  Keys: {pr[0].keys()}")
    print(f"  status={pr[0].get('status')}, customer={pr[0].get('customer_name')}")

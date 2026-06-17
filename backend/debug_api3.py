import requests
BASE = 'http://127.0.0.1:8006'
r = requests.post(f'{BASE}/api/auth/login', json={'username':'mgr01','password':'mgr123'})
tok = r.json()['accessToken']
h = {'Authorization': f'Bearer {tok}', 'Accept': 'application/json'}
r = requests.get(f'{BASE}/api/complaints', headers=h)
data = r.json()
print("Response keys (as returned):")
for k, v in data.items():
    if isinstance(v, list):
        print(f"  {k}: {len(v)} items")
    else:
        print(f"  {k}: {v}")
print(f"\nChecking: pending_review={data.get('pending_review')}, pendingReview={data.get('pendingReview')}")
print(f"completed={data.get('completed')}, all_items={data.get('all_items')}, allItems={data.get('allItems')}")

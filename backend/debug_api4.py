import requests
import json

BASE = 'http://127.0.0.1:8006'

r = requests.post(f'{BASE}/api/auth/login', json={'username':'mgr01','password':'mgr123'})
tok = r.json()['accessToken']
h = {'Authorization': f'Bearer {tok}'}
r = requests.get(f'{BASE}/api/complaints', headers=h)
data = r.json()

print("=== Keys in response ===")
for k in sorted(data.keys()):
    v = data[k]
    if isinstance(v, list):
        print(f"  {k}: list of {len(v)}")
    else:
        print(f"  {k}: {v}")

print("\n=== Value of pending_review ===")
pr = data.get('pending_review')
print(f"  Type: {type(pr)}")
if isinstance(pr, list):
    print(f"  Length: {len(pr)}")
    if len(pr) > 0:
        print(f"  First item status: {pr[0].get('status')}, customer: {pr[0].get('customer_name')}")

print("\n=== Value of pendingReview ===")
pr2 = data.get('pendingReview')
print(f"  Type: {type(pr2)}")
if isinstance(pr2, list):
    print(f"  Length: {len(pr2)}")

print("\n=== Value of completed ===")
cp = data.get('completed')
print(f"  Type: {type(cp)}")
if isinstance(cp, list):
    print(f"  Length: {len(cp)}")
    if len(cp) > 0:
        print(f"  First item status: {cp[0].get('status')}, customer: {cp[0].get('customer_name')}")

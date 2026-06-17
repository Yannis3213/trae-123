import requests

BASE = 'http://127.0.0.1:8006'

r = requests.post(f'{BASE}/api/auth/login', json={'username':'mgr01','password':'mgr123'})
tok = r.json()['accessToken']

# Test with Content-Type header (like test_compensation.py)
h1 = {'Authorization': f'Bearer {tok}', 'Content-Type': 'application/json'}
r1 = requests.get(f'{BASE}/api/complaints', headers=h1)
data1 = r1.json()
print("With Content-Type header:")
print(f"  pending_review: {len(data1.get('pending_review', []))} items")
print(f"  pendingReview: {data1.get('pendingReview')}")
print(f"  Keys: {sorted(data1.keys())[:5]}...")

# Test without Content-Type header
h2 = {'Authorization': f'Bearer {tok}'}
r2 = requests.get(f'{BASE}/api/complaints', headers=h2)
data2 = r2.json()
print("\nWithout Content-Type header:")
print(f"  pending_review: {len(data2.get('pending_review', []))} items")
print(f"  pendingReview: {data2.get('pendingReview')}")
print(f"  Keys: {sorted(data2.keys())[:5]}...")

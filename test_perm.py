import urllib.request, json
BASE = "http://localhost:8105/api"

def login(u, p):
    d = json.dumps({"username": u, "password": p}).encode()
    req = urllib.request.Request(BASE + "/auth/login", data=d, headers={"Content-Type": "application/json"})
    return json.loads(urllib.request.urlopen(req).read())["data"]["token"]

def get_tasks(tok):
    req = urllib.request.Request(BASE + "/tasks?page_size=100", headers={"Authorization": "Bearer " + tok})
    return json.loads(urllib.request.urlopen(req).read())["data"]["items"]

def get_detail(tok, tid):
    req = urllib.request.Request(BASE + "/tasks/" + tid, headers={"Authorization": "Bearer " + tok})
    try:
        return json.loads(urllib.request.urlopen(req).read())["data"]
    except urllib.error.HTTPError as e:
        return {"_error": e.code}

def audit(tok, tid, ver):
    d = json.dumps({"task_id": tid, "passed": True, "version": ver}).encode()
    req = urllib.request.Request(BASE + "/tasks/audit", data=d, headers={"Content-Type": "application/json", "Authorization": "Bearer " + tok})
    try:
        return json.loads(urllib.request.urlopen(req).read())
    except urllib.error.HTTPError as e:
        return json.loads(e.read())

def review(tok, tid, ver):
    d = json.dumps({"task_id": tid, "passed": True, "version": ver}).encode()
    req = urllib.request.Request(BASE + "/tasks/review", data=d, headers={"Content-Type": "application/json", "Authorization": "Bearer " + tok})
    try:
        return json.loads(urllib.request.urlopen(req).read())
    except urllib.error.HTTPError as e:
        return json.loads(e.read())

super_tok = login("supervisor", "123456")
clerk_tok = login("clerk", "123456")
manager_tok = login("manager", "123456")

print("=== 列表过滤 ===")
ct = get_tasks(clerk_tok)
st = get_tasks(super_tok)
mt = get_tasks(manager_tok)
print(f"clerk: {len(ct)} 条, supervisor: {len(st)} 条, manager: {len(mt)} 条")

t1023 = [x for x in st if x["room_number"] == "1023"][0]
print(f"\n1023房初始: status={t1023['status']} handler={t1023['current_handler_role']} assigned={t1023['assigned_to_name']}")

print("\n=== 测试1: 主管审核通过后 assigned_to 流转 ===")
r = audit(super_tok, t1023["id"], t1023["version"])
print(f"  审核结果: code={r.get('code')} msg={r.get('message','')}")
if r.get("code") == 0:
    nt = r["data"]
    print(f"  新状态: {nt['status']} handler: {nt['current_handler_role']} assigned: {nt['assigned_to_name']}")

t606 = [x for x in mt if x["room_number"] == "606"][0]

print("\n=== 测试2: supervisor 查看 606房(经理的任务) ===")
d = get_detail(super_tok, t606["id"])
if "_error" in d:
    print(f"  ✅ 被拒绝 code={d['_error']}")
else:
    print(f"  ⚠️  可以查看: {d['task']['room_number']}")

print("\n=== 测试3: clerk 查看 606房(clerk是创建人, 可追踪) ===")
d2 = get_detail(clerk_tok, t606["id"])
print("  返回 keys:", list(d2.keys()))
if "_error" in d2:
    print(f"  ⚠️  被拒绝 code={d2['_error']}")
else:
    print(f"  ✅ 可以查看: {d2['task']['room_number']} (可追踪)")

print("\n=== 测试4: clerk 审核越权 ===")
t805 = [x for x in st if x["room_number"] == "805"][0]
r2 = audit(clerk_tok, t805["id"], t805["version"])
print(f"  结果: code={r2.get('code')} msg={r2.get('message','')}")

print("\n=== 测试5: 经理复核 606房 ===")
r3 = review(manager_tok, t606["id"], t606["version"])
print(f"  复核结果: code={r3.get('code')} msg={r3.get('message','')}")
if r3.get("code") == 0:
    nt = r3["data"]
    print(f"  新状态: {nt['status']} completed_at: {nt.get('completed_at','N/A')}")

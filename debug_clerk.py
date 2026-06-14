import urllib.request, json
BASE = "http://localhost:8105/api"

def login(u, p):
    d = json.dumps({"username": u, "password": p}).encode()
    req = urllib.request.Request(BASE + "/auth/login", data=d, headers={"Content-Type": "application/json"})
    return json.loads(urllib.request.urlopen(req).read())["data"]["token"]

def get_me(tok):
    req = urllib.request.Request(BASE + "/auth/me", headers={"Authorization": "Bearer " + tok})
    return json.loads(urllib.request.urlopen(req).read())["data"]["user"]

def get_tasks(tok):
    req = urllib.request.Request(BASE + "/tasks?page_size=100", headers={"Authorization": "Bearer " + tok})
    return json.loads(urllib.request.urlopen(req).read())["data"]["items"]

def get_detail_full(tok, tid):
    req = urllib.request.Request(BASE + "/tasks/" + tid, headers={"Authorization": "Bearer " + tok})
    try:
        resp = urllib.request.urlopen(req)
        return json.loads(resp.read())
    except urllib.error.HTTPError as e:
        return {"_error": e.code, "_body": e.read().decode()}

clerk_tok = login("clerk", "123456")
manager_tok = login("manager", "123456")

clerk_user = get_me(clerk_tok)
print("clerk user id:", clerk_user["id"])

mgr_tasks = get_tasks(manager_tok)
t606 = [x for x in mgr_tasks if x["room_number"] == "606"][0]
print("606房 created_by:", t606["created_by"])
print("606房 handler:", t606["current_handler_role"])
print("606房 assigned_to:", t606["assigned_to"])

print()
print("id 相等吗?", clerk_user["id"] == t606["created_by"])

print()
print("clerk 查看 606 房详情:")
result = get_detail_full(clerk_tok, t606["id"])
print(json.dumps(result, indent=2, ensure_ascii=False)[:600])

import urllib.request
import json

BASE = "http://localhost:8008"

def req(path, method="GET", data=None, token=None):
    headers = {}
    if data:
        headers["Content-Type"] = "application/json"
    if token:
        headers["Authorization"] = f"Bearer {token}"
    body = json.dumps(data).encode() if data else None
    r = urllib.request.Request(f"{BASE}{path}", data=body, headers=headers, method=method)
    try:
        with urllib.request.urlopen(r) as resp:
            return resp.status, json.loads(resp.read().decode())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode())

print("=" * 60)
print("[1] 登录")
s, d = req("/api/auth/login", "POST", {"username": "registrar01", "password": "registrar@123"})
print(f"  HTTP {s}  code={d['code']} msg={d['message']}")
token = d["data"]["access_token"]
print(f"  token len={len(token)} first30={token[:30]}...")

print()
print("[2] GET /api/auth/me  (测试 token 解析)")
s, d = req("/api/auth/me", "GET", token=token)
print(f"  HTTP {s} code={d.get('code')} msg={d.get('message')} role={d.get('current_role')}")
if d.get("code") == 0:
    print(f"  user={d['data']['real_name']} role={d['data']['role_name']}")

print()
print("[3] GET /api/manuscripts")
s, d = req("/api/manuscripts?page_size=2", "GET", token=token)
print(f"  HTTP {s} code={d.get('code')} msg={d.get('message')}")
if d.get("code") == 0:
    print(f"  total={d['data']['total']} current_role={d['data']['current_role']}")
    for i, m in enumerate(d["data"]["items"]):
        print(f"   #{i+1} {m['manuscript_no']} [{m['status_name']}] V{m['version']}")
        mid = m["id"]
        mver = m["version"]

print()
print("[4] 缺证据测试 (registrar correct)")
s, d = req(f"/api/manuscripts/{mid}/correct", "POST", {"evidence": "","expected_version": mver}, token=token)
print(f"  HTTP {s} code={d.get('code')} error_code={d.get('error_code')}")
print(f"  msg={d.get('message')}")

print()
print("[5] 越权测试 (registrar process)")
s, d = req(f"/api/manuscripts/{mid}/process", "POST", {"evidence":"x","pass_decision":True,"expected_version":mver}, token=token)
print(f"  HTTP {s} code={d.get('code')} error_code={d.get('error_code')}")
print(f"  msg={d.get('message')}")

print()
print("=" * 60)
print("[6] supervisor 登录+真实审核通过")
s, d = req("/api/auth/login", "POST", {"username": "supervisor01", "password": "supervisor@123"})
stoken = d["data"]["access_token"]
s, d = req("/api/manuscripts?only_my=true&page_size=1", "GET", token=stoken)
if d["data"]["items"]:
    sid = d["data"]["items"][0]["id"]
    sver = d["data"]["items"][0]["version"]
    print(f"  找到处理中稿件 ID={sid} V{sver} title={d['data']['items'][0]['title'][:25]}")
    
    s, d = req(f"/api/manuscripts/{sid}/process", "POST", {
        "evidence": "责任编辑审核通过：事实准确，选材符合要求",
        "remark": "月底集中处理",
        "pass_decision": True,
        "expected_version": sver
    }, token=stoken)
    print(f"  审核办理 HTTP {s} code={d.get('code')} error={d.get('error_code')}")
    print(f"  msg={d.get('message')}")
    if d.get("code") == 0:
        print(f"  新版本 V{d['data']['version']} 新状态 {d['data']['status_name']} 新环节 {d['data'].get('handler_role_name','-')}")

print()
print("=" * 60)
print("[7] reviewer 登录复核归档")
s, d = req("/api/auth/login", "POST", {"username": "reviewer01", "password": "reviewer@123"})
rtoken = d["data"]["access_token"]
s, d = req("/api/manuscripts?only_my=true&page_size=1", "GET", token=rtoken)
if d["data"]["items"]:
    rid = d["data"]["items"][0]["id"]
    rver = d["data"]["items"][0]["version"]
    over = d["data"]["items"][0].get("is_overdue_flag") or d["data"]["items"][0]["is_overdue"]
    print(f"  找到复核稿件 ID={rid} V{rver} overdue={over} title={d['data']['items'][0]['title'][:25]}")
    
    payload = {
        "evidence": "总编室复核通过，同意归档同步",
        "remark": "月底集中复核",
        "pass_decision": True,
        "expected_version": rver
    }
    if over:
        payload["exception_reason"] = "因...原因逾期，经集体讨论同意归档"
    
    s, d = req(f"/api/manuscripts/{rid}/review", "POST", payload, token=rtoken)
    print(f"  复核归档 HTTP {s} code={d.get('code')} error={d.get('error_code')}")
    print(f"  msg={d.get('message')}")
    
    print()
    print("  = 验证 SQLite 操作痕迹 =")
    s2, d2 = req(f"/api/manuscripts/{rid}", "GET", token=rtoken)
    if d2.get("code") == 0:
        ops = d2["data"]["operations"]
        print(f"  共 {len(ops)} 条操作痕迹（均已写入 SQLite）：")
        for op in ops:
            print(f"    #{op['operation_order']} {op['action_name']} by {op.get('operator_name','?')}({op['operator_role_name']}) @ {op['created_at']}")
            if op.get("exception_reason"):
                print(f"      ⚠️ 异常原因: {op['exception_reason'][:30]}")

print()
print("✅ 测试完成！")

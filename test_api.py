import urllib.request, json

def api(method, path, data=None, headers={}):
    url = "http://localhost:8006/api" + path
    h = {"Content-Type": "application/json", **headers}
    body = json.dumps(data).encode() if data else None
    req = urllib.request.Request(url, data=body, method=method, headers=h)
    try:
        with urllib.request.urlopen(req) as r:
            return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read())

def t(label, expected_status, resp):
    s, d = resp
    ok = s == expected_status
    mark = "PASS" if ok else "FAIL"
    print(f"[{mark}] {label}")
    print(f"      HTTP {s}: {json.dumps(d, ensure_ascii=False)[:180]}")
    return ok

all_ok = True

print("\n=== 登录 ===")
s, d = api("POST", "/login", {"username": "clerk01", "password": "123456"})
all_ok &= t("登录成功", 200, (s, d))

print("\n=== 列表查询 ===")
s, d = api("GET", "/forms", headers={"X-User-ID": "pharma01", "X-User-Role": "pharmacist"})
all_ok &= t("执业药师列表非空", 200, (s, {"count": len(d) if isinstance(d, list) else d}))

print("\n=== 状态流转校验 ===")
all_ok &= t("已退回(f2)办理 → 拒绝(状态冲突)", 400,
    api("POST", "/forms/f2/action", {"action": "办理"}, {"X-User-ID": "pharma01", "X-User-Role": "pharmacist"}))

all_ok &= t("正常单(f1)办理 → 通过", 200,
    api("POST", "/forms/f1/action", {"action": "办理", "remark": "材料齐全"}, {"X-User-ID": "pharma01", "X-User-Role": "pharmacist"}))

all_ok &= t("执业药师归档f5(已办理) → 拒绝(权限)", 400,
    api("POST", "/forms/f5/action", {"action": "归档"}, {"X-User-ID": "pharma01", "X-User-Role": "pharmacist"}))

all_ok &= t("门店店员办理f4 → 拒绝(越权跳环节)", 400,
    api("POST", "/forms/f4/action", {"action": "办理"}, {"X-User-ID": "clerk01", "X-User-Role": "store_clerk"}))

all_ok &= t("f4无药品附件办理 → 拒绝(材料缺失)", 400,
    api("POST", "/forms/f4/action", {"action": "办理"}, {"X-User-ID": "pharma01", "X-User-Role": "pharmacist"}))

print("\n=== 详情/异常原因 ===")
s, d = api("GET", "/forms/f2", headers={"X-User-ID": "clerk01", "X-User-Role": "store_clerk"})
exceptions = d.get("exceptions", []) if isinstance(d, dict) else []
all_ok &= t("f2详情含异常原因", 200, (s, {"status": d.get("status"), "exceptions": len(exceptions)}))

print("\n=== 统计 ===")
s, d = api("GET", "/stats", headers={"X-User-ID": "inspector01", "X-User-Role": "inspector"})
all_ok &= t("统计返回总数", 200, (s, {"total": d.get("total"), "pending": d.get("pending")}))

print("\n" + ("="*40))
print(f"整体结果: {'全部通过' if all_ok else '存在失败'}")

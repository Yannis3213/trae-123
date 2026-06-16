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

all_ok = True

def p(label, condition):
    global all_ok
    mark = "PASS" if condition else "FAIL"
    if not condition:
        all_ok = False
    print(f"  [{mark}] {label}")

def t(label, expected_status, resp):
    global all_ok
    s, d = resp
    ok = s == expected_status
    mark = "PASS" if ok else "FAIL"
    if not ok:
        all_ok = False
    print(f"[{mark}] {label}")
    if not ok:
        print(f"      HTTP {s}: {json.dumps(d, ensure_ascii=False)[:200]}")
    return s, d

print("\n=== 1. 登录 ===")
s, d = t("登录成功", 200, api("POST", "/login", {"username": "pharma01", "password": "123456"}))

print("\n=== 2. 列表查询 + 处理人同步 ===")
s, d = t("执业药师列表非空", 200, api("GET", "/forms", headers={"X-User-ID": "pharma01", "X-User-Role": "pharmacist"}))
if s == 200 and isinstance(d, list):
    p(f"列表数量={len(d)}", len(d) > 0)
    has_cur = any(f.get("current_handler_name") for f in d)
    has_nxt = any(f.get("next_handler_name") for f in d)
    p("列表包含当前处理人", has_cur)
    p("列表包含下一处理人", has_nxt)

print("\n=== 3. 补正动作(已退回→重新提交) ===")
s, d = t("补正 f2", 200, api("POST", "/forms/f2/action", {"action": "补正", "remark": "补充温控记录"}, {"X-User-ID": "clerk01", "X-User-Role": "store_clerk"}))
if s == 200:
    p(f"补正后状态={d.get('status')}", d.get("status") == "重新提交")
    p(f"补正后当前={d.get('current_handler')}", d.get("current_handler") == "clerk01")
    p(f"补正后下一={d.get('next_handler')}", d.get("next_handler") == "pharma01")

print("\n=== 4. 退回补正动作(待提交→已退回) ===")
s, d = t("退回补正 f4", 200, api("POST", "/forms/f4/action", {"action": "退回补正", "remark": "缺少药品台账"}, {"X-User-ID": "pharma01", "X-User-Role": "pharmacist"}))
if s == 200:
    p(f"退回后状态={d.get('status')}", d.get("status") == "已退回")
t("退回补正不填原因→拒绝", 400, api("POST", "/forms/f3/action", {"action": "退回补正"}, {"X-User-ID": "pharma02", "X-User-Role": "pharmacist"}))

print("\n=== 5. 办理动作(待提交→已办理) ===")
s, d = t("办理 f1", 200, api("POST", "/forms/f1/action", {"action": "办理", "remark": "材料齐全"}, {"X-User-ID": "pharma01", "X-User-Role": "pharmacist"}))
if s == 200:
    p(f"办理后状态={d.get('status')}", d.get("status") == "已办理")
    p(f"办理后下一={d.get('next_handler')}", d.get("next_handler") == "manager01")

print("\n=== 6. 权限拒绝 ===")
s, d = t("药师归档→拒绝", 400, api("POST", "/forms/f5/action", {"action": "归档"}, {"X-User-ID": "pharma01", "X-User-Role": "pharmacist"}))
if s == 400:
    p(f"异常类型={d.get('type')}", d.get("type") == "权限")
t("店员办理→拒绝", 400, api("POST", "/forms/f3/action", {"action": "办理"}, {"X-User-ID": "clerk02", "X-User-Role": "store_clerk"}))

print("\n=== 7. 复核+归档动作 ===")
s, d = t("复核 f5(已办理→已复核)", 200, api("POST", "/forms/f5/action", {"action": "复核", "remark": "材料合规"}, {"X-User-ID": "manager01", "X-User-Role": "regional_manager"}))
if s == 200:
    p(f"复核后状态={d.get('status')}", d.get("status") == "已复核")
s, d = t("归档 f5(已复核→已归档)", 200, api("POST", "/forms/f5/action", {"action": "归档", "remark": "归档完成"}, {"X-User-ID": "manager01", "X-User-Role": "regional_manager"}))
if s == 200:
    p(f"归档后状态={d.get('status')}", d.get("status") == "已归档")
    p(f"归档后无处理人", d.get("current_handler") == "")

print("\n=== 8. 详情同源读取 ===")
s, d = t("详情 f5", 200, api("GET", "/forms/f5", headers={"X-User-ID": "manager01", "X-User-Role": "regional_manager"}))
if s == 200:
    p(f"附件数={len(d.get('attachments',[]))}", len(d.get("attachments", [])) >= 2)
    p(f"处理记录={len(d.get('process_records',[]))}", len(d.get("process_records", [])) >= 2)
    p(f"审计备注={len(d.get('audit_notes',[]))}", len(d.get("audit_notes", [])) >= 1)

print("\n=== 9. 统计 ===")
t("统计返回", 200, api("GET", "/stats", headers={"X-User-ID": "inspector01", "X-User-Role": "inspector"}))

print("\n" + ("="*50))
print(f"整体结果: {'全部通过 ✅' if all_ok else '存在失败 ❌'}")

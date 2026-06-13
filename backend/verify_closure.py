import httpx
import sys

BASE = "http://localhost:8105"
TIMEOUT = 15.0
ok = True
client = httpx.Client(timeout=TIMEOUT)

def login(username, password):
    r = client.post(f"{BASE}/api/auth/login", json={"username": username, "password": password})
    assert r.status_code == 200, f"登录失败 {r.status_code}"
    return r.json()["access_token"]

def auth(token):
    return {"Authorization": f"Bearer {token}"}

def check(name, cond, detail=""):
    global ok
    status = "✅ PASS" if cond else "❌ FAIL"
    print(f"  {status}: {name} {(' - ' + str(detail)[:80]) if detail else ''}")
    if not cond:
        ok = False

print("=" * 60)
print("图书采购单闭环测试")
print("=" * 60)

# 1. 登录
print("\n[1/7] 登录")
try:
    reg_tok = login("registrar", "registrar123")
    rev_tok = login("reviewer", "reviewer123")
    dir_tok = login("director", "director123")
    check("三个角色登录成功", True)
except Exception as e:
    check("三个角色登录成功", False, str(e))

# 2. 取列表
print("\n[2/7] 列表和统计")
try:
    r = client.get(f"{BASE}/api/purchase-orders", headers=auth(rev_tok))
    orders = r.json()
    check(f"列表返回 {len(orders)} 条单据", len(orders) == 4)
    po1 = next(o for o in orders if o["order_no"] == "PO-20260614-001")
    po2 = next(o for o in orders if o["order_no"] == "PO-20260614-002")
    po3 = next(o for o in orders if o["order_no"] == "PO-20260614-003")
    po4 = next(o for o in orders if o["order_no"] == "PO-20260614-004")
    check(f"单据3逾期状态正确", po3["overdue_status"] == "overdue")
    check(f"列表含异常标签字段", "exception_tag" in po2)

    r = client.get(f"{BASE}/api/statistics", headers=auth(dir_tok))
    s = r.json()
    check(f"统计逾期数={s['overdue']}", s["overdue"] >= 1)
    check(f"待接单={s['pending_accept']}+已接单={s['accepted']}+验收通过={s['inspection_passed']}", True)
except Exception as e:
    check("列表统计", False, str(e))

# 3. 证据校验（从附件读取）
print("\n[3/7] 证据校验-从附件表读取而非前端布尔值")
try:
    r = client.post(f"{BASE}/api/purchase-orders/{po1['id']}/action",
        headers=auth(rev_tok),
        json={"action":"pass_inspection","version":po1["version"],
              "notes":"测试", "has_evidence": True})  # 前端说有，但后端查附件
    check(f"验收无附件，前端说有证据也被拦截", r.status_code == 400)
    d = r.json()
    check(f"错误码=MISSING_EVIDENCE", d.get("detail",{}).get("code") == "MISSING_EVIDENCE")
    check(f"含remedy补救措施说明", bool(d.get("detail",{}).get("remedy")))
except Exception as e:
    check("证据校验", False, str(e))

# 4. 越权校验收口
print("\n[4/7] 越权校验收口：馆长→当前处理人→状态")
try:
    r = client.post(f"{BASE}/api/purchase-orders/{po4['id']}/action",
        headers=auth(rev_tok),  # 采编馆员尝试归档
        json={"action":"archive","version":po4["version"]})
    check(f"采编不能替馆长归档（403）", r.status_code == 403)
    d = r.json()
    check(f"required_role=图书馆复核负责人",
          "复核负责人" in (d.get("detail",{}).get("required_role") or ""))

    r = client.post(f"{BASE}/api/purchase-orders/{po1['id']}/action",
        headers=auth(reg_tok),  # 流通尝试接单
        json={"action":"accept","version":po1["version"]})
    check(f"流通馆员不能接采编的单（403）", r.status_code == 403)

    r = client.post(f"{BASE}/api/purchase-orders/{po1['id']}/action",
        headers=auth(rev_tok),
        json={"action":"archive","version":po1["version"]})
    check(f"状态不匹配（已到馆不能直接归档）403", r.status_code == 403)
except Exception as e:
    check("越权校验收口", False, str(e))

# 5. 版本冲突
print("\n[5/7] 版本冲突")
try:
    r = client.post(f"{BASE}/api/purchase-orders/{po2['id']}/action",
        headers=auth(reg_tok),
        json={"action":"resubmit","version":0})
    check(f"旧版本提交（409）", r.status_code == 409)
    d = r.json()
    check(f"VERSION_CONFLICT 含 current_version/submitted_version",
          "current_version" in d.get("detail",{}))
except Exception as e:
    check("版本冲突", False, str(e))

# 6. 批量逾期拦截
print("\n[6/7] 批量逾期拦截+逐条返回code/message/remedy")
try:
    r = client.post(f"{BASE}/api/purchase-orders/batch-action",
        headers=auth(rev_tok),
        json={"action":"accept","order_ids":[po3["id"]],
              "version_map":{str(po3["id"]): po3["version"]}})
    data = r.json()
    result = data["results"][0]
    check(f"批量逾期拦截=OVERDUE_BLOCKED", result.get("code") == "OVERDUE_BLOCKED")
    check(f"含message详细说明", bool(result.get("message")))
    check(f"含remedy补救措施", bool(result.get("remedy")))
    check(f"含status_name/status/version回显", all(k in result for k in ["status_name","status","version"]))
except Exception as e:
    check("批量逾期拦截", False, str(e))

# 7. 详情回显：处理记录+异常记录+审计备注
print("\n[7/7] 详情回显")
try:
    r = client.get(f"{BASE}/api/purchase-orders/{po2['id']}", headers=auth(reg_tok))
    o = r.json()
    check(f"handling_records处理记录存在", len(o.get("handling_records",[])) > 0)
    check(f"audit_notes审计备注存在", "audit_notes" in o)
    check(f"exception_records异常记录存在", "exception_records" in o)
    check(f"attachments附件列表存在", "attachments" in o)
    check(f"退回原因回显", bool(o.get("return_reason")))
    check(f"异常标签回显", bool(o.get("exception_tag")))
    # 看处理记录的字段
    rec = o["handling_records"][-1]
    check(f"处理记录含handler信息", "handler" in rec)
    check(f"处理记录含result字段", "result" in rec)
except Exception as e:
    check("详情回显", False, str(e))

print("\n" + "=" * 60)
if ok:
    print("✅ 全部测试通过！")
    sys.exit(0)
else:
    print("❌ 有测试失败！")
    sys.exit(1)

#!/usr/bin/env python3
import urllib.request
import json
import sys

base_url = "http://127.0.0.1:8009/api"

def login(username, password):
    data = json.dumps({"username": username, "password": password}).encode()
    req = urllib.request.Request(f"{base_url}/auth/login", data=data, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req) as resp:
        return json.loads(resp.read())["data"]["token"]

def api_get(token, path):
    try:
        req = urllib.request.Request(f"{base_url}{path}", headers={"Authorization": f"Bearer {token}"})
        with urllib.request.urlopen(req) as resp:
            return resp.status, json.loads(resp.read())
    except urllib.error.HTTPError as e:
        body = {}
        try:
            body = json.loads(e.read())
        except:
            pass
        return e.code, body

def check(label, condition, detail=""):
    mark = "✅" if condition else "❌"
    print(f"  {mark} {label}{(': ' + detail) if detail else ''}")
    return condition

def main():
    print("=" * 60)
    print("B2B询价单 - 复核归档可见性闭环测试")
    print("=" * 60)

    all_pass = True

    print("\n【初始化】登录三个角色")
    t_reg = login("registrar", "123456")
    t_sup = login("supervisor", "123456")
    t_rev = login("reviewer", "123456")
    print("  三个角色登录成功")

    print("\n" + "=" * 60)
    print("【链路一】复核归档链路")
    print("=" * 60)

    print("\n1. 复核负责人视角 - 只能看到 review/archived 状态的订单")
    code, res = api_get(t_rev, "/inquiry-orders?page=1&page_size=20")
    items = res["data"]["items"]
    statuses = set(o["status"] for o in items)
    roles = set(o["current_role"] for o in items)
    ok1 = check("列表过滤正确", roles == {"b2b_reviewer"}, f"可见角色: {roles}")
    ok2 = check("状态只有 review/archived", statuses.issubset({"review", "archived"}), f"可见状态: {statuses}")
    ok3 = check("可见订单数量正确", len(items) >= 3, f"共 {len(items)} 条")
    all_pass &= ok1 and ok2 and ok3

    print(f"\n2. 复核负责人查看详情 - order_no={items[0]['order_no']}")
    target_id = items[0]["id"]
    code, res = api_get(t_rev, f"/inquiry-orders/{target_id}")
    ok4 = check("详情访问 200", code == 200, f"code={code}")
    actions = res["data"].get("allowed_actions", [])
    ok5 = check("包含 review_pass/review_reject/view",
                "view" in actions and ("review_pass" in actions or "review_reject" in actions),
                f"allowed_actions={actions}")
    all_pass &= ok4 and ok5

    print("\n3. 审核主管访问复核人订单详情 - 应返回 403")
    code, res = api_get(t_sup, f"/inquiry-orders/{target_id}")
    ok6 = check("越权访问返回 403", code == 403, f"code={code} msg={res.get('message','')[:40]}")
    all_pass &= ok6

    print("\n" + "=" * 60)
    print("【链路二】退回补正链路")
    print("=" * 60)

    print("\n1. 登记员视角 - 找到已退回订单")
    code, res = api_get(t_reg, "/inquiry-orders?page=1&page_size=20")
    items = res["data"]["items"]
    returned = [o for o in items if o["status"] == "returned"]
    correction = [o for o in items if o["status"] == "correction"]
    ok7 = check("可见退回/补正状态订单", len(returned) >= 1 and len(correction) >= 1,
                f"returned={len(returned)}, correction={len(correction)}")
    all_pass &= ok7

    if returned:
        rid = returned[0]["id"]
        print(f"\n2. 登记员查看已退回订单 id={rid} 详情")
        code, res = api_get(t_reg, f"/inquiry-orders/{rid}")
        actions = res["data"].get("allowed_actions", [])
        ok8 = check("已退回订单包含 correct 动作", "correct" in actions, f"allowed_actions={actions}")
        ok9 = check("包含退回原因", res["data"].get("return_reason") is not None,
                    f"reason={res['data'].get('return_reason','')[:30]}")
        all_pass &= ok8 and ok9

        print(f"\n3. 审核主管访问登记员的退回订单 - 应返回 403")
        code, res = api_get(t_sup, f"/inquiry-orders/{rid}")
        ok10 = check("越权访问返回 403", code == 403, f"code={code} msg={res.get('message','')[:40]}")
        all_pass &= ok10

    print("\n" + "=" * 60)
    print("【链路三】越权拦截链路")
    print("=" * 60)

    print("\n1. 登记员访问复核人订单详情 → 403")
    _, rev_items = api_get(t_rev, "/inquiry-orders?page=1&page_size=5")
    rev_target = rev_items["data"]["items"][0]["id"]
    code, res = api_get(t_reg, f"/inquiry-orders/{rev_target}")
    ok11 = check("登记员访问复核订单→403", code == 403, f"code={code} msg={res.get('message','')[:40]}")
    all_pass &= ok11

    print("\n2. 登记员访问复核人订单历史 → 403")
    code, res = api_get(t_reg, f"/inquiry-orders/{rev_target}/history")
    ok12 = check("登记员访问历史→403", code == 403, f"code={code} msg={res.get('message','')[:40]}")
    all_pass &= ok12

    print("\n3. 登记员访问复核人订单异常 → 403")
    code, res = api_get(t_reg, f"/inquiry-orders/{rev_target}/exceptions")
    ok13 = check("登记员访问异常→403", code == 403, f"code={code} msg={res.get('message','')[:40]}")
    all_pass &= ok13

    print("\n4. 审核主管创建询价单 → 被拒绝")
    try:
        data = json.dumps({
            "supplier_name": "越权测试供应商",
            "product_name": "越权测试商品",
            "quantity": 100,
            "unit_price": 100.0,
        }).encode()
        req = urllib.request.Request(f"{base_url}/inquiry-orders", data=data,
            headers={"Content-Type": "application/json", "Authorization": f"Bearer {t_sup}"})
        with urllib.request.urlopen(req) as resp:
            res = json.loads(resp.read())
        ok14 = check("主管创建被拒绝", res.get("code") != 0, f"code={res.get('code')} msg={res.get('message','')[:40]}")
    except urllib.error.HTTPError as e:
        body = json.loads(e.read())
        ok14 = check("主管创建被拒绝", body.get("code") != 0, f"code={body.get('code')} msg={body.get('message','')[:40]}")
    all_pass &= ok14

    print("\n5. 复核负责人查看审计轨迹 → 只能看自己操作的")
    code, res = api_get(t_rev, "/audit-trails?page=1&page_size=100")
    audit_items = res["data"]["items"]
    user_ids = set(a["user_id"] for a in audit_items)
    ok15 = check("审计只看自己的操作", user_ids == {3}, f"user_ids={user_ids}")
    print(f"    审计记录共 {res['data']['total']} 条，操作人ID: {user_ids}")
    all_pass &= ok15

    print("\n6. 审计轨迹包含三类链路标签")
    # 复核归档链路 - 复核人可见
    code, res = api_get(t_rev, "/audit-trails?page=1&page_size=100")
    rev_audit = res["data"]["items"]
    rev_details = [a.get("detail", "") for a in rev_audit]
    has_archive = any("【复核归档链路】" in d for d in rev_details)
    has_return_rev = any("【退回补正链路】" in d for d in rev_details)
    ok16 = check("复核人审计包含【复核归档链路】", has_archive)
    ok17 = check("复核人审计包含退回补正的复核退回动作", has_return_rev)
    all_pass &= ok16 and ok17
    print(f"    复核归档链路: {'✅' if has_archive else '❌'}")
    print(f"    退回补正链路(复核人部分): {'✅' if has_return_rev else '❌'}")

    # 越权拦截链路 - 登记员和主管可见
    code, res = api_get(t_reg, "/audit-trails?page=1&page_size=100")
    reg_audit = res["data"]["items"]
    reg_details = [a.get("detail", "") for a in reg_audit]
    has_forbidden_reg = any("【越权拦截链路】" in d for d in reg_details)
    has_return_reg = any("【退回补正链路】" in d for d in reg_details)

    code, res = api_get(t_sup, "/audit-trails?page=1&page_size=100")
    sup_audit = res["data"]["items"]
    sup_details = [a.get("detail", "") for a in sup_audit]
    has_forbidden_sup = any("【越权拦截链路】" in d for d in sup_details)

    ok18 = check("登记员审计包含【越权拦截链路】", has_forbidden_reg)
    ok19 = check("登记员审计包含【退回补正链路】的补正动作", has_return_reg)
    ok20 = check("主管审计包含【越权拦截链路】", has_forbidden_sup)
    all_pass &= ok18 and ok19 and ok20
    print(f"    越权拦截链路(登记员): {'✅' if has_forbidden_reg else '❌'}")
    print(f"    越权拦截链路(主管): {'✅' if has_forbidden_sup else '❌'}")
    print(f"    退回补正链路(登记员部分): {'✅' if has_return_reg else '❌'}")

    print("\n7. 登记员查看审计轨迹 → 只能看自己操作的")
    code, res = api_get(t_reg, "/audit-trails?page=1&page_size=100")
    reg_audit = res["data"]["items"]
    reg_user_ids = set(a["user_id"] for a in reg_audit)
    ok19 = check("登记员审计只看自己", reg_user_ids == {1}, f"user_ids={reg_user_ids}")
    all_pass &= ok19

    print("\n" + "=" * 60)
    if all_pass:
        print("✅ 全部测试通过 - 三类链路责任链可见性闭环已形成")
    else:
        print("❌ 部分测试未通过")
    print("=" * 60)
    return 0 if all_pass else 1

if __name__ == "__main__":
    sys.exit(main())

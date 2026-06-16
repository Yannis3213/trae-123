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

def api_post(token, path, data):
    body = json.dumps(data).encode()
    try:
        req = urllib.request.Request(f"{base_url}{path}", data=body, method="POST",
            headers={
                "Authorization": f"Bearer {token}",
                "Content-Type": "application/json"
            })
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
    print("B2B询价单 - 批量责任链可见性闭环测试")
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
    user_ids = {a["user_id"] for a in reg_audit}
    ok21 = check("登记员审计只看自己", user_ids == {1}, f"user_ids={user_ids}")
    all_pass &= ok21

    print("\n" + "=" * 60)
    print("【链路四】批量责任链可见性")
    print("=" * 60)

    print("\n1. 列表返回 allowed_actions 字段用于批量判断")
    code, res = api_get(t_sup, "/inquiry-orders?page=1&page_size=20")
    sup_orders = res["data"]["items"]
    has_allowed = all("allowed_actions" in o for o in sup_orders)
    ok22 = check("主管列表每条订单包含 allowed_actions", has_allowed, f"订单数={len(sup_orders)}")
    all_pass &= ok22

    print("\n2. 主管批量复核 review 订单 → 全部责任链越权拦截")
    code, res = api_post(t_sup, "/inquiry-orders/batch-handle", {
        "ids": [9, 10, 15],
        "action": "review_pass",
        "remark": "测试批量越权"
    })
    ok23 = check("批量返回 code=0", res.get("code") == 0, f"res.code={res.get('code')}")
    data = res.get("data", {})
    ok24 = check("全部越权失败 success=0", data.get("success_ids", []) == [])
    ok25 = check("全部越权失败 failed=3", len(data.get("failed_ids", [])) == 3)
    reasons = [f["reason"] for f in data.get("failed_ids", [])]
    has_forbidden = all("责任链越权" in r or "权限不足" in r for r in reasons) if reasons else False
    ok26 = check("失败原因包含责任链越权", has_forbidden, f"reasons={reasons}")
    all_pass &= ok23 and ok24 and ok25 and ok26
    print(f"    成功: {len(data.get('success_ids', []))} 条, 失败: {len(data.get('failed_ids', []))} 条")

    print("\n3. 主管批量办理 handling 订单（自己角色）→ 成功")
    handling_ids = [o["id"] for o in sup_orders if o["status"] == "handling"]
    if len(handling_ids) >= 2:
        test_ids = handling_ids[:2]
        code, res = api_post(t_sup, "/inquiry-orders/batch-handle", {
            "ids": test_ids,
            "action": "handle",
            "remark": "测试批量办理"
        })
        ok27 = check("批量办理返回 code=0", res.get("code") == 0, f"res.code={res.get('code')}, http={code}")
        data = res.get("data", {})
        ok28 = check("批量办理有成功记录", len(data.get("success_ids", [])) > 0)
        all_pass &= ok27 and ok28
        print(f"    成功: {len(data.get('success_ids', []))} 条, 失败: {len(data.get('failed_ids', []))} 条")

    print("\n4. 复核人批量复核 review 订单（自己角色）→ 成功")
    code, res = api_get(t_rev, "/inquiry-orders?page=1&page_size=20")
    rev_orders = res["data"]["items"]
    review_ids = [o["id"] for o in rev_orders if o["status"] == "review"]
    if len(review_ids) >= 1:
        test_ids = review_ids[:1]
        code, res = api_post(t_rev, "/inquiry-orders/batch-handle", {
            "ids": test_ids,
            "action": "review_pass",
            "remark": "测试批量复核"
        })
        ok29 = check("批量复核返回 code=0", res.get("code") == 0, f"res.code={res.get('code')}, http={code}")
        data = res.get("data", {})
        ok30 = check("批量复核有成功记录", len(data.get("success_ids", [])) > 0)
        all_pass &= ok29 and ok30
        print(f"    成功: {len(data.get('success_ids', []))} 条, 失败: {len(data.get('failed_ids', []))} 条")

    print("\n5. 审计轨迹包含批量场景标签")
    code, res = api_get(t_sup, "/audit-trails?page=1&page_size=100")
    sup_audit_all = res["data"]["items"]
    sup_details = [a.get("detail", "") for a in sup_audit_all]
    has_batch_forbidden = any("【批量越权拦截】" in d for d in sup_details)
    ok31 = check("主管审计包含【批量越权拦截】标签", has_batch_forbidden)
    all_pass &= ok31
    print(f"    批量越权拦截标签: {'✅' if has_batch_forbidden else '❌'}")

    code, res = api_get(t_rev, "/audit-trails?page=1&page_size=100")
    rev_audit_all = res["data"]["items"]
    rev_details = [a.get("detail", "") for a in rev_audit_all]
    has_batch_success = any("【批量操作成功】" in d for d in rev_details)
    ok32 = check("复核人审计包含【批量操作成功】标签", has_batch_success)
    all_pass &= ok32
    print(f"    批量操作成功标签: {'✅' if has_batch_success else '❌'}")

    code, res = api_get(t_reg, "/audit-trails?page=1&page_size=100")
    reg_audit_all = res["data"]["items"]
    reg_details = [a.get("detail", "") for a in reg_audit_all]
    has_return_link = any("【退回补正链路】" in d and "退回后补正" in d for d in reg_details)
    ok33 = check("登记员审计包含退回补正链路的补正记录", has_return_link)
    all_pass &= ok33
    print(f"    退回补正链路补正记录: {'✅' if has_return_link else '❌'}")

    print("\n6. 批量接口失败订单都有单独审计记录")
    forbidden_count = sum(1 for d in sup_details if "【批量越权拦截】" in d and "责任链越权" in d)
    ok34 = check("每条越权订单都有单独审计记录", forbidden_count >= 3)
    all_pass &= ok34
    print(f"    越权拦截审计记录数: {forbidden_count}")

    print("\n" + "=" * 60)
    if all_pass:
        print("✅ 全部测试通过 - 批量责任链可见性闭环已形成")
    else:
        print("❌ 部分测试未通过")
    print("=" * 60)

    return 0 if all_pass else 1

if __name__ == "__main__":
    sys.exit(main())

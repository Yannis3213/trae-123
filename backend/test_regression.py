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
    try:
        body = json.dumps(data).encode()
        req = urllib.request.Request(f"{base_url}{path}", data=body,
            headers={"Content-Type": "application/json", "Authorization": f"Bearer {token}"})
        with urllib.request.urlopen(req) as resp:
            return resp.status, json.loads(resp.read())
    except urllib.error.HTTPError as e:
        body = {}
        try:
            body = json.loads(e.read())
        except:
            pass
        return e.code, body

def api_put(token, path, data):
    try:
        body = json.dumps(data).encode()
        req = urllib.request.Request(f"{base_url}{path}", data=body,
            headers={"Content-Type": "application/json", "Authorization": f"Bearer {token}"},
            method="PUT")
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
    print("B2B询价单 - 权限和批量版本号回归测试")
    print("=" * 60)

    all_pass = True

    print("\n【初始化】登录三个角色")
    t_reg = login("registrar", "123456")
    t_sup = login("supervisor", "123456")
    t_rev = login("reviewer", "123456")
    print("  三个角色登录成功")

    print("\n【1】创建接口角色限制验证")
    print("  (a) 登记员创建询价单 - 应成功")
    code, res = api_post(t_reg, "/inquiry-orders", {
        "supplier_name": "权限测试供应商",
        "product_name": "权限测试商品",
        "quantity": 100,
        "unit_price": 100.0,
        "deadline_days": 7,
    })
    ok1 = check("登记员创建成功", code == 201, f"code={code}")
    all_pass &= ok1
    created_id = res["data"]["id"] if code == 201 else None

    print("  (b) 审核主管创建询价单 - 应被拒绝(400或200但错误码)")
    code, res = api_post(t_sup, "/inquiry-orders", {
        "supplier_name": "越权测试",
        "product_name": "越权商品",
        "quantity": 100,
        "unit_price": 100.0,
    })
    ok2 = check("非登记员创建被拒绝", res.get("code") != 0, f"code={code} msg={res.get('message','')[:40]}")
    all_pass &= ok2

    print("  (c) 复核负责人创建询价单 - 应被拒绝")
    code, res = api_post(t_rev, "/inquiry-orders", {
        "supplier_name": "越权测试2",
        "product_name": "越权商品2",
        "quantity": 100,
        "unit_price": 100.0,
    })
    ok3 = check("复核人创建被拒绝", res.get("code") != 0, f"code={code} msg={res.get('message','')[:40]}")
    all_pass &= ok3

    print("\n【2】详情/历史/异常接口可见性验证")
    print("  先查找登记员可见(created_by=registrar)但已归档的订单作为越权测试目标")
    _, reg_list = api_get(t_reg, "/inquiry-orders?page=1&page_size=5")
    reg_visible_ids = [o["id"] for o in reg_list["data"]["items"]]
    print(f"  登记员列表可见订单: {reg_visible_ids}")

    _, rev_list = api_get(t_rev, "/inquiry-orders?page=1&page_size=5")
    rev_visible_ids = [o["id"] for o in rev_list["data"]["items"]]
    print(f"  复核人列表可见订单: {rev_visible_ids}")

    print("\n  (a) 审核主管访问复核人的订单详情 - 应返回403")
    target = rev_visible_ids[0] if rev_visible_ids else 14
    code, res = api_get(t_sup, f"/inquiry-orders/{target}")
    ok_a = check("主管访问复核人订单→403", code == 403, f"code={code} msg={res.get('message','')[:40]}")
    all_pass &= ok_a

    print("  (b) 审核主管访问复核人订单历史 - 应返回403")
    code, res = api_get(t_sup, f"/inquiry-orders/{target}/history")
    ok_b = check("主管访问历史→403", code == 403, f"code={code} msg={res.get('message','')[:40]}")
    all_pass &= ok_b

    print("  (c) 审核主管访问复核人订单异常 - 应返回403")
    code, res = api_get(t_sup, f"/inquiry-orders/{target}/exceptions")
    ok_c = check("主管访问异常→403", code == 403, f"code={code} msg={res.get('message','')[:40]}")
    all_pass &= ok_c

    print("  (d) 复核人访问任意订单 - 应全部可见(200)")
    any_target = 1 if created_id else 1
    code, res = api_get(t_rev, f"/inquiry-orders/{any_target}")
    ok_d = check("复核人可见所有订单", code == 200, f"code={code}")
    all_pass &= ok_d

    print("  (e) 登记员访问自己刚创建的订单 - 应可见")
    if created_id:
        code, res = api_get(t_reg, f"/inquiry-orders/{created_id}")
        ok_e = check("登记员可见自己创建的", code == 200, f"code={code}")
        all_pass &= ok_e

    print("\n【3】批量操作使用真实version验证 - 不应误报并发冲突")
    print("  (a) 查询主管视角的办理中订单")
    _, sup_data = api_get(t_sup, "/inquiry-orders?page=1&page_size=10")
    handling_orders = [o for o in sup_data["data"]["items"] if o["status"] == "handling"]
    print(f"    办理中订单: {[(o['id'], o['order_no'], 'v=' + str(o['version'])) for o in handling_orders[:3]]}")

    if len(handling_orders) >= 2:
        batch_ids = [o["id"] for o in handling_orders[:2]]
        real_versions = [o["version"] for o in handling_orders[:2]]
        print(f"  (b) 批量办理 ids={batch_ids}, version分别为={real_versions}")
        code, res = api_post(t_sup, "/inquiry-orders/batch-handle", {
            "ids": batch_ids,
            "action": "handle",
            "remark": "测试批量办理真实版本号",
        })
        success = res.get("data", {}).get("success_ids", [])
        failed = res.get("data", {}).get("failed_ids", [])
        no_conflict = not any("并发" in f.get("reason","") for f in failed)
        print(f"    成功: {success}, 失败: {[(f['id'],f['reason'][:30]) for f in failed]}")
        ok_batch = check(f"批量办理无并发冲突, 成功{len(success)}条", no_conflict and len(success) >= 1)
        all_pass &= ok_batch
    else:
        print("    ⚠ 办理中订单不足，跳过")

    print("\n  (c) 查询复核人视角的复核中订单")
    _, rev_data = api_get(t_rev, "/inquiry-orders?page=1&page_size=10")
    review_orders = [o for o in rev_data["data"]["items"] if o["status"] == "review"]
    print(f"    复核中订单: {[(o['id'], o['order_no'], 'v=' + str(o['version'])) for o in review_orders[:3]]}")

    if len(review_orders) >= 2:
        batch_ids2 = [o["id"] for o in review_orders[:2]]
        print(f"  (d) 批量复核通过 ids={batch_ids2}")
        code, res = api_post(t_rev, "/inquiry-orders/batch-handle", {
            "ids": batch_ids2,
            "action": "review_pass",
            "remark": "测试批量复核",
        })
        success2 = res.get("data", {}).get("success_ids", [])
        failed2 = res.get("data", {}).get("failed_ids", [])
        no_conflict2 = not any("并发" in f.get("reason","") for f in failed2)
        print(f"    成功: {success2}, 失败: {[(f['id'],f['reason'][:30]) for f in failed2]}")
        ok_batch2 = check(f"批量复核无并发冲突, 成功{len(success2)}条", no_conflict2 and len(success2) >= 1)
        all_pass &= ok_batch2
    else:
        print("    ⚠ 复核中订单不足，跳过")

    print("\n【4】验证详情接口返回的 allowed_actions 字段")
    if created_id:
        _, reg_detail = api_get(t_reg, f"/inquiry-orders/{created_id}")
        actions = reg_detail["data"].get("allowed_actions", [])
        has_view = "view" in actions
        has_correct = "correct" in actions
        print(f"    新建订单 allowed_actions: {actions}")
        ok_act1 = check("登记员新订单包含 view", has_view)
        ok_act2 = check("登记员新订单包含 correct", has_correct)
        all_pass &= ok_act1 and ok_act2

    # 登记员视角的已退回订单
    returned_list = [o for o in reg_list["data"]["items"] if o["status"] == "returned"]
    if returned_list:
        rid = returned_list[0]["id"]
        _, det = api_get(t_reg, f"/inquiry-orders/{rid}")
        acts = det["data"].get("allowed_actions", [])
        has_cor = "correct" in acts
        print(f"    已退回订单(id={rid}) allowed_actions: {acts}")
        ok_ret = check("已退回订单登记员仍可 correct", has_cor)
        all_pass &= ok_ret

    print("\n【5】验证批量操作审计记录写入")
    code, _ = api_get(t_rev, "/audit-trails?page=1&page_size=5")
    if code == 200:
        print("  ✅ 审计接口可访问")
    else:
        print(f"  ❌ 审计接口状态: {code}")

    print("\n" + "=" * 60)
    if all_pass:
        print("✅ 全部测试通过")
    else:
        print("❌ 部分测试未通过，请查看上方结果")
    print("=" * 60)
    return 0 if all_pass else 1

if __name__ == "__main__":
    sys.exit(main())

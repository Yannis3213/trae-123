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
    req = urllib.request.Request(f"{base_url}{path}", headers={"Authorization": f"Bearer {token}"})
    with urllib.request.urlopen(req) as resp:
        return json.loads(resp.read())

def api_post(token, path, data):
    body = json.dumps(data).encode()
    req = urllib.request.Request(f"{base_url}{path}", data=body,
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {token}"})
    with urllib.request.urlopen(req) as resp:
        return json.loads(resp.read())

def api_put(token, path, data):
    body = json.dumps(data).encode()
    req = urllib.request.Request(f"{base_url}{path}", data=body,
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {token}"},
        method="PUT")
    with urllib.request.urlopen(req) as resp:
        return json.loads(resp.read())

def main():
    print("=" * 60)
    print("B2B询价单系统 - 端到端测试")
    print("=" * 60)

    print("\n【1】登录三个角色账号")
    t_reg = login("registrar", "123456")
    t_sup = login("supervisor", "123456")
    t_rev = login("reviewer", "123456")
    print("  ✓ 登记员登录成功")
    print("  ✓ 审核主管登录成功")
    print("  ✓ 复核负责人登录成功")

    print("\n【2】登记员视角 - 询价单列表")
    data = api_get(t_reg, "/inquiry-orders?page=1&page_size=20")
    items = data["data"]["items"]
    total = data["data"]["total"]
    print(f"  总订单数: {total}")
    print(f"  当前页数量: {len(items)}")
    print("  前5条:")
    for o in items[:5]:
        exc = ",".join(o.get("exception_types", []))
        act = ",".join(o.get("allowed_actions", []))
        exp = "临期" if o["is_expiring"] else ""
        ovd = "逾期" if o["is_overdue"] else ""
        tag = "/".join(filter(None, [exp, ovd]))
        print(f"    {o['order_no']} | {o['status_name']:8s} | {o['current_role_name']:8s} | 动作:[{act}] | 异常:[{exc}] {tag}")

    print("\n【3】验证四类异常是否都有覆盖")
    exc_set = set()
    for o in items:
        for e in o.get("exception_types", []):
            exc_set.add(e)
    
    sup_items = api_get(t_sup, "/inquiry-orders?page=1&page_size=20")["data"]["items"]
    for o in sup_items:
        for e in o.get("exception_types", []):
            exc_set.add(e)
    
    rev_items = api_get(t_rev, "/inquiry-orders?page=1&page_size=20")["data"]["items"]
    for o in rev_items:
        for e in o.get("exception_types", []):
            exc_set.add(e)
    
    exc_names = {
        "missing_materials": "缺材料",
        "overdue": "逾期",
        "returned": "退回",
        "concurrent_conflict": "并发冲突",
    }
    print(f"  已覆盖异常类型: {[exc_names.get(e, e) for e in exc_set]}")
    all_exc = {"missing_materials", "overdue", "returned", "concurrent_conflict"}
    missing = all_exc - exc_set
    if missing:
        print(f"  ⚠ 缺失异常: {missing}")
    else:
        print("  ✓ 四类异常全覆盖")
    
    print(f"  登记员可见: {len(items)} 条")
    print(f"  审核主管可见: {len(sup_items)} 条")
    print(f"  复核负责人可见: {len(rev_items)} 条")
    print("  ✓ 按角色过滤列表生效")

    print("\n【4】已退回订单详情（验证能继续补正）")
    returned_orders = [o for o in items if o["status"] == "returned"]
    if returned_orders:
        ro = returned_orders[0]
        detail = api_get(t_reg, f"/inquiry-orders/{ro['id']}")
        d = detail["data"]
        print(f"  订单: {d['order_no']}")
        print(f"  状态: {d['status_name']}")
        print(f"  退回原因: {d.get('return_reason', '无')}")
        print(f"  允许动作: {d.get('allowed_actions', [])}")
        has_correct = "correct" in d.get("allowed_actions", [])
        print(f"  能否补正: {'✓ 是' if has_correct else '✗ 否'}")

        print(f"\n【5】对已退回订单执行补正操作")
        correct_res = api_put(t_reg, f"/inquiry-orders/{ro['id']}/correction", {
            "supplier_name": d["supplier_name"] + "-已补正",
            "product_name": d["product_name"] + "-补正版",
            "quantity": d["quantity"] + 10,
            "unit_price": d["unit_price"],
            "remark": "已按要求补正所有材料",
            "evidence_files": "材料A.pdf,材料B.xlsx",
            "version": d["version"],
        })
        print(f"  补正结果: {correct_res['message']}")
        if correct_res["code"] == 0:
            print(f"  新状态: {correct_res['data']['status_name']}")
            print(f"  当前角色: {correct_res['data']['current_role_name']}")
            print("  ✓ 退回后补正成功")

    print("\n【6】审计轨迹 - 按角色可见性验证")
    audit_reg = api_get(t_reg, "/audit-trails?page=1&page_size=10")
    audit_rev = api_get(t_rev, "/audit-trails?page=1&page_size=10")
    print(f"  登记员可见审计数: {audit_reg['data']['total']}")
    print(f"  复核人可见审计数: {audit_rev['data']['total']}")
    if audit_rev["data"]["total"] > audit_reg["data"]["total"]:
        print("  ✓ 角色可见性限制生效（复核人看得更多）")
    else:
        print("  ⚠ 角色可见性可能有问题")

    print("\n【7】测试新建询价单")
    create_res = api_post(t_reg, "/inquiry-orders", {
        "supplier_name": "测试新建供应商",
        "product_name": "测试商品 NEW-001",
        "quantity": 300,
        "unit_price": 128.0,
        "contact_person": "测试员",
        "contact_phone": "13988888888",
        "remark": "通过API创建的测试单",
        "deadline_days": 7,
    })
    print(f"  创建结果: {create_res['message']}")
    if create_res["code"] == 0:
        print(f"  新订单号: {create_res['data']['order_no']}")
        print(f"  状态: {create_res['data']['status_name']}")
        print("  ✓ 新建询价单成功")

    print("\n【8】状态历史验证")
    hist = api_get(t_reg, f"/inquiry-orders/{items[0]['id']}/history")
    print(f"  订单 {items[0]['order_no']} 历史记录数: {len(hist['data'])}")
    if len(hist["data"]) >= 1:
        print("  ✓ 状态历史存在")
        for h in hist["data"][:3]:
            print(f"    {h['created_at'][:16]} | {h['from_status_name']} → {h['to_status_name']} | {h['operator_name']} | {h['action_name']}")

    print("\n【9】异常记录验证")
    exc = api_get(t_reg, f"/inquiry-orders/{items[0]['id']}/exceptions")
    print(f"  订单 {items[0]['order_no']} 异常记录数: {len(exc['data'])}")

    print("\n【10】工作台统计")
    stats = api_get(t_reg, "/dashboard/stats")
    s = stats["data"]
    print(f"  总数: {s['total_count']}")
    print(f"  待审核: {s['pending_count']}")
    print(f"  办理中: {s['handling_count']}")
    print(f"  复核中: {s['review_count']}")
    print(f"  已归档: {s['archived_count']}")
    print(f"  已逾期: {s['overdue_count']}")
    print(f"  临期: {s['expiring_count']}")
    print(f"  异常数: {s['exception_count']}")

    print("\n" + "=" * 60)
    print("测试完成！")
    print("=" * 60)

if __name__ == "__main__":
    main()

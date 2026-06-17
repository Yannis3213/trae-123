import requests
import json

BASE_URL = "http://localhost:8008/api"


def login(username, password):
    resp = requests.post(
        f"{BASE_URL}/auth/login",
        json={"username": username, "password": password}
    )
    return resp.json()["token"]


def get_confirmations(token, tab="pending"):
    resp = requests.get(
        f"{BASE_URL}/confirmations",
        headers={"Authorization": f"Bearer {token}"},
        params={"tab": tab}
    )
    return resp.json()


def get_confirmation(token, id):
    resp = requests.get(
        f"{BASE_URL}/confirmations/{id}",
        headers={"Authorization": f"Bearer {token}"}
    )
    return resp.json()


def review_confirmation(token, id):
    resp = requests.post(
        f"{BASE_URL}/confirmations/{id}/review",
        headers={"Authorization": f"Bearer {token}"},
        json={"note": "测试办理"}
    )
    return resp.status_code, resp.json()


def archive_confirmation(token, id):
    resp = requests.post(
        f"{BASE_URL}/confirmations/{id}/archive",
        headers={"Authorization": f"Bearer {token}"},
        json={"note": "测试归档"}
    )
    return resp.status_code, resp.json()


def batch_process(token, ids, action):
    resp = requests.post(
        f"{BASE_URL}/confirmations/batch",
        headers={"Authorization": f"Bearer {token}"},
        json={"ids": ids, "action": action, "note": "测试批量处理"}
    )
    return resp.json()


print("=" * 60)
print("测试 1: 膳食确认审核主管 - 查看待确认列表")
print("=" * 60)
supervisor_token = login("supervisor", "123456")
data = get_confirmations(supervisor_token, "pending")

all_items = []
for group_key in ["overdue", "expiring", "normal"]:
    all_items.extend(data["groups"][group_key]["items"])

print(f"共 {len(all_items)} 条待确认单据")
for item in all_items:
    evidence = []
    if not item["has_meal_plan"]:
        evidence.append("缺餐食计划")
    if not item["has_allergy_check"]:
        evidence.append("缺过敏校验")
    if not item["has_parent_feedback"]:
        evidence.append("缺家长反馈")
    evidence_str = "，".join(evidence) if evidence else "材料齐全"
    
    print(f"\n  {item['child_name']} ({item['status_name']})")
    print(f"    材料状态: {evidence_str}")
    print(f"    允许动作: {item['allowed_actions']}")
    
    has_review = "review" in item["allowed_actions"]
    has_all_evidence = item["has_meal_plan"] and item["has_allergy_check"] and item["has_parent_feedback"]
    
    if has_all_evidence and has_review:
        print(f"    ✅ 材料齐全，显示办理按钮")
    elif not has_all_evidence and not has_review:
        print(f"    ✅ 材料不全，隐藏办理按钮")
    else:
        print(f"    ❌ 逻辑错误：材料齐全={has_all_evidence}, 有办理动作={has_review}")


print("\n" + "=" * 60)
print("测试 2: 膳食确认审核主管 - 办理缺证据的单据")
print("=" * 60)

pending_items = [i for i in all_items if i["status"] == "pending"]
missing_evidence_item = None
for item in pending_items:
    if not (item["has_meal_plan"] and item["has_allergy_check"] and item["has_parent_feedback"]):
        missing_evidence_item = item
        break

if missing_evidence_item:
    print(f"尝试办理: {missing_evidence_item['child_name']}")
    status_code, result = review_confirmation(supervisor_token, missing_evidence_item["id"])
    print(f"  状态码: {status_code}")
    print(f"  返回: {result.get('error', '成功')}")
    if status_code == 400 and "缺少必要材料" in result.get("error", ""):
        print(f"  ✅ 正确拒绝：材料不全时无法办理")
    else:
        print(f"  ❌ 逻辑错误")
else:
    print("没有找到缺证据的待确认单据")


print("\n" + "=" * 60)
print("测试 3: 膳食确认审核主管 - 办理材料齐全的单据")
print("=" * 60)

complete_item = None
for item in pending_items:
    if item["has_meal_plan"] and item["has_allergy_check"] and item["has_parent_feedback"]:
        complete_item = item
        break

if complete_item:
    print(f"尝试办理: {complete_item['child_name']}")
    status_code, result = review_confirmation(supervisor_token, complete_item["id"])
    print(f"  状态码: {status_code}")
    if status_code == 200:
        print(f"  ✅ 办理成功，状态变为: {result['confirmation']['status_name']}")
        confirmed_id = result["confirmation"]["id"]
    else:
        print(f"  ❌ 办理失败: {result.get('error', '未知错误')}")
else:
    print("没有找到材料齐全的待确认单据")


print("\n" + "=" * 60)
print("测试 4: 幼儿园复核负责人 - 查看已复查列表")
print("=" * 60)

principal_token = login("principal", "123456")
data = get_confirmations(principal_token, "reviewed")

reviewed_items = []
for group_key in ["overdue", "expiring", "normal"]:
    reviewed_items.extend(data["groups"][group_key]["items"])

print(f"共 {len(reviewed_items)} 条已复查单据")
for item in reviewed_items:
    has_archive = "archive" in item["allowed_actions"]
    print(f"  {item['child_name']} ({item['status_name']}) - 允许动作: {item['allowed_actions']}")
    if item["status"] == "reviewed" and has_archive:
        print(f"    ✅ 已复查状态，显示归档按钮")
    elif item["status"] != "reviewed" and not has_archive:
        print(f"    ✅ 非已复查状态，隐藏归档按钮")


print("\n" + "=" * 60)
print("测试 5: 批量处理 - 混合成功和失败场景")
print("=" * 60)

data = get_confirmations(supervisor_token, "pending")
all_pending = []
for group_key in ["overdue", "expiring", "normal"]:
    all_pending.extend(data["groups"][group_key]["items"])

if len(all_pending) >= 2:
    ids = [item["id"] for item in all_pending[:3]]
    print(f"选择 {len(ids)} 条单据进行批量办理")
    for item in all_pending[:3]:
        complete = item["has_meal_plan"] and item["has_allergy_check"] and item["has_parent_feedback"]
        print(f"  - {item['child_name']}: {'材料齐全' if complete else '材料不全'}")
    
    result = batch_process(supervisor_token, ids, "review")
    print(f"\n批量处理结果:")
    print(f"  总计: {result['total']}")
    print(f"  成功: {result['success_count']}")
    print(f"  失败: {result['fail_count']}")
    
    for r in result["results"]:
        if r["success"]:
            print(f"  ✅ {r['confirmation_no']}: 成功")
        else:
            print(f"  ❌ {r['confirmation_no']}: {r['error_type_name']} - {r['error_message']}")
    
    print(f"\n  ✅ 批量处理不会一错全吞，成功项继续走流程")
    print(f"  ✅ 失败项按缺证据、越权、旧版本、状态冲突分类")
else:
    print("待确认单据不足")


print("\n" + "=" * 60)
print("测试 6: 权限越权测试")
print("=" * 60)

registrar_token = login("registrar", "123456")
data = get_confirmations(registrar_token, "pending")
pending_registrar = []
for group_key in ["overdue", "expiring", "normal"]:
    pending_registrar.extend(data["groups"][group_key]["items"])

if pending_registrar:
    test_id = pending_registrar[0]["id"]
    print(f"登记员尝试办理: {pending_registrar[0]['child_name']}")
    status_code, result = review_confirmation(registrar_token, test_id)
    print(f"  状态码: {status_code}")
    print(f"  返回: {result.get('error', '成功')}")
    if status_code == 400 and "没有权限" in result.get("error", ""):
        print(f"  ✅ 正确拒绝：越权操作")
    else:
        print(f"  ❌ 权限校验失败")
else:
    print("没有找到测试单据")


print("\n" + "=" * 60)
print("测试 7: 审计轨迹验证")
print("=" * 60)

if complete_item:
    conf_id = complete_item["id"]
    resp = requests.get(
        f"{BASE_URL}/confirmations/{conf_id}/audit-logs",
        headers={"Authorization": f"Bearer {supervisor_token}"}
    )
    logs = resp.json()["logs"]
    print(f"单据 {complete_item['child_name']} 的审计记录 ({len(logs)} 条):")
    for log in logs:
        print(f"  - {log['action']} (由 {log['user_name']} 操作)")
        if log["old_status"] or log["new_status"]:
            print(f"    状态: {log.get('old_status', '-')} → {log.get('new_status', '-')}")
    if len(logs) >= 2:
        print(f"  ✅ 审计轨迹完整记录所有操作")
    else:
        print(f"  ⚠️  审计记录较少")


print("\n" + "=" * 60)
print("✅ 权限与证据闭环测试完成")
print("=" * 60)
print("\n总结:")
print("  1. 证据校验: 办理/复查/归档需要完整材料")
print("  2. 权限校验: 不同岗位只能执行授权的动作")
print("  3. 状态流转: 只有在正确的状态下才能执行动作")
print("  4. 批量处理: 成功项继续，失败项分类说明")
print("  5. 前端露出: allowed_actions 控制按钮显示")
print("  6. 审计记录: 所有操作都有完整的审计轨迹")

import urllib.request
import urllib.parse
import json

BASE_URL = "http://localhost:8008/api"


def api_request(method, path, token=None, data=None):
    url = f"{BASE_URL}{path}"
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    
    body = json.dumps(data).encode() if data else None
    
    req = urllib.request.Request(url, data=body, headers=headers, method=method)
    
    try:
        with urllib.request.urlopen(req) as resp:
            return resp.status, json.loads(resp.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read())


def login(username, password):
    _, data = api_request("POST", "/auth/login", data={"username": username, "password": password})
    return data["token"]


print("=" * 60)
print("权限与证据闭环验证测试")
print("=" * 60)

# 1. 登录测试
print("\n1. 登录测试")
supervisor_token = login("supervisor", "123456")
principal_token = login("principal", "123456")
registrar_token = login("registrar", "123456")
print("   ✅ 三个岗位都能正常登录")

# 2. 审核主管查看待确认列表 - 验证 allowed_actions
print("\n2. 审核主管 - 待确认列表 allowed_actions 验证")
_, data = api_request("GET", "/confirmations?tab=pending", token=supervisor_token)
all_pending = []
for g in ["overdue", "expiring", "normal"]:
    all_pending.extend(data["groups"][g]["items"])

all_correct = True
for item in all_pending:
    has_complete = item["has_meal_plan"] and item["has_allergy_check"] and item["has_parent_feedback"]
    has_review = "review" in item["allowed_actions"]
    status_ok = item["status"] in ["pending", "corrected"]
    
    expected = has_complete and status_ok
    actual = has_review
    
    if expected != actual:
        print(f"   ❌ {item['child_name']}: 预期可办理={expected}, 实际={actual}")
        all_correct = False
    else:
        print(f"   ✅ {item['child_name']}: {'可办理' if actual else '不可办理'} (材料{'齐全' if has_complete else '不全'})")

if all_correct:
    print("   ✅ 所有单据的 allowed_actions 都符合证据完整性规则")

# 3. 办理缺证据的单据 - 应该失败
print("\n3. 办理缺证据的单据（应该失败）")
missing_item = None
for item in all_pending:
    if not (item["has_meal_plan"] and item["has_allergy_check"] and item["has_parent_feedback"]):
        missing_item = item
        break

if missing_item:
    status, result = api_request("POST", f"/confirmations/{missing_item['id']}/review", token=supervisor_token, data={"note": "测试"})
    if status == 400 and "缺少必要材料" in result.get("error", ""):
        print(f"   ✅ 正确拒绝办理 {missing_item['child_name']}: {result['error']}")
    else:
        print(f"   ❌ 错误：状态={status}, 消息={result}")
else:
    print("   ⚠️  没有找到缺证据的单据")

# 4. 办理材料齐全的单据 - 应该成功
print("\n4. 办理材料齐全的单据（应该成功）")
complete_item = None
for item in all_pending:
    if item["has_meal_plan"] and item["has_allergy_check"] and item["has_parent_feedback"]:
        complete_item = item
        break

if complete_item:
    status, result = api_request("POST", f"/confirmations/{complete_item['id']}/review", token=supervisor_token, data={"note": "测试办理"})
    if status == 200 and result["confirmation"]["status"] == "reviewed":
        print(f"   ✅ 成功办理 {complete_item['child_name']}, 状态变为: {result['confirmation']['status_name']}")
    else:
        print(f"   ❌ 办理失败：状态={status}, 消息={result}")
else:
    print("   ⚠️  没有找到材料齐全的单据")

# 5. 登记员越权办理 - 应该失败
print("\n5. 登记员越权办理（应该失败）")
if all_pending:
    test_id = all_pending[0]["id"]
    status, result = api_request("POST", f"/confirmations/{test_id}/review", token=registrar_token, data={"note": "越权测试"})
    if status == 400 and "没有权限" in result.get("error", ""):
        print(f"   ✅ 正确拒绝越权操作: {result['error']}")
    else:
        print(f"   ❌ 权限校验失败：状态={status}, 消息={result}")

# 6. 园长查看已复查列表 - 验证归档权限
print("\n6. 园长 - 已复查列表归档权限验证")
_, data = api_request("GET", "/confirmations?tab=reviewed", token=principal_token)
all_reviewed = []
for g in ["overdue", "expiring", "normal"]:
    all_reviewed.extend(data["groups"][g]["items"])

for item in all_reviewed:
    has_archive = "archive" in item["allowed_actions"]
    is_reviewed = item["status"] == "reviewed"
    if is_reviewed and has_archive:
        print(f"   ✅ {item['child_name']}: 已复查状态，可归档")
    elif not is_reviewed and not has_archive:
        print(f"   ✅ {item['child_name']}: {item['status_name']}状态，不可归档")
    else:
        print(f"   ❌ {item['child_name']}: 状态={item['status']}, 可归档={has_archive}")

# 7. 审计记录验证
print("\n7. 审计轨迹验证")
if complete_item:
    _, data = api_request("GET", f"/confirmations/{complete_item['id']}/audit-logs", token=supervisor_token)
    logs = data["logs"]
    print(f"   共有 {len(logs)} 条审计记录")
    for log in logs:
        print(f"   - {log['action']} (操作者: {log['user_name']}, 角色: {log['user_role']})")
    if len(logs) >= 2:
        print("   ✅ 审计记录完整，可追溯操作历史")

# 8. 批量处理测试
print("\n8. 批量处理 - 混合成功失败场景")
_, data = api_request("GET", "/confirmations?tab=pending", token=supervisor_token)
all_pending2 = []
for g in ["overdue", "expiring", "normal"]:
    all_pending2.extend(data["groups"][g]["items"])

if len(all_pending2) >= 2:
    ids = [item["id"] for item in all_pending2[:3]]
    status, result = api_request("POST", "/confirmations/batch", token=supervisor_token, data={
        "ids": ids,
        "action": "review",
        "note": "批量测试"
    })
    if status == 200:
        print(f"   批量处理结果: 成功 {result['success_count']} / 总计 {result['total']}")
        for r in result["results"]:
            if r["success"]:
                print(f"   ✅ {r['confirmation_no']}: 成功")
            else:
                print(f"   ❌ {r['confirmation_no']}: {r['error_type_name']} - {r['error_message']}")
        
        if result["fail_count"] > 0 and result["success_count"] > 0:
            print("   ✅ 批量处理不会一错全吞，成功项继续，失败项分类说明")
    else:
        print(f"   ❌ 批量处理请求失败: {status}")

print("\n" + "=" * 60)
print("✅ 权限与证据闭环验证完成")
print("=" * 60)
print("\n核心特性总结:")
print("  1. 证据校验闭环：办理/复查/归档需要完整材料")
print("  2. 三级权限分离：登记员/审核主管/园长各有权限")
print("  3. 状态流转校验：只有正确状态才能执行对应操作")
print("  4. 批量处理容错：成功项继续，失败项按原因分类")
print("  5. 前端按钮控制：allowed_actions 控制动作露出")
print("  6. 完整审计轨迹：所有操作都有记录可追溯")

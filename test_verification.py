#!/usr/bin/env python3
import json
import urllib.request
import urllib.error

BASE = "http://localhost:8009"

def login(username, password):
    req = urllib.request.Request(
        f"{BASE}/api/auth/login",
        data=json.dumps({"username": username, "password": password}).encode(),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req) as r:
        return json.loads(r.read())["token"]

def api_get(token, path):
    req = urllib.request.Request(f"{BASE}{path}", headers={"Authorization": f"Bearer {token}"})
    with urllib.request.urlopen(req) as r:
        return json.loads(r.read())

def api_put(token, path, data):
    req = urllib.request.Request(
        f"{BASE}{path}",
        data=json.dumps(data).encode(),
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {token}"},
        method="PUT",
    )
    try:
        with urllib.request.urlopen(req) as r:
            return json.loads(r.read()), r.status
    except urllib.error.HTTPError as e:
        return json.loads(e.read()), e.code

def api_post(token, path, data):
    req = urllib.request.Request(
        f"{BASE}{path}",
        data=json.dumps(data).encode(),
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {token}"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req) as r:
            return json.loads(r.read()), r.status
    except urllib.error.HTTPError as e:
        return json.loads(e.read()), e.code

def test(name, condition):
    status = "✅" if condition else "❌"
    print(f"{status} {name}")

collector_token = login("collector1", "123456")
engineer_token = login("engineer1", "123456")
director_token = login("director1", "123456")

print("=== Test 1: 收样员修改限制 ===")
form2 = api_get(collector_token, "/api/calibrations/2")
print(f"  表单2状态: {form2['status']}, 预警: {form2['alertLevel']}")
data, code = api_put(collector_token, "/api/calibrations/2", {"alertLevel": "正常", "action": "补齐材料"})
test("收样员不能修改正常预警等级的校准单", code == 400 and "不允许修改" in data.get("error", ""))

print("\n=== Test 1b: 新建表单 → 主任退回 → 收样员重新提交(完整流程) ===")
new_form_data = {
    "deviceName": "验证用设备",
    "deviceModel": "TEST-001",
    "calibrationType": "年度校准",
    "calibrationDate": "2026-01-15",
    "calibrationAgency": "测试机构",
    "certificateNumber": "TEST-CERT-001",
    "nextCalibrationDate": "2027-01-15",
    "responsiblePersonId": 2,
    "responsiblePersonName": "李工程师",
    "operatorId": 1,
    "operatorName": "张收样",
}
data, code = api_post(collector_token, "/api/calibrations", new_form_data)
test("收样员新建校准单成功", code == 201)
new_form_id = data["id"]
print(f"  新建表单ID: {new_form_id}")

data, code = api_put(director_token, f"/api/calibrations/{new_form_id}/return", {"returnTo": "collector", "reason": "材料不全需要补充"})
test("主任退回收样员成功", code == 200 and data["alertLevel"] == "退回补正")
print(f"  退回后负责人: {data['responsiblePersonName']}, 预警: {data['alertLevel']}")

form_detail = api_get(collector_token, f"/api/calibrations/{new_form_id}")
orig_reassign_count = len([r for r in form_detail["processRecords"] if r["action"] == "责任人变更"])
print(f"  退回后责任人变更记录数: {orig_reassign_count}")

data, code = api_put(collector_token, f"/api/calibrations/{new_form_id}", {
    "alertLevel": "正常",
    "action": "重新提交",
    "responsiblePersonId": 2,
    "responsiblePersonName": "李工程师",
})
test("收样员可以重新提交退回补正的校准单", code == 200 and data["alertLevel"] == "正常")
print(f"  重新提交后负责人: {data['responsiblePersonName']}")

form_after_resubmit = api_get(collector_token, f"/api/calibrations/{new_form_id}")
reassigns = [r for r in form_after_resubmit["processRecords"] if r["action"] == "责任人变更"]
test("重新提交写入责任人变更process_record", len(reassigns) > orig_reassign_count)
audit_reassigns = [n for n in form_after_resubmit["auditNotes"] if "责任人变更" in n["note"]]
test("重新提交写入责任人变更audit_note", len(audit_reassigns) >= 1)
test("处理记录状态与表单状态一致(待确认)", reassigns[-1]["status"] == form_after_resubmit["status"] if reassigns else False)
print(f"  最新责任人变更内容: {reassigns[-1]['content'] if reassigns else 'N/A'}")
print(f"  表单当前状态: {form_after_resubmit['status']}")

print("\n=== Test 3: 退回时责任人变更痕迹 ===")
data, code = api_put(director_token, "/api/calibrations/7/return", {"returnTo": "engineer", "reason": "测试退回"})
test("主任可以退回校准单", code == 200 and data["alertLevel"] == "退回补正")
form7_after = api_get(director_token, "/api/calibrations/7")
return_reassigns = [r for r in form7_after["processRecords"] if r["action"] == "责任人变更"][:1]
test("退回时写入责任人变更痕迹", len(return_reassigns) >= 1)
test("退回后负责人正确", form7_after["responsiblePersonName"] == "李工程师")

print("\n=== Test 4: 列表返回最新责任流转和异常原因 ===")
list_data = api_get(collector_token, "/api/calibrations?pageSize=5")
test("列表返回auditCount字段", "auditCount" in list_data["list"][0])
test("列表返回exceptionCount字段", "exceptionCount" in list_data["list"][0])
test("列表返回latestExceptionReason字段", "latestExceptionReason" in list_data["list"][0])
test("列表返回latestReassignContent字段", "latestReassignContent" in list_data["list"][0])

print("\n=== Test 5: 队列返回最新责任流转 ===")
queue_data = api_get(director_token, "/api/queue")
test("队列返回auditCount字段", "auditCount" in queue_data["items"][0])
test("队列返回latestReassignContent字段", "latestReassignContent" in queue_data["items"][0])
test("队列和列表从同一数据源", queue_data["summary"]["total"] == list_data["total"])

print("\n=== Test 6: 处理记录固定使用当前表单状态 ===")
form3 = api_get(engineer_token, "/api/calibrations/3")
print(f"  表单3状态: {form3['status']}")
data, code = api_post(engineer_token, "/api/calibrations/3/process-records", {"action": "开始办理", "content": "测试办理", "status": "已复查"})
test("process-records忽略客户端传入的status，使用当前表单状态", code == 201 and data["status"] == form3["status"])

print("\n=== Test 7: 各角色权限校验 ===")
data, code = api_post(collector_token, "/api/calibrations/3/process-records", {"action": "test", "content": "test"})
test("收样员不能添加process-records", code == 403)
data, code = api_post(collector_token, "/api/calibrations/3/exceptions", {"reason": "test", "category": "test"})
test("收样员不能添加exception-reasons", code == 403)
data, code = api_post(collector_token, "/api/calibrations/3/usage-records", {"usageDate": "2026-01-01", "usagePerson": "test", "usageDescription": "test"})
test("收样员不能添加usage-records", code == 403)
form1 = api_get(director_token, "/api/calibrations/1")
print(f"  表单1状态: {form1['status']}")
data, code = api_post(engineer_token, "/api/calibrations/1/process-records", {"action": "test", "content": "test"})
test("已复查的校准单不能添加process-records", code == 400)
data, code = api_post(engineer_token, "/api/calibrations/1/exceptions", {"reason": "test", "category": "test"})
test("已复查的校准单不能添加exception-reasons", code == 400)
data, code = api_post(engineer_token, "/api/calibrations/1/usage-records", {"usageDate": "2026-01-01", "usagePerson": "test", "usageDescription": "test"})
test("已复查的校准单不能添加usage-records", code == 400)

print("\n=== 所有测试完成 ===")

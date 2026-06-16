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
    status = "PASS" if condition else "FAIL"
    print(f"  [{status}] {name}")

collector_token = login("collector1", "123456")
engineer_token = login("engineer1", "123456")
director_token = login("director1", "123456")

print("=== 1. 详情API返回disabledReasons ===")
detail = api_get(collector_token, "/api/calibrations/2")
test("详情返回disabledReasons对象", "disabledReasons" in detail)
dr = detail.get("disabledReasons", {})
test("supplement字段存在", "supplement" in dr)
test("resubmit字段存在", "resubmit" in dr)
test("process字段存在", "process" in dr)
test("addUsage字段存在", "addUsage" in dr)
test("addException字段存在", "addException" in dr)
test("markException字段存在", "markException" in dr)
test("submitReview字段存在", "submitReview" in dr)
test("confirmClose字段存在", "confirmClose" in dr)
test("returnForm字段存在", "returnForm" in dr)
test("markReviewed字段存在", "markReviewed" in dr)
print(f"  详情: status={detail['status']}, alertLevel={detail['alertLevel']}")
print(f"  collector disabledReasons: supplement={dr.get('supplement')}, resubmit={dr.get('resubmit')}, process={dr.get('process')}")

print("\n=== 2. 列表API返回disabledReasons和actionHint ===")
list_data = api_get(collector_token, "/api/calibrations?pageSize=3")
first = list_data["list"][0]
test("列表返回actionHint字段", "actionHint" in first)
test("列表返回disabledReasons字段", "disabledReasons" in first)
print(f"  列表第一项: actionHint={first.get('actionHint')}")

print("\n=== 3. 队列API返回disabledReasons和actionHint ===")
queue_data = api_get(engineer_token, "/api/queue")
if queue_data["items"]:
    qfirst = queue_data["items"][0]
    test("队列返回actionHint字段", "actionHint" in qfirst)
    test("队列返回disabledReasons字段", "disabledReasons" in qfirst)
    print(f"  队列第一项: actionHint={qfirst.get('actionHint')}")
else:
    test("队列返回actionHint字段", False)

print("\n=== 4. 收样员修改限制(通过disabledReasons) ===")
detail2 = api_get(collector_token, "/api/calibrations/2")
dr2 = detail2["disabledReasons"]
print(f"  表单2: status={detail2['status']}, alert={detail2['alertLevel']}")
print(f"  collector supplement: {dr2['supplement']}")
print(f"  collector resubmit: {dr2['resubmit']}")
test("正常预警等级→supplement被禁", dr2['supplement'] is not None)
test("正常预警等级→resubmit被禁", dr2['resubmit'] is not None)

data, code = api_put(collector_token, "/api/calibrations/2", {"alertLevel": "正常", "action": "补齐材料"})
test("收样员不能修改正常预警等级的校准单(400)", code == 400)

print("\n=== 5. 工程师权限disabledReasons ===")
detail_eng = api_get(engineer_token, "/api/calibrations/2")
dr_eng = detail_eng["disabledReasons"]
print(f"  engineer process: {dr_eng['process']}")
print(f"  engineer addUsage: {dr_eng['addUsage']}")
print(f"  engineer addException: {dr_eng['addException']}")
print(f"  engineer markException: {dr_eng['markException']}")
print(f"  engineer submitReview: {dr_eng['submitReview']}")

print("\n=== 6. 主任权限disabledReasons ===")
detail_dir = api_get(director_token, "/api/calibrations/2")
dr_dir = detail_dir["disabledReasons"]
print(f"  director confirmClose: {dr_dir['confirmClose']}")
print(f"  director returnForm: {dr_dir['returnForm']}")
print(f"  director markReviewed: {dr_dir['markReviewed']}")

print("\n=== 7. process-records动作白名单 ===")
data, code = api_post(engineer_token, "/api/calibrations/2/process-records", {"action": "开始办理", "content": "测试"})
test("engineer可以添加开始办理(201)", code == 201)
data, code = api_post(engineer_token, "/api/calibrations/2/process-records", {"action": "添加使用记录", "content": "测试"})
test("process-records拒绝非白名单动作添加使用记录(400)", code == 400)
data, code = api_post(engineer_token, "/api/calibrations/2/process-records", {"action": "非法动作", "content": "测试"})
test("process-records拒绝非法动作(400)", code == 400)
data, code = api_post(collector_token, "/api/calibrations/2/process-records", {"action": "开始办理", "content": "测试"})
test("收样员不能添加process-records(403)", code == 403)

print("\n=== 8. exceptions动作白名单 ===")
data, code = api_post(engineer_token, "/api/calibrations/2/exceptions", {"reason": "测试异常", "category": "测试"})
test("engineer可以添加异常(201)", code == 201)
data, code = api_post(collector_token, "/api/calibrations/2/exceptions", {"reason": "测试", "category": "测试"})
test("收样员不能添加异常(403)", code == 403)

print("\n=== 9. usage-records动作白名单 ===")
data, code = api_post(engineer_token, "/api/calibrations/2/usage-records", {"usageDate": "2026-01-01", "usagePerson": "测试", "usageDescription": "测试"})
test("engineer可以添加使用记录(201)", code == 201)
data, code = api_post(collector_token, "/api/calibrations/2/usage-records", {"usageDate": "2026-01-01", "usagePerson": "测试", "usageDescription": "测试"})
test("收样员不能添加使用记录(403)", code == 403)

print("\n=== 10. 已复查单所有动作被禁 ===")
detail1 = api_get(engineer_token, "/api/calibrations/1")
dr1 = detail1["disabledReasons"]
print(f"  表单1: status={detail1['status']}")
test("已复查→process被禁", dr1['process'] is not None)
test("已复查→addUsage被禁", dr1['addUsage'] is not None)
test("已复查→addException被禁", dr1['addException'] is not None)
test("已复查→markException被禁", dr1['markException'] is not None)
test("已复查→submitReview被禁", dr1['submitReview'] is not None)

data, code = api_post(engineer_token, "/api/calibrations/1/process-records", {"action": "开始办理", "content": "测试"})
test("已复查单不能添加process-records(403)", code == 403)
data, code = api_post(engineer_token, "/api/calibrations/1/exceptions", {"reason": "测试", "category": "测试"})
test("已复查单不能添加异常(403)", code == 403)

print("\n=== 11. 完整流转: 新建→退回→补齐→办理→提交复核 ===")
new_form, code = api_post(collector_token, "/api/calibrations", {
    "deviceName": "闭环验证设备",
    "deviceModel": "LOOP-001",
    "calibrationType": "年度校准",
    "calibrationDate": "2026-01-15",
    "calibrationAgency": "测试机构",
    "certificateNumber": "LOOP-CERT-001",
    "nextCalibrationDate": "2027-01-15",
    "responsiblePersonId": 2,
    "responsiblePersonName": "李工程师",
    "operatorId": 1,
    "operatorName": "张收样",
})
test("收样员新建校准单(201)", code == 201)
fid = new_form["id"]

data, code = api_put(director_token, f"/api/calibrations/{fid}/return", {"returnTo": "collector", "reason": "材料不全"})
test("主任退回(200)", code == 200)

ret_detail = api_get(collector_token, f"/api/calibrations/{fid}")
dr_ret = ret_detail["disabledReasons"]
test("退回后supplement可操作", dr_ret['supplement'] is None)
test("退回后resubmit可操作", dr_ret['resubmit'] is None)

data, code = api_put(collector_token, f"/api/calibrations/{fid}", {"alertLevel": "正常", "action": "重新提交", "responsiblePersonId": 2, "responsiblePersonName": "李工程师"})
test("收样员重新提交(200)", code == 200)

after_resubmit = api_get(engineer_token, f"/api/calibrations/{fid}")
dr_after = after_resubmit["disabledReasons"]
test("重新提交后engineer可办理", dr_after['process'] is None)
test("重新提交后engineer可添加使用记录", dr_after['addUsage'] is None)
test("重新提交后engineer可标记异常", dr_after['markException'] is None)

data, code = api_post(engineer_token, f"/api/calibrations/{fid}/process-records", {"action": "开始办理", "content": "工程师开始办理"})
test("工程师开始办理(201)", code == 201)

data, code = api_put(engineer_token, f"/api/calibrations/{fid}/status", {"status": "异常", "reason": "发现异常"})
test("工程师标记异常(200)", code == 200)

after_exception = api_get(engineer_token, f"/api/calibrations/{fid}")
dr_exc = after_exception["disabledReasons"]
test("异常后engineer可提交复核", dr_exc['submitReview'] is None)
test("异常后engineer不可标记异常(已异常)", dr_exc['markException'] is not None)

data, code = api_put(engineer_token, f"/api/calibrations/{fid}/status", {"status": "已复查"})
test("工程师提交复核(200)", code == 200)

after_reviewed = api_get(collector_token, f"/api/calibrations/{fid}")
dr_rev = after_reviewed["disabledReasons"]
test("已复查后所有collector操作被禁", dr_rev['supplement'] is not None and dr_rev['resubmit'] is not None)

print("\n=== 12. 校准单修改接口动作白名单 ===")
data, code = api_put(collector_token, f"/api/calibrations/{fid}", {"action": "开始办理", "alertLevel": "正常"})
test("校准单修改拒绝非白名单动作(400)", code == 400)

print("\n=== 所有测试完成 ===")

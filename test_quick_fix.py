#!/usr/bin/env python3
import urllib.request
import urllib.error
import json
import sqlite3
import os
import time

BASE_URL = "http://localhost:8010"

def http(method, url, token=None, json_data=None):
    data = json.dumps(json_data).encode('utf-8') if json_data is not None else None
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header('Content-Type', 'application/json')
    if token:
        req.add_header('Authorization', f'Bearer {token}')
    try:
        with urllib.request.urlopen(req) as resp:
            return resp.status, json.loads(resp.read().decode('utf-8'))
    except urllib.error.HTTPError as e:
        body = e.read().decode('utf-8')
        try:
            return e.code, json.loads(body)
        except:
            return e.code, {"error": body}

os.system("pkill -f './server' 2>/dev/null; sleep 1")
os.system("cd /Users/kuzhiluoya/Desktop/zqzl/yannis3213/trae-123-10/backend && rm -f data/appointment.db && ./server > /tmp/server.log 2>&1 &")
time.sleep(4)

print("=" * 60)
print("Quick E2E 测试 - 预约办理单闭环修复")
print("=" * 60)

# Login
_, r = http('POST', f"{BASE_URL}/api/auth/login", json_data={"username":"clerk01","password":"clerk123"})
clerk_token = r['token']
_, r = http('POST', f"{BASE_URL}/api/auth/login", json_data={"username":"officer01","password":"officer123"})
officer_token = r['token']
print("✓ 登录成功")

# 1. Clerk 创建表单 (含缺证据原因)
code, r = http('POST', f"{BASE_URL}/api/appointment-forms", token=clerk_token, json_data={
    "ticket_number": "A-FIX-001",
    "priority": "high",
    "responsible_person": "测试人",
    "current_handler_role": "window_clerk",
    "window_number": "W1",
    "deadline": "2026-12-31T18:00:00Z",
    "missing_evidence_reason": "创建时：系统升级未出截图",
    "audit_remarks": "创建备注"
})
form_id = r['id']
assert code == 201, f"创建失败: {r}"
print(f"✓ 1. 创建成功, ID={form_id}")

# 验证创建字段
_, r = http('GET', f"{BASE_URL}/api/appointment-forms/{form_id}", token=clerk_token)
f = r['form']
assert f['created_by'] == 'clerk01', f"created_by 错误: {f['created_by']}"
assert f['missing_evidence_reason'] == '创建时：系统升级未出截图', f"missing_evidence 错误"
assert f['current_handler'] == 'clerk01', f"current_handler 错误"
print(f"  创建字段验证通过: created_by={f['created_by']}, missing_evidence={f['missing_evidence_reason'][:20]}..., handler={f['current_handler']}")

# 2. Officer 签收 (含审计备注)
v = f['version']
code, r = http('PUT', f"{BASE_URL}/api/appointment-forms/{form_id}/status", token=officer_token, json_data={
    "to_status": "signed",
    "version": v,
    "audit_remarks": "材料齐全，同意签收（测试备注）"
})
assert code == 200, f"签收失败: {r}"
print(f"✓ 2. 签收成功: {r['message']}")

_, r = http('GET', f"{BASE_URL}/api/appointment-forms/{form_id}", token=officer_token)
f = r['form']
trails = r['audit_trails']
assert f['status'] == 'signed', f"status 错误: {f['status']}"
assert f['current_handler'] == 'officer01', f"handler 错误: {f['current_handler']}"
assert f['current_handler_role'] == 'approval_officer', f"role 错误"
assert f['processing_result'] == '已签收，待确认', f"processing_result 错误: {f['processing_result']}"
assert f['audit_remarks'] == '材料齐全，同意签收（测试备注）', f"audit_remarks 错误"
sign_trail = [t for t in trails if t['action'] == '签收'][0]
assert sign_trail['remarks'] == '材料齐全，同意签收（测试备注）', f"审计轨迹 remarks 错误: {sign_trail['remarks']}"
print(f"  签收字段验证通过: handler={f['current_handler']}, result={f['processing_result']}, 审计remarks={sign_trail['remarks'][:20]}")

# 3. 创建第二张用于测试退回
code, r = http('POST', f"{BASE_URL}/api/appointment-forms", token=clerk_token, json_data={
    "ticket_number": "A-FIX-002",
    "priority": "medium",
    "responsible_person": "测试人二",
    "current_handler_role": "window_clerk",
    "window_number": "W2",
    "deadline": "2026-12-31T18:00:00Z"
})
form2_id = r['id']
print(f"✓ 3. 创建第二张表单: {form2_id}")

# 4. Officer 退回 (必须填退回原因)
_, r = http('GET', f"{BASE_URL}/api/appointment-forms/{form2_id}", token=officer_token)
v = r['form']['version']
code, r = http('PUT', f"{BASE_URL}/api/appointment-forms/{form2_id}/status", token=officer_token, json_data={
    "to_status": "exception_return",
    "return_reason": "缺少身份证复印件和申请表",
    "version": v,
    "audit_remarks": "材料不齐退回"
})
assert code == 200, f"退回失败: {r}"
print(f"✓ 4. 退回成功: {r['message']}")

_, r = http('GET', f"{BASE_URL}/api/appointment-forms/{form2_id}", token=officer_token)
f = r['form']
trails = r['audit_trails']
assert f['status'] == 'exception_return', f"status 错误: {f['status']}"
assert f['current_handler'] == 'clerk01', f"退回后应回到创建人 clerk01, 实际: {f['current_handler']}"
assert f['return_reason'] == '缺少身份证复印件和申请表', f"return_reason 错误"
tags = json.loads(f['exception_tags'])
assert '缺材料' in tags, f"exception_tags 错误: {tags}"
return_trail = [t for t in trails if t['action'] == '退回'][0]
assert return_trail['remarks'] == '缺少身份证复印件和申请表', f"审计轨迹 remarks 应为退回原因: {return_trail['remarks']}"
print(f"  退回验证通过: handler={f['current_handler']}(回到创建人), reason={f['return_reason']}, tags={tags}, 审计remarks={return_trail['remarks'][:20]}")

# 5. Clerk 重新提交 (填缺证据原因 + 审计备注)
_, r = http('GET', f"{BASE_URL}/api/appointment-forms/{form2_id}", token=clerk_token)
v = r['form']['version']
code, r = http('PUT', f"{BASE_URL}/api/appointment-forms/{form2_id}/status", token=clerk_token, json_data={
    "to_status": "pending_sign",
    "version": v,
    "missing_evidence_reason": "重新提交：系统超时提醒截图已补拍，存附件",
    "audit_remarks": "已补充身份证和申请表材料"
})
assert code == 200, f"重新提交失败: {r}"
print(f"✓ 5. 重新提交成功: {r['message']}")

_, r = http('GET', f"{BASE_URL}/api/appointment-forms/{form2_id}", token=clerk_token)
f = r['form']
trails = r['audit_trails']
assert f['status'] == 'pending_sign', f"status 错误: {f['status']}"
assert f['current_handler_role'] == 'approval_officer', f"重新提交后角色应为 approval_officer"
assert f['missing_evidence_reason'] == '重新提交：系统超时提醒截图已补拍，存附件', f"missing_evidence_reason 未持久化"
assert f['processing_result'] == '已重新提交，待审批科员签收', f"processing_result 错误"
resubmit_trail = [t for t in trails if t['action'] == '重新提交'][0]
assert resubmit_trail['remarks'] == '已补充身份证和申请表材料', f"审计轨迹 remarks 错误: {resubmit_trail['remarks']}"
print(f"  重新提交验证通过: status={f['status']}, role={f['current_handler_role']}, missing_evidence={f['missing_evidence_reason'][:25]}, 审计remarks={resubmit_trail['remarks'][:20]}")

# 6. SQLite 直查验证
db_path = "/Users/kuzhiluoya/Desktop/zqzl/yannis3213/trae-123-10/backend/data/appointment.db"
conn = sqlite3.connect(db_path)
cur = conn.cursor()
print("✓ 6. SQLite 持久化验证")
cur.execute("SELECT ticket_number, status, current_handler, current_handler_role, processing_result, missing_evidence_reason, audit_remarks, created_by, exception_tags FROM appointment_forms ORDER BY ticket_number")
for row in cur.fetchall():
    print(f"  {row[0]} | status={row[1]} | handler={row[2]}({row[3]}) | result={row[4][:25] if row[4] else ''}")
    print(f"    created_by={row[7]} | missing_evidence={row[5][:25] if row[5] else ''} | audit={row[6][:25] if row[6] else ''} | tags={row[8]}")
cur.execute("SELECT action, from_status, to_status, operator, operator_role, remarks FROM audit_trails ORDER BY created_at")
print("  审计轨迹:")
for row in cur.fetchall():
    print(f"    {row[3]}({row[4]}) {row[0]}: {row[1]}->{row[2]} | remarks={row[5][:30] if row[5] else '无'}")
conn.close()

os.system("pkill -f './server' 2>/dev/null")

print()
print("=" * 60)
print("✓✓✓ 所有测试通过！预约办理单闭环断点已全部修复 ✓✓✓")
print("=" * 60)

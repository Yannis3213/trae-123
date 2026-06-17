#!/usr/bin/env python3
import subprocess
import json
import sys

BASE_URL = "http://localhost:8010"

def curl(method, path, token=None, data=None):
    cmd = ["curl", "-s", "-X", method, f"{BASE_URL}{path}"]
    if token:
        cmd += ["-H", f"Authorization: Bearer {token}"]
    if data:
        cmd += ["-H", "Content-Type: application/json"]
        cmd += ["-d", json.dumps(data)]
    result = subprocess.run(cmd, capture_output=True, text=True)
    try:
        return json.loads(result.stdout)
    except:
        return {"error": result.stdout, "stderr": result.stderr}

def login(username, password="123456"):
    resp = curl("POST", "/api/auth/login", data={"username": username, "password": password})
    return resp.get("token")

def print_section(title):
    print(f"\n{'='*60}")
    print(f"  {title}")
    print(f"{'='*60}")

print_section("系统功能验证")

print_section("1. 测试登录接口")
registrar_token = login("registrar01")
supervisor_token = login("supervisor01")
reviewer_token = login("reviewer01")
print(f"登记员登录: {'✓ 成功' if registrar_token else '✗ 失败'}")
print(f"审核主管登录: {'✓ 成功' if supervisor_token else '✗ 失败'}")
print(f"复核负责人登录: {'✓ 成功' if reviewer_token else '✗ 失败'}")

print_section("2. 测试角色权限隔离（列表过滤）")
registrar_list = curl("GET", "/api/forms?page=1&pageSize=10", token=registrar_token)
supervisor_list = curl("GET", "/api/forms?page=1&pageSize=10", token=supervisor_token)
reviewer_list = curl("GET", "/api/forms?page=1&pageSize=10", token=reviewer_token)
print(f"登记员可见表单数: {registrar_list.get('total', 0)} (预期: 3 - 表单1待派发、表单2需补正、表单4有差异)")
print(f"审核主管可见表单数: {supervisor_list.get('total', 0)} (预期: 1 - 表单5估值复核中)")
print(f"复核负责人可见表单数: {reviewer_list.get('total', 0)} (预期: 1 - 表单6待归档)")

print_section("3. 测试统计接口")
stats = curl("GET", "/api/forms/stats", token=registrar_token)
print(f"统计数据: {json.dumps(stats, ensure_ascii=False, indent=2)}")

print_section("4. 测试状态流转 - 登记员发起补正")
form1_before = curl("GET", "/api/forms/1", token=registrar_token)
print(f"操作前: DY-2026-001 状态={form1_before.get('status_label')}")

result = curl("PATCH", "/api/forms/1/status", token=registrar_token, 
              data={"action": "request_supplement", "remark": "需要补充不动产登记证明原件"})
print(f"发起补正结果: {json.dumps(result, ensure_ascii=False)}")

form1_after = curl("GET", "/api/forms/1", token=registrar_token)
print(f"操作后: DY-2026-001 状态={form1_after.get('status_label')} 处理人={form1_after.get('current_handler')}")

print_section("5. 测试状态流转 - 登记员提交补正材料")
result = curl("PATCH", "/api/forms/1/status", token=registrar_token,
              data={"action": "supplement", "remark": "已补充不动产登记证明原件"})
print(f"提交补正结果: {json.dumps(result, ensure_ascii=False)}")

form1_final = curl("GET", "/api/forms/1", token=registrar_token)
print(f"操作后: DY-2026-001 状态={form1_final.get('status_label')}")

print_section("6. 测试批量导入 - 四类错误场景")
batch_data = {
    "batch_no": "PC-TEST-001",
    "items": [
        {
            "form_no": "DY-TEST-001",
            "loan_amount": 500000,
            "property_address": "北京市朝阳区测试路1号",
            "property_type": "住宅",
            "property_area": 100,
            "borrower_name": "测试用户1",
            "borrower_id_card": "110101199001010001",
            "borrower_phone": "13800000001",
            "valuation_amount": 800000,
            "valuation_date": "2026-06-17",
            "valuation_company": "测试评估公司",
            "_version": 2,
            "_user_role": "registrar"
        },
        {
            "form_no": "DY-TEST-002",
            "loan_amount": None,
            "property_address": "北京市朝阳区测试路2号",
            "property_type": "住宅",
            "property_area": 100,
            "borrower_name": "测试用户2",
            "borrower_id_card": "110101199001010002",
            "borrower_phone": "13800000002",
            "valuation_amount": 800000,
            "valuation_date": "2026-06-17",
            "valuation_company": "测试评估公司",
            "_version": 2,
            "_user_role": "registrar"
        },
        {
            "form_no": "DY-TEST-003",
            "loan_amount": 300000,
            "property_address": "北京市朝阳区测试路3号",
            "property_type": "受限资产",
            "property_area": 100,
            "borrower_name": "测试用户3",
            "borrower_id_card": "110101199001010003",
            "borrower_phone": "13800000003",
            "valuation_amount": 800000,
            "valuation_date": "2026-06-17",
            "valuation_company": "测试评估公司",
            "_version": 2,
            "_user_role": "supervisor"
        },
        {
            "form_no": "DY-TEST-004",
            "loan_amount": 400000,
            "property_address": "北京市朝阳区测试路4号",
            "property_type": "住宅",
            "property_area": 100,
            "borrower_name": "测试用户4",
            "borrower_id_card": "110101199001010004",
            "borrower_phone": "13800000004",
            "valuation_amount": 800000,
            "valuation_date": "2026-06-17",
            "valuation_company": "测试评估公司",
            "_version": 1,
            "_user_role": "registrar"
        },
        {
            "form_no": "DY-2026-001",
            "loan_amount": 400000,
            "property_address": "北京市朝阳区测试路5号",
            "property_type": "住宅",
            "property_area": 100,
            "borrower_name": "测试用户5",
            "borrower_id_card": "110101199001010005",
            "borrower_phone": "13800000005",
            "valuation_amount": 800000,
            "valuation_date": "2026-06-17",
            "valuation_company": "测试评估公司",
            "_version": 2,
            "_user_role": "registrar"
        }
    ]
}

batch_result = curl("POST", "/api/forms/batch", token=registrar_token, data=batch_data)
print(f"批量导入结果:")
print(f"  总数: {batch_result.get('total')}")
print(f"  成功: {batch_result.get('success_count')}")
print(f"  失败: {batch_result.get('fail_count')}")
print(f"  批量ID: {batch_result.get('batch_id')}")
print(f"\n  明细:")
for item in batch_result.get('items', []):
    status = "✓" if item['status'] == 'success' else "✗"
    error = f" [{item.get('error_type')}: {item.get('error_message')}]" if item['status'] == 'fail' else ""
    print(f"    {status} 行{item['row_index']}: {item.get('form_no', 'N/A')}{error}")

print_section("7. 测试差异字段展示")
form4 = curl("GET", "/api/forms/4", token=registrar_token)
print(f"表单 DY-2026-004 差异字段:")
if form4.get('has_diff') and form4.get('diff_fields'):
    for diff in form4['diff_fields']:
        print(f"  {diff['label']}: 线上={diff['online']} vs 导入={diff['import']}")
else:
    print("  无差异字段")

print_section("8. 测试审计轨迹")
process_records = curl("GET", "/api/forms/1/process-records", token=registrar_token)
records = process_records.get('data', [])
print(f"表单 DY-2026-001 处理记录 (共{len(records)}条):")
for rec in records[:5]:
    print(f"  [{rec['created_at']}] {rec['operator_name']}({rec['operator_role']}) - {rec['action']}: {rec.get('remark', '')}")

print_section("9. 测试越权访问")
wrong_token = login("supervisor01")
result = curl("PATCH", "/api/forms/1/status", token=wrong_token,
              data={"action": "supplement", "remark": "越权测试"})
print(f"审核主管尝试执行登记员的补正操作: {json.dumps(result, ensure_ascii=False)}")

print_section("验证完成")
print("\n✓ 所有测试已执行")

import requests
import json

BASE_URL = "http://localhost:8006"

def login(username, password):
    res = requests.post(
        f"{BASE_URL}/api/auth/login",
        json={"username": username, "password": password}
    )
    return res.json()

def test_attachment_permission():
    print("=" * 60)
    print("测试1：附件权限校验")
    print("=" * 60)

    sampler_login = login("sampler1", "123456")
    sampler_token = sampler_login["data"]["access_token"]
    print(f"采样员登录: {sampler_login['success']}")

    headers = {"Authorization": f"Bearer {sampler_token}"}

    files = {"file": ("test.txt", b"test content", "text/plain")}
    data = {"report_id": "4", "description": "测试附件"}

    res = requests.post(f"{BASE_URL}/api/upload", headers=headers, files=files, data=data)
    result = res.json()
    print(f"采样员给已关闭报告单(4)上传附件:")
    print(f"  success: {result['success']}")
    print(f"  message: {result['message']}")
    print(f"  error_code: {result.get('error_code')}")
    print()

def test_transition_status():
    print("=" * 60)
    print("测试2：状态流转 from_status/to_status")
    print("=" * 60)

    sup_login = login("supervisor1", "123456")
    sup_token = sup_login["data"]["access_token"]
    print(f"主管登录: {sup_login['success']}")

    headers = {
        "Authorization": f"Bearer {sup_token}",
        "Content-Type": "application/json"
    }

    res = requests.post(
        f"{BASE_URL}/api/reports/6/transition",
        headers=headers,
        json={
            "action": "派发任务",
            "to_status": "处理中",
            "stage": "实验检测",
            "remarks": "测试派发"
        }
    )
    result = res.json()
    print(f"派发报告单(6):")
    print(f"  success: {result['success']}")
    print(f"  message: {result['message']}")
    if result["success"]:
        data = result["data"]
        traces = data.get("traces", [])
        if traces:
            last_trace = traces[-1]
            print(f"  最后一条轨迹:")
            print(f"    from_status: {last_trace.get('from_status')}")
            print(f"    to_status: {last_trace.get('to_status')}")
            print(f"    action: {last_trace.get('action')}")
            print(f"    stage: {last_trace.get('stage')}")
    print()

def test_report_attachments():
    print("=" * 60)
    print("测试3：报告单附件列表")
    print("=" * 60)

    tester_login = login("tester1", "123456")
    tester_token = tester_login["data"]["access_token"]

    headers = {"Authorization": f"Bearer {tester_token}"}

    res = requests.get(f"{BASE_URL}/api/reports/2", headers=headers)
    result = res.json()
    if result["success"]:
        report = result["data"]
        attachments = report.get("attachments", [])
        print(f"报告单(2)附件数量: {len(attachments)}")
        for att in attachments:
            print(f"  - {att['file_name']}: {att['file_path']} ({att['file_type']})")
    print()

def test_list_with_filters():
    print("=" * 60)
    print("测试4：列表筛选和统计")
    print("=" * 60)

    tester_login = login("tester1", "123456")
    tester_token = tester_login["data"]["access_token"]

    headers = {"Authorization": f"Bearer {tester_token}"}

    res = requests.get(f"{BASE_URL}/api/reports", headers=headers, params={"is_overdue": "true"})
    result = res.json()
    if result["success"]:
        data = result["data"]
        stats = data.get("statistics", {})
        print(f"筛选逾期报告单:")
        print(f"  待派发: {len(data.get('pending', []))}")
        print(f"  处理中: {len(data.get('processing', []))}")
        print(f"  已关闭: {len(data.get('closed', []))}")
        print(f"  逾期总数: {stats.get('overdue', {}).get('total', 0)}")
    print()

if __name__ == "__main__":
    try:
        test_attachment_permission()
        test_transition_status()
        test_report_attachments()
        test_list_with_filters()
        print("=" * 60)
        print("所有测试完成！")
        print("=" * 60)
    except Exception as e:
        print(f"测试出错: {e}")
        import traceback
        traceback.print_exc()

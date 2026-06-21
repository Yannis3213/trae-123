import requests
import json

BASE = "http://127.0.0.1:8005"

def login(username, password):
    r = requests.post(f"{BASE}/api/auth/login", json={"username": username, "password": password})
    data = r.json()
    if data["success"]:
        return data["data"]["token"]
    else:
        raise Exception(f"登录失败: {data['message']}")

def test_statistics():
    token = login("manager1", "mgr123456")
    r = requests.get(f"{BASE}/api/statistics", headers={"Authorization": f"Bearer {token}"})
    stats = r.json()["data"]
    print("=== 1. 统计数据 ===")
    print(f"  待补正: {stats['pending_correction']}")
    print(f"  医生复核中: {stats['under_review']}")
    print(f"  待主管办结: {stats['doctor_approved']}  ← 新增状态")
    print(f"  已办结: {stats['completed']}")
    print(f"  总数: {stats['total']}")
    print()

def test_order_003_detail():
    token = login("manager1", "mgr123456")
    r = requests.get(f"{BASE}/api/orders/order_003", headers={"Authorization": f"Bearer {token}"})
    order = r.json()["data"]["order"]
    print("=== 2. order_003 详情 (周小华 - 医生已通过样例) ===")
    print(f"  状态: {order['status']}")
    print(f"  版本: {order['version']}")
    print(f"  验光数据: {'有' if order['exam_record'] else '无'}")
    print(f"  验光附件数: {len(order['exam_evidence_attachments'])}")
    print(f"  镜片订购: {'有' if order['lens_order'] else '无'}")
    print(f"  镜片附件数: {len(order['lens_order_evidence_attachments'])}")
    print(f"  取镜通知: {'有' if order['pickup_notification'] else '无'}")
    if order['pickup_notification']:
        p = order['pickup_notification']
        print(f"    通知方式: {p.get('notification_method', '')}")
        print(f"    通知证据: {p.get('notification_evidence', '')[:20]}...")
        print(f"    已取镜: {p.get('picked_up_at') is not None}")
    print()

def test_manager_complete_success():
    token = login("manager1", "mgr123456")
    print("=== 3. 主管办结 order_003 (应该成功) ===")
    r = requests.post(f"{BASE}/api/orders/process",
                      headers={"Authorization": f"Bearer {token}"},
                      json={
                          "order_id": "order_003",
                          "action": "complete",
                          "expected_version": 4,
                          "notes": "测试办结-数据齐全"
                      })
    result = r.json()
    print(f"  成功: {result['success']}")
    if result['success']:
        print(f"  订单ID: {result['data']}")
        # 重新获取详情验证状态
        r2 = requests.get(f"{BASE}/api/orders/order_003", headers={"Authorization": f"Bearer {token}"})
        order = r2.json()["data"]["order"]
        print(f"  办结后状态: {order['status']}  ← 应该是 completed")
        print(f"  办结后版本: {order['version']}")
    else:
        print(f"  错误: {result['message']}")
        if result.get('data'):
            print(f"  异常类型: {result['data'].get('exception_type', '')}")
    print()

def test_doctor_approve_order_002():
    token = login("doctor1", "doc123456")
    print("=== 4. 医生通过 order_002 (应该成功) ===")
    r = requests.post(f"{BASE}/api/orders/process",
                      headers={"Authorization": f"Bearer {token}"},
                      json={
                          "order_id": "order_002",
                          "action": "approve",
                          "expected_version": 1,
                          "notes": "测试通过-数据齐全"
                      })
    result = r.json()
    print(f"  成功: {result['success']}")
    if result['success']:
        print(f"  订单ID: {result['data']}")
        # 重新获取详情验证状态
        r2 = requests.get(f"{BASE}/api/orders/order_002", headers={"Authorization": f"Bearer {token}"})
        order = r2.json()["data"]["order"]
        print(f"  通过后状态: {order['status']}  ← 应该是 doctor_approved")
        print(f"  通过后版本: {order['version']}")
    else:
        print(f"  错误: {result['message']}")
    print()

def test_optometrist_submit_missing_lens():
    token = login("optometrist1", "opt123456")
    print("=== 5. 验光师提交 order_001 (应该失败-缺镜片附件) ===")
    r = requests.post(f"{BASE}/api/orders/process",
                      headers={"Authorization": f"Bearer {token}"},
                      json={
                          "order_id": "order_001",
                          "action": "submit_for_review",
                          "expected_version": 2,
                          "notes": "测试缺镜片附件拦截"
                      })
    result = r.json()
    print(f"  成功: {result['success']}")
    if not result['success']:
        print(f"  错误: {result['message']}")
        if result.get('data'):
            print(f"  异常类型: {result['data'].get('exception_type', '')}")
    print()

def test_permission_denied():
    token = login("optometrist1", "opt123456")
    print("=== 6. 验光师尝试办结 (应该失败-越权) ===")
    r = requests.post(f"{BASE}/api/orders/process",
                      headers={"Authorization": f"Bearer {token}"},
                      json={
                          "order_id": "order_005",
                          "action": "complete",
                          "expected_version": 6,
                          "notes": "测试越权"
                      })
    result = r.json()
    print(f"  成功: {result['success']}")
    if not result['success']:
        print(f"  错误: {result['message']}")
        if result.get('data'):
            print(f"  异常类型: {result['data'].get('exception_type', '')}")
    print()

def test_status_conflict():
    token = login("manager1", "mgr123456")
    print("=== 7. 主管办结 order_004 (应该失败-状态冲突+缺证据) ===")
    r = requests.post(f"{BASE}/api/orders/process",
                      headers={"Authorization": f"Bearer {token}"},
                      json={
                          "order_id": "order_004",
                          "action": "complete",
                          "expected_version": 1,
                          "notes": "测试状态冲突"
                      })
    result = r.json()
    print(f"  成功: {result['success']}")
    if not result['success']:
        print(f"  错误: {result['message']}")
        if result.get('data'):
            print(f"  异常类型: {result['data'].get('exception_type', '')}")
    print()

def test_batch_process():
    token = login("doctor1", "doc123456")
    print("=== 8. 批量处理 (部分成功演示) ===")
    r = requests.post(f"{BASE}/api/orders/batch-process",
                      headers={"Authorization": f"Bearer {token}"},
                      json={
                          "items": [
                              {"order_id": "order_002", "expected_version": 2},
                              {"order_id": "order_004", "expected_version": 1}
                          ],
                          "action": "approve",
                          "notes": "批量测试"
                      })
    result = r.json()
    if result['success']:
        data = result['data']
        print(f"  总数: {data['total']}")
        print(f"  成功数: {data['success_count']}")
        print(f"  失败数: {data['failed_count']}")
        for f in data['failures']:
            print(f"    - {f['order_id']}: {f['exception_type']}")
            print(f"      原因: {f['reason'][:40]}...")
    else:
        print(f"  错误: {result['message']}")
    print()

if __name__ == "__main__":
    print("=" * 60)
    print("配镜订单流转断点修复 - 接口验证")
    print("=" * 60)
    print()

    test_statistics()
    test_order_003_detail()
    test_manager_complete_success()
    test_doctor_approve_order_002()
    test_optometrist_submit_missing_lens()
    test_permission_denied()
    test_status_conflict()
    test_batch_process()

    print("=" * 60)
    print("验证完成")
    print("=" * 60)

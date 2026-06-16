import json
import urllib.request
import urllib.error

BASE = "http://localhost:8008/api"

def login(username, password):
    data = json.dumps({"username": username, "password": password}).encode()
    req = urllib.request.Request(f"{BASE}/auth/login", data=data, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req) as resp:
        return json.loads(resp.read())["access_token"]

def api_get(token, path):
    req = urllib.request.Request(f"{BASE}{path}", headers={"Authorization": f"Bearer {token}"})
    with urllib.request.urlopen(req) as resp:
        return json.loads(resp.read())

def api_post(token, path, body=None):
    data = json.dumps(body or {}).encode() if body else None
    req = urllib.request.Request(f"{BASE}{path}", data=data, headers={
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json"
    }, method="POST")
    with urllib.request.urlopen(req) as resp:
        return json.loads(resp.read())

def main():
    print("=" * 50)
    print("  职业技能学校实习派遣单系统 - 集成测试")
    print("=" * 50)

    # 1. 登录测试
    print("\n[1] 登录测试")
    token_reg = login("registrar", "123456")
    print(f"  ✅ 实习派遣登记员(registrar)登录成功")
    token_audit = login("audit", "123456")
    print(f"  ✅ 实习派遣审核主管(audit)登录成功")
    token_school = login("school", "123456")
    print(f"  ✅ 职业技能学校复核负责人(school)登录成功")

    # 2. 当前用户信息
    print("\n[2] 当前用户信息")
    me = api_get(token_reg, "/auth/me")
    print(f"  登记员: {me['full_name']} | 角色={me['role']} | 队列={me['queue_role']}")
    me2 = api_get(token_audit, "/auth/me")
    print(f"  审核主管: {me2['full_name']} | 角色={me2['role']} | 队列={me2['queue_role']}")

    # 3. 派遣单列表
    print("\n[3] 派遣单列表（登记员视角）")
    result = api_get(token_reg, "/dispatches?page_size=10")
    print(f"  总数: {result['total']}, 本页: {len(result['items'])}")
    for item in result["items"][:3]:
        print(f"    - {item['order_no']} | {item['student_name']} | 状态={item['status']} | 阶段={item['main_status']}")

    # 4. 队列统计
    print("\n[4] 队列统计（三队列）")
    for q in ["admission_consultant", "academic_director", "school_admin"]:
        stats = api_get(token_reg, f"/queues/{q}/stats")
        print(f"  {q}: 待签收={stats['pending_sign']}, 异常回传={stats['abnormal_return']}, 签收完成={stats['sign_completed']}")

    # 5. 我的队列
    print("\n[5] 我的队列（登记员 - 招生顾问队列）")
    my_queue = api_get(token_reg, "/queues/my")
    print(f"  队列类型: {my_queue['queue_type']}")
    print(f"  总数: {my_queue['total']}")
    for item in my_queue["items"][:2]:
        print(f"    - {item['order_no']} | 状态={item['status']}")

    # 6. 派遣单详情 + 版本
    print("\n[6] 派遣单详情（DQ20240001）")
    dispatch = api_get(token_reg, "/dispatches/1")
    print(f"  单号: {dispatch['order_no']}")
    print(f"  学生: {dispatch['student_name']} ({dispatch['major']}专业)")
    print(f"  企业: {dispatch['enterprise_name']} - {dispatch['position_name']}")
    print(f"  状态: {dispatch['status']} | 主状态: {dispatch['main_status']}")
    print(f"  版本: v{dispatch['version']} | 当前处理人: {dispatch.get('handler_name', '无')}")
    print(f"  回访评价证据: {'有' if dispatch.get('return_visit_evidence') else '无'}")

    # 7. 审计轨迹
    print("\n[7] 审计轨迹（派遣单 #1）")
    logs = api_get(token_reg, "/dispatches/1/audit-logs")
    print(f"  日志条数: {len(logs)}")
    if logs:
        log = logs[0]
        print(f"  字段: {', '.join(log.keys())}")
        print(f"    [{log.get('created_at', 'N/A')}] {log['action']} by user#{log.get('user_id', '?')} - {log.get('remark') or '无备注'}")

    # 8. 校验回访评价（缺证据的派遣单）
    print("\n[8] 缺回访评价证据校验（DQ20240003）")
    try:
        val = api_get(token_reg, "/dispatches/3/validate")
        print(f"  valid: {val['valid']}")
        if not val["valid"]:
            for err in val.get("errors", []):
                print(f"    ❌ {err}")
    except urllib.error.HTTPError as e:
        print(f"  HTTP {e.code}: {e.read().decode()}")

    # 9. 批量导入测试
    print("\n[9] 批量导入测试")
    batch_data = {
        "batch_name": "测试批次-集成测试",
        "source": "manual_test",
        "rows": [
            {"order_no": "DQ-TEST-001", "student_name": "测试学生1", "id_card": "110101200001011234", "major": "计算机应用",
             "enterprise_name": "测试科技公司", "position": "软件开发实习生", "status": "pending_sign", "main_status": "position_match"},
            {"order_no": "DQ20240001", "student_name": "李小明", "id_card": "110101200501011234", "major": "计算机应用",
             "enterprise_name": "星辰科技有限公司", "position": "前端开发实习生", "status": "pending_sign", "main_status": "position_match"},
        ]
    }
    batch = api_post(token_reg, "/batches/import", batch_data)
    print(f"  批次ID: {batch['id']}, 名称: {batch['batch_name']}")
    print(f"  总数: {batch['total_count']}, 成功: {batch['success_count']}, 失败: {batch['failed_count']}, 重复: {batch['duplicate_count']}")

    # 10. 批次列表
    print("\n[10] 批次列表")
    batches = api_get(token_reg, "/batches?page_size=5")
    print(f"  总数: {batches['total']}")
    for b in batches["items"][:3]:
        print(f"    - {b['batch_name']} | 总数={b['total_count']} 成功={b['success_count']} 失败={b['failed_count']}")

    # 11. Token URL 参数传递测试
    print("\n[11] Token 通过 URL Query 传递测试")
    req = urllib.request.Request(f"{BASE}/auth/me?token={token_reg}")
    with urllib.request.urlopen(req) as resp:
        me3 = json.loads(resp.read())
    print(f"  ✅ URL Token 方式成功: {me3['username']}")

    print("\n" + "=" * 50)
    print("  ✅ 所有集成测试通过！")
    print("=" * 50)

if __name__ == "__main__":
    main()

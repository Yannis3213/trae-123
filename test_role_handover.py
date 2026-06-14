import requests
import json

BASE = "http://localhost:8105/api"

users = {
    "clerk": {"username": "clerk", "password": "123456", "role": "clerk"},
    "supervisor": {"username": "supervisor", "password": "123456", "role": "supervisor"},
    "manager": {"username": "manager", "password": "123456", "role": "manager"},
}

tokens = {}

def login(role):
    r = requests.post(f"{BASE}/auth/login", json=users[role])
    data = r.json()
    tokens[role] = data["data"]["token"]
    print(f"✅ {role} 登录成功，name={data['data']['user']['name']}, id={data['data']['user']['id']}")
    return data["data"]["user"]

def get_list(role):
    headers = {"Authorization": f"Bearer {tokens[role]}"}
    r = requests.get(f"{BASE}/tasks", headers=headers)
    data = r.json()
    tasks = data["data"]["items"]
    print(f"\n📋 {role} 列表: {len(tasks)} 条")
    for t in tasks:
        status = t["status"]
        handler = t.get("assigned_to_name", "NULL")
        role_h = t["current_handler_role"]
        print(f"   {t['room_number']}房 | {t['title']} | status={status} | handler_role={role_h} | assigned_to={handler}")
    return tasks

def get_detail(role, task_id):
    headers = {"Authorization": f"Bearer {tokens[role]}"}
    r = requests.get(f"{BASE}/tasks/{task_id}", headers=headers)
    data = r.json()
    if r.status_code == 200 and data.get("code") == 0:
        d = data["data"]
        print(f"\n🔍 {role} 查看任务详情: 成功")
        print(f"   房号: {d.get('room_number')}")
        print(f"   状态: {d.get('status')}")
        print(f"   当前角色: {d.get('current_handler_role')}")
        print(f"   指定处理人: {d.get('assigned_to_name')} ({d.get('assigned_to')})")
        print(f"   证据: 清扫={d.get('has_cleaning_evidence')}, 质检={d.get('has_quality_evidence')}, 房态={d.get('has_status_evidence')}")
        print(f"   处理记录: {len(d.get('records', []))} 条")
        print(f"   附件: {len(d.get('attachments', []))} 个")
        return d
    else:
        print(f"\n❌ {role} 查看任务详情失败: {r.status_code} - {data.get('message')}")
        return None

def audit_task(role, task_id, version, pass_flag=True, note=""):
    headers = {"Authorization": f"Bearer {tokens[role]}"}
    body = {"task_id": task_id, "version": version, "passed": pass_flag, "remark": note}
    r = requests.post(f"{BASE}/tasks/audit", json=body, headers=headers)
    print(f"  审核响应状态: {r.status_code}")
    print(f"  审核响应内容: {r.text[:300]}")
    if r.status_code == 200:
        try:
            data = r.json()
            if data.get("code") == 0:
                print(f"\n✅ {role} 审核 {'通过' if pass_flag else '退回'} 成功")
                return data["data"]
            else:
                print(f"\n❌ {role} 审核失败: {data.get('message')}")
                return None
        except:
            print(f"\n❌ {role} 审核返回非JSON")
            return None
    else:
        print(f"\n❌ {role} 审核失败: {r.status_code}")
        return None

def main():
    print("=" * 60)
    print("🏨 酒店客房任务系统 - 角色接力权限闭环测试")
    print("=" * 60)

    # 登录
    clerk_user = login("clerk")
    supervisor_user = login("supervisor")
    manager_user = login("manager")

    clerk_id = clerk_user["id"]
    super_id = supervisor_user["id"]
    mgr_id = manager_user["id"]

    # 列表测试
    clerk_tasks = get_list("clerk")
    super_tasks = get_list("supervisor")
    mgr_tasks = get_list("manager")

    print(f"\n📊 列表数量验证: clerk={len(clerk_tasks)}, supervisor={len(super_tasks)}, manager={len(mgr_tasks)}")
    assert len(clerk_tasks) == 7, f"clerk 应该有 7 条，实际 {len(clerk_tasks)}"
    assert len(super_tasks) == 5, f"supervisor 应该有 5 条，实际 {len(super_tasks)}"
    assert len(mgr_tasks) == 1, f"manager 应该有 1 条，实际 {len(mgr_tasks)}"
    print("✅ 列表数量正确")

    # supervisor 查看 1023 房详情（应该有权限，assigned_to 是自己）
    task1023 = next(t for t in super_tasks if t["room_number"] == "1023")
    detail1023 = get_detail("supervisor", task1023["id"])
    assert detail1023 is not None, "supervisor 应该能查看 1023 房"
    assert detail1023["assigned_to"] == super_id, "1023 房应该指派给 supervisor"
    print("✅ supervisor 有权查看指派给自己的任务")

    # supervisor 查看 606 房详情（应该无权限，因为 606 在 manager 那里）
    task606 = next(t for t in mgr_tasks if t["room_number"] == "606")
    detail606_super = get_detail("supervisor", task606["id"])
    assert detail606_super is None, "supervisor 不应该能查看 606 房"
    print("✅ supervisor 越权查看被拦截 (403)")

    # clerk 查看 1023 房详情（应该有权限，因为是自己创建的，可追踪）
    detail1023_clerk = get_detail("clerk", task1023["id"])
    assert detail1023_clerk is not None, "clerk 应该能查看自己创建的 1023 房"
    print("✅ clerk 可以追踪查看自己创建的任务")

    # supervisor 审核通过 1023 房
    print("\n" + "=" * 60)
    print("🔄 测试审核通过后 assigned_to 流转")
    print("=" * 60)
    
    # 先确认 1023 房当前状态
    assert detail1023["status"] == "pending_review"
    assert detail1023["current_handler_role"] == "supervisor"
    v = detail1023["version"]
    print(f"审核前: version={v}, assigned_to_name={detail1023['assigned_to_name']}")

    # 审核通过
    result = audit_task("supervisor", task1023["id"], v, True, "审核通过，证据齐全")
    assert result is not None

    # 重新查看详情
    detail1023_after = get_detail("supervisor", task1023["id"])
    assert detail1023_after is not None
    print(f"审核后: status={detail1023_after['status']}, handler_role={detail1023_after['current_handler_role']}, assigned_to_name={detail1023_after['assigned_to_name']}")

    assert detail1023_after["status"] == "reviewed"
    assert detail1023_after["current_handler_role"] == "manager"
    assert detail1023_after["assigned_to"] == mgr_id, "审核通过后应该指派给 manager"
    assert detail1023_after["assigned_to_name"] is not None
    print("✅ 审核通过后 assigned_to 正确流转到 manager")

    # supervisor 越权审核：审核 606 房（应该失败，因为不是指定处理人）
    print("\n" + "=" * 60)
    print("🔒 测试越权操作拦截")
    print("=" * 60)
    
    detail606 = get_detail("manager", task606["id"])
    assert detail606 is not None
    v606 = detail606["version"]
    
    # supervisor 尝试审核 606 房
    result_bad = audit_task("supervisor", task606["id"], v606, True, "越权测试")
    assert result_bad is None, "supervisor 不应该能审核 606 房"
    print("✅ 非指定处理人越权审核被拦截")

    # 批量审核测试
    print("\n" + "=" * 60)
    print("📦 测试批量审核 + 异常记录")
    print("=" * 60)
    
    # 重新看 supervisor 的列表（1023 已经审核了，应该剩下 3 条）
    super_tasks2 = get_list("supervisor")
    
    # 选两个任务做批量：一个正常的（比如 805 房证据不全），一个可能有权限问题
    headers = {"Authorization": f"Bearer {tokens['supervisor']}"}
    
    # 找 805 房（缺证据）和 1208 房（即将到期，只有清扫证据）
    task805 = next((t for t in super_tasks2 if t["room_number"] == "805"), None)
    task1208 = next((t for t in super_tasks2 if t["room_number"] == "1208"), None)
    
    if task805 and task1208:
        batch_body = {
            "task_ids": [task805["id"], task1208["id"]],
            "pass": True,
            "note": "批量审核测试"
        }
        r = requests.post(f"{BASE}/tasks/batch-audit", json=batch_body, headers=headers)
        data = r.json()
        print(f"\n批量审核结果: code={data.get('code')}, message={data.get('message')}")
        if data.get("data"):
            results = data["data"].get("results", [])
            print(f"  成功: {data['data'].get('success_count', 0)} / {data['data'].get('total_count', 0)}")
            for res in results:
                print(f"    {res.get('room_number')}房: {'✅成功' if res.get('success') else '❌失败'} - {res.get('message')}")
        
        # 检查异常记录表
        print("\n📝 检查异常审计记录...")
        # 用 manager 登录看能不能看到异常？或者直接查详情里的 exceptions
        detail805 = get_detail("supervisor", task805["id"])
        if detail805 and detail805.get("exceptions"):
            print(f"  805 房异常记录: {len(detail805['exceptions'])} 条")
            for ex in detail805["exceptions"]:
                print(f"    - {ex['type']}: {ex['reason']}")
    else:
        print("⚠️ 没找到 805 或 1208 房，跳过批量测试")

    # 测试 clerk 创建新任务
    print("\n" + "=" * 60)
    print("➕ 测试创建任务时自动指派 supervisor")
    print("=" * 60)
    
    new_task_body = {
        "room_number": "999",
        "task_type": "cleaning",
        "title": "测试房",
        "description": "权限测试用",
        "deadline": "2026-07-01T00:00:00Z",
    }
    headers_clerk = {"Authorization": f"Bearer {tokens['clerk']}"}
    r = requests.post(f"{BASE}/tasks", json=new_task_body, headers=headers_clerk)
    data = r.json()
    if r.status_code == 200 and data.get("code") == 0:
        new_id = data["data"]["id"]
        print(f"✅ 创建任务成功: {new_id}")
        
        # 查看新任务详情
        new_detail = get_detail("clerk", new_id)
        assert new_detail is not None
        print(f"  当前角色: {new_detail['current_handler_role']}")
        print(f"  指定处理人: {new_detail['assigned_to_name']}")
        assert new_detail["current_handler_role"] == "supervisor"
        assert new_detail["assigned_to"] is not None, "创建任务后 assigned_to 不应该为 NULL"
        assert new_detail["assigned_to"] == super_id, "应该指派给 supervisor"
        print("✅ 创建任务时正确指派给了 supervisor")
    else:
        print(f"❌ 创建任务失败: {data.get('message')}")

    print("\n" + "=" * 60)
    print("🎉 所有测试通过！角色接力权限闭环验证完成")
    print("=" * 60)

if __name__ == "__main__":
    main()

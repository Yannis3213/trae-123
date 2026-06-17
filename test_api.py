import json
import urllib.request

BASE_URL = "http://localhost:8006/api"

def api_request(path, method="GET", data=None, token=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    
    body = json.dumps(data).encode() if data else None
    req = urllib.request.Request(
        f"{BASE_URL}{path}",
        data=body,
        headers=headers,
        method=method
    )
    try:
        with urllib.request.urlopen(req) as resp:
            return resp.status, json.loads(resp.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read())

def main():
    print("=" * 60)
    print("K12测评记录系统 - API 测试")
    print("=" * 60)
    
    # 1. 登录 - 班主任
    print("\n1. 登录（班主任账号）")
    status, result = api_request("/login", "POST", {
        "username": "homeroom1",
        "password": "123456"
    })
    token = result["token"]
    print(f"   ✅ 登录成功：{result['user']['name']} ({result['user']['role']})")
    
    # 2. 获取统计数据
    print("\n2. 获取统计数据")
    status, stats = api_request("/assessments/stats", "GET", token=token)
    print(f"   待签收: {stats['to_sign']}")
    print(f"   异常回传: {stats['abnormal']}")
    print(f"   签收完成: {stats['signed']}")
    print(f"   总计: {stats['total']}")
    
    # 3. 获取列表
    print("\n3. 获取测评记录列表（第一页）")
    status, list_data = api_request("/assessments?page=1&page_size=5", "GET", token=token)
    print(f"   总数: {list_data['total']}")
    for item in list_data["items"][:3]:
        print(f"   - {item['student_name']} ({item['grade']}{item['subject']}) - {item['status']}")
    
    # 4. 获取详情
    print("\n4. 获取详情（ID=1）")
    status, detail = api_request("/assessments/1", "GET", token=token)
    print(f"   学生: {detail['student_name']}")
    print(f"   状态: {detail['status']}")
    print(f"   附件数: {len(detail.get('attachments', []))}")
    print(f"   轨迹数: {len(detail.get('tracks', []))}")
    
    # 5. 批量处理测试（包含正常和逾期）
    print("\n5. 批量通过测试（包含逾期记录）")
    status, batch_result = api_request("/assessments/batch", "POST", {
        "ids": [1, 3, 6, 7],
        "action": "approve",
        "remark": "测试批量处理"
    }, token=token)
    print(f"   总数: {batch_result['total']}")
    print(f"   成功: {batch_result['success_count']}")
    print(f"   失败: {batch_result['fail_count']}")
    print("   逐条结果:")
    for r in batch_result["results"]:
        icon = "✅" if r["success"] else "❌"
        print(f"     ID {r['id']}: {icon} {r['message']}")
    
    # 6. 单条处理测试 - 退回
    print("\n6. 单条退回测试（ID=2）")
    status, handle_result = api_request("/assessments/2/handle", "POST", {
        "action": "return",
        "abnormal_reason": "缺少成绩证明材料，请补充后重新提交",
        "remark": "退回补正"
    }, token=token)
    if status == 200:
        print(f"   ✅ 退回成功，当前状态: {handle_result['status']}")
    else:
        print(f"   ❌ 退回失败: {handle_result.get('error', '未知错误')}")
    
    # 7. 教务老师登录并补正
    print("\n7. 教务老师登录并补正退回的记录")
    status, login2 = api_request("/login", "POST", {
        "username": "teacher1",
        "password": "123456"
    })
    teacher_token = login2["token"]
    print(f"   ✅ 登录成功：{login2['user']['name']}")
    
    status, update_result = api_request("/assessments/2", "PUT", {
        "score": 88.5,
        "suggestion": "基础扎实，建议加强阅读理解训练",
        "correction_note": "已补充成绩证明和学习建议"
    }, token=teacher_token)
    if status == 200:
        print(f"   ✅ 补正成功，当前状态: {update_result['status']}")
    else:
        print(f"   ❌ 补正失败: {update_result.get('error', '未知错误')}")
    
    # 8. 校长登录复核
    print("\n8. 校长登录并复核")
    status, login3 = api_request("/login", "POST", {
        "username": "principal1",
        "password": "123456"
    })
    principal_token = login3["token"]
    print(f"   ✅ 登录成功：{login3['user']['name']}")
    
    # 先让我们看看哪些是已完成的
    status, list2 = api_request("/assessments?status=completed", "GET", token=principal_token)
    completed_ids = [item["id"] for item in list2["items"] if item["sign_status"] == "to_sign"]
    print(f"   待复核记录数: {len(completed_ids)}")
    
    if completed_ids:
        status, review_result = api_request(f"/assessments/{completed_ids[0]}/handle", "POST", {
            "action": "approve",
            "remark": "校长复核通过"
        }, token=principal_token)
        if status == 200:
            print(f"   ✅ 复核成功，当前分组: {review_result['sign_status']}")
        else:
            print(f"   ❌ 复核失败: {review_result.get('error', '未知错误')}")
    
    print("\n" + "=" * 60)
    print("测试完成！")
    print("=" * 60)

if __name__ == "__main__":
    main()

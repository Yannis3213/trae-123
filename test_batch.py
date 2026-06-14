#!/usr/bin/env python3
import urllib.request
import urllib.parse
import json

BASE_URL = "http://localhost:8006"

def call_api(path, role, username, method="GET", data=None):
    url = f"{BASE_URL}{path}"
    if method == "GET" and data:
        query = urllib.parse.urlencode(data)
        url = f"{url}?{query}"
        data = None
    
    req = urllib.request.Request(url, method=method)
    req.add_header('X-Role', role)
    req.add_header('X-Username', username)
    req.add_header('Content-Type', 'application/json')
    
    if data and method != "GET":
        req.data = json.dumps(data).encode('utf-8')
    
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            return json.loads(resp.read().decode()), resp.status
    except urllib.error.HTTPError as e:
        try:
            return json.loads(e.read().decode()), e.code
        except:
            return {"error": str(e)}, e.code

def test_batch_verify_pass():
    print("=" * 60)
    print("测试批量核验通过")
    print("=" * 60)
    
    # 获取待核验的订单
    list_data, status = call_api("/api/orders", "fabric_supervisor", "supervisor1",
                                 data={"page": 1, "page_size": 5, "status": "pending_verification"})
    
    if status != 200:
        print(f"获取订单列表失败: {list_data}")
        return False
    
    items = list_data.get('items', [])
    if len(items) < 1:
        print("没有待核验的订单")
        return False
    
    print(f"\n找到 {len(items)} 条待核验订单")
    for item in items[:2]:
        print(f"  - {item['order_no']} (v{item['version']})")
    
    # 批量核验通过前2条
    batch_items = [{"id": o['id'], "version": o['version']} for o in items[:2]]
    
    result, status = call_api(
        "/api/batch/process",
        "fabric_supervisor", "supervisor1",
        method="POST",
        data={
            "items": batch_items,
            "action": "verify_pass",
            "opinion": "批量核验通过测试"
        }
    )
    
    if status != 200:
        print(f"\n批量处理失败: {result}")
        return False
    
    print(f"\n批量处理结果:")
    print(f"  总数: {result['total']}")
    print(f"  成功: {result['success_count']}")
    print(f"  失败: {result['failed_count']}")
    
    print(f"\n详细结果:")
    for r in result['results']:
        status_str = "✅ 成功" if r['success'] else "❌ 失败"
        order_label = r.get('order_no') or f"ID:{r['id']}"
        print(f"\n  {status_str} - {order_label}")
        print(f"    消息: {r['message']}")
        if r['success']:
            print(f"    新状态: {r.get('status', '-')}")
            print(f"    责任岗位: {r.get('responsible_post', '-')}")
            handler = r.get('current_handler_name') or r.get('current_handler') or '-'
            print(f"    当前处理人: {handler}")
    
    return True

def test_batch_follower_confirm():
    print("\n" + "=" * 60)
    print("测试跟单员批量确认")
    print("=" * 60)
    
    # 获取待跟单确认的订单
    list_data, status = call_api("/api/orders", "order_follower", "follower1",
                                 data={"page": 1, "page_size": 5, "status": "pending_follower_confirm"})
    
    if status != 200:
        print(f"获取订单列表失败: {list_data}")
        return False
    
    items = list_data.get('items', [])
    if len(items) < 1:
        print("没有待跟单确认的订单")
        return False
    
    print(f"\n找到 {len(items)} 条待跟单确认订单")
    for item in items[:2]:
        print(f"  - {item['order_no']} (v{item['version']})")
        print(f"    当前处理人: {item.get('current_handler_name', '-')}")
    
    # 批量跟单确认通过
    batch_items = [{"id": o['id'], "version": o['version']} for o in items[:1]]
    
    result, status = call_api(
        "/api/batch/process",
        "order_follower", "follower1",
        method="POST",
        data={
            "items": batch_items,
            "action": "follower_confirm_pass",
            "opinion": "批量跟单确认通过测试"
        }
    )
    
    if status != 200:
        print(f"\n批量处理失败: {result}")
        return False
    
    print(f"\n批量处理结果:")
    print(f"  成功: {result['success_count']}, 失败: {result['failed_count']}")
    
    for r in result['results']:
        status_str = "✅ 成功" if r['success'] else "❌ 失败"
        order_label = r.get('order_no') or f"ID:{r['id']}"
        print(f"\n  {status_str} - {order_label}")
        if r['success']:
            print(f"    新状态: {r.get('status', '-')}")
            print(f"    责任岗位: {r.get('responsible_post', '-')}")
            print(f"    当前处理人: {r.get('current_handler_name', '-')}")
        else:
            print(f"    原因: {r['message']}")
    
    return True

if __name__ == "__main__":
    test_batch_verify_pass()
    test_batch_follower_confirm()
    print("\n" + "=" * 60)
    print("批量处理测试完成!")
    print("=" * 60)

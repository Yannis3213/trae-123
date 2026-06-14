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
        with urllib.request.urlopen(req) as resp:
            return json.loads(resp.read().decode()), resp.status
    except urllib.error.HTTPError as e:
        try:
            return json.loads(e.read().decode()), e.code
        except:
            return {"error": str(e)}, e.code

def test_statistics():
    print("=" * 60)
    print("测试统计接口")
    print("=" * 60)
    
    roles = [
        ("fabric_registrar", "registrar1", "面料采购登记员"),
        ("fabric_supervisor", "supervisor1", "面料采购审核主管"),
        ("order_follower", "follower1", "跟单员"),
        ("pattern_supervisor", "pattern1", "版房主管"),
        ("factory_reviewer", "reviewer1", "服装加工厂复核负责人"),
    ]
    
    for role, username, name in roles:
        data, status = call_api("/api/statistics", role, username)
        print(f"\n【{name}】")
        if status == 200:
            for k, v in data.items():
                if v > 0:
                    print(f"  {k}: {v}")
        else:
            print(f"  错误: {data}")

def test_order_list():
    print("\n" + "=" * 60)
    print("测试列表接口 - 厂长视角")
    print("=" * 60)
    
    data, status = call_api("/api/orders", "factory_reviewer", "reviewer1", 
                            data={"page": 1, "page_size": 10})
    
    if status == 200:
        print(f"\n总数: {data['total']}")
        print("\n采购单列表:")
        for item in data['items']:
            print(f"\n  【{item['order_no']}】{item['fabric_name']}")
            print(f"    状态: {item['status']}")
            print(f"    责任岗位: {item.get('responsible_post', '-')}")
            print(f"    当前处理人: {item.get('current_handler_name', item.get('current_handler', '-'))}")
            print(f"    预警: {item['warning_level']}")
            print(f"    归档状态: {item.get('archive_status', '-')}")
    else:
        print(f"错误: {data}")

def test_order_detail():
    print("\n" + "=" * 60)
    print("测试详情接口")
    print("=" * 60)
    
    # 先获取一个订单ID
    list_data, _ = call_api("/api/orders", "factory_reviewer", "reviewer1",
                           data={"page": 1, "page_size": 1})
    
    if list_data.get('items'):
        order_id = list_data['items'][0]['id']
        order_no = list_data['items'][0]['order_no']
        
        print(f"\n查看订单: {order_no} (ID: {order_id})")
        
        detail, status = call_api(f"/api/orders/{order_id}", "factory_reviewer", "reviewer1")
        
        if status == 200:
            print(f"  状态: {detail['status']}")
            print(f"  责任岗位: {detail.get('responsible_post', '-')}")
            print(f"  当前处理人: {detail.get('current_handler_name', detail.get('current_handler', '-'))}")
            print(f"  裁剪领用证据数量: {len(detail.get('cutting_receipts', []))}")
            print(f"  处理记录数量: {len(detail.get('processing_records', []))}")
        else:
            print(f"  错误: {detail}")

def test_cutting_receipts():
    print("\n" + "=" * 60)
    print("测试裁剪领用证据相关接口")
    print("=" * 60)
    
    # 找一个处于 verification_failed 状态的订单
    list_data, _ = call_api("/api/orders", "factory_reviewer", "reviewer1",
                           data={"page": 1, "page_size": 20})
    
    target_order = None
    for item in list_data.get('items', []):
        if item['status'] == 'verification_failed':
            target_order = item
            break
    
    if not target_order:
        print("未找到核验失败状态的订单，跳过测试")
        return
    
    print(f"\n目标订单: {target_order['order_no']} (ID: {target_order['id']})")
    
    # 测试启动裁剪领用流程
    print("\n1. 面料主管启动裁剪领用流程...")
    result, status = call_api(
        f"/api/orders/{target_order['id']}/status",
        "fabric_supervisor", "supervisor1",
        method="POST",
        data={
            "action": "start_cutting_process",
            "opinion": "启动裁剪领用流程",
            "version": target_order['version']
        }
    )
    
    if status == 200:
        print(f"   成功! 新状态: {result['status']}")
        print(f"   责任岗位: {result.get('responsible_post', '-')}")
        print(f"   当前处理人: {result.get('current_handler_name', '-')}")
    else:
        print(f"   失败: {result}")
        return
    
    # 测试登记员补录裁剪领用证据
    print("\n2. 登记员补录裁剪领用证据...")
    result2, status2 = call_api(
        f"/api/orders/{result['id']}/cutting-receipt",
        "fabric_registrar", "registrar1",
        method="POST",
        data={
            "receipt_no": f"CL{target_order['order_no']}",
            "cutting_quantity": 100,
            "cutting_unit": "米",
            "received_by": "测试领用人",
            "warehouse_keeper": "测试仓管",
            "remark": "测试补录"
        }
    )
    
    if status2 == 200:
        print(f"   成功! 裁剪领用证据数量: {len(result2.get('cutting_receipts', []))}")
    else:
        print(f"   失败: {result2}")
    
    # 测试提交裁剪领用证据（状态推进）
    print("\n3. 登记员提交裁剪领用证据...")
    result3, status3 = call_api(
        f"/api/orders/{result['id']}/status",
        "fabric_registrar", "registrar1",
        method="POST",
        data={
            "action": "submit_cutting_receipt",
            "opinion": "提交裁剪领用证据",
            "version": result2['version']
        }
    )
    
    if status3 == 200:
        print(f"   成功! 新状态: {result3['status']}")
        print(f"   责任岗位: {result3.get('responsible_post', '-')}")
    else:
        print(f"   失败: {result3}")

def test_batch_process():
    print("\n" + "=" * 60)
    print("测试批量处理接口")
    print("=" * 60)
    
    # 获取一些订单
    list_data, _ = call_api("/api/orders", "fabric_supervisor", "supervisor1",
                           data={"page": 1, "page_size": 5, "status": "pending_verification"})
    
    items = list_data.get('items', [])
    if len(items) < 2:
        print("待核验订单不足2条，跳过批量测试")
        return
    
    print(f"\n选择 {min(2, len(items))} 条待核验订单进行批量核验通过测试")
    
    batch_items = [{"id": o['id'], "version": o['version']} for o in items[:2]]
    
    result, status = call_api(
        "/api/batch/process",
        "fabric_supervisor", "supervisor1",
        method="POST",
        data={
            "items": batch_items,
            "action": "verify_pass",
            "opinion": "批量核验通过"
        }
    )
    
    if status == 200:
        print(f"\n批量处理结果:")
        print(f"  成功: {result['success_count']} 条")
        print(f"  失败: {result['failed_count']} 条")
        for r in result['results'][:3]:
            status_str = "成功" if r['success'] else f"失败 - {r['message']}"
            print(f"  订单 {r.get('order_no', r['id'])}: {status_str}")
            if r['success']:
                print(f"    当前处理人: {r.get('current_handler_name', r.get('current_handler', '-'))}")
                print(f"    责任岗位: {r.get('responsible_post', '-')}")
    else:
        print(f"错误: {result}")

if __name__ == "__main__":
    test_statistics()
    test_order_list()
    test_order_detail()
    test_cutting_receipts()
    test_batch_process()
    print("\n" + "=" * 60)
    print("所有测试完成!")
    print("=" * 60)

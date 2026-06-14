#!/usr/bin/env python3
import urllib.request
import urllib.parse
import json
import sys

BASE_URL = "http://localhost:8006"

def test_seed():
    print("1. 初始化种子数据...")
    try:
        req = urllib.request.Request(f"{BASE_URL}/api/seed", method="POST")
        req.add_header("Content-Type", "application/json")
        with urllib.request.urlopen(req, timeout=5) as resp:
            data = json.loads(resp.read().decode())
            print(f"   结果: {data}")
            return True
    except Exception as e:
        print(f"   失败: {e}")
        return False

def test_users():
    print("\n2. 获取用户列表...")
    try:
        req = urllib.request.Request(f"{BASE_URL}/api/users")
        with urllib.request.urlopen(req, timeout=5) as resp:
            data = json.loads(resp.read().decode())
            print(f"   用户数量: {len(data)}")
            for u in data:
                print(f"   - {u['name']} ({u['username']}) - {u['role']}")
            return True
    except Exception as e:
        print(f"   失败: {e}")
        return False

def test_statistics():
    print("\n3. 测试统计接口（厂长视角）...")
    try:
        req = urllib.request.Request(f"{BASE_URL}/api/statistics")
        req.add_header("X-Role", "factory_reviewer")
        req.add_header("X-Username", "reviewer1")
        with urllib.request.urlopen(req, timeout=5) as resp:
            data = json.loads(resp.read().decode())
            print(f"   总数: {data['total']}")
            print(f"   待核验: {data['pending_verification']}")
            print(f"   核验失败: {data['verification_failed']}")
            print(f"   核验完成: {data['verification_completed']}")
            print(f"   待补正: {data['supplement_required']}")
            print(f"   待裁剪补录: {data['pending_cutting_receipt']}")
            print(f"   待跟单确认: {data['pending_follower_confirm']}")
            print(f"   待版房确认: {data['pending_pattern_confirm']}")
            print(f"   待厂长归档: {data['pending_final_archive']}")
            print(f"   已归档: {data['archived']}")
            print(f"   临期: {data['approaching']}")
            print(f"   逾期: {data['overdue']}")
            return True
    except Exception as e:
        print(f"   失败: {e}")
        return False

def test_order_list():
    print("\n4. 测试订单列表（厂长视角）...")
    try:
        params = urllib.parse.urlencode({"page": 1, "page_size": 3})
        req = urllib.request.Request(f"{BASE_URL}/api/orders?{params}")
        req.add_header("X-Role", "factory_reviewer")
        req.add_header("X-Username", "reviewer1")
        with urllib.request.urlopen(req, timeout=5) as resp:
            data = json.loads(resp.read().decode())
            print(f"   总数: {data['total']}")
            for item in data['items']:
                print(f"\n   【{item['order_no']}】{item['fabric_name']}")
                print(f"     状态: {item['status']}")
                print(f"     责任岗位: {item.get('responsible_post', '-')}")
                print(f"     当前处理人: {item.get('current_handler_name', item.get('current_handler', '-'))}")
                print(f"     预警: {item['warning_level']}")
                print(f"     归档: {item.get('archive_status', '-')}")
            return True
    except Exception as e:
        print(f"   失败: {e}")
        return False

def test_order_detail():
    print("\n5. 测试订单详情...")
    try:
        # 先获取一个订单
        params = urllib.parse.urlencode({"page": 1, "page_size": 1})
        req = urllib.request.Request(f"{BASE_URL}/api/orders?{params}")
        req.add_header("X-Role", "factory_reviewer")
        req.add_header("X-Username", "reviewer1")
        with urllib.request.urlopen(req, timeout=5) as resp:
            list_data = json.loads(resp.read().decode())
        
        if not list_data.get('items'):
            print("   没有订单")
            return False
        
        order_id = list_data['items'][0]['id']
        
        req2 = urllib.request.Request(f"{BASE_URL}/api/orders/{order_id}")
        req2.add_header("X-Role", "factory_reviewer")
        req2.add_header("X-Username", "reviewer1")
        with urllib.request.urlopen(req2, timeout=5) as resp:
            detail = json.loads(resp.read().decode())
        
        print(f"   订单: {detail['order_no']}")
        print(f"   状态: {detail['status']}")
        print(f"   责任岗位: {detail.get('responsible_post', '-')}")
        print(f"   当前处理人: {detail.get('current_handler_name', '-')}")
        print(f"   裁剪领用证据: {len(detail.get('cutting_receipts', []))} 条")
        print(f"   处理记录: {len(detail.get('processing_records', []))} 条")
        print(f"   附件: {len(detail.get('attachments', []))} 条")
        print(f"   异常原因: {len(detail.get('exception_reasons', []))} 条")
        print(f"   审计备注: {len(detail.get('audit_remarks', []))} 条")
        return True
    except Exception as e:
        print(f"   失败: {e}")
        import traceback
        traceback.print_exc()
        return False

if __name__ == "__main__":
    print("=" * 60)
    print("后端 API 简单测试")
    print("=" * 60)
    
    tests = [
        test_seed,
        test_users,
        test_statistics,
        test_order_list,
        test_order_detail,
    ]
    
    passed = 0
    for test in tests:
        if test():
            passed += 1
    
    print("\n" + "=" * 60)
    print(f"测试完成: {passed}/{len(tests)} 通过")
    print("=" * 60)
    
    if passed != len(tests):
        sys.exit(1)

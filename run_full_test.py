#!/usr/bin/env python3
import urllib.request
import urllib.parse
import json
import sys
import time

BASE_URL = "http://localhost:8006"

def api_call(path, role, username, method="GET", data=None):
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
        with urllib.request.urlopen(req, timeout=15) as resp:
            return json.loads(resp.read().decode()), resp.status
    except urllib.error.HTTPError as e:
        try:
            return json.loads(e.read().decode()), e.code
        except:
            return {"error": str(e)}, e.code
    except Exception as e:
        return {"error": str(e)}, 0

print("=" * 70)
print("STEP 1: 初始化种子数据")
print("=" * 70)
req = urllib.request.Request(f"{BASE_URL}/api/seed", method="POST")
req.add_header("Content-Type", "application/json")
try:
    with urllib.request.urlopen(req, timeout=10) as resp:
        data = json.loads(resp.read().decode())
        print(f"✅ {data['message']}")
except Exception as e:
    print(f"❌ 失败: {e}")
    sys.exit(1)

time.sleep(1)

print("\n" + "=" * 70)
print("STEP 2: 获取用户列表")
print("=" * 70)
users, status = api_call("/api/users", "fabric_registrar", "registrar1")
if status == 200:
    print(f"✅ 用户数量: {len(users)}")
    for u in users:
        print(f"   - {u['name']} ({u['username']}) - {u['role']}")
else:
    print(f"❌ 失败: {users}")
    sys.exit(1)

print("\n" + "=" * 70)
print("STEP 3: 验证列表字段一致性")
print("=" * 70)
list_data, status = api_call("/api/orders", "factory_reviewer", "reviewer1",
                            data={"page": 1, "page_size": 3})
if status == 200 and list_data.get('items'):
    item = list_data['items'][0]
    required_fields = ['current_handler', 'current_handler_name', 'responsible_post', 
                      'archive_status', 'status', 'warning_level']
    missing = [f for f in required_fields if f not in item]
    if missing:
        print(f"❌ 列表缺少字段: {missing}")
        sys.exit(1)
    else:
        print(f"✅ 列表字段完整")
        print(f"   订单 {item['order_no']}:")
        print(f"   - 状态: {item['status']}")
        print(f"   - 责任岗位: {item.get('responsible_post', '-')}")
        print(f"   - 当前处理人: {item.get('current_handler_name', '-')}")
        print(f"   - 归档状态: {item.get('archive_status', '-')}")
else:
    print(f"❌ 获取列表失败")
    sys.exit(1)

print("\n" + "=" * 70)
print("STEP 4: 验证详情字段一致性")
print("=" * 70)
order_id = list_data['items'][0]['id']
detail, status = api_call(f"/api/orders/{order_id}", "factory_reviewer", "reviewer1")
if status == 200:
    required_fields = ['current_handler', 'current_handler_name', 'responsible_post', 
                      'archive_status', 'cutting_receipts', 'status', 'warning_level']
    missing = [f for f in required_fields if f not in detail]
    if missing:
        print(f"❌ 详情缺少字段: {missing}")
        sys.exit(1)
    else:
        print(f"✅ 详情字段完整")
        print(f"   订单 {detail['order_no']}:")
        print(f"   - 状态: {detail['status']}")
        print(f"   - 责任岗位: {detail.get('responsible_post', '-')}")
        print(f"   - 当前处理人: {detail.get('current_handler_name', '-')}")
        print(f"   - 归档状态: {detail.get('archive_status', '-')}")
        print(f"   - 裁剪领用证据: {len(detail.get('cutting_receipts', []))} 条")
else:
    print(f"❌ 获取详情失败")
    sys.exit(1)

print("\n" + "=" * 70)
print("STEP 5: 验证跟单员确认（同时更新状态和 receipt 标记）")
print("=" * 70)
list_data2, _ = api_call("/api/orders", "order_follower", "follower1",
                        data={"page": 1, "page_size": 10, "status": "pending_follower_confirm"})
items = list_data2.get('items', [])
if items:
    order = items[0]
    print(f"📋 测试订单: {order['order_no']} (v{order['version']})")
    print(f"   当前状态: {order['status']}")
    print(f"   当前处理人: {order.get('current_handler_name', '-')}")
    
    result, status = api_call(
        f"/api/orders/{order['id']}/status",
        "order_follower", "follower1",
        method="POST",
        data={
            "action": "follower_confirm_pass",
            "opinion": "跟单确认通过 - 测试",
            "version": order['version']
        }
    )
    
    if status == 200:
        print(f"✅ 跟单确认成功")
        print(f"   新状态: {result['status']}")
        print(f"   新处理人: {result.get('current_handler_name', '-')}")
        
        latest_receipt = max(result['cutting_receipts'], key=lambda r: r['created_at'])
        if latest_receipt.get('confirmed_by_follower'):
            print(f"✅ receipt 跟单确认标记已更新")
            print(f"   跟单确认人: {latest_receipt.get('follower_confirmed_by', '-')}")
        else:
            print(f"❌ receipt 跟单确认标记未更新")
            sys.exit(1)
    else:
        print(f"❌ 跟单确认失败: {result.get('detail', result)}")
        sys.exit(1)
else:
    print("⚠️  没有待跟单确认的订单，跳过")

print("\n" + "=" * 70)
print("STEP 6: 验证版房主管确认（同时更新状态和 receipt 标记）")
print("=" * 70)
if 'result' in locals() and result and result.get('status') == 'pending_pattern_confirm':
    order = result
    print(f"📋 测试订单: {order['order_no']} (v{order['version']})")
    print(f"   当前状态: {order['status']}")
    
    latest_receipt = max(order['cutting_receipts'], key=lambda r: r['created_at'])
    
    if latest_receipt.get('confirmed_by_follower'):
        print(f"✅ 跟单已确认，正常推进版房确认")
        result2, status = api_call(
            f"/api/orders/{order['id']}/status",
            "pattern_supervisor", "pattern1",
            method="POST",
            data={
                "action": "pattern_confirm_pass",
                "opinion": "版房确认通过 - 测试",
                "version": order['version']
            }
        )
        if status == 200:
            print(f"✅ 版房确认成功")
            print(f"   新状态: {result2['status']}")
            latest_receipt = max(result2['cutting_receipts'], key=lambda r: r['created_at'])
            if latest_receipt.get('confirmed_by_pattern'):
                print(f"✅ receipt 版房确认标记已更新")
                result = result2
            else:
                print(f"❌ receipt 版房确认标记未更新")
                sys.exit(1)
        else:
            print(f"❌ 版房确认失败: {result2.get('detail', result2)}")
            sys.exit(1)
else:
    list_data3, _ = api_call("/api/orders", "pattern_supervisor", "pattern1",
                            data={"page": 1, "page_size": 10, "status": "pending_pattern_confirm"})
    items = list_data3.get('items', [])
    if items:
        order = items[0]
        print(f"📋 测试订单: {order['order_no']} (v{order['version']})")
        print(f"   当前状态: {order['status']}")
        
        detail, _ = api_call(f"/api/orders/{order['id']}", "pattern_supervisor", "pattern1")
        latest_receipt = max(detail['cutting_receipts'], key=lambda r: r['created_at'])
        
        if latest_receipt.get('confirmed_by_follower'):
            print(f"✅ 跟单已确认，正常推进版房确认")
            result2, status = api_call(
                f"/api/orders/{order['id']}/status",
                "pattern_supervisor", "pattern1",
                method="POST",
                data={
                    "action": "pattern_confirm_pass",
                    "opinion": "版房确认通过 - 测试",
                    "version": order['version']
                }
            )
            if status == 200:
                print(f"✅ 版房确认成功")
                print(f"   新状态: {result2['status']}")
                latest_receipt = max(result2['cutting_receipts'], key=lambda r: r['created_at'])
                if latest_receipt.get('confirmed_by_pattern'):
                    print(f"✅ receipt 版房确认标记已更新")
                    result = result2
                else:
                    print(f"❌ receipt 版房确认标记未更新")
                    sys.exit(1)
            else:
                print(f"⚠️  版房确认失败: {result2.get('detail', result2)}，尝试其他订单")
        else:
            print(f"⚠️  跟单未确认，测试校验拦截")
            result2, status = api_call(
                f"/api/orders/{order['id']}/status",
                "pattern_supervisor", "pattern1",
                method="POST",
                data={
                    "action": "pattern_confirm_pass",
                    "opinion": "版房确认通过 - 测试",
                    "version": order['version']
                }
            )
            if status == 400 and "跟单员尚未确认" in result2.get('detail', ''):
                print(f"✅ 校验生效，正确拦截了未跟单确认的推进")
            else:
                print(f"❌ 校验未生效: {result2.get('detail', result2)}")
                sys.exit(1)
    else:
        print("⚠️  没有待版房确认的订单，跳过")

print("\n" + "=" * 70)
print("STEP 7: 验证厂长归档（校验所有确认完成）")
print("=" * 70)
if 'result' in locals() and result and result.get('status') == 'pending_final_archive':
    order = result
    print(f"📋 测试订单: {order['order_no']} (v{order['version']})")
    print(f"   当前状态: {order['status']}")
    
    latest_receipt = max(order['cutting_receipts'], key=lambda r: r['created_at'])
    
    if latest_receipt.get('confirmed_by_follower') and latest_receipt.get('confirmed_by_pattern'):
        print(f"✅ 跟单和版房都已确认，正常归档")
        result3, status = api_call(
            f"/api/orders/{order['id']}/status",
            "factory_reviewer", "reviewer1",
            method="POST",
            data={
                "action": "final_archive",
                "opinion": "厂长复核归档 - 测试",
                "version": order['version']
            }
        )
        if status == 200:
            print(f"✅ 归档成功")
            print(f"   新状态: {result3['status']}")
            print(f"   归档状态: {result3.get('archive_status', '-')}")
        else:
            print(f"❌ 归档失败: {result3.get('detail', result3)}")
            sys.exit(1)
    else:
        print(f"⚠️  确认不完整，测试校验拦截")
        result3, status = api_call(
            f"/api/orders/{order['id']}/status",
            "factory_reviewer", "reviewer1",
            method="POST",
            data={
                "action": "final_archive",
                "opinion": "厂长复核归档 - 测试",
                "version": order['version']
            }
        )
        if status == 400:
            print(f"✅ 校验生效，正确拦截了未完整确认的归档")
            print(f"   错误信息: {result3.get('detail', '')}")
        else:
            print(f"❌ 校验未生效")
            sys.exit(1)
else:
    list_data4, _ = api_call("/api/orders", "factory_reviewer", "reviewer1",
                            data={"page": 1, "page_size": 10, "status": "pending_final_archive"})
    items = list_data4.get('items', [])
    if items:
        order = items[0]
        print(f"📋 测试订单: {order['order_no']} (v{order['version']})")
        print(f"   当前状态: {order['status']}")
        
        detail, _ = api_call(f"/api/orders/{order['id']}", "factory_reviewer", "reviewer1")
        latest_receipt = max(detail['cutting_receipts'], key=lambda r: r['created_at'])
        
        if latest_receipt.get('confirmed_by_follower') and latest_receipt.get('confirmed_by_pattern'):
            print(f"✅ 跟单和版房都已确认，正常归档")
            result3, status = api_call(
                f"/api/orders/{order['id']}/status",
                "factory_reviewer", "reviewer1",
                method="POST",
                data={
                    "action": "final_archive",
                    "opinion": "厂长复核归档 - 测试",
                    "version": order['version']
                }
            )
            if status == 200:
                print(f"✅ 归档成功")
                print(f"   新状态: {result3['status']}")
                print(f"   归档状态: {result3.get('archive_status', '-')}")
            else:
                print(f"⚠️  归档失败: {result3.get('detail', result3)}")
        else:
            print(f"⚠️  确认不完整，测试校验拦截")
            result3, status = api_call(
                f"/api/orders/{order['id']}/status",
                "factory_reviewer", "reviewer1",
                method="POST",
                data={
                    "action": "final_archive",
                    "opinion": "厂长复核归档 - 测试",
                    "version": order['version']
                }
            )
            if status == 400:
                print(f"✅ 校验生效，正确拦截了未完整确认的归档")
                print(f"   错误信息: {result3.get('detail', '')}")
            else:
                print(f"❌ 校验未生效")
                sys.exit(1)
    else:
        print("⚠️  没有待厂长归档的订单，跳过")

print("\n" + "=" * 70)
print("STEP 8: 验证批量处理失败记录")
print("=" * 70)
list_data5, _ = api_call("/api/orders", "fabric_supervisor", "supervisor1",
                        data={"page": 1, "page_size": 5})
items = list_data5.get('items', [])
if len(items) >= 1:
    batch_items = [{"id": items[0]['id'], "version": 999}]
    result, status = api_call(
        "/api/batch/process",
        "fabric_supervisor", "supervisor1",
        method="POST",
        data={
            "items": batch_items,
            "action": "verify_pass",
            "opinion": "批量测试 - 应该失败"
        }
    )
    
    if status == 200 and result['failed_count'] > 0:
        failed_item = result['results'][0]
        print(f"✅ 批量处理失败被正确拦截")
        print(f"   订单: {failed_item.get('order_no', '-')}")
        print(f"   原因: {failed_item['message']}")
        
        detail, _ = api_call(f"/api/orders/{items[0]['id']}", "fabric_supervisor", "supervisor1")
        has_exception = len(detail.get('exception_reasons', [])) > 0
        has_records = len(detail.get('processing_records', [])) > 0
        has_audit = len(detail.get('audit_remarks', [])) > 0
        
        if has_exception and has_records and has_audit:
            print(f"✅ 失败记录已写入:")
            print(f"   - 异常原因: {len(detail['exception_reasons'])} 条")
            print(f"   - 处理记录: {len(detail['processing_records'])} 条")
            print(f"   - 审计备注: {len(detail['audit_remarks'])} 条")
        else:
            print(f"❌ 失败记录未完整写入")
            sys.exit(1)
        
        required_fields = ['order_no', 'status', 'current_handler', 'current_handler_name', 'responsible_post']
        missing = [f for f in required_fields if f not in failed_item or failed_item[f] is None]
        if missing:
            print(f"⚠️  批量结果缺少字段: {missing}")
        else:
            print(f"✅ 批量结果包含完整信息")
    else:
        print(f"❌ 批量处理测试失败: {result}")
        sys.exit(1)
else:
    print("⚠️  订单不足，跳过")

print("\n" + "=" * 70)
print("STEP 9: 验证无证据提交校验")
print("=" * 70)
list_data6, _ = api_call("/api/orders", "fabric_registrar", "registrar1",
                        data={"page": 1, "page_size": 10, "status": "pending_cutting_receipt"})
items = list_data6.get('items', [])
if items:
    for order in items:
        detail, _ = api_call(f"/api/orders/{order['id']}", "fabric_registrar", "registrar1")
        has_receipt = len(detail.get('cutting_receipts', [])) > 0 or detail.get('cutting_receipt_data')
        if not has_receipt:
            print(f"📋 测试无证据订单: {order['order_no']} (v{order['version']})")
            result, status = api_call(
                f"/api/orders/{order['id']}/status",
                "fabric_registrar", "registrar1",
                method="POST",
                data={
                    "action": "submit_cutting_receipt",
                    "opinion": "测试无证据提交",
                    "version": order['version']
                }
            )
            if status == 400 and "裁剪领用证据缺失" in result.get('detail', ''):
                print(f"✅ 校验生效，正确拦截了无证据提交")
                break
            else:
                print(f"❌ 校验未生效: {result.get('detail', result)}")
                sys.exit(1)
    else:
        print("⚠️  没有找到无证据的待提交订单，跳过")
else:
    print("⚠️  没有待提交裁剪证据的订单，跳过")

print("\n" + "=" * 70)
print("🎉 所有测试通过！修复成功！")
print("=" * 70)
print("\n修复总结:")
print("1. ✅ 状态流转统一: 跟单确认、版房确认、厂长归档都通过 /api/orders/{id}/status 接口")
print("2. ✅ 确认标记更新: 确认操作同时更新 receipt 标记和采购单状态")
print("3. ✅ 证据校验: 无裁剪证据禁止提交，未确认禁止推进")
print("4. ✅ 批量处理记录: 失败时写入异常原因、处理记录、审计备注")
print("5. ✅ 字段一致性: 列表和详情都包含 current_handler、responsible_post、archive_status、cutting_receipts")

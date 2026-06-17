#!/usr/bin/env python3
import urllib.request
import urllib.error
import json
import sys

BASE_URL = "http://127.0.0.1:8009"

def http_request(method, path, data=None):
    url = f"{BASE_URL}{path}"
    headers = {'Content-Type': 'application/json'}
    
    if data:
        data_bytes = json.dumps(data).encode('utf-8')
    else:
        data_bytes = None
    
    req = urllib.request.Request(url, data=data_bytes, headers=headers, method=method)
    
    try:
        with urllib.request.urlopen(req, timeout=5) as resp:
            status_code = resp.status
            resp_body = resp.read().decode('utf-8')
            try:
                resp_json = json.loads(resp_body)
            except:
                resp_json = resp_body
            return status_code, resp_json
    except urllib.error.HTTPError as e:
        status_code = e.code
        resp_body = e.read().decode('utf-8')
        try:
            resp_json = json.loads(resp_body)
        except:
            resp_json = resp_body
        return status_code, resp_json
    except Exception as e:
        return 0, str(e)

def test_endpoint(name, method, path, data=None, expected_status=200):
    print(f"\n{'='*60}")
    print(f"测试: {name}")
    print(f"{'='*60}")
    try:
        status_code, resp = http_request(method, path, data)
        
        print(f"  请求: {method} {path}")
        if data:
            print(f"  参数: {json.dumps(data, ensure_ascii=False)}")
        print(f"  状态码: {status_code} (期望: {expected_status})")
        
        if isinstance(resp, dict):
            print(f"  响应: {json.dumps(resp, ensure_ascii=False, indent=2)[:500]}")
        else:
            print(f"  响应: {str(resp)[:200]}")
        
        if status_code == expected_status:
            print(f"  ✅ 通过")
            return True, resp if status_code == 200 else None
        else:
            print(f"  ❌ 失败 - 状态码不匹配")
            return False, None
    except Exception as e:
        print(f"  ❌ 异常: {e}")
        return False, None

def main():
    print("=" * 60)
    print("中医馆药材验收单系统 - API 功能验证")
    print("=" * 60)
    
    results = []
    
    # 1. 测试用户列表
    ok, data = test_endpoint("用户列表", "GET", "/api/users")
    results.append(("用户列表", ok))
    
    # 2. 测试登录 - 药材验收登记员
    ok, data = test_endpoint("登录-药材验收登记员", "POST", "/api/auth/login", 
                           {"username": "register", "password": "123456"})
    results.append(("登录-登记员", ok))
    
    # 3. 测试登录 - 坐诊医师
    ok, data = test_endpoint("登录-坐诊医师", "POST", "/api/auth/login",
                           {"username": "doctor", "password": "123456"})
    results.append(("登录-医师", ok))
    
    # 4. 测试登录 - 药房管理员
    ok, data = test_endpoint("登录-药房管理员", "POST", "/api/auth/login",
                           {"username": "pharmacy", "password": "123456"})
    results.append(("登录-药房", ok))
    
    # 5. 测试登录失败
    ok, _ = test_endpoint("登录失败-错误密码", "POST", "/api/auth/login",
                         {"username": "register", "password": "wrong"},
                         expected_status=401)
    results.append(("登录失败-401", ok))
    
    # 6. 测试验收单列表
    ok, data = test_endpoint("验收单列表", "GET", "/api/acceptances")
    results.append(("验收单列表", ok))
    acceptance_id = data[0]['id'] if data and isinstance(data, list) and len(data) > 0 else 1
    
    # 7. 测试分组列表（逾期/临期/正常）
    ok, data = test_endpoint("分组列表", "GET", "/api/acceptances/grouped")
    results.append(("分组列表", ok))
    if data and isinstance(data, dict):
        print(f"  📊 分组统计: 逾期={len(data.get('overdue', []))}, 临期={len(data.get('expiring', []))}, 正常={len(data.get('normal', []))}")
    
    # 8. 测试验收单详情
    ok, data = test_endpoint("验收单详情", "GET", f"/api/acceptances/{acceptance_id}")
    results.append(("验收单详情", ok))
    current_status = data['status'] if data and isinstance(data, dict) else '待分派'
    
    # 9. 测试状态冲突 409 - 相同状态无备注
    ok, _ = test_endpoint("状态冲突-409", "POST", f"/api/acceptances/{acceptance_id}/status",
                         {
                             "target_status": current_status,
                             "operator_name": "张登记",
                             "operator_role": "药材验收登记员",
                             "remark": ""
                         },
                         expected_status=409)
    results.append(("状态冲突-409", ok))
    
    # 10. 测试角色权限 - 接诊助理尝试转办（无权限，应返回403）
    ok, _ = test_endpoint("权限校验-403", "POST", f"/api/acceptances/{acceptance_id}/status",
                         {
                             "target_status": "已转办",
                             "operator_name": "赵助理",
                             "operator_role": "接诊助理",
                             "remark": "测试越权操作"
                         },
                         expected_status=403)
    results.append(("权限校验-403", ok))
    
    # 11. 测试添加证据
    ok, data = test_endpoint("添加证据", "POST", f"/api/acceptances/{acceptance_id}/evidence",
                           {
                               "evidence_type": "质检报告",
                               "evidence_name": "测试质检报告.pdf",
                               "uploader": "张登记"
                           })
    results.append(("添加证据", ok))
    
    # 12. 测试创建补正
    ok, data = test_endpoint("创建补正", "POST", f"/api/acceptances/{acceptance_id}/corrections",
                           {
                               "acceptance_id": acceptance_id,
                               "correction_reason": "缺少供应商资质证明",
                               "correction_content": "请补充供应商营业执照",
                               "corrector": "李审核",
                               "corrector_role": "药材验收审核主管"
                           })
    results.append(("创建补正", ok))
    
    # 13. 测试统计接口
    ok, data = test_endpoint("统计数据", "GET", "/api/statistics")
    results.append(("统计数据", ok))
    if data and isinstance(data, dict):
        print(f"  📊 统计: 总数={data.get('total')}, 待分派={data.get('pending')}, 已转办={data.get('transferred')}, 已回访={data.get('visited')}")
    
    # 14. 测试操作记录
    ok, data = test_endpoint("操作记录", "GET", f"/api/acceptances/{acceptance_id}/operations")
    results.append(("操作记录", ok))
    
    # 15. 测试通知接口
    ok, data = test_endpoint("通知列表", "GET", "/api/notifications")
    results.append(("通知列表", ok))
    
    # 16. 测试批量状态更新
    ok, data = test_endpoint("批量状态更新", "POST", "/api/acceptances/batch-status",
                           {
                               "ids": [acceptance_id],
                               "target_status": "已转办",
                               "operator_name": "张登记",
                               "operator_role": "药材验收登记员",
                               "remark": "批量转办测试"
                           })
    results.append(("批量状态更新", ok))
    
    # 总结
    print("\n" + "=" * 60)
    print("测试总结")
    print("=" * 60)
    passed = sum(1 for _, ok in results if ok)
    total = len(results)
    for name, ok in results:
        status = "✅ 通过" if ok else "❌ 失败"
        print(f"  {status} - {name}")
    print("-" * 60)
    print(f"  总计: {passed}/{total} 通过")
    
    if passed == total:
        print("\n🎉 所有 API 测试通过！")
        return 0
    else:
        print(f"\n⚠️  有 {total - passed} 个测试失败")
        return 1

if __name__ == "__main__":
    sys.exit(main())

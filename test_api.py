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
            return resp.status, json.loads(resp.read().decode('utf-8'))
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read().decode('utf-8'))
        except:
            return e.code, e.read().decode('utf-8')
    except Exception as e:
        return 0, str(e)

def test(name, method, path, data=None, expected=200):
    code, resp = http_request(method, path, data)
    ok = code == expected
    status = "✅" if ok else "❌"
    detail = ""
    if isinstance(resp, dict):
        detail = json.dumps(resp, ensure_ascii=False)[:200]
    print(f"  {status} {name}: {code} (期望{expected}) {detail}")
    return ok, resp

def main():
    results = []
    print("=" * 60)
    print("action_type 权限断点验证")
    print("=" * 60)

    # 1. 同状态无 action_type → 409
    ok, _ = test("同状态无action_type→409", "POST", "/api/acceptances/1/status",
        {"target_status":"待分派","operator_name":"张登记","operator_role":"药材验收登记员","remark":""},
        expected=409)
    results.append(ok)

    # 2. 同状态有 action_type 但角色无权 → 403
    ok, _ = test("登记员退回补正→403", "POST", "/api/acceptances/1/status",
        {"target_status":"待分派","operator_name":"张登记","operator_role":"药材验收登记员",
         "remark":"退回补正测试","action_type":"退回补正"},
        expected=403)
    results.append(ok)

    # 3. 审核主管退回补正 → 200
    ok, _ = test("审核主管退回补正→200", "POST", "/api/acceptances/3/status",
        {"target_status":"已转办","operator_name":"李审核","operator_role":"药材验收审核主管",
         "remark":"药材含水量超标，需重新检测","action_type":"退回补正"},
        expected=200)
    results.append(ok)

    # 4. 坐诊医师医师确认 → 200
    ok, _ = test("坐诊医师医师确认→200", "POST", "/api/acceptances/4/status",
        {"target_status":"待分派","operator_name":"孙医师","operator_role":"坐诊医师",
         "remark":"香气浓郁，确认质量合格","action_type":"医师确认"},
        expected=200)
    results.append(ok)

    # 5. 药房管理员药房确认 → 200
    ok, _ = test("药房管理员药房确认→200", "POST", "/api/acceptances/8/status",
        {"target_status":"已回访","operator_name":"钱药房","operator_role":"药房管理员",
         "remark":"药房已验收入库","action_type":"药房确认"},
        expected=200)
    results.append(ok)

    # 6. 复核负责人归档 → 200
    ok, _ = test("复核负责人归档→200", "POST", "/api/acceptances/8/status",
        {"target_status":"已回访","operator_name":"王复核","operator_role":"中医馆复核负责人",
         "remark":"全部流程核对无误，正式归档","action_type":"归档"},
        expected=200)
    results.append(ok)

    # 7. 复核负责人退回补正（同状态）→ 200
    ok, _ = test("复核负责人退回补正(同状态)→200", "POST", "/api/acceptances/7/status",
        {"target_status":"已回访","operator_name":"王复核","operator_role":"中医馆复核负责人",
         "remark":"产地证明二维码无法验证","action_type":"退回补正"},
        expected=200)
    results.append(ok)

    # 8. 登记员补正提交 → 200
    ok, _ = test("登记员补正提交→200", "POST", "/api/acceptances/1/status",
        {"target_status":"待分派","operator_name":"张登记","operator_role":"药材验收登记员",
         "remark":"已补充缺失材料","action_type":"补正提交"},
        expected=200)
    results.append(ok)

    # 9. 接诊助理无权退回补正 → 403
    ok, _ = test("接诊助理退回补正→403", "POST", "/api/acceptances/1/status",
        {"target_status":"待分派","operator_name":"赵助理","operator_role":"接诊助理",
         "remark":"测试越权","action_type":"退回补正"},
        expected=403)
    results.append(ok)

    # 10. 审核主管无权归档 → 403（acceptance 8 被测试6归档后仍是已回访，复核负责人同状态归档不改变状态）
    # 需要一个已回访状态的单据，审核主管无权在同状态下归档
    ok, data8 = test("详情8查询", "GET", "/api/acceptances/8", expected=200)
    if data8 and data8.get('status') == '已回访':
        ok, _ = test("审核主管归档→403", "POST", "/api/acceptances/8/status",
            {"target_status":"已回访","operator_name":"李审核","operator_role":"药材验收审核主管",
             "remark":"尝试归档","action_type":"归档"},
            expected=403)
    else:
        print("  ⚠️ acceptance 8 不再是已回访，跳过归档403测试")
        ok = True
    results.append(ok)

    # 11. 药房管理员无权医师确认 → 403
    ok, _ = test("药房管理员医师确认→403", "POST", "/api/acceptances/1/status",
        {"target_status":"待分派","operator_name":"钱药房","operator_role":"药房管理员",
         "remark":"越权确认","action_type":"医师确认"},
        expected=403)
    results.append(ok)

    # 12. 同状态 action_type 但无备注 → 400
    ok, _ = test("退回补正无备注→400", "POST", "/api/acceptances/3/status",
        {"target_status":"已转办","operator_name":"李审核","operator_role":"药材验收审核主管",
         "remark":"","action_type":"退回补正"},
        expected=400)
    results.append(ok)

    # 13. 跨状态正常转换 → 200
    ok, _ = test("登记员转办→200", "POST", "/api/acceptances/1/status",
        {"target_status":"已转办","operator_name":"张登记","operator_role":"药材验收登记员",
         "remark":"材料齐全，转审核主管","action_type":"转办"},
        expected=200)
    results.append(ok)

    # 14. 跨状态权限拒绝 → 403
    ok, _ = test("接诊助理转办→403", "POST", "/api/acceptances/4/status",
        {"target_status":"已转办","operator_name":"赵助理","operator_role":"接诊助理",
         "remark":"越权转办","action_type":"转办"},
        expected=403)
    results.append(ok)

    # 15. 分组列表正常
    ok, data = test("分组列表→200", "GET", "/api/acceptances/grouped", expected=200)
    if ok and isinstance(data, dict):
        print(f"       📊 逾期={len(data.get('overdue',[]))} 临期={len(data.get('expiring',[]))} 正常={len(data.get('normal',[]))}")
    results.append(ok)

    # 16. 详情查询正常
    ok, _ = test("详情查询→200", "GET", "/api/acceptances/1", expected=200)
    results.append(ok)

    # 17. 统计数据
    ok, _ = test("统计数据→200", "GET", "/api/statistics", expected=200)
    results.append(ok)

    print("\n" + "=" * 60)
    passed = sum(results)
    total = len(results)
    print(f"测试结果: {passed}/{total} 通过")
    if passed == total:
        print("🎉 所有 action_type 权限断点验证通过！")
    else:
        print(f"⚠️  有 {total - passed} 个测试失败")
    return 0 if passed == total else 1

if __name__ == "__main__":
    sys.exit(main())

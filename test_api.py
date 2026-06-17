#!/usr/bin/env python3
import urllib.request
import urllib.error
import json
import sys

BASE_URL = "http://127.0.0.1:8009"

def req(method, path, data=None):
    url = f"{BASE_URL}{path}"
    headers = {'Content-Type': 'application/json'}
    data_bytes = json.dumps(data).encode('utf-8') if data else None
    req_obj = urllib.request.Request(url, data=data_bytes, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req_obj, timeout=5) as r:
            return r.status, json.loads(r.read().decode('utf-8'))
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read().decode('utf-8'))
        except:
            return e.code, e.read().decode('utf-8')
    except Exception as e:
        return 0, str(e)

def t(name, method, path, data=None, expected=None):
    code, resp = req(method, path, data)
    if isinstance(expected, list):
        ok = code in expected
    else:
        ok = code == expected
    status = "✅" if ok else "❌"
    detail = json.dumps(resp, ensure_ascii=False)[:160] if isinstance(resp, (dict, list)) else str(resp)[:160]
    print(f"  {status} {name}: {code}/{expected} {detail}")
    return ok, resp

def main():
    cases = []
    print("=" * 60)
    print("完整动作契约验证 (action_type 枚举 + 三元组匹配)")
    print("=" * 60)

    # ---------- 1. Schema 层枚举校验 ----------
    print("\n📋 1. Schema 层枚举校验 (400/422 都算正确校验拦截)")
    ok, _ = t("1.1 缺失action_type→拒绝", "POST", "/api/acceptances/1/status",
        {"target_status":"已转办","operator_name":"张登记","operator_role":"药材验收登记员","remark":"test"},
        expected=[400,422])
    cases.append(ok)
    ok, _ = t("1.2 非法action_type→拒绝", "POST", "/api/acceptances/1/status",
        {"target_status":"已转办","operator_name":"张登记","operator_role":"药材验收登记员",
         "remark":"test","action_type":"批量转移"},
        expected=[400,422])
    cases.append(ok)
    ok, _ = t("1.3 退回补正无备注→拒绝", "POST", "/api/acceptances/3/status",
        {"target_status":"已转办","operator_name":"李审核","operator_role":"药材验收审核主管",
         "remark":"","action_type":"退回补正"},
        expected=[400,422])
    cases.append(ok)

    # ---------- 2. 合法三元组 + action_type (依次用单据 1-9，避免冲突) ----------
    print("\n📋 2. 合法契约场景 (8 种动作枚举)")
    # 单据1: 初始状态待分派 → 登记员转办
    ok, d1 = t("2.1 登记员 待分派→已转办 转办 ✅", "POST", "/api/acceptances/1/status",
        {"target_status":"已转办","operator_name":"张登记","operator_role":"药材验收登记员",
         "remark":"材料齐全转审核","action_type":"转办"}, expected=200)
    cases.append(ok); s1 = d1.get('status') if ok else None
    # 单据2: 初始状态已转办 → 登记员补正提交(同)
    ok, d2 = t("2.2 登记员 已转办= 补正提交 ✅", "POST", "/api/acceptances/2/status",
        {"target_status":"已转办","operator_name":"张登记","operator_role":"药材验收登记员",
         "remark":"补充了质检报告","action_type":"补正提交"}, expected=200)
    cases.append(ok)
    # 单据3: 初始状态已转办 → 审核主管退回补正(同)
    ok, d3 = t("2.3 审核主管 已转办= 退回补正 ✅", "POST", "/api/acceptances/3/status",
        {"target_status":"已转办","operator_name":"李审核","operator_role":"药材验收审核主管",
         "remark":"质检报告缺少印章","action_type":"退回补正"}, expected=200)
    cases.append(ok)
    # 单据3: 现在仍是已转办 → 审核主管 回退登记员
    ok, d6 = t("2.5 审核主管 已转办→待分派 回退登记员 ✅", "POST", "/api/acceptances/3/status",
        {"target_status":"待分派","operator_name":"李审核","operator_role":"药材验收审核主管",
         "remark":"基础信息错误请重新填写","action_type":"回退登记员"}, expected=200)
    cases.append(ok)
    # 单据5: 初始已转办 → 审核主管 回访
    ok, d5 = t("2.4 审核主管 已转办→已回访 回访 ✅", "POST", "/api/acceptances/5/status",
        {"target_status":"已回访","operator_name":"李审核","operator_role":"药材验收审核主管",
         "remark":"全部内容审核通过","action_type":"回访"}, expected=200)
    cases.append(ok)
    # 单据7: 初始已回访 → 复核负责人 退回补正(跨状态)
    ok, d7 = t("2.6 复核 已回访→已转办 退回补正 ✅", "POST", "/api/acceptances/7/status",
        {"target_status":"已转办","operator_name":"王复核","operator_role":"中医馆复核负责人",
         "remark":"产地证明不清晰需补充","action_type":"退回补正"}, expected=200)
    cases.append(ok)
    # 单据8: 初始已回访 → 复核 归档(同)
    ok, d8 = t("2.7 复核 已回访= 归档 ✅", "POST", "/api/acceptances/8/status",
        {"target_status":"已回访","operator_name":"王复核","operator_role":"中医馆复核负责人",
         "remark":"全流程核对无误归档","action_type":"归档"}, expected=200)
    cases.append(ok)
    # 单据4: 初始待分派 → 坐诊医师 医师确认(同)
    ok, d4 = t("2.8 坐诊医师 待分派= 医师确认 ✅", "POST", "/api/acceptances/4/status",
        {"target_status":"待分派","operator_name":"孙医师","operator_role":"坐诊医师",
         "remark":"医师确认该批次药材处方适配","action_type":"医师确认"}, expected=200)
    cases.append(ok)
    # 单据2: 现在仍是已转办 → 药房管理员 药房确认(同)
    ok, d2b = t("2.9 药房管理员 已转办= 药房确认 ✅", "POST", "/api/acceptances/2/status",
        {"target_status":"已转办","operator_name":"钱药房","operator_role":"药房管理员",
         "remark":"库房确认数量一致已入库","action_type":"药房确认"}, expected=200)
    cases.append(ok)

    # ---------- 3. 越权场景 (403) ----------
    print("\n📋 3. 越权/契约不匹配场景 (必须返回403)")
    ok, _ = t("3.1 接诊助理尝试转办→403", "POST", "/api/acceptances/4/status",
        {"target_status":"已转办","operator_name":"赵助理","operator_role":"接诊助理",
         "remark":"越权尝试","action_type":"转办"}, expected=403)
    cases.append(ok)
    ok, _ = t("3.2 登记员尝试归档→403", "POST", "/api/acceptances/8/status",
        {"target_status":"已回访","operator_name":"张登记","operator_role":"药材验收登记员",
         "remark":"越权归档","action_type":"归档"}, expected=403)
    cases.append(ok)
    ok, _ = t("3.3 坐诊医师尝试退回补正→403", "POST", "/api/acceptances/5/status",
        {"target_status":"已回访","operator_name":"孙医师","operator_role":"坐诊医师",
         "remark":"越权退回","action_type":"退回补正"}, expected=403)
    cases.append(ok)
    ok, _ = t("3.4 复核尝试回访→403", "POST", "/api/acceptances/3/status",
        {"target_status":"已回访","operator_name":"王复核","operator_role":"中医馆复核负责人",
         "remark":"越权回访","action_type":"回访"}, expected=403)
    cases.append(ok)
    ok, _ = t("3.5 药房管理员尝试医师确认→403", "POST", "/api/acceptances/4/status",
        {"target_status":"待分派","operator_name":"钱药房","operator_role":"药房管理员",
         "remark":"越权确认","action_type":"医师确认"}, expected=403)
    cases.append(ok)

    # ---------- 4. 批量接口 ----------
    print("\n📋 4. 批量接口 (标准枚举 action_type)")
    # 单据 4,6 现在是待分派，登记员批量转办它们
    ok, resp = t("4.1 登记员批量转办→200", "POST", "/api/acceptances/batch-status",
        {"ids":[4,6],"target_status":"已转办","operator_name":"张登记","operator_role":"药材验收登记员",
         "remark":"统一补正完成转办","action_type":"转办"}, expected=200)
    cases.append(ok)
    # 再批量回退登记员（现在 4,6 都已是已转办）
    ok, resp = t("4.2 登记员批量回退→200", "POST", "/api/acceptances/batch-status",
        {"ids":[4,6],"target_status":"待分派","operator_name":"张登记","operator_role":"药材验收登记员",
         "remark":"批量回退重新核对","action_type":"回退登记员"}, expected=200)
    cases.append(ok)
    ok, _ = t("4.3 接诊助理尝试批量→403", "POST", "/api/acceptances/batch-status",
        {"ids":[2],"target_status":"已转办","operator_name":"赵助理","operator_role":"接诊助理",
         "remark":"越权批量","action_type":"转办"}, expected=403)
    cases.append(ok)
    ok, _ = t("4.4 批量非法action_type→拒绝", "POST", "/api/acceptances/batch-status",
        {"ids":[2],"target_status":"已转办","operator_name":"张登记","operator_role":"药材验收登记员",
         "remark":"测试","action_type":"批量转办"},
        expected=[400,422])
    cases.append(ok)

    # ---------- 5. 异常原因 / 列表分组 / 操作记录 ----------
    print("\n📋 5. 业务联动校验")
    ok, d = t("5.1 详情4异常字段查询", "GET", "/api/acceptances/4", expected=200)
    if ok and isinstance(d, dict):
        print(f"       status={d.get('status')}, correction_count={d.get('correction_count')}, evidence_complete={d.get('evidence_complete')}, abnormal={str(d.get('abnormal_reason'))[:40]}")
    cases.append(ok)
    ok, g = t("5.2 分组列表", "GET", "/api/acceptances/grouped", expected=200)
    if ok: print(f"       逾期={len(g.get('overdue',[]))} 临期={len(g.get('expiring',[]))} 正常={len(g.get('normal',[]))}")
    cases.append(ok)
    ok, l = t("5.3 单据3操作记录", "GET", "/api/acceptances/3/operations", expected=200)
    if ok and isinstance(l, list):
        actions = list({o.get('action') for o in l})
        print(f"       动作集合: {', '.join(actions)}")
    cases.append(ok)
    ok, s = t("5.4 统计数据", "GET", "/api/statistics", expected=200)
    if ok: print(f"       {json.dumps(s, ensure_ascii=False)}")
    cases.append(ok)
    ok, n = t("5.5 通知列表", "GET", "/api/notifications", expected=200)
    if ok: print(f"       通知: {len(n) if isinstance(n,list) else 'N/A'} 条")
    cases.append(ok)

    # ---------- 总结 ----------
    print("\n" + "=" * 60)
    passed = sum(cases); total = len(cases)
    print(f"最终结果: {passed}/{total} 通过")
    if passed == total:
        print("🎉 全部通过！状态动作契约(枚举+三元组+权限断点)完整。")
    else:
        print(f"⚠️  {total-passed} 个失败")
    return 0 if passed == total else 1

if __name__ == "__main__":
    sys.exit(main())

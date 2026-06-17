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
    detail = json.dumps(resp, ensure_ascii=False)[:180] if isinstance(resp, (dict, list)) else str(resp)[:180]
    print(f"  {status} {name}: {code}/{expected} {detail}")
    return ok, resp

def main():
    cases = []
    print("=" * 60)
    print("完整动作契约 + 退回补正跨状态闭环 + 批量0失败")
    print("=" * 60)

    # ---------- 1. Schema 层枚举校验 (不修改单据状态) ----------
    print("\n📋 1. Schema 层枚举校验 (400/422 都算正确拦截)")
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

    # ---------- 3. 越权场景 (必须先于合法场景执行，不改状态) ----------
    print("\n📋 2. 越权/契约不匹配场景 (不改单据状态，全部403)")
    # 3.1 接诊助理无任何状态动作权限
    ok, _ = t("2.1 接诊助理尝试转办→403", "POST", "/api/acceptances/1/status",
        {"target_status":"已转办","operator_name":"赵助理","operator_role":"接诊助理",
         "remark":"越权尝试","action_type":"转办"}, expected=403)
    cases.append(ok)
    # 3.2 登记员无归档权限（单据8初始已回访）
    ok, _ = t("2.2 登记员尝试归档→403", "POST", "/api/acceptances/8/status",
        {"target_status":"已回访","operator_name":"张登记","operator_role":"药材验收登记员",
         "remark":"越权归档","action_type":"归档"}, expected=403)
    cases.append(ok)
    # 3.3 坐诊医师仅在待分派有医师确认权限，在已回访无退回补正权限（单据8初始已回访）
    ok, _ = t("2.3 坐诊医师尝试退回补正→403", "POST", "/api/acceptances/8/status",
        {"target_status":"已回访","operator_name":"孙医师","operator_role":"坐诊医师",
         "remark":"越权退回","action_type":"退回补正"}, expected=403)
    cases.append(ok)
    # 3.4 复核仅在已回访有动作权限，在已转办没有回访权限（单据7初始已转办）
    ok, _ = t("2.4 复核尝试回访→403", "POST", "/api/acceptances/7/status",
        {"target_status":"已回访","operator_name":"王复核","operator_role":"中医馆复核负责人",
         "remark":"越权回访","action_type":"回访"}, expected=403)
    cases.append(ok)
    # 3.5 药房管理员在待分派没有医师确认权限（单据1初始待分派）
    ok, _ = t("2.5 药房管理员尝试医师确认→403", "POST", "/api/acceptances/1/status",
        {"target_status":"待分派","operator_name":"钱药房","operator_role":"药房管理员",
         "remark":"越权确认","action_type":"医师确认"}, expected=403)
    cases.append(ok)

    # ---------- 2. 合法三元组 + action_type (按顺序改状态，避免冲突) ----------
    print("\n📋 3. 合法契约场景 (8 种动作枚举 + 跨状态退回补正)")
    # 单据1: 初始待分派 → 登记员转办（待分派→已转办）
    ok, d1 = t("3.1 登记员 待分派→已转办 转办 ✅", "POST", "/api/acceptances/1/status",
        {"target_status":"已转办","operator_name":"张登记","operator_role":"药材验收登记员",
         "remark":"材料齐全转审核","action_type":"转办"}, expected=200)
    cases.append(ok)
    # 单据2: 初始已转办 → 登记员补正提交（同状态）
    ok, d2 = t("3.2 登记员 已转办= 补正提交 ✅", "POST", "/api/acceptances/2/status",
        {"target_status":"已转办","operator_name":"张登记","operator_role":"药材验收登记员",
         "remark":"补充了质检报告","action_type":"补正提交"}, expected=200)
    cases.append(ok)
    # 单据3: 初始已转办 → 审核主管退回补正（同状态）
    ok, d3 = t("3.3 审核主管 已转办= 退回补正 ✅", "POST", "/api/acceptances/3/status",
        {"target_status":"已转办","operator_name":"李审核","operator_role":"药材验收审核主管",
         "remark":"质检报告缺少印章","action_type":"退回补正"}, expected=200)
    cases.append(ok)
    # 单据3: 还是已转办 → 审核主管 回退登记员（已转办→待分派）
    ok, _ = t("3.4 审核主管 已转办→待分派 回退登记员 ✅", "POST", "/api/acceptances/3/status",
        {"target_status":"待分派","operator_name":"李审核","operator_role":"药材验收审核主管",
         "remark":"基础信息错误请重新填写","action_type":"回退登记员"}, expected=200)
    cases.append(ok)
    # 单据5: 初始已转办 → 审核主管 回访（已转办→已回访）
    ok, _ = t("3.5 审核主管 已转办→已回访 回访 ✅", "POST", "/api/acceptances/5/status",
        {"target_status":"已回访","operator_name":"李审核","operator_role":"药材验收审核主管",
         "remark":"全部内容审核通过","action_type":"回访"}, expected=200)
    cases.append(ok)
    # 单据8: 初始已回访 → 复核 归档（同状态，不改变状态）
    ok, _ = t("3.6 复核 已回访= 归档 ✅", "POST", "/api/acceptances/8/status",
        {"target_status":"已回访","operator_name":"王复核","operator_role":"中医馆复核负责人",
         "remark":"全流程核对无误归档","action_type":"归档"}, expected=200)
    cases.append(ok)
    # 单据8: 仍是已回访 → 复核 跨状态退回补正（关键场景：已回访→已转办）
    ok, d8b = t("3.7 复核 已回访→已转办 跨状态退回补正 ✅", "POST", "/api/acceptances/8/status",
        {"target_status":"已转办","operator_name":"王复核","operator_role":"中医馆复核负责人",
         "remark":"产地证明二维码无法扫描验证，请重新提交","action_type":"退回补正"}, expected=200)
    cases.append(ok)
    if ok and isinstance(d8b, dict):
        print(f"       → status={d8b.get('status')}, current_role={d8b.get('current_role')}, abnormal前30字={str(d8b.get('abnormal_reason'))[:30]}")
    # 单据4: 初始待分派 → 坐诊医师 医师确认（同状态）
    ok, _ = t("3.8 坐诊医师 待分派= 医师确认 ✅", "POST", "/api/acceptances/4/status",
        {"target_status":"待分派","operator_name":"孙医师","operator_role":"坐诊医师",
         "remark":"医师确认该批次药材处方适配","action_type":"医师确认"}, expected=200)
    cases.append(ok)
    # 单据2: 还是已转办 → 药房管理员 药房确认（同状态）
    ok, _ = t("3.9 药房管理员 已转办= 药房确认 ✅", "POST", "/api/acceptances/2/status",
        {"target_status":"已转办","operator_name":"钱药房","operator_role":"药房管理员",
         "remark":"库房确认数量一致已入库","action_type":"药房确认"}, expected=200)
    cases.append(ok)

    # ---------- 4. 批量接口 ----------
    print("\n📋 4. 批量接口 (统一枚举 + 整批0失败返回409)")
    # 4.1 登记员批量转办：单据 4、6（都是待分派）
    ok, resp = t("4.1 登记员批量转办→200", "POST", "/api/acceptances/batch-status",
        {"ids":[4,6],"target_status":"已转办","operator_name":"张登记","operator_role":"药材验收登记员",
         "remark":"统一补正完成转办","action_type":"转办"}, expected=200)
    cases.append(ok)
    # 4.2 登记员批量回退：单据 4、6（刚才已变成已转办）
    ok, resp = t("4.2 登记员批量回退→200", "POST", "/api/acceptances/batch-status",
        {"ids":[4,6],"target_status":"待分派","operator_name":"张登记","operator_role":"药材验收登记员",
         "remark":"批量回退重新核对","action_type":"回退登记员"}, expected=200)
    cases.append(ok)
    # 4.3 接诊助理无任何批量权限
    ok, _ = t("4.3 接诊助理尝试批量→403", "POST", "/api/acceptances/batch-status",
        {"ids":[2],"target_status":"已转办","operator_name":"赵助理","operator_role":"接诊助理",
         "remark":"越权批量","action_type":"转办"}, expected=403)
    cases.append(ok)
    # 4.4 批量非法 action_type 枚举
    ok, _ = t("4.4 批量非法action_type→拒绝", "POST", "/api/acceptances/batch-status",
        {"ids":[2],"target_status":"已转办","operator_name":"张登记","operator_role":"药材验收登记员",
         "remark":"测试","action_type":"批量转办"},
        expected=[400,422])
    cases.append(ok)
    # 4.5 整批 0 成功：审核主管对单据 4、6（待分派）尝试批量退回补正 → 409
    ok, resp = t("4.5 整批0成功→409(业务错误)", "POST", "/api/acceptances/batch-status",
        {"ids":[4,6],"target_status":"已转办","operator_name":"李审核","operator_role":"药材验收审核主管",
         "remark":"尝试批量退回补正待分派单据","action_type":"退回补正"}, expected=409)
    if ok and isinstance(resp, dict):
        detail = resp.get('detail', {})
        if isinstance(detail, dict):
            print(f"       → message={detail.get('message')}, failed_count={len(detail.get('failed_ids',[]))}")
    cases.append(ok)

    # ---------- 5. 业务联动校验 ----------
    print("\n📋 5. 业务联动 (单据状态/异常原因/分组/操作记录)")
    ok, d = t("5.1 单据8(跨状态退回补正)详情校验", "GET", "/api/acceptances/8", expected=200)
    if ok and isinstance(d, dict):
        print(f"       status={d.get('status')}, current_role={d.get('current_role')}, correction_count={d.get('correction_count')}, abnormal前40字={str(d.get('abnormal_reason'))[:40]}")
    cases.append(ok)
    ok, g = t("5.2 分组列表(逾期/临期/正常)", "GET", "/api/acceptances/grouped", expected=200)
    if ok: print(f"       逾期={len(g.get('overdue',[]))} 临期={len(g.get('expiring',[]))} 正常={len(g.get('normal',[]))}")
    cases.append(ok)
    ok, l = t("5.3 单据7(初始已转办→甘草)最后一条操作记录", "GET", "/api/acceptances/7/operations", expected=200)
    if ok and isinstance(l, list) and len(l) > 0:
        last = l[-1]
        print(f"       最后操作: action={last.get('action')}, from→to={last.get('from_status')}→{last.get('to_status')}, operator={last.get('operator_role')}")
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
        print("🎉 全部通过！退回补正跨状态闭环 + 批量0失败409 完成。")
    else:
        print(f"⚠️  {total-passed} 个失败")
    return 0 if passed == total else 1

if __name__ == "__main__":
    sys.exit(main())

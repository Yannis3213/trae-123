import urllib.request
import json
import sys

BASE = "http://localhost:8010/api"
E_KF = "%E4%BC%81%E4%B8%9A%E5%AE%A2%E6%9C%8D"
E_GC = "%E5%B7%A5%E7%A8%8B%E4%B8%BB%E7%AE%A1"
E_JL = "%E5%9B%AD%E5%8C%BA%E7%BB%8F%E7%90%86"

ok, fail = 0, 0

def check(name, cond, info=""):
    global ok, fail
    if cond:
        ok += 1
        print(f"  ✅ {name} {info}")
    else:
        fail += 1
        print(f"  ❌ {name} {info}")

def http_get(url):
    with urllib.request.urlopen(url) as resp:
        return json.loads(resp.read().decode())

def http_post(url, role_enc, data):
    body = json.dumps(data, ensure_ascii=False).encode('utf-8')
    req = urllib.request.Request(url, data=body, method='POST')
    req.add_header('Content-Type', 'application/json')
    req.add_header('X-User-Role', role_enc)
    try:
        with urllib.request.urlopen(req) as resp:
            return json.loads(resp.read().decode()), resp.status
    except urllib.error.HTTPError as e:
        err_body = e.read().decode()
        try:
            return json.loads(err_body), e.code
        except:
            return {'_raw': err_body, 'message': err_body}, e.code

print("=" * 60)
print("【1】旧库迁移验证：详情接口返回新字段")
d = http_get(f"{BASE}/visitor-applications/4")
print(f"  状态={d.get('status')} 材料状态={d.get('materials_status')} 版本=v{d.get('version')}")
check("material_supplements 字段存在", 'material_supplements' in d)
check("material_supplements 是数组（初始为空）", isinstance(d.get('material_supplements'), list))
check("review_result 字段存在", 'review_result' in d)
check("conflict_resolved 字段存在", 'conflict_resolved' in d)
check("overdue_release_notes 字段存在", 'overdue_release_notes' in d)
check("audit_logs 字段存在", 'audit_logs' in d)

print("\n" + "=" * 60)
print("【2】材料补齐接口（旧库迁移后写入）")
d, code = http_post(f"{BASE}/visitor-applications/4/supplement-materials", E_KF, {
    'operator': '李服务',
    'operator_role': '企业客服',
    'notes': '月底集中补齐测试',
    'auto_transition': True,
    'materials': [
        {'material_name': '访客安全承诺书', 'material_status': 'verified', 'remarks': '电子扫描件', 'supplemented_by': '吴芳'},
        {'material_name': '身份证复印件', 'material_status': 'supplemented', 'remarks': '彩色复印件'},
        {'material_name': '入园健康申报表', 'material_status': 'verified', 'remarks': '体温36.5℃'},
    ]
})
print(f"  HTTP {code}")
if code == 201 or code == 200:
    print(f"  新状态={d.get('status')} 新材料状态={d.get('materials_status')} 版本=v{d.get('version')}")
    print(f"  材料明细数={len(d.get('material_supplements', []))}")
    check("状态自动变为已转办", d.get('status') == '已转办')
    check("材料状态=complete", d.get('materials_status') == 'complete')
    check("材料明细3条", len(d.get('material_supplements', [])) == 3)
    check("版本号递增", d.get('version') == 3)
    mats = d.get('material_supplements', [])
    check("材料明细含补齐人", mats[0].get('supplemented_by') == '吴芳')
    check("材料明细含备注", mats[0].get('remarks') == '电子扫描件')
    audit_actions = [x['action'] for x in d.get('audit_logs', [])]
    check("审计日志写入材料齐全转办", '材料齐全转办' in audit_actions)
else:
    print(f"  错误: {d}")
    check("材料补齐接口调用成功", False)

print("\n" + "=" * 60)
print("【3】异常复核接口（冲突解除 + 自动转办）")
d, code = http_post(f"{BASE}/visitor-applications/7/review-conflict", E_GC, {
    'operator': '王工程',
    'operator_role': '工程主管',
    'review_result': 'resolved',
    'review_notes': '经核实：状态冲突系门岗核验数据同步延迟导致，人工确认数据一致后解除冲突',
    'exception_reason': '',
    'auto_transition': True,
})
print(f"  HTTP {code}")
if code == 200 or code == 201:
    print(f"  状态={d.get('status')} 复核结果={d.get('review_result')} 冲突解除={d.get('conflict_resolved')}")
    check("状态自动转为已转办", d.get('status') == '已转办')
    check("复核结果持久化=resolved", d.get('review_result') == 'resolved')
    check("冲突解除标记=1", d.get('conflict_resolved') == 1)
    check("异常原因清空", d.get('exception_reason') in (None, '', 'null'))
    check("复核人字段存在", d.get('reviewed_by') is not None)
    check("版本号递增 v1→v2", d.get('version') == 2)
    audit_actions = [x['action'] for x in d.get('audit_logs', [])]
    check("审计写入复核通过并转办", '复核通过并转办' in audit_actions)
else:
    print(f"  错误: {d}")
    check("复核接口调用成功", False)

print("\n" + "=" * 60)
print("【4】逾期单独放行接口")
d, code = http_post(f"{BASE}/visitor-applications/5/release-overdue", E_JL, {
    'operator': '张经理',
    'operator_role': '园区经理',
    'release_notes': '月底集中处理：该逾期单系施工现场安全检查延期导致，非访客主观原因；现场材料齐全、安全达标，特批单独放行并归档',
    'exception_reason': '逾期3天系施工现场安全检查延期所致',
    'notes': '2026年6月第1批逾期集中处理单',
})
print(f"  HTTP {code}")
if code == 200 or code == 201:
    print(f"  状态={d.get('status')} 版本=v{d.get('version')}")
    print(f"  逾期放行备注前30字: {str(d.get('overdue_release_notes'))[:30]}...")
    check("状态=已回访", d.get('status') == '已回访')
    check("处理人=园区经理", d.get('current_handler') == '园区经理')
    check("逾期放行备注持久化", d.get('overdue_release_notes') is not None and '月底' in str(d.get('overdue_release_notes')))
    check("版本号递增 v2→v3", d.get('version') == 3)
    audit_actions = [x['action'] for x in d.get('audit_logs', [])]
    check("审计写入逾期单独放行", '逾期单独放行' in audit_actions)
    last_log = d.get('audit_logs', [])[-1]
    check("审计日志含放行备注", last_log.get('notes') and '月底' in str(last_log.get('notes')))
else:
    print(f"  错误: {d}")
    check("逾期放行接口调用成功", False)

print("\n" + "=" * 60)
print(f"📊 验证结果: 成功 {ok} 项，失败 {fail} 项")
if fail == 0:
    print("🎉 迁移 + 接口全链路验证通过！")
else:
    sys.exit(1)

import subprocess, json, sys

def curl_get(url):
    res = subprocess.run(['curl', '-s', url], capture_output=True, text=True)
    return json.loads(res.stdout)

def post(url, role_enc, data):
    h2 = ["-H", "Content-Type: application/json", "-H", f"X-User-Role: {role_enc}"]
    res = subprocess.run(
        ['curl', '-s', '-X', 'POST', url] + h2 + ['-d', json.dumps(data, ensure_ascii=False)],
        capture_output=True, text=True
    )
    try:
        return json.loads(res.stdout)
    except Exception as e:
        return {'_raw': res.stdout[:300], '_parse_err': str(e)}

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

print("=" * 60)
print("【1】材料补齐 - 企业客服越权校验（工程主管操作应被拦截）")
r = post(f"{BASE}/visitor-applications/4/supplement-materials", E_GC, {
    'operator':'王工程','operator_role':'工程主管','auto_transition':False,
    'materials':[{'material_name':'访客安全承诺书','material_status':'verified','remarks':'电子扫描件'}]
})
print(f"  返回: {str(r.get('message', r.get('_raw', r)))[:60]}")
check("材料补齐越权被拦截", '企业客服' in str(r.get('message')) or '客服' in str(r.get('message')) or 'Only' in str(r) or '只有' in str(r.get('message')))

print("\n" + "=" * 60)
print("【2】材料齐全后自动转办（ID=4 原材料不完整 → 齐全 → 自动转已转办）")
r = post(f"{BASE}/visitor-applications/4/supplement-materials", E_KF, {
    'operator':'李服务','operator_role':'企业客服','notes':'月底集中补齐','auto_transition':True,
    'materials':[
        {'material_name':'访客安全承诺书','material_status':'verified','remarks':'访客签字扫描件','supplemented_by':'吴芳'},
        {'material_name':'身份证复印件','material_status':'supplemented','remarks':'彩色复印件已提交'},
        {'material_name':'入园健康申报表','material_status':'verified','remarks':'当日体温36.5℃'},
    ]
})
print(f"  状态={r.get('status')} 材料={r.get('materials_status')} 处理人={r.get('current_handler_name')} 版本=v{r.get('version')}")
print(f"  材料明细数={len(r.get('material_supplements', []))} 审计日志数={len(r.get('audit_logs', []))}")
check("状态自动变为已转办", r.get('status') == '已转办')
check("材料状态=complete", r.get('materials_status') == 'complete')
check("处理人自动变为工程主管", r.get('current_handler') == '工程主管')
check("版本号递增", r.get('version') == 3)
check("材料明细正确持久化", len(r.get('material_supplements', [])) == 3)
audit_actions = [x['action'] for x in r.get('audit_logs', [])]
check("审计日志写入'材料齐全转办'", '材料齐全转办' in audit_actions)

print("\n" + "=" * 60)
print("【3】异常复核 - 企业客服越权校验")
r = post(f"{BASE}/visitor-applications/7/review-conflict", E_KF, {
    'operator':'李服务','operator_role':'企业客服','review_result':'resolved','review_notes':'核查通过'
})
print(f"  返回: {str(r.get('message', r.get('_raw', r)))[:60]}")
check("复核越权被拦截", '工程主管' in str(r.get('message')) or '园区经理' in str(r.get('message')))

print("\n" + "=" * 60)
print("【4】异常复核 - 复核说明必填校验")
r = post(f"{BASE}/visitor-applications/7/review-conflict", E_GC, {
    'operator':'王工程','operator_role':'工程主管','review_result':'resolved','review_notes':''
})
print(f"  返回: {str(r.get('message', r.get('_raw', r)))[:60]}")
check("复核说明必填校验生效", '复核说明' in str(r.get('message')) or '必填' in str(r.get('message')))

print("\n" + "=" * 60)
print("【5】异常复核 - 通过+自动转办（ID=7 状态冲突解冲突）")
r = post(f"{BASE}/visitor-applications/7/review-conflict", E_GC, {
    'operator':'王工程','operator_role':'工程主管',
    'review_result':'resolved',
    'review_notes':'已核实门岗核验数据延迟，手动同步系统状态，数据一致性确认通过',
    'exception_reason':'',
    'auto_transition':True,
})
print(f"  状态={r.get('status')} 版本=v{r.get('version')} 复核结果={r.get('review_result')} 冲突解除={r.get('conflict_resolved')}")
print(f"  复核人={r.get('reviewed_by_name')} 异常原因={r.get('exception_reason')}")
check("冲突解除标记=1", r.get('conflict_resolved') == 1)
check("复核结果持久化", r.get('review_result') == 'resolved')
check("异常原因被清空", (r.get('exception_reason') is None) or (r.get('exception_reason') == ''))
check("自动转办生效 状态=已转办", r.get('status') == '已转办')
check("版本号递增 v1→v2", r.get('version') == 2)

print("\n" + "=" * 60)
print("【6】逾期单独放行 - 非园区经理越权校验")
r = post(f"{BASE}/visitor-applications/5/release-overdue", E_GC, {
    'operator':'王工程','operator_role':'工程主管',
    'release_notes':'经核实','exception_reason':'逾期单',
})
print(f"  返回: {str(r.get('message', r.get('_raw', r)))[:60]}")
check("逾期放行越权被拦截", '园区经理' in str(r.get('message')))

print("\n" + "=" * 60)
print("【7】逾期单独放行 - 放行备注必填校验")
r = post(f"{BASE}/visitor-applications/5/release-overdue", E_JL, {
    'operator':'张经理','operator_role':'园区经理','release_notes':'',
})
print(f"  返回: {str(r.get('message', r.get('_raw', r)))[:60]}")
check("放行备注必填校验生效", '放行备注' in str(r.get('message')) or '必填' in str(r.get('message')))

print("\n" + "=" * 60)
print("【8】逾期单独放行 - 正常流程（ID=5 逾期3天）")
r = post(f"{BASE}/visitor-applications/5/release-overdue", E_JL, {
    'operator':'张经理','operator_role':'园区经理',
    'release_notes':'月底集中处理，经现场核实：逾期3天系施工现场安全检查延期导致，现安全确认通过，符合放行条件，特批单独归档；已同步门岗核验系统',
    'exception_reason':'逾期3天（2026-06-15至2026-06-18）系施工现场安全检查延期所致，非访客主观原因',
    'notes':'月底第1批逾期单集中处理',
})
print(f"  状态={r.get('status')} 版本=v{r.get('version')} 处理人={r.get('current_handler_name')}")
print(f"  逾期放行备注={str(r.get('overdue_release_notes'))[:40]}...")
check("状态=已回访", r.get('status') == '已回访')
check("处理人=园区经理", r.get('current_handler') == '园区经理')
check("逾期放行备注持久化", r.get('overdue_release_notes') is not None and '月底' in str(r.get('overdue_release_notes')))
check("版本号递增 v2→v3", r.get('version') == 3)
audit_actions = [x['action'] for x in r.get('audit_logs', [])]
check("审计日志写入'逾期单独放行'", '逾期单独放行' in audit_actions)
last_log = r.get('audit_logs', [])[-1]
print(f"  最后一条审计: action={last_log.get('action')} 版本=v{last_log.get('version')} notes={str(last_log.get('notes'))[:40]}")

print("\n" + "=" * 60)
print("【9】异常复核 - 升级场景（ID=6 退回补正单升级至园区经理）")
r = post(f"{BASE}/visitor-applications/6/review-conflict", E_GC, {
    'operator':'王工程','operator_role':'工程主管',
    'review_result':'escalated',
    'review_notes':'该申请材料反复退回补正2次仍有疑义，涉及健康申报数据真实性，升级至园区经理决策',
    'exception_reason':'健康申报数据存疑，升级处理',
})
print(f"  状态={r.get('status')} 处理人={r.get('current_handler_name')} 复核结果={r.get('review_result')} 版本=v{r.get('version')}")
check("处理人升级为园区经理", r.get('current_handler') == '园区经理')
check("复核结果=escalated", r.get('review_result') == 'escalated')

print("\n" + "=" * 60)
print("【10】ID=4 材料补齐后，查询材料明细字段完整")
r = curl_get(f"{BASE}/visitor-applications/4")
print(f"  申请 {r.get('application_no')}: 状态={r.get('status')} 版本=v{r.get('version')}")
for m in r.get('material_supplements', []):
    print(f"    - 材料={m.get('material_name')} 状态={m.get('material_status')} 补齐人={m.get('supplemented_by')} 备注={m.get('remarks')[:20]}")
check("材料明细表字段完整", len(r.get('material_supplements', [])) >= 3)

print("\n" + "=" * 60)
print(f"📊 验证结果: 成功 {ok} 项，失败 {fail} 项")
if fail == 0:
    print("🎉 新链路端到端验证全部通过！")
else:
    print(f"⚠️ 有 {fail} 项验证未通过")
    sys.exit(1)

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
    except:
        return {'raw': res.stdout[:200]}

ok = 0
fail = 0

def check(name, cond, info=""):
    global ok, fail
    if cond:
        ok += 1
        print(f"  ✅ {name} - PASS {info}")
    else:
        fail += 1
        print(f"  ❌ {name} - FAIL {info}")

BASE = "http://localhost:8010/api"

print("=" * 60)
print("【1】企业客服转办 ID=1：待分派 → 已转办")
r = post(f"{BASE}/visitor-applications/1/transition",
    "%E4%BC%81%E4%B8%9A%E5%AE%A2%E6%9C%8D",
    {'new_status':'已转办','operator':'李服务','operator_role':'企业客服','notes':'月底集中办理'})
print(f"  状态:{r.get('status')} 处理人:{r.get('current_handler_name')} 版本:v{r.get('version')}")
check("转办后状态=已转办", r.get('status')=='已转办')
check("版本号递增 v1→v2", r.get('version')==2)
check("处理人=工程主管", r.get('current_handler')=='工程主管')

print("\n" + "=" * 60)
print("【2】园区经理越权转办 ID=4：应被拦截")
r = post(f"{BASE}/visitor-applications/4/transition",
    "%E5%9B%AD%E5%8C%BA%E7%BB%8F%E7%90%86",
    {'new_status':'已转办','operator':'张经理','operator_role':'园区经理'})
msg = str(r.get('message', r.get('raw', r)))
print(f"  返回:{msg[:60]}")
check("越权转办被拦截", '禁止' in msg or '无权' in msg or '只有' in msg or 'Forbidden' in str(r.get('statusCode', msg)))

print("\n" + "=" * 60)
print("【3】园区经理回访确认 ID=2：已转办 → 已回访")
r = post(f"{BASE}/visitor-applications/2/transition",
    "%E5%9B%AD%E5%8C%BA%E7%BB%8F%E7%90%86",
    {'new_status':'已回访','operator':'张经理','operator_role':'园区经理','notes':'月底集中回访'})
print(f"  状态:{r.get('status')} 处理人:{r.get('current_handler_name')} 版本:v{r.get('version')}")
check("状态=已回访", r.get('status')=='已回访')
check("版本号递增", r.get('version')==2)

print("\n" + "=" * 60)
print("【4】补正操作缺少异常原因 ID=7：应被拦截")
r = post(f"{BASE}/visitor-applications/7/transition",
    "%E4%BC%81%E4%B8%9A%E5%AE%A2%E6%9C%8D",
    {'new_status':'待分派','operator':'李服务','operator_role':'企业客服'})
msg = str(r.get('message', r.get('raw', r)))
print(f"  返回:{msg[:60]}")
check("补正必填异常原因校验生效", '异常原因' in msg or '补正' in msg)

print("\n" + "=" * 60)
print("【5】补正操作（带异常原因）ID=7")
r = post(f"{BASE}/visitor-applications/7/transition",
    "%E4%BC%81%E4%B8%9A%E5%AE%A2%E6%9C%8D",
    {'new_status':'待分派','operator':'李服务','operator_role':'企业客服',
     'exception_reason':'状态冲突：门岗核验数据同步延迟，已手动修正','notes':'解冲突'})
print(f"  状态:{r.get('status')} 版本:v{r.get('version')} 异常原因:{str(r.get('exception_reason'))[:30]}")
check("补正后状态=待分派", r.get('status')=='待分派')
check("版本号递增 v1→v2", r.get('version')==2)
check("异常原因持久化", r.get('exception_reason') is not None and '状态冲突' in str(r.get('exception_reason')))

print("\n" + "=" * 60)
print("【6】退回补正缺少异常原因 ID=9：应被拦截")
r = post(f"{BASE}/visitor-applications/9/return-for-correction",
    "%E5%B7%A5%E7%A8%8B%E4%B8%BB%E7%AE%A1",
    {'operator':'王主管','operator_role':'工程主管'})
msg = str(r.get('message', r.get('raw', r)))
print(f"  返回:{msg[:60]}")
check("退回补正必填异常原因校验生效", '异常原因' in msg)

print("\n" + "=" * 60)
print("【7】退回补正（带异常原因）ID=9")
r = post(f"{BASE}/visitor-applications/9/return-for-correction",
    "%E5%B7%A5%E7%A8%8B%E4%B8%BB%E7%AE%A1",
    {'operator':'王主管','operator_role':'工程主管',
     'exception_reason':'营业执照副本缺失，联系访客补充','notes':'月底审核退回'})
print(f"  状态:{r.get('status')} 补正次数:{r.get('correction_count')} 版本:v{r.get('version')}")
check("退回后状态=待分派", r.get('status')=='待分派')
check("补正次数递增", r.get('correction_count')>=1)
check("版本号递增", r.get('version')==2)

print("\n" + "=" * 60)
print("【8】批量操作 - 逾期项(ID=5)不能批量放行至已回访")
r = post(f"{BASE}/visitor-applications/batch-transition",
    "%E5%9B%AD%E5%8C%BA%E7%BB%8F%E7%90%86",
    {'ids':[2,5,9],'new_status':'已回访','operator':'张经理','operator_role':'园区经理'})
print(f"  成功:{len(r['success'])} 失败:{len(r['failed'])}")
for f in r['failed']:
    print(f"    失败 ID={f['id']}: {f['reason']}")
failed_ids = [x['id'] for x in r['failed']]
failed_reasons = [x['reason'] for x in r['failed']]
check("逾期 ID=5 被拦截", 5 in failed_ids)
check("拦截原因包含'逾期'", any('逾期' in x for x in failed_reasons))

print("\n" + "=" * 60)
print("【9】SQLite 持久化 - ID=7 详情+审计日志")
d = curl_get(f"{BASE}/visitor-applications/7")
logs = d.get('audit_logs', [])
print(f"  申请 #{d['application_no']}: 状态={d['status']} 版本=v{d['version']}")
print(f"  当前处理人: {d['current_handler_name']}({d['current_handler']})")
print(f"  审计日志条数: {len(logs)}")
for l in logs[:5]:
    print(f"    [{l['created_at'][:19]}] {l['operator']}({l['operator_role']}) -> {l['action']}")
    if l.get('old_status'): print(f"      状态变更: {l['old_status']} -> {l['new_status']}")
    if l.get('exception_reason'): print(f"      异常原因: {l['exception_reason']}")
check("版本号持久化", d['version']>=2)
check("处理人持久化", d['current_handler'] is not None)
check("审计日志写入", len(logs)>=2)
check("状态持久化", d['status'] is not None)
check("异常原因持久化", d['exception_reason'] is not None)

print("\n" + "=" * 60)
print("【10】批量失败原因写入审计日志")
al = curl_get(f"{BASE}/audit-logs?action=批量操作失败&pageSize=10")
print(f"  '批量操作失败'日志条数: {al.get('total',0)}")
for l in al.get('data', []):
    if l.get('failure_reason'):
        print(f"    ID={l['application_id']}: 失败原因={l['failure_reason'][:40]} 版本=v{l.get('version')}")
check("失败原因持久化", al.get('total',0)>=1)

print("\n" + "=" * 60)
print(f"📊 验证结果: 成功 {ok} 项，失败 {fail} 项")
if fail == 0:
    print("🎉 所有端到端验证通过！")
else:
    print(f"⚠️ 有 {fail} 项验证未通过")
    sys.exit(1)

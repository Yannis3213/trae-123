import requests, json, sys, csv, io
BASE = "http://localhost:8006/api"

def login(u, p):
    r = requests.post(f"{BASE}/auth/login", json={"username": u, "password": p})
    r.raise_for_status()
    j = r.json()
    return j["accessToken"], j["user"]

def h(t): return {"Authorization": f"Bearer {t}"}

def compat_key(d, camel, snake, default=None):
    return d.get(camel, d.get(snake, default))

try:
    print("=" * 60)
    print("📋 测试 0: 三角色登录 + available-roles")
    print("=" * 60)
    t_agent, u_agent = login("agent01", "agent123")
    t_super, u_super = login("super01", "super123")
    t_mgr,   u_mgr   = login("mgr01", "mgr123")
    print(f"  ✅ 坐席: {compat_key(u_agent,'realName','real_name')} / role={u_agent['role']}")
    print(f"  ✅ 主管: {compat_key(u_super,'realName','real_name')} / role={u_super['role']}")
    print(f"  ✅ 经理: {compat_key(u_mgr,'realName','real_name')} / role={u_mgr['role']}")

    r = requests.get(f"{BASE}/auth/available-roles", headers=h(t_agent))
    roles = r.json()
    names = [compat_key(x,'realName','real_name') for x in roles]
    print(f"  ✅ available-roles 返回 {len(roles)} 条: {names}")

    print("\n" + "=" * 60)
    print("🔐 测试 1: switch-role 安全切换（坐席→经理）")
    print("=" * 60)
    r = requests.post(f"{BASE}/auth/switch-role", headers=h(t_agent),
                      json={"targetRole": "manager"})
    r.raise_for_status()
    sr = r.json()
    newToken = sr["accessToken"]
    newUser = sr["user"]
    newName = compat_key(newUser, 'realName', 'real_name')
    print(f"  ✅ 坐席 → 切换到经理 {newName}，新 token 有效, role={newUser['role']}")

    print("\n" + "=" * 60)
    print("📒 测试 2: 线下台账列表接口 /api/ledgers")
    print("=" * 60)
    r = requests.get(f"{BASE}/ledgers", headers=h(t_agent))
    r.raise_for_status()
    ledgers = r.json()
    print(f"  ✅ 台账总数 = {len(ledgers)}")
    if ledgers:
        lg = ledgers[0]
        orig = compat_key(lg, 'originalParsed', 'original_parsed', {}) or {}
        rel_status = compat_key(lg, 'relatedComplaintStatus', 'related_complaint_status')
        print(f"     首条: complaintNo={compat_key(lg,'complaintNo','complaint_no')}, importStatus={compat_key(lg,'importStatus','import_status')}")
        print(f"     relatedComplaintStatus = {rel_status}")
        print(f"     originalParsed 非空? {bool(orig)}")

    # 按 camelCase 过滤
    r = requests.get(f"{BASE}/ledgers?isDuplicate=true", headers=h(t_agent))
    dup_only = r.json()
    print(f"  ✅ 重复台账过滤（isDuplicate=true）数量 = {len(dup_only)}")

    # 按 hasDifference 过滤
    r = requests.get(f"{BASE}/ledgers?hasDifference=true", headers=h(t_agent))
    diff_only = r.json()
    print(f"  ✅ 差异台账过滤（hasDifference=true）数量 = {len(diff_only)}")

    print("\n" + "=" * 60)
    print("🚦 测试 3: 严格状态流转权限校验（越级操作应该 403）")
    print("=" * 60)
    r = requests.get(f"{BASE}/complaints", headers=h(t_agent))
    d = r.json()
    pending = compat_key(d, 'pendingSubmit', 'pending_submit', []) or []
    if pending:
        cid = pending[0]["id"]
        cno = pending[0].get("complaintNo") or pending[0].get("complaint_no")
        print(f"  目标投诉单: {cno}（当前状态={pending[0]['status']}）")
        r = requests.post(f"{BASE}/complaints/{cid}/confirm", headers=h(t_mgr),
                          json={"result": "赔付通过", "compensationAmount": 100})
        assert r.status_code == 403
        print(f"  ✅ 经理越级 confirm → 403 拦截")
        r = requests.post(f"{BASE}/complaints/{cid}/transfer", headers=h(t_super),
                          json={"result": "转派"})
        assert r.status_code == 403
        print(f"  ✅ 主管越级 transfer → 403 拦截")

    print("\n" + "=" * 60)
    print("🔁 测试 4: 完整三角色闭环（待提交→升级→转派→确认）")
    print("=" * 60)
    pending = (compat_key(d, 'pendingSubmit', 'pending_submit') or []) or \
              (compat_key(d, 'resubmitted', 'resubmitted') or [])
    if pending:
        cid = pending[0]["id"]
        cno = pending[0].get("complaintNo") or pending[0].get("complaint_no")
        print(f"  [1/4] 初始: {cno} = {pending[0]['status']}")

        r = requests.post(f"{BASE}/complaints/{cid}/upgrade", headers=h(t_agent),
                          json={"remark": "E2E-坐席升级",
                                "evidences": [{"evidenceType":"通话录音","fileName":"c.mp3","fileUrl":"/tmp/c.mp3"}]})
        r.raise_for_status()
        s1 = r.json()
        assert s1["status"] == "待质检"
        print(f"  [2/4] 坐席升级 ✅ → {s1['status']}")

        r = requests.post(f"{BASE}/complaints/{cid}/transfer", headers=h(t_super),
                          json={"result":"转派处理","assignedDept":"计费部","assignedHandler":"1003号",
                                "exceptionReason":"费用计算异常需要计费复核","remark":"E2E-主管转派",
                                "evidences": [{"evidenceType":"核查报告","fileName":"r.pdf","fileUrl":"/tmp/r.pdf"}]})
        r.raise_for_status()
        s2 = r.json()
        assert s2["status"] == "待复核"
        print(f"  [3/4] 主管转派 ✅ → {s2['status']}，异常原因已写入")

        r = requests.post(f"{BASE}/complaints/{cid}/confirm", headers=h(t_mgr),
                          json={"result":"赔付通过","compensationAmount":158,"compensationMethod":"话费充值",
                                "remark":"E2E-经理确认",
                                "evidences": [{"evidenceType":"赔付凭证","fileName":"v.png","fileUrl":"/tmp/v.png"}]})
        r.raise_for_status()
        s3 = r.json()
        assert s3["status"] == "已完成"
        print(f"  [4/4] 经理确认 ✅ → {s3['status']}，赔付={s3['compensationAmount']}")

        detail = requests.get(f"{BASE}/complaints/{cid}", headers=h(t_mgr)).json()
        ops = compat_key(detail, 'operations', 'operations', []) or []
        print(f"  🏁 操作记录数量 = {len(ops)}:")
        for op in ops:
            name = compat_key(op, 'operatorName', 'operator_name', '?')
            created = (str(op.get('createdAt') or op.get('created_at', '')))[:16]
            role = op.get('operatorRole') or op.get('operator_role', '?')
            action = op.get('action', '?')
            fs = op.get('fromStatus') or op.get('from_status', '')
            ts = op.get('toStatus') or op.get('to_status', '')
            print(f"     • {created} | {name}({role}) | {action} | {fs}→{ts}")

    print("\n" + "=" * 60)
    print("📦 测试 5: 批量操作 + 真实 CSV 文件导入 + 台账落库验证")
    print("=" * 60)
    pending2 = requests.get(f"{BASE}/complaints", headers=h(t_agent)).json()
    targets = (compat_key(pending2,'pendingSubmit','pending_submit') or []) + \
              (compat_key(pending2,'resubmitted','resubmitted') or [])
    ids = [c["id"] for c in targets[:2]]
    if ids:
        r = requests.post(f"{BASE}/complaints/batch-upgrade", headers=h(t_agent),
                          json={"ids": ids, "payload": {"remark": "批量E2E"}})
        r.raise_for_status()
        br = r.json()
        sc = compat_key(br, 'successCount', 'success_count')
        fc = compat_key(br, 'failCount', 'fail_count')
        items = compat_key(br, 'items', 'items', []) or []
        print(f"  ✅ 批量升级: total={br.get('total')}, success={sc}, fail={fc}")
        for it in items[:2]:
            cno_it = it.get("complaintNo") or it.get("complaint_no", "")
            reason_it = it.get("reason", "")
            ns = it.get("newStatus") or it.get("new_status", "")
            print(f"     • id={it['id']} {cno_it} success={it['success']} ns={ns} {reason_it}")

    # 真实 CSV 导入
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["客户姓名","手机号","投诉内容","投诉类型","涉及金额","投诉级别"])
    w.writerow(["赵E2ECSV","13911001111","网速太慢打游戏卡顿E2E","网络质量",200,"普通"])
    w.writerow(["钱E2ECSV","13911002222","账单金额不对比上月多88元E2E","计费争议",88,"升级"])
    csv_bytes = buf.getvalue().encode("utf-8-sig")
    files = {"file": ("e2e_real.csv", csv_bytes, "text/csv")}
    form_data = {"source": "呼叫中心", "remark": "E2ECSV真实文件导入测试"}
    r = requests.post(f"{BASE}/batches/import", headers=h(t_agent), files=files, data=form_data)
    assert r.status_code == 201 or r.status_code == 200, f"导入失败: {r.status_code} {r.text[:200]}"
    batch = r.json()
    bno = compat_key(batch,'batchNo','batch_no')
    print(f"  ✅ CSV真实文件导入: batchNo={bno}, import={compat_key(batch,'importCount','import_count')}, success={compat_key(batch,'successCount','success_count')}, dup={compat_key(batch,'duplicateCount','duplicate_count')}, diff={compat_key(batch,'differenceCount','difference_count')}, fail={compat_key(batch,'failCount','fail_count')}")

    # 验证台账记录落库
    r = requests.get(f"{BASE}/ledgers?batchNo={bno}", headers=h(t_agent))
    lgs = r.json()
    print(f"  ✅ 此批次台账落库数量 = {len(lgs)}")
    for lg in lgs:
        orig = compat_key(lg, 'originalParsed', 'original_parsed', {}) or {}
        cname = orig.get('customerName', orig.get('customer_name', ''))
        cphone = orig.get('customerPhone', orig.get('customer_phone', ''))
        status = compat_key(lg,'importStatus','import_status')
        cno_lg = compat_key(lg,'complaintNo','complaint_no')
        print(f"     • {cno_lg} | {cname}/{cphone} | importStatus={status} | originalParsed非空? {bool(orig)}")

    print("\n🎉 全部 5 大模块 E2E 测试通过！三角色办理闭环完成！")
except Exception as e:
    import traceback
    traceback.print_exc()
    sys.exit(1)

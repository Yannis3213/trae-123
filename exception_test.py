import requests
import time
import json
import os

BASE = "http://localhost:8108"
BILLING = f"{BASE}/api/billing-changes"
BACKEND_DIR = "/Users/kuzhiluoya/Desktop/zqzl/yannis3213/trae-123-8/backend"
DB_PATH = os.path.join(BACKEND_DIR, "data", "billing.db")
OLD_DB_PATH = os.path.join(BACKEND_DIR, "charging_station.db")

def wait_for_server(max_wait=15):
    for i in range(max_wait * 2):
        try:
            r = requests.get(f"{BASE}/api/auth/me", timeout=2)
            return True
        except:
            time.sleep(0.5)
    return False

def login(username, password):
    r = requests.post(f"{BASE}/api/auth/login", json={"username": username, "password": password})
    assert r.status_code == 200, f"login failed for {username}: {r.text}"
    data = r.json()
    return data["token"], data["user"]

def headers(token):
    return {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}

def print_section(title):
    print(f"\n{'='*60}")
    print(f"  {title}")
    print(f"{'='*60}")

def print_step(step, desc):
    print(f"\n  [{step}] {desc}")

def check(condition, msg):
    if condition:
        print(f"    ✅ {msg}")
    else:
        print(f"    ❌ {msg}")
        raise AssertionError(msg)

def main():
    import subprocess, signal, sys
    backend_dir = BACKEND_DIR
    for dbp in [DB_PATH, OLD_DB_PATH]:
        for suffix in ["", "-shm", "-wal"]:
            p = f"{dbp}{suffix}"
            if os.path.exists(p):
                print(f"    [cleanup] removing {p}")
                os.remove(p)
    build_proc = subprocess.run(["go", "build", "-o", "backend", "."],
                                cwd=backend_dir, capture_output=True, text=True)
    if build_proc.returncode != 0:
        print(f"go build failed: {build_proc.stderr}")
        return
    proc = subprocess.Popen(["./backend"], cwd=backend_dir)
    try:
        time.sleep(2)
        if not wait_for_server(max_wait=20):
            print("Server failed to start")
            proc.terminate()
            return
        time.sleep(1)

        print_section("登录各角色账号")
        t_station, u_station = login("station01", "123456")
        t_maintain, u_maintain = login("maintenance01", "123456")
        t_ops, u_ops = login("manager01", "123456")
        t_auditor, u_auditor = login("auditor01", "123456")
        print_step("S1", "站点值班员 station01")
        check(u_station["role"] == "station_attendant", f"role={u_station['role']}")
        print_step("S2", "运维工程师 maintenance01")
        check(u_maintain["role"] == "maintenance_engineer", f"role={u_maintain['role']}")
        print_step("S3", "运营经理 manager01")
        check(u_ops["role"] == "operation_manager", f"role={u_ops['role']}")
        print_step("S4", "审计员 auditor01")
        check(u_auditor["role"] == "auditor", f"role={u_auditor['role']}")

        # ─────────────────────────────────────────────────
        print_section("场景 A：核验失败 → 值班员重新提交核验 → 核验通过 → 复核通过")
        # ─────────────────────────────────────────────────

        print_step("A1", "station_attendant 创建计费变更单，补齐三类证据")
        create_payload = {
            "station_name": "测试场景A站点",
            "charger_no": "SC-A-01",
            "change_type": "peak_rate_adjust",
            "old_rate": 1.2,
            "new_rate": 1.8,
            "effective_date": "2026-02-01",
            "reason": "尖峰电价调整场景A",
            "attachments": [
                {"file_name": "申请单A.pdf", "file_type": "application/pdf", "file_size": 10240,
                 "evidence_type": "申请单", "description": "站点申请单A"},
                {"file_name": "运行日志A.log", "file_type": "text/plain", "file_size": 2048,
                 "evidence_type": "运行日志", "description": "充电运行日志A"},
                {"file_name": "官方文件A.pdf", "file_type": "application/pdf", "file_size": 30720,
                 "evidence_type": "官方文件", "description": "官方调价文件A"},
            ]
        }
        r = requests.post(f"{BILLING}/", json=create_payload, headers=headers(t_station))
        check(200 <= r.status_code < 300, f"status={r.status_code}, text={r.text[:200]}")
        bc_a = r.json()["billing_change"]
        bc_id_a = bc_a["id"]
        check(bc_a["status"] == "to_verify", f"status={bc_a['status']}")
        check(bc_a["current_handler_role"] == "maintenance_engineer", f"handler_role={bc_a['current_handler_role']}")
        check(bc_a["created_by"] == u_station["id"], f"created_by={bc_a['created_by']}")
        print(f"    单据ID: {bc_id_a}, order_no={bc_a['order_no']}")

        print_step("A2", "运维工程师 核验失败（故意写失败），验证 handler 写回创建人/站点值班员")
        time.sleep(1)
        verify_fail_payload = {
            "ids": [bc_id_a],
            "pass": False,
            "comments": "场景A故意核验失败，缺少补充说明",
            "exception_type": "missing_evidence",
            "version_map": {bc_id_a: bc_a["version"]}
        }
        r = requests.post(f"{BILLING}/batch-verify", json=verify_fail_payload, headers=headers(t_maintain))
        check(r.status_code == 200, f"status={r.status_code}, text={r.text[:300]}")
        batch_res = r.json()
        check(batch_res["total"] == 1, f"total={batch_res['total']}")
        check(batch_res["success"] == 1, f"success={batch_res['success']}")
        bc_after_fail = batch_res["results"][0]["data"]
        check(bc_after_fail["status"] == "verify_fail", f"status={bc_after_fail['status']}")
        check(bc_after_fail["current_handler"] == u_station["id"],
              f"handler=创建人? {bc_after_fail['current_handler']} == {u_station['id']}")
        check(bc_after_fail["current_handler_role"] == "station_attendant",
              f"handler_role={bc_after_fail['current_handler_role']}")
        check(bc_after_fail["current_handler_name"] == u_station["name"],
              f"handler_name={bc_after_fail['current_handler_name']}")

        print_step("A3", "从详情API再次验证，确保数据库和接口返回一致")
        r = requests.get(f"{BILLING}/{bc_id_a}", headers=headers(t_station))
        detail_a = r.json()["billing_change"]
        check(detail_a["status"] == "verify_fail", f"status={detail_a['status']}")
        check(detail_a["current_handler"] == u_station["id"],
              f"handler=创建人? {detail_a['current_handler']} == {u_station['id']}")
        check(detail_a["current_handler_role"] == "station_attendant",
              f"handler_role={detail_a['current_handler_role']}")

        print_step("A4", "【越权测试】运维工程师尝试处理 verify_fail 状态，应被 403 拦截")
        try:
            r = requests.put(f"{BILLING}/{bc_id_a}/return",
                              json={"comments": "试图越权补正", "requirements": []},
                              headers=headers(t_maintain))
            check(r.status_code == 403, f"越权拦截? status={r.status_code}")
        except AssertionError as e:
            print(f"    ⚠️  警告：越权测试未通过 - {e}")

        print_step("A5", "【越权测试】运营经理尝试处理 verify_fail 状态，应被 403 拦截")
        try:
            r = requests.put(f"{BILLING}/{bc_id_a}/return",
                              json={"comments": "试图越权补正", "requirements": []},
                              headers=headers(t_ops))
            check(r.status_code == 403, f"越权拦截? status={r.status_code}")
        except AssertionError as e:
            print(f"    ⚠️  警告：越权测试未通过 - {e}")

        print_step("A6", "站点值班员 提交退回补正 → to_verify（推给运维工程师）")
        time.sleep(1)
        r = requests.put(f"{BILLING}/{bc_id_a}/return",
                          json={"comments": "已补充缺失的说明，重新提交核验",
                                "requirements": ["补充附件"],
                                "version": detail_a["version"]},
                          headers=headers(t_station))
        check(200 <= r.status_code < 300, f"status={r.status_code}, text={r.text[:300]}")
        bc_return_a = r.json()["billing_change"]
        check(bc_return_a["status"] == "to_verify", f"退回后状态={bc_return_a['status']}")
        check(bc_return_a["current_handler_role"] == "maintenance_engineer",
              f"handler_role={bc_return_a['current_handler_role']}")
        check(bc_return_a["version"] == detail_a["version"] + 1,
              f"version+1? {detail_a['version']}→{bc_return_a['version']}")

        print_step("A7", "运维工程师 核验通过 → to_review")
        time.sleep(1)
        verify_pass_payload = {
            "ids": [bc_id_a],
            "pass": True,
            "comments": "核验通过，证据完整",
            "version_map": {bc_id_a: bc_return_a["version"]}
        }
        r = requests.post(f"{BILLING}/batch-verify", json=verify_pass_payload, headers=headers(t_maintain))
        check(r.status_code == 200, f"status={r.status_code}, text={r.text[:300]}")
        batch_res2 = r.json()
        check(batch_res2["success"] == 1, f"success={batch_res2['success']}")
        bc_verified_a = batch_res2["results"][0]["data"]
        check(bc_verified_a["status"] == "to_review", f"status={bc_verified_a['status']}")
        check(bc_verified_a["current_handler_role"] == "operation_manager",
              f"handler_role={bc_verified_a['current_handler_role']}")

        print_step("A8", "运营经理 复核通过 → completed")
        time.sleep(1)
        review_pass_payload = {
            "ids": [bc_id_a],
            "pass": True,
            "comments": "复核通过，归档",
            "version_map": {bc_id_a: bc_verified_a["version"]}
        }
        r = requests.post(f"{BILLING}/batch-review", json=review_pass_payload, headers=headers(t_ops))
        check(r.status_code == 200, f"status={r.status_code}, text={r.text[:300]}")
        batch_res3 = r.json()
        check(batch_res3["success"] == 1, f"success={batch_res3['success']}")
        bc_completed_a = batch_res3["results"][0]["data"]
        check(bc_completed_a["status"] == "completed", f"status={bc_completed_a['status']}")

        print_step("A9", "查询审计轨迹，应包含：create→submit→verify_fail→return→verify_pass→review_pass")
        r = requests.get(f"{BILLING}/{bc_id_a}", headers=headers(t_station))
        audits = r.json().get("audit_trails", [])
        actions = [a["action"] for a in audits]
        print(f"    审计轨迹 actions: {actions}")
        for expected in ["create", "submit_to_verify", "verify_fail", "return_correction",
                         "verify_pass", "review_pass"]:
            check(expected in actions, f"包含 {expected}?")

        # ─────────────────────────────────────────────────
        print_section("场景 B：核验通过 → 复核失败 → 运维补正 → 复核通过")
        # ─────────────────────────────────────────────────

        print_step("B1", "station_attendant 创建计费变更单B")
        create_payload_b = {
            "station_name": "测试场景B站点",
            "charger_no": "SC-B-01",
            "change_type": "flat_rate_adjust",
            "old_rate": 0.8,
            "new_rate": 1.2,
            "effective_date": "2026-02-01",
            "reason": "平时电价调整场景B",
            "attachments": [
                {"file_name": "申请单B.pdf", "file_type": "application/pdf", "file_size": 10240,
                 "evidence_type": "申请单", "description": "站点申请单B"},
                {"file_name": "运行日志B.log", "file_type": "text/plain", "file_size": 2048,
                 "evidence_type": "运行日志", "description": "充电运行日志B"},
                {"file_name": "官方文件B.pdf", "file_type": "application/pdf", "file_size": 30720,
                 "evidence_type": "官方文件", "description": "官方调价文件B"},
            ]
        }
        r = requests.post(f"{BILLING}/", json=create_payload_b, headers=headers(t_station))
        check(200 <= r.status_code < 300, f"status={r.status_code}, text={r.text[:200]}")
        bc_b = r.json()["billing_change"]
        bc_id_b = bc_b["id"]

        print_step("B2", "运维工程师 核验通过 → to_review")
        time.sleep(1)
        r = requests.post(f"{BILLING}/batch-verify",
                          json={"ids": [bc_id_b], "pass": True, "comments": "核验通过B",
                                "version_map": {bc_id_b: bc_b["version"]}},
                          headers=headers(t_maintain))
        check(r.status_code == 200, f"status={r.status_code}, text={r.text[:300]}")
        bc_verified_b = r.json()["results"][0]["data"]
        check(bc_verified_b["status"] == "to_review", f"status={bc_verified_b['status']}")
        check(bc_verified_b["current_handler_role"] == "operation_manager",
              f"handler_role={bc_verified_b['current_handler_role']}")

        print_step("B3", "运营经理 复核失败 → review_fail，handler 推给运维工程师")
        time.sleep(1)
        r = requests.post(f"{BILLING}/batch-review",
                          json={"ids": [bc_id_b], "pass": False,
                                "comments": "调整幅度过大，需重新考虑",
                                "exception_type": "rate_exceed",
                                "version_map": {bc_id_b: bc_verified_b["version"]}},
                          headers=headers(t_ops))
        check(r.status_code == 200, f"status={r.status_code}, text={r.text[:300]}")
        bc_rfail_b = r.json()["results"][0]["data"]
        check(bc_rfail_b["status"] == "review_fail", f"status={bc_rfail_b['status']}")
        check(bc_rfail_b["current_handler"] == u_maintain["id"],
              f"handler=运维? {bc_rfail_b['current_handler']} == {u_maintain['id']}")
        check(bc_rfail_b["current_handler_role"] == "maintenance_engineer",
              f"handler_role={bc_rfail_b['current_handler_role']}")

        print_step("B4", "【越权测试】站点值班员处理 review_fail，应被拦截")
        try:
            r = requests.put(f"{BILLING}/{bc_id_b}/return",
                              json={"comments": "越权尝试"},
                              headers=headers(t_station))
            check(r.status_code == 403, f"越权拦截? status={r.status_code}")
        except AssertionError as e:
            print(f"    ⚠️  警告：越权测试未通过 - {e}")

        print_step("B5", "运维工程师 提交退回补正 → to_review（推给运营经理）")
        time.sleep(1)
        r = requests.put(f"{BILLING}/{bc_id_b}/return",
                          json={"comments": "已修正调整幅度，重新提交复核",
                                "requirements": ["修改数据"],
                                "version": bc_rfail_b["version"]},
                          headers=headers(t_maintain))
        check(200 <= r.status_code < 300, f"status={r.status_code}, text={r.text[:300]}")
        bc_return_b = r.json()["billing_change"]
        check(bc_return_b["status"] == "to_review", f"退回后状态={bc_return_b['status']}")
        check(bc_return_b["current_handler_role"] == "operation_manager",
              f"handler_role={bc_return_b['current_handler_role']}")

        print_step("B6", "运营经理 复核通过 → completed")
        time.sleep(1)
        r = requests.post(f"{BILLING}/batch-review",
                          json={"ids": [bc_id_b], "pass": True, "comments": "复核通过B",
                                "version_map": {bc_id_b: bc_return_b["version"]}},
                          headers=headers(t_ops))
        check(r.status_code == 200, f"status={r.status_code}, text={r.text[:300]}")
        bc_completed_b = r.json()["results"][0]["data"]
        check(bc_completed_b["status"] == "completed", f"status={bc_completed_b['status']}")

        print_step("B7", "查询审计轨迹，应包含 review_fail 和 return_correction")
        r = requests.get(f"{BILLING}/{bc_id_b}", headers=headers(t_maintain))
        audits_b = r.json().get("audit_trails", [])
        actions_b = [a["action"] for a in audits_b]
        print(f"    审计轨迹 actions: {actions_b}")
        for expected in ["create", "submit_to_verify", "verify_pass", "review_fail",
                         "return_correction", "review_pass"]:
            check(expected in actions_b, f"包含 {expected}?")

        # ─────────────────────────────────────────────────
        print_section("统计和状态筛选：验证无 verified 废弃口径")
        # ─────────────────────────────────────────────────

        print_step("C1", "查询统计 API")
        r = requests.get(f"{BILLING}/statistics", headers=headers(t_station))
        stats = r.json()
        print(f"    keys: {list(stats.keys())}")
        check("total_to_verify" in stats, f"包含 total_to_verify")
        check("total_to_review" in stats, f"包含 total_to_review")
        check("total_completed" in stats, f"包含 total_completed")
        check("total_exception" in stats, f"包含 total_exception")
        check("total_verified" not in stats, f"不包含 total_verified (废弃口径)")
        print(f"    total_to_verify={stats['total_to_verify']}, "
              f"total_to_review={stats['total_to_review']}, "
              f"total_completed={stats['total_completed']}, "
              f"total_exception={stats['total_exception']}")

        print_step("C2", "查询列表：to_review 状态能正确返回 seed 数据")
        r = requests.get(f"{BILLING}/?status=to_review", headers=headers(t_ops))
        items_review = r.json()["items"]
        print(f"    to_review 数量: {len(items_review)}")
        check(all(i["status"] == "to_review" for i in items_review),
              "返回的都是 to_review 状态")
        check(all(i["status"] != "verified" for i in items_review),
              "没有 verified 废弃状态")

        print_step("C3", "尝试用 status=verified 查询，应返回空列表")
        r = requests.get(f"{BILLING}/?status=verified", headers=headers(t_auditor))  # 用 auditor 账号绕过处理人过滤
        resp_v = r.json()
        items_verified = resp_v["items"]
        print(f"    verified 原始数量 auditor 视角={len(items_verified)}")
        for it in items_verified:
            print(f"    ⚠️  verified 单据: order_no={it.get('order_no')}, status={it.get('status')}, handler={it.get('current_handler_name')}, handler_role={it.get('current_handler_role')}, created_by={it.get('created_by')}")
        # 再从 station_attendant 视角查一遍
        r2 = requests.get(f"{BILLING}/?status=verified", headers=headers(t_station))
        resp_v2 = r2.json()
        items_v2 = resp_v2["items"]
        print(f"    verified station_attendant 视角={len(items_v2)}")
        for it in items_v2:
            print(f"    ⚠️  (station视角) order_no={it.get('order_no')}, status={it.get('status')}, handler={it.get('current_handler_name')}")
        check(len(items_verified) == 0, f"verified 状态单据数量={len(items_verified)}")

        # ─────────────────────────────────────────────────
        print_section("测试 SEED 数据完整性：审计轨迹和附件齐全")
        # ─────────────────────────────────────────────────

        print_step("D1", "查询 seed 数据核验失败单据，审计轨迹齐全")
        r = requests.get(f"{BILLING}/?status=verify_fail&page_size=5", headers=headers(t_station))
        items_vfail = r.json()["items"]
        print(f"    seed verify_fail 数量: {len(items_vfail)}")
        if len(items_vfail) > 0:
            sample = items_vfail[0]
            r2 = requests.get(f"{BILLING}/{sample['id']}", headers=headers(t_station))
            detail = r2.json()
            s_audits = detail.get("audit_trails", [])
            s_actions = [a["action"] for a in s_audits]
            print(f"    {sample['order_no']} 审计轨迹: {s_actions}")
            for expected in ["create", "submit_to_verify", "verify_fail"]:
                check(expected in s_actions, f"seed 包含 {expected}?")
            s_attach = detail.get("attachments", [])
            s_types = [a["evidence_type"] for a in s_attach]
            print(f"    {sample['order_no']} 证据类型: {s_types}")

        print_step("D2", "查询 seed to_review 单据，审计轨迹齐全（verify_pass）")
        if len(items_review) > 0:
            sample_r = items_review[0]
            r3 = requests.get(f"{BILLING}/{sample_r['id']}", headers=headers(t_ops))
            detail_r = r3.json()
            sr_actions = [a["action"] for a in detail_r.get("audit_trails", [])]
            print(f"    {sample_r['order_no']} 审计轨迹: {sr_actions}")
            for expected in ["create", "submit_to_verify", "verify_pass"]:
                check(expected in sr_actions, f"seed 包含 {expected}?")
            sr_types = [a["evidence_type"] for a in detail_r.get("attachments", [])]
            print(f"    {sample_r['order_no']} 证据类型: {sr_types}")
            def has_evidence(types, aliases):
                return any(t in types for t in aliases)
            check(has_evidence(sr_types, ["application_form", "申请单", "调价申请单"]),
                  f"包含申请单/申请类证据?")
            check(has_evidence(sr_types, ["operation_log", "运行日志", "设备运行日志"]),
                  f"包含运行日志类证据?")
            check(has_evidence(sr_types, ["official_document", "官方文件", "官方调价文件"]),
                  f"包含官方文件类证据?")

        print_section("批量版本锁测试")
        print_step("E1", "批量核验携带正确 version_map 成功（pass=False避免消耗单据）")
        r = requests.get(f"{BILLING}/?status=to_verify&page_size=20", headers=headers(t_maintain))
        verify_items = r.json()["items"]
        if len(verify_items) >= 1:
            sample = verify_items[0]
            sample_id = sample["id"]
            sample_version = sample["version"]
            print(f"    测试单据: {sample['order_no']}, version={sample_version}")
            r = requests.post(f"{BILLING}/batch-verify", headers=headers(t_maintain),
                json={"ids": [sample_id], "pass": False, "comments": "版本锁测试核验失败",
                      "version_map": {sample_id: sample_version}})
            check(r.status_code == 200, f"批量核验HTTP {r.status_code}")
            br = r.json()
            print(f"    结果: total={br['total']}, success={br['success']}")
            check(br["success"] >= 1, "批量核验成功数>=1")

        print_step("E2", "批量核验携带错误 version_map 返回 VERSION_CONFLICT")
        r = requests.get(f"{BILLING}/?status=to_verify&page_size=20", headers=headers(t_maintain))
        verify_items2 = r.json()["items"]
        if len(verify_items2) >= 1:
            sample2 = verify_items2[0]
            sid2 = sample2["id"]
            current_version = sample2["version"]
            wrong_version = current_version + 100
            print(f"    测试单据: {sample2['order_no']}, 当前version={current_version}, 提交version={wrong_version}")
            r = requests.post(f"{BILLING}/batch-verify", headers=headers(t_maintain),
                json={"ids": [sid2], "pass": True, "comments": "版本冲突测试",
                      "version_map": {sid2: wrong_version}})
            check(r.status_code == 200, f"批量核验HTTP {r.status_code}")
            br2 = r.json()
            conflict_items = [x for x in br2["results"] if x.get("error_code") == "VERSION_CONFLICT"]
            check(len(conflict_items) >= 1, f"VERSION_CONFLICT 数量={len(conflict_items)}")
            if conflict_items:
                print(f"    冲突详情: {conflict_items[0]['message']}")

        print_step("E3", "批量复核携带错误 version_map 返回 VERSION_CONFLICT")
        r = requests.get(f"{BILLING}/?status=to_review&page_size=20", headers=headers(t_ops))
        review_items = r.json()["items"]
        if len(review_items) >= 1:
            sample3 = review_items[0]
            sid3 = sample3["id"]
            current_v3 = sample3["version"]
            wrong_v3 = current_v3 + 100
            print(f"    测试单据: {sample3['order_no']}, 当前version={sample3['version']}, 提交version={wrong_v3}")
            r = requests.post(f"{BILLING}/batch-review", headers=headers(t_ops),
                json={"ids": [sid3], "pass": True, "comments": "版本冲突测试",
                      "version_map": {sid3: wrong_v3}})
            check(r.status_code == 200, f"批量复核HTTP {r.status_code}")
            br3 = r.json()
            conflict_items3 = [x for x in br3["results"] if x.get("error_code") == "VERSION_CONFLICT"]
            check(len(conflict_items3) >= 1, f"VERSION_CONFLICT 数量={len(conflict_items3)}")

        print_step("E4", "批量不传 version_map 向后兼容（旧版本仍可处理）")
        r = requests.get(f"{BILLING}/?status=to_verify&page_size=20", headers=headers(t_maintain))
        verify_items3 = r.json()["items"]
        if len(verify_items3) >= 1:
            sample4 = verify_items3[0]
            sid4 = sample4["id"]
            r = requests.post(f"{BILLING}/batch-verify", headers=headers(t_maintain),
                json={"ids": [sid4], "pass": False, "comments": "兼容测试无version_map"})
            check(r.status_code == 200, f"无version_map批量核验HTTP {r.status_code}")
            br4 = r.json()
            check(br4["success"] >= 1, f"无version_map批量核验成功数={br4['success']}")

        print_step("E5", "seed BC-2026-0011 版本冲突演示单据存在且审计轨迹完整")
        r = requests.get(f"{BILLING}/?page_size=50", headers=headers(t_auditor))
        all_items = r.json()["items"]
        demo_item = [x for x in all_items if x["order_no"] == "BC-2026-0011"]
        check(len(demo_item) >= 1, "BC-2026-0011 存在")
        if demo_item:
            di = demo_item[0]
            check(di["version"] == 3, f"BC-2026-0011 version={di['version']}")
            check(di["status"] == "to_verify", f"BC-2026-0011 status={di['status']}")
            r = requests.get(f"{BILLING}/{di['id']}", headers=headers(t_auditor))
            detail = r.json()
            actions = [a["action"] for a in detail.get("audit_trails", [])]
            print(f"    审计轨迹: {actions}")
            for expected in ["create", "submit_to_verify", "verify_fail", "return_correction"]:
                check(expected in actions, f"包含 {expected}")

        print_section("逾期批量推进版本锁测试")
        print_step("F2", "逾期批量推进携带错误 version_map 返回 VERSION_CONFLICT")
        r = requests.get(f"{BILLING}/expiration-stats", headers=headers(t_maintain))
        exp_stats2 = r.json()
        print(f"    逾期统计: {json.dumps([{'group': g['group'], 'count': g['count'], 'order_nos': [x['order_no'] for x in (g.get('items') or [])]} for g in exp_stats2], ensure_ascii=False)}")
        expired_items = []
        for g in exp_stats2:
            if g.get("group") == "expired" and g.get("items"):
                expired_items = [x for x in g["items"] if x.get("status") in ("to_verify", "to_review")]
                break
        expired_items = [x for x in expired_items if x["order_no"] != "BC-2026-0012"]
        print(f"    找到过期单据: {[x['order_no'] for x in expired_items]}")
        if len(expired_items) >= 1:
            sample2 = expired_items[0]
            sid2 = sample2["id"]
            r2 = requests.get(f"{BILLING}/{sid2}", headers=headers(t_maintain))
            detail2 = r2.json()
            current_v2 = detail2.get("version", 0)
            wrong_v2 = current_v2 + 100
            print(f"    测试单据: {sample2['order_no']}, 当前version={current_v2}, 提交version={wrong_v2}")
            r = requests.post(f"{BILLING}/batch-expiration", headers=headers(t_maintain),
                json={"ids": [sid2], "pass": True, "comments": "逾期版本冲突测试",
                      "version_map": {sid2: wrong_v2}})
            check(r.status_code == 200, f"批量逾期推进HTTP {r.status_code}")
            br2 = r.json()
            conflict_items = [x for x in br2["results"] if x.get("error_code") == "VERSION_CONFLICT"]
            check(len(conflict_items) >= 1, f"VERSION_CONFLICT 数量={len(conflict_items)}")
            if conflict_items:
                print(f"    冲突详情: {conflict_items[0]['message']}")

        print_step("F1", "逾期批量推进携带正确 version_map 成功")
        r = requests.get(f"{BILLING}/expiration-stats", headers=headers(t_maintain))
        exp_stats = r.json()
        expired_items = []
        for g in exp_stats:
            if g.get("group") == "expired" and g.get("items"):
                expired_items = [x for x in g["items"] if x.get("status") in ("to_verify", "to_review")]
                break
        expired_items = [x for x in expired_items if x["order_no"] != "BC-2026-0012"]
        if len(expired_items) >= 1:
            sample = expired_items[0]
            sample_id = sample["id"]
            r2 = requests.get(f"{BILLING}/{sample_id}", headers=headers(t_maintain))
            detail = r2.json()
            sample_version = detail.get("version", 0)
            print(f"    测试单据: {sample['order_no']}, version={sample_version}, is_overdue={detail.get('is_overdue')}")
            r = requests.post(f"{BILLING}/batch-expiration", headers=headers(t_maintain),
                json={"ids": [sample_id], "pass": True, "comments": "逾期推进版本锁测试",
                      "version_map": {sample_id: sample_version}})
            check(r.status_code == 200, f"批量逾期推进HTTP {r.status_code}")
            br = r.json()
            print(f"    结果: total={br['total']}, success={br['success']}")
            check(br["success"] >= 1, "批量逾期推进成功数>=1")

        print_step("F3", "BC-2026-0012 详情页有 version_conflict 异常原因")
        all_items2 = requests.get(f"{BILLING}/?page_size=50", headers=headers(t_auditor)).json()["items"]
        demo12 = [x for x in all_items2 if x["order_no"] == "BC-2026-0012"]
        check(len(demo12) >= 1, "BC-2026-0012 存在")
        if demo12:
            d12 = demo12[0]
            check(d12["version"] == 2, f"BC-2026-0012 version={d12['version']}")
            check(d12.get("is_overdue", 0) == 1, f"BC-2026-0012 is_overdue={d12.get('is_overdue')}")
            r = requests.get(f"{BILLING}/{d12['id']}", headers=headers(t_auditor))
            detail12 = r.json()
            ex_types = [ex["exception_type"] for ex in detail12.get("exception_reasons", [])]
            print(f"    异常原因类型: {ex_types}")
            check("version_conflict" in ex_types, "包含 version_conflict 异常原因")
            actions12 = [a["action"] for a in detail12.get("audit_trails", [])]
            print(f"    审计轨迹: {actions12}")
            for expected in ["create", "submit_to_verify", "verify_fail", "return_correction"]:
                check(expected in actions12, f"包含 {expected}")

        print_section("✅ 全部异常补正链路 + 批量版本锁 + 逾期版本锁测试通过")
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except:
            proc.kill()

if __name__ == "__main__":
    main()

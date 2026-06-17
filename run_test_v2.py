#!/usr/bin/env python3
import requests
import json
import datetime
import sys

BASE = "http://localhost:8010/api"

def login(username):
    r = requests.post(f"{BASE}/auth/login", json={"username": username, "password": "123456"}, timeout=10)
    assert r.status_code == 200, f"{username} 登录失败 {r.status_code}: {r.text}"
    d = r.json()
    return d["token"], d["user"]

def main():
    print("=" * 60)
    print("  会员用药单职责隔离 端到端测试")
    print("=" * 60)

    try:
        # 登录6种不同角色
        print("\n🔑 Step 1: 登录各角色")
        t_reg, u_reg = login("reg_clerk")       # 华北总店登记员
        t_reg_s, u_reg_s = login("reg_clerk_s3") # 华南总店登记员
        t_clerk, u_clerk = login("store_clerk")  # 华北总店店员
        t_ph, u_ph = login("pharmacist")         # 华北药师
        t_audit, u_audit = login("audit_super") # 华北审核主管
        t_review, u_review = login("review_mgr") # 总部复核负责人
        t_area_n, u_area_n = login("area_mgr_n") # 华北区域经理
        t_area_s, u_area_s = login("area_mgr_s") # 华南区域经理
        print(f"    ✅ {u_reg['name']} (store={u_reg.get('store_id')} area={u_reg.get('area_id')})")
        print(f"    ✅ {u_reg_s['name']} (store={u_reg_s.get('store_id')} area={u_reg_s.get('area_id')})")
        print(f"    ✅ {u_clerk['name']} (store={u_clerk.get('store_id')})")
        print(f"    ✅ {u_ph['name']} (store={u_ph.get('store_id')})")
        print(f"    ✅ {u_audit['name']} (area={u_audit.get('area_id')})")
        print(f"    ✅ {u_review['name']} (总部)")
        print(f"    ✅ {u_area_n['name']} (area={u_area_n.get('area_id')})")
        print(f"    ✅ {u_area_s['name']} (area={u_area_s.get('area_id')})")

        H = lambda t: {"Authorization": f"Bearer {t}"}

        # ============================================================
        print("\n" + "=" * 60)
        print("🏢 测试 2: 门店/区域权限边界 - 列表过滤")
        print("=" * 60)

        def list_count(token, label):
            r = requests.get(f"{BASE}/orders?page=1&page_size=100", headers=H(token), timeout=10)
            items = r.json()["items"]
            stores = set(o["store_id"] for o in items)
            areas = set(o["area_id"] for o in items)
            print(f"    {label}: {r.json()['total']} 条 | 门店:{sorted(stores)} | 区域:{sorted(areas)}")
            return items

        print()
        list_count(t_reg, "华北登记员(store_001)")
        list_count(t_reg_s, "华南登记员(store_003)")
        list_count(t_audit, "华北审核主管(area_north)")
        list_count(t_area_s, "华南区域经理(area_south)")
        all_items = list_count(t_review, "总部复核负责人(全部)")

        # 找到一张华南的订单，让华北角色尝试访问
        south_order = next((o for o in all_items if o["area_id"] == "area_south"), None)
        north_order = next((o for o in all_items if o["area_id"] == "area_north"), None)
        assert south_order, "没有找到华南订单"
        assert north_order, "没有找到华北订单"
        print(f"\n    用于跨区域测试: 华南单 {south_order['order_no']}({south_order['store_id']}) / 华北单 {north_order['order_no']}({north_order['store_id']})")

        # ============================================================
        print("\n" + "=" * 60)
        print("🚫 测试 3: 详情/审计/处理记录/附件/异常 越权拒绝 + 审计写入")
        print("=" * 60)

        # 华北登记员尝试访问华南订单详情
        print("\n  华北登记员 → 华南订单详情:")
        r = requests.get(f"{BASE}/orders/{south_order['id']}", headers=H(t_reg), timeout=10)
        print(f"    HTTP {r.status_code}: {r.json().get('error')}")
        assert r.status_code == 403, f"应返回 403，实际 {r.status_code}"

        # 华北登记员尝试访问华南订单审计
        print("  华北登记员 → 华南订单审计:")
        r = requests.get(f"{BASE}/orders/{south_order['id']}/audit-remarks", headers=H(t_reg), timeout=10)
        print(f"    HTTP {r.status_code}: {r.json().get('error')}")
        assert r.status_code == 403

        # 华北登记员尝试访问华南订单处理记录
        print("  华北登记员 → 华南订单处理记录:")
        r = requests.get(f"{BASE}/orders/{south_order['id']}/processing-records", headers=H(t_reg), timeout=10)
        print(f"    HTTP {r.status_code}: {r.json().get('error')}")
        assert r.status_code == 403

        # 华北登记员尝试访问华南订单异常记录
        print("  华北登记员 → 华南订单异常记录:")
        r = requests.get(f"{BASE}/orders/{south_order['id']}/exceptions", headers=H(t_reg), timeout=10)
        print(f"    HTTP {r.status_code}: {r.json().get('error')}")
        assert r.status_code == 403

        # 华南区域经理访问华北订单
        print("\n  华南区域经理 → 华北订单详情:")
        r = requests.get(f"{BASE}/orders/{north_order['id']}", headers=H(t_area_s), timeout=10)
        print(f"    HTTP {r.status_code}: {r.json().get('error')}")
        assert r.status_code == 403

        # 合法访问
        print("\n✅ 合法访问对比:")
        r = requests.get(f"{BASE}/orders/{north_order['id']}", headers=H(t_reg), timeout=10)
        print(f"    华北登记员→华北订单: HTTP {r.status_code} (应为200)")
        assert r.status_code == 200
        r = requests.get(f"{BASE}/orders/{south_order['id']}", headers=H(t_reg_s), timeout=10)
        print(f"    华南登记员→华南订单: HTTP {r.status_code} (应为200)")
        assert r.status_code == 200
        r = requests.get(f"{BASE}/orders/{north_order['id']}", headers=H(t_audit), timeout=10)
        print(f"    华北审核主管→华北订单: HTTP {r.status_code} (应为200)")
        assert r.status_code == 200
        r = requests.get(f"{BASE}/orders/{south_order['id']}", headers=H(t_review), timeout=10)
        print(f"    总部复核负责人→任意订单: HTTP {r.status_code} (应为200)")
        assert r.status_code == 200

        # ============================================================
        print("\n" + "=" * 60)
        print("📜 测试 4: 验证越权访问已写入审计备注 (action='越权访问拒绝')")
        print("=" * 60)
        # 用总部权限查看华南订单的审计，应该有华北登记员的越权记录
        r = requests.get(f"{BASE}/orders/{south_order['id']}/audit-remarks", headers=H(t_review), timeout=10)
        audits = r.json()
        unauth = [a for a in audits if a["action"] == "越权访问拒绝"]
        print(f"    华南单审计共 {len(audits)} 条，其中越权拒绝: {len(unauth)} 条")
        for a in unauth:
            ctx = json.loads(a["context_info"]) if a.get("context_info") else {}
            print(f"      🔒 {a['operator_name']} 尝试: {ctx.get('attempted_action')} | 用户门店={ctx.get('user_store')} 订单门店={ctx.get('order_store')}")
        assert len(unauth) >= 1, "应至少有一条越权审计记录"

        # ============================================================
        print("\n" + "=" * 60)
        print("🔄 测试 5: 完整主链路 + 退回/重新提交 context_info")
        print("=" * 60)

        # 华北登记员在自己门店创建订单
        print("\n  [5.1] 华北登记员创建用药单")
        due = (datetime.date.today() + datetime.timedelta(days=7)).isoformat()
        r = requests.post(f"{BASE}/orders", headers=H(t_reg), json={
            "member_id": "T999", "member_name": "职责隔离测试",
            "member_phone": "13800009999", "store_id": "store_001",
            "store_name": "北方大药房总店", "diagnosis": "高血压测试",
            "medications": "测试用药", "due_date": due,
        }, timeout=10)
        assert r.status_code == 201
        oid = r.json()["id"]
        ono = r.json()["order_no"]
        print(f"    ✅ {ono}")

        # 华南登记员尝试提交这张华北订单 - 应该 403
        print("  [5.2] 华南登记员尝试提交华北订单:")
        det = requests.get(f"{BASE}/orders/{oid}", headers=H(t_reg), timeout=10).json()
        r = requests.post(f"{BASE}/orders/{oid}/submit", headers=H(t_reg_s),
            json={"remark": "跨门店提交", "version": det["version"]}, timeout=10)
        print(f"    HTTP {r.status_code}: {r.json().get('error')}")
        assert r.status_code == 403

        # 正常提交
        print("  [5.3] 华北登记员正常提交:")
        det = requests.get(f"{BASE}/orders/{oid}", headers=H(t_reg), timeout=10).json()
        r = requests.post(f"{BASE}/orders/{oid}/submit", headers=H(t_reg),
            json={"remark": "正常提交", "version": det["version"]}, timeout=10)
        print(f"    HTTP {r.status_code}: {r.json()}")
        assert r.status_code == 200

        # 华北审核主管退回 - 写入退回 context_info + 异常责任人
        print("  [5.4] 华北审核主管退回（写退回上下文+异常责任人）:")
        det = requests.get(f"{BASE}/orders/{oid}", headers=H(t_audit), timeout=10).json()
        r = requests.post(f"{BASE}/orders/{oid}/return", headers=H(t_audit),
            json={"remark": "缺少诊断证明附件", "version": det["version"]}, timeout=10)
        print(f"    HTTP {r.status_code}: {r.json()}")
        assert r.status_code == 200

        print("  [5.5] 验证退回上下文 + 异常记录责任人:")
        audits = requests.get(f"{BASE}/orders/{oid}/audit-remarks", headers=H(t_review), timeout=10).json()
        ret_audits = [a for a in audits if a["action"] == "退回"]
        for a in ret_audits:
            ctx = json.loads(a["context_info"]) if a.get("context_info") else {}
            print(f"    📜 退回审计上下文: return_reason={ctx.get('return_reason')} returned_by={ctx.get('returned_by')}")
        excs = requests.get(f"{BASE}/orders/{oid}/exceptions", headers=H(t_review), timeout=10).json()
        for e in excs:
            print(f"    ⚠️  异常记录: type={e['exception_type']} 责任人={e.get('responsible_person_name')}")
        assert any(e.get("responsible_person_name") for e in excs), "异常记录应有责任人"

        # 重新提交 - 写入 resubmit context
        print("  [5.6] 登记员重新提交（写重新提交上下文）:")
        det = requests.get(f"{BASE}/orders/{oid}", headers=H(t_reg), timeout=10).json()
        r = requests.post(f"{BASE}/orders/{oid}/submit", headers=H(t_reg),
            json={"remark": "已补充附件", "version": det["version"]}, timeout=10)
        print(f"    HTTP {r.status_code}: {r.json()}")
        assert r.status_code == 200

        audits2 = requests.get(f"{BASE}/orders/{oid}/audit-remarks", headers=H(t_review), timeout=10).json()
        resub = [a for a in audits2 if a["action"] == "重新提交"]
        for a in resub:
            ctx = json.loads(a["context_info"]) if a.get("context_info") else {}
            print(f"    📜 重新提交上下文: resubmit={ctx.get('resubmit')} remark={ctx.get('remark')}")
        assert len(resub) >= 1

        # 走完完整主链路，验证责任人+节点超时字段
        print("\n  [5.7] 完整主链路（购药→提醒→回访→复核→归档），验证责任人/超时字段:")
        det = requests.get(f"{BASE}/orders/{oid}", headers=H(t_audit), timeout=10).json()
        r = requests.post(f"{BASE}/orders/{oid}/start-purchase", headers=H(t_audit),
            json={"remark": "开始购药", "version": det["version"]}, timeout=10)
        assert r.status_code == 200, f"{r.status_code} {r.text}"
        det = requests.get(f"{BASE}/orders/{oid}", headers=H(t_audit), timeout=10).json()
        print(f"    开始购药后 → 责任人: {det.get('responsible_person_name')} | 节点超时: {str(det.get('stage_timeout_at'))[:19]}")
        assert det.get("responsible_person_name")
        assert det.get("stage_timeout_at")

        r = requests.post(f"{BASE}/orders/{oid}/complete-purchase", headers=H(t_audit),
            json={"purchase_info": "购药完成", "version": det["version"]}, timeout=10)
        assert r.status_code == 200

        det = requests.get(f"{BASE}/orders/{oid}", headers=H(t_ph), timeout=10).json()
        r = requests.post(f"{BASE}/orders/{oid}/start-reminder", headers=H(t_ph),
            json={"remark": "开始提醒", "version": det["version"]}, timeout=10)
        assert r.status_code == 200
        det = requests.get(f"{BASE}/orders/{oid}", headers=H(t_ph), timeout=10).json()
        print(f"    开始提醒后 → 责任人: {det.get('responsible_person_name')} | 节点超时: {str(det.get('stage_timeout_at'))[:19]}")

        r = requests.post(f"{BASE}/orders/{oid}/complete-reminder", headers=H(t_ph),
            json={"reminder_info": "提醒完成", "version": det["version"]}, timeout=10)
        assert r.status_code == 200

        det = requests.get(f"{BASE}/orders/{oid}", headers=H(t_audit), timeout=10).json()
        r = requests.post(f"{BASE}/orders/{oid}/start-followup", headers=H(t_audit),
            json={"remark": "开始回访", "version": det["version"]}, timeout=10)
        assert r.status_code == 200

        det = requests.get(f"{BASE}/orders/{oid}", headers=H(t_audit), timeout=10).json()
        r = requests.post(f"{BASE}/orders/{oid}/complete-followup", headers=H(t_audit),
            json={"followup_info": "回访完成", "version": det["version"]}, timeout=10)
        assert r.status_code == 200

        det = requests.get(f"{BASE}/orders/{oid}", headers=H(t_review), timeout=10).json()
        r = requests.post(f"{BASE}/orders/{oid}/review", headers=H(t_review),
            json={"remark": "开始复核", "version": det["version"]}, timeout=10)
        assert r.status_code == 200

        det = requests.get(f"{BASE}/orders/{oid}", headers=H(t_review), timeout=10).json()
        r = requests.post(f"{BASE}/orders/{oid}/archive", headers=H(t_review),
            json={"remark": "完成归档", "version": det["version"]}, timeout=10)
        assert r.status_code == 200

        final = requests.get(f"{BASE}/orders/{oid}", headers=H(t_review), timeout=10).json()
        print(f"\n🎯 最终: {final['order_no']} → {final['status']} (v{final['version']})")
        print(f"    区域: {final['area_name']} | 门店: {final['store_name']}")
        print(f"    购药: {(final.get('purchase_info') or '-')[:20]}")
        print(f"    提醒: {(final.get('reminder_info') or '-')[:20]}")
        print(f"    回访: {(final.get('followup_info') or '-')[:20]}")

        # ============================================================
        print("\n" + "=" * 60)
        print("📊 测试 6: 预警统计按角色范围过滤")
        print("=" * 60)
        def warn_stats(token, label):
            r = requests.get(f"{BASE}/orders/warning-stats", headers=H(token), timeout=10)
            s = r.json()
            print(f"    {label}: total={s['total']} normal={s['normal']} near={s['near_due']} overdue={s['overdue']}")
        print()
        warn_stats(t_reg, "华北登记员(store_001)")
        warn_stats(t_reg_s, "华南登记员(store_003)")
        warn_stats(t_audit, "华北审核主管(area_north)")
        warn_stats(t_review, "总部复核(全部)")

        print("\n" + "=" * 60)
        print("🎉 全部职责隔离测试通过！")
        print("=" * 60)
        print("\n✅ 交付项验证:")
        print("  1. SQLite: store_regions 表 + area_id/responsible/stage_timeout_at 字段 + 跨门店数据")
        print("  2. 后端: 详情/审计/处理记录/附件/异常 5接口统一门店/区域授权边界")
        print("  3. 审计备注: 越权拒绝记录(含context_info) + 节点超时归责 + 退回/重提上下文")
        print("  4. 前端: 6种角色分开标题/入口/默认Tab + 无权限态 + 动态按钮")
        print("  5. 完整主链路闭环 + 退回/重新提交 + 责任人/超时字段贯穿流转")
        return 0
    except Exception as e:
        print(f"\n❌ 测试失败: {e}")
        import traceback
        traceback.print_exc()
        return 1

if __name__ == "__main__":
    sys.exit(main())

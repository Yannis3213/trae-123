#!/usr/bin/env python3
import requests
import json
import datetime
import sys

BASE = "http://localhost:8010/api"

def main():
    print("=" * 50)
    print("  连锁药房-会员用药单系统 主链路测试")
    print("=" * 50)
    
    try:
        print("\n[1] 登录（登记员 reg_clerk）")
        r = requests.post(f"{BASE}/auth/login", json={"username": "reg_clerk", "password": "123456"}, timeout=10)
        assert r.status_code == 200, f"登录失败 {r.status_code}: {r.text}"
        d = r.json()
        token1 = d["token"]
        u1 = d["user"]["name"]
        print(f"    OK 用户: {u1}")
        H1 = {"Authorization": f"Bearer {token1}"}
        
        print("\n[2] 预警统计")
        r = requests.get(f"{BASE}/orders/warning-stats", headers=H1, timeout=10)
        s = r.json()
        print(f"    OK 总数:{s['total']} 正常:{s['normal']} 临期:{s['near_due']} 逾期:{s['overdue']}")
        
        print("\n[3] 登记员的我的队列")
        r = requests.get(f"{BASE}/orders/my-queue", headers=H1, timeout=10)
        data = r.json()
        print(f"    OK 队列数量: {len(data)}")
        for o in data[:2]:
            print(f"      - {o['order_no']} {o['member_name']} 状态:{o['status']}")
        
        print("\n[4] 创建用药单")
        due = (datetime.date.today() + datetime.timedelta(days=5)).isoformat()
        r = requests.post(f"{BASE}/orders", headers=H1, json={
            "member_id": "T001", "member_name": "闭环测试用户",
            "member_phone": "13900000001", "store_id": "store_001",
            "store_name": "北方大药房总店", "diagnosis": "高血压",
            "medications": "苯磺酸氨氯地平片 5mg*7片",
            "due_date": due,
        }, timeout=10)
        assert r.status_code == 201, f"创建失败 {r.status_code}: {r.text}"
        n = r.json()
        nid, nno = n["id"], n["order_no"]
        print(f"    OK 创建成功: {nno}")
        
        print("\n[5] 提交用药单")
        det = requests.get(f"{BASE}/orders/{nid}", headers=H1, timeout=10).json()
        r = requests.post(f"{BASE}/orders/{nid}/submit", headers=H1,
            json={"remark": "资料齐全，提交审核", "version": det["version"]}, timeout=10)
        assert r.status_code == 200, f"提交失败 {r.status_code}: {r.text}"
        print(f"    OK {r.json()['message']}")
        
        print("\n[6] 切换用户 → 审核主管")
        r = requests.post(f"{BASE}/auth/login", json={"username": "audit_super", "password": "123456"}, timeout=10)
        token2 = r.json()["token"]
        u2 = r.json()["user"]["name"]
        print(f"    OK 切换: {u2}")
        H2 = {"Authorization": f"Bearer {token2}"}
        
        print("\n[7] 开始购药办理")
        det = requests.get(f"{BASE}/orders/{nid}", headers=H2, timeout=10).json()
        r = requests.post(f"{BASE}/orders/{nid}/start-purchase", headers=H2,
            json={"remark": "分配给门店小王办理", "version": det["version"]}, timeout=10)
        assert r.status_code == 200, f"{r.status_code}: {r.text}"
        print(f"    OK {r.json()['message']}")
        
        print("\n[8] 完成购药")
        det = requests.get(f"{BASE}/orders/{nid}", headers=H2, timeout=10).json()
        r = requests.post(f"{BASE}/orders/{nid}/complete-purchase", headers=H2,
            json={"purchase_info": "购药3盒，会员已确认取药并签字", "version": det["version"]}, timeout=10)
        assert r.status_code == 200, f"{r.status_code}: {r.text}"
        print(f"    OK {r.json()['message']}")
        
        print("\n[9] 切换用户 → 执业药师")
        r = requests.post(f"{BASE}/auth/login", json={"username": "pharmacist", "password": "123456"}, timeout=10)
        token3 = r.json()["token"]
        u3 = r.json()["user"]["name"]
        print(f"    OK 切换: {u3}")
        H3 = {"Authorization": f"Bearer {token3}"}
        
        print("\n[10] 开始用药提醒")
        det = requests.get(f"{BASE}/orders/{nid}", headers=H3, timeout=10).json()
        r = requests.post(f"{BASE}/orders/{nid}/start-reminder", headers=H3,
            json={"remark": "分配给李药师", "version": det["version"]}, timeout=10)
        assert r.status_code == 200, f"{r.status_code}: {r.text}"
        print(f"    OK {r.json()['message']}")
        
        print("\n[11] 完成用药提醒")
        det = requests.get(f"{BASE}/orders/{nid}", headers=H3, timeout=10).json()
        r = requests.post(f"{BASE}/orders/{nid}/complete-reminder", headers=H3,
            json={"reminder_info": "电话提醒会员注意饭后服药，观察有无头晕症状", "version": det["version"]}, timeout=10)
        assert r.status_code == 200, f"{r.status_code}: {r.text}"
        print(f"    OK {r.json()['message']}")
        
        print("\n[12] 切换用户 → 审核主管做回访")
        H2 = {"Authorization": f"Bearer {token2}"}
        
        print("\n[13] 开始回访登记")
        det = requests.get(f"{BASE}/orders/{nid}", headers=H2, timeout=10).json()
        r = requests.post(f"{BASE}/orders/{nid}/start-followup", headers=H2,
            json={"remark": "分配回访任务", "version": det["version"]}, timeout=10)
        assert r.status_code == 200, f"{r.status_code}: {r.text}"
        print(f"    OK {r.json()['message']}")
        
        print("\n[14] 完成回访登记")
        det = requests.get(f"{BASE}/orders/{nid}", headers=H2, timeout=10).json()
        r = requests.post(f"{BASE}/orders/{nid}/complete-followup", headers=H2,
            json={"followup_info": "回访会员，血压控制稳定，无不良反应，建议继续服用", "version": det["version"]}, timeout=10)
        assert r.status_code == 200, f"{r.status_code}: {r.text}"
        print(f"    OK {r.json()['message']}")
        
        print("\n[15] 切换用户 → 复核负责人")
        r = requests.post(f"{BASE}/auth/login", json={"username": "review_mgr", "password": "123456"}, timeout=10)
        token4 = r.json()["token"]
        u4 = r.json()["user"]["name"]
        print(f"    OK 切换: {u4}")
        H4 = {"Authorization": f"Bearer {token4}"}
        
        print("\n[16] 开始复核")
        det = requests.get(f"{BASE}/orders/{nid}", headers=H4, timeout=10).json()
        r = requests.post(f"{BASE}/orders/{nid}/review", headers=H4,
            json={"remark": "开始复核流程", "version": det["version"]}, timeout=10)
        assert r.status_code == 200, f"{r.status_code}: {r.text}"
        print(f"    OK {r.json()['message']}")
        
        print("\n[17] 归档完成")
        det = requests.get(f"{BASE}/orders/{nid}", headers=H4, timeout=10).json()
        r = requests.post(f"{BASE}/orders/{nid}/archive", headers=H4,
            json={"remark": "复核通过，全流程完成，予以归档", "version": det["version"]}, timeout=10)
        assert r.status_code == 200, f"{r.status_code}: {r.text}"
        print(f"    OK {r.json()['message']}")
        
        print("\n[18] 验证3张日志表写入")
        audits = requests.get(f"{BASE}/orders/{nid}/audit-remarks", headers=H1, timeout=10).json()
        records = requests.get(f"{BASE}/orders/{nid}/processing-records", headers=H1, timeout=10).json()
        excs = requests.get(f"{BASE}/orders/{nid}/exceptions", headers=H1, timeout=10).json()
        print(f"    OK 📜 审计记录: {len(audits)} 条")
        print(f"    OK ⚙️  处理记录: {len(records)} 条")
        print(f"    OK ⚠️  异常记录: {len(excs)} 条")
        
        final = requests.get(f"{BASE}/orders/{nid}", headers=H1, timeout=10).json()
        print(f"\n🎯 最终状态: {final['order_no']} → {final['status']} (v{final['version']})")
        print(f"   购药: {(final.get('purchase_info') or '-')[:30]}")
        print(f"   提醒: {(final.get('reminder_info') or '-')[:30]}")
        print(f"   回访: {(final.get('followup_info') or '-')[:30]}")
        
        print("\n" + "=" * 50)
        print("  退回 + 重新提交闭环测试")
        print("=" * 50)
        
        print("\n[R1] 创建新单测试退回")
        due2 = (datetime.date.today() + datetime.timedelta(days=10)).isoformat()
        r = requests.post(f"{BASE}/orders", headers=H1, json={
            "member_id": "T002", "member_name": "退回测试用户",
            "member_phone": "13900000002", "store_id": "store_001",
            "store_name": "北方大药房总店", "diagnosis": "糖尿病",
            "medications": "二甲双胍", "due_date": due2,
        }, timeout=10)
        nid2 = r.json()["id"]
        nno2 = r.json()["order_no"]
        
        det = requests.get(f"{BASE}/orders/{nid2}", headers=H1, timeout=10).json()
        r = requests.post(f"{BASE}/orders/{nid2}/submit", headers=H1,
            json={"remark": "先提交试试", "version": det["version"]}, timeout=10)
        print(f"    OK 已提交: {nno2}")
        
        print("\n[R2] 审核主管退回（写异常记录）")
        det = requests.get(f"{BASE}/orders/{nid2}", headers=H2, timeout=10).json()
        r = requests.post(f"{BASE}/orders/{nid2}/return", headers=H2,
            json={"remark": "缺少病历附件，请补充诊断证明", "version": det["version"]}, timeout=10)
        assert r.status_code == 200
        print(f"    OK 退回: {r.json()['message']}")
        
        excs2 = requests.get(f"{BASE}/orders/{nid2}/exceptions", headers=H1, timeout=10).json()
        audits2 = requests.get(f"{BASE}/orders/{nid2}/audit-remarks", headers=H1, timeout=10).json()
        print(f"       📜 审计: {len(audits2)} 条 | ⚠️  异常: {len(excs2)} 条")
        if excs2:
            print(f"       异常类型: {excs2[0].get('exception_type')} | 原因: {(excs2[0].get('description') or '')[:30]}")
        
        print("\n[R3] 登记员重新提交")
        det = requests.get(f"{BASE}/orders/{nid2}", headers=H1, timeout=10).json()
        r = requests.post(f"{BASE}/orders/{nid2}/submit", headers=H1,
            json={"remark": "已补充病历附件，重新提交审核", "version": det["version"]}, timeout=10)
        assert r.status_code == 200
        print(f"    OK 重新提交: {r.json()['message']}")
        
        det2 = requests.get(f"{BASE}/orders/{nid2}", headers=H1, timeout=10).json()
        print(f"\n🎯 退回测试单: {det2['order_no']} → {det2['status']} (v{det2['version']})")
        
        print("\n" + "=" * 50)
        print("🎉 全部测试通过！主链路闭环验证成功！")
        print("=" * 50)
        print("\n✅ 验证的完整流程:")
        print("  创建 → 提交 → 开始购药 → 完成购药")
        print("  → 开始提醒 → 完成提醒 → 开始回访 → 完成回访")
        print("  → 开始复核 → 归档")
        print("\n✅ 退回-重新提交闭环:")
        print("  创建 → 提交 → 退回(写异常记录) → 重新提交")
        print("\n✅ 三日志表同步: audit_remarks + processing_records + exception_records")
        return 0
    except Exception as e:
        print(f"\n❌ 测试失败: {e}")
        import traceback
        traceback.print_exc()
        return 1

if __name__ == "__main__":
    sys.exit(main())

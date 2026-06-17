#!/usr/bin/env python3
import requests, json

BASE = "http://127.0.0.1:8006/api"

def login(u, p):
    r = requests.post(f"{BASE}/login", json={"username":u,"password":p})
    return r.json()["token"]

def h(t): return {"Authorization": f"Bearer {t}"}

t_clerk = login("clerk", "123456")
t_super = login("supervisor", "123456")
t_review = login("reviewer", "123456")

print("=" * 70)
print("【1】列表页：批量批次信息验证")
print("=" * 70)
regs = requests.get(f"{BASE}/registrations", headers=h(t_super)).json()["data"]
print(f"  共 {len(regs)} 条报名单")
for reg in regs:
    print(f"\n  📋 {reg['registration_no']} - {reg['event_name']}")
    print(f"     状态: {reg['status']} | 业务线: {reg['current_line']}")
    print(f"     处理人: {reg['current_handler_name']}")
    print(f"     证据数: {reg['evidence_count']}")
    bi = reg.get("batch_info")
    if bi:
        print(f"     🏷️  批次: {bi.get('batch_no')}")
        print(f"        批次状态: {bi.get('batch_status')} → {bi.get('batch_status_label')}")
        print(f"        进度: {bi.get('success_count')}成功/{bi.get('fail_count')}失败/共{bi.get('total_count')}")
        print(f"        本条结果: {'✅ 成功' if bi.get('item_success') else '❌ 失败'}")
        if bi.get('error_message'):
            print(f"        失败原因: {bi.get('error_message')}")
        if bi.get('exception_reason'):
            print(f"        批量异常: {bi.get('exception_reason')}")
        print(f"        处理人: {bi.get('operator_name')} | 备注: {bi.get('remark','')[:20]}")
    elif reg.get("batch_processed"):
        print(f"     ⚠️  batch_processed=true 但 batch_info 为空！")

print("\n" + "=" * 70)
print("【2】一致性验证：BM202406001/002/004 批量结果 ↔ 报名单状态 ↔ 审计轨迹")
print("=" * 70)

targets = ["BM202406001", "BM202406002", "BM202406004"]
for no in targets:
    rid = [x["id"] for x in regs if x["registration_no"] == no][0]
    reg_info = next(x for x in regs if x["registration_no"] == no)
    d = requests.get(f"{BASE}/registrations/{rid}", headers=h(t_super)).json()
    bi = reg_info.get("batch_info")

    print(f"\n  ┌─ {no} ──────────────────────────────")
    print(f"  │ 报名单状态: {reg_info['status']} (业务线: {reg_info['current_line']})")
    print(f"  │ 处理人: {reg_info['current_handler_name']}")
    print(f"  │ 证据计数: {reg_info['evidence_count']}")
    if bi:
        print(f"  │ 批次状态: {bi.get('batch_status_label')} 本条: {'✅' if bi.get('item_success') else '❌'}")
    
    print(f"  │")
    batch_res = d.get("batch_results", [])
    for br in batch_res:
        print(f"  │ 批量结果: {br.get('batch_operation_no')}")
        print(f"  │   动作: {br.get('action')} | 批次状态: {br.get('status')}")
        print(f"  │   进度: {br.get('success_count')}/{br.get('total_count')} 本条: {'✅成功' if br.get('success') else '❌失败'}")
        if br.get("error_message"):
            print(f"  │   失败原因: {br.get('error_message')}")
        if br.get("exception_reason"):
            print(f"  │   批量异常: {br.get('exception_reason')}")
        bevs = br.get("batch_evidence", [])
        evs = br.get("evidence_files", [])
        print(f"  │   证据: 批量({len(bevs)}条) 本条({len(evs)}条)")
        for ef in bevs:
            print(f"  │     📎 批量: {ef.get('file_name') or ef.get('name')}")
        for ef in evs:
            print(f"  │     📎 本条: {ef.get('file_name') or ef.get('name')}")
    
    print(f"  │")
    audits = d.get("audit_logs", [])
    batch_audits = [x for x in audits if "批量" in x.get("action", "")]
    print(f"  │ 审计轨迹(批量): {len(batch_audits)} 条")
    for a in batch_audits:
        print(f"  │   📋 {a.get('action')}")
        print(f"  │      状态: {a.get('from_status')} → {a.get('to_status')}")
        if a.get("exception_reason"):
            print(f"  │      异常: {a.get('exception_reason')}")
        if a.get("evidence_files"):
            print(f"  │      证据: {len(a.get('evidence_files',[]))} 条")
    
    # 一致性校验
    all_ok = True
    if bi:
        if bi.get("item_success"):
            if reg_info["status"] != "processing" or reg_info["current_line"] != "verification":
                print(f"  │ ❌ 失败: 批量成功但状态未到处理中/核验线")
                all_ok = False
            if reg_info["current_handler_name"] != "李主管":
                print(f"  │ ❌ 失败: 批量成功但处理人未更新")
                all_ok = False
            if not reg_info["batch_processed"]:
                print(f"  │ ❌ 失败: 批量成功但batch_processed=false")
                all_ok = False
            if not any(br.get("success") for br in batch_res):
                print(f"  │ ❌ 失败: 列表显示成功但详情batch_result未找到成功记录")
                all_ok = False
        else:
            if reg_info["status"] != d.get("registration", {}).get("status"):
                print(f"  │ ❌ 失败: 批量失败但状态发生了变化")
                all_ok = False
    
    if all_ok:
        print(f"  │ ✅ 一致性: OK")

print("\n" + "=" * 70)
print("【3】前端显示预览")
print("=" * 70)
print("  列表页将显示:")
for reg in regs:
    bi = reg.get("batch_info")
    if bi:
        prefix = "✅" if bi.get("item_success") else "❌"
        label = bi.get("batch_status_label")
        badge = f"[{prefix} 批量{label}]"
        err = f" ❌{bi.get('error_message','')[:15]}" if bi.get("error_message") else ""
        print(f"    {reg['registration_no']} {badge} {reg['status']}{err}")
    else:
        print(f"    {reg['registration_no']} [无批次] {reg['status']}")

print("\n✅ 全部验证完成")

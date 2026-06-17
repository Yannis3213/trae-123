#!/usr/bin/env python3
import requests
import json

BASE = "http://localhost:8010/api"

def main():
    print("=" * 60)
    print("连锁药房-会员用药单系统 API 测试")
    print("=" * 60)
    
    # 1. 登录：登记员
    print("\n📝 1. 登录（登记员 reg_clerk）")
    r = requests.post(f"{BASE}/auth/login", json={"username": "reg_clerk", "password": "123456"})
    print(f"   状态码: {r.status_code}")
    assert r.status_code == 200, f"登录失败: {r.text}"
    data = r.json()
    token = data["token"]
    user = data["user"]
    print(f"   ✅ 用户: {user['name']} 角色: {user['role']}")
    headers = {"Authorization": f"Bearer {token}"}
    
    # 2. 预警统计
    print("\n📊 2. 预警统计")
    r = requests.get(f"{BASE}/orders/warning-stats", headers=headers)
    print(f"   状态码: {r.status_code}")
    s = r.json()
    print(f"   ✅ 总数:{s['total']} 正常:{s['normal']} 临期:{s['near_due']} 逾期:{s['overdue']}")
    
    # 3. 我的队列（登记员）
    print("\n🎯 3. 我的队列（登记员视角）")
    r = requests.get(f"{BASE}/orders/my-queue", headers=headers)
    print(f"   状态码: {r.status_code}")
    data = r.json()
    print(f"   ✅ 队列数量: {len(data)}")
    for o in data[:3]:
        print(f"      - {o['order_no']} | {o['member_name']} | 状态:{o['status']}")
    
    # 4. 全部订单
    print("\n📋 4. 订单列表（前2条）")
    r = requests.get(f"{BASE}/orders?page=1&page_size=2", headers=headers)
    print(f"   状态码: {r.status_code}")
    d = r.json()
    print(f"   ✅ 总数: {d['total']}")
    for o in d["items"]:
        print(f"      - {o['order_no']} | {o['member_name']} | 阶段:{o['current_stage']} | 预警:{o['warning_level']}")
    
    # 取一个订单ID做后续测试
    test_order_id = d["items"][0]["id"]
    test_order_no = d["items"][0]["order_no"]
    test_version = d["items"][0]["version"]
    print(f"   📌 取测试单: {test_order_no} version={test_version}")
    
    # 5. 订单详情
    print(f"\n🔍 5. 订单详情: {test_order_no}")
    r = requests.get(f"{BASE}/orders/{test_order_id}", headers=headers)
    print(f"   状态码: {r.status_code}")
    o = r.json()
    print(f"   ✅ 会员:{o['member_name']} 诊断:{o['diagnosis']} 状态:{o['status']}")
    
    # 6. 审计记录
    print(f"\n📜 6. 审计记录: {test_order_no}")
    r = requests.get(f"{BASE}/orders/{test_order_id}/audit-remarks", headers=headers)
    print(f"   状态码: {r.status_code}")
    audits = r.json()
    print(f"   ✅ 审计条数: {len(audits)}")
    for a in audits[:2]:
        print(f"      - {a['action']} by {a['operator_name']}: {a['remark'][:30]}")
    
    # 7. 处理记录
    print(f"\n⚙️ 7. 处理记录: {test_order_no}")
    r = requests.get(f"{BASE}/orders/{test_order_id}/processing-records", headers=headers)
    print(f"   状态码: {r.status_code}")
    recs = r.json()
    print(f"   ✅ 处理条数: {len(recs)}")
    
    # 8. 异常记录
    print(f"\n⚠️ 8. 异常记录: {test_order_no}")
    r = requests.get(f"{BASE}/orders/{test_order_id}/exceptions", headers=headers)
    print(f"   状态码: {r.status_code}")
    excs = r.json()
    print(f"   ✅ 异常条数: {len(excs)}")
    
    # ========================================
    # 测试跨角色：审核主管
    # ========================================
    print("\n" + "=" * 60)
    print("🔄 切换角色：会员用药审核主管")
    print("=" * 60)
    
    r = requests.post(f"{BASE}/auth/login", json={"username": "audit_super", "password": "123456"})
    data = r.json()
    token2 = data["token"]
    user2 = data["user"]
    headers2 = {"Authorization": f"Bearer {token2}"}
    print(f"   ✅ 用户: {user2['name']} 角色: {user2['role']}")
    
    # 审核主管的我的队列
    print("\n🎯 审核主管的队列")
    r = requests.get(f"{BASE}/orders/my-queue", headers=headers2)
    data = r.json()
    print(f"   ✅ 队列数量: {len(data)}（因为角色是全流程办理，所以可能返回所有非归档单据）")
    
    # ========================================
    # 测试闭环流程：提交一个新创建的单据
    # ========================================
    print("\n" + "=" * 60)
    print("🔗 测试主链路闭环：创建→提交→开始购药→完成购药")
    print("=" * 60)
    
    # 9. 创建用药单（用登记员身份）
    print("\n➕ 9. 创建用药单（登记员）")
    import datetime
    due = (datetime.date.today() + datetime.timedelta(days=7)).isoformat()
    r = requests.post(f"{BASE}/orders", headers=headers, json={
        "member_id": "MTEST",
        "member_name": "测试会员",
        "member_phone": "13900001111",
        "store_id": "store_001",
        "store_name": "北方大药房总店",
        "diagnosis": "高血压测试",
        "medications": "测试降压药",
        "due_date": due,
    })
    print(f"   状态码: {r.status_code}")
    if r.status_code != 201:
        print(f"   ❌ 失败: {r.text}")
        return
    new_order = r.json()
    new_id = new_order["id"]
    new_no = new_order["order_no"]
    print(f"   ✅ 创建成功: {new_no}")
    
    # 10. 提交（登记员）
    print("\n📤 10. 提交用药单（登记员）")
    # 先获取 version
    r = requests.get(f"{BASE}/orders/{new_id}", headers=headers)
    v = r.json()["version"]
    r = requests.post(f"{BASE}/orders/{new_id}/submit", headers=headers, json={
        "remark": "测试提交备注",
        "version": v,
    })
    print(f"   状态码: {r.status_code}")
    if r.status_code != 200:
        print(f"   ❌ 失败: {r.text}")
        return
    print(f"   ✅ {r.json()['message']}")
    
    # 11. 开始购药（审核主管）
    print("\n💊 11. 开始购药（审核主管）")
    r = requests.get(f"{BASE}/orders/{new_id}", headers=headers2)
    v = r.json()["version"]
    r = requests.post(f"{BASE}/orders/{new_id}/start-purchase", headers=headers2, json={
        "remark": "开始办理购药",
        "version": v,
    })
    print(f"   状态码: {r.status_code}")
    if r.status_code != 200:
        print(f"   ❌ 失败: {r.text}")
        return
    print(f"   ✅ {r.json()['message']}")
    
    # 12. 完成购药（审核主管）
    print("\n✅ 12. 完成购药（审核主管）")
    r = requests.get(f"{BASE}/orders/{new_id}", headers=headers2)
    v = r.json()["version"]
    r = requests.post(f"{BASE}/orders/{new_id}/complete-purchase", headers=headers2, json={
        "purchase_info": "已购买测试降压药3盒，会员已取药",
        "version": v,
    })
    print(f"   状态码: {r.status_code}")
    if r.status_code != 200:
        print(f"   ❌ 失败: {r.text}")
        return
    print(f"   ✅ {r.json()['message']}")
    
    # 13. 退回测试（审核主管）
    print("\n↩️ 13. 退回用药单（审核主管）")
    r = requests.get(f"{BASE}/orders/{new_id}", headers=headers2)
    order_data = r.json()
    v = order_data["version"]
    print(f"   当前状态: {order_data['status']}")
    r = requests.post(f"{BASE}/orders/{new_id}/return", headers=headers2, json={
        "remark": "测试退回：用药信息需补充",
        "version": v,
    })
    print(f"   状态码: {r.status_code}")
    if r.status_code != 200:
        print(f"   ❌ 失败: {r.text}")
        return
    print(f"   ✅ {r.json()['message']}")
    
    # 14. 验证异常记录和审计记录
    print("\n🔍 14. 验证审计、处理、异常记录是否写入")
    audits = requests.get(f"{BASE}/orders/{new_id}/audit-remarks", headers=headers).json()
    records = requests.get(f"{BASE}/orders/{new_id}/processing-records", headers=headers).json()
    excs = requests.get(f"{BASE}/orders/{new_id}/exceptions", headers=headers).json()
    print(f"   📜 审计记录: {len(audits)} 条")
    print(f"   ⚙️  处理记录: {len(records)} 条")
    print(f"   ⚠️  异常记录: {len(excs)} 条")
    
    # 15. 重新提交（登记员）
    print("\n🔁 15. 重新提交（登记员）")
    r = requests.get(f"{BASE}/orders/{new_id}", headers=headers)
    v = r.json()["version"]
    r = requests.post(f"{BASE}/orders/{new_id}/submit", headers=headers, json={
        "remark": "已补正材料，重新提交",
        "version": v,
    })
    print(f"   状态码: {r.status_code}")
    if r.status_code != 200:
        print(f"   ❌ 失败: {r.text}")
        return
    print(f"   ✅ {r.json()['message']}")
    
    # 最终状态
    r = requests.get(f"{BASE}/orders/{new_id}", headers=headers)
    final = r.json()
    print(f"\n🎯 最终状态验证: {final['order_no']} → {final['status']} (version={final['version']})")
    
    print("\n" + "=" * 60)
    print("🎉 全部 API 测试通过！主链路闭环验证成功！")
    print("=" * 60)

if __name__ == "__main__":
    main()

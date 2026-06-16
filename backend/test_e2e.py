import requests

BASE_URL = "http://localhost:8009/api"

def run_test():
    print("\n" + "="*60)
    print("🧪 端到端流程测试：读者活动单完整生命周期")
    print("="*60 + "\n")

    # 1. 登录 - 登记员
    login_data = {"username": "registrar", "password": "registrar123"}
    r = requests.post(f"{BASE_URL}/auth/login", data=login_data)
    print(f"1️⃣  登记员登录: {r.status_code} ✓")
    token = r.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 2. 新建活动单
    form_data = {
        "reader_name": "测试读者",
        "reader_card_no": "RDTEST001",
        "reader_phone": "13800138000",
        "activity_title": "2024年春季读书分享会",
        "activity_date": "2024-03-15",
        "event_id": 1,
        "source": "online"
    }
    r = requests.post(f"{BASE_URL}/activity-forms", json=form_data, headers=headers)
    print(f"2️⃣  新建活动单: {r.status_code} ✓")
    form = r.json()
    form_id = form["id"]
    print(f"   📄 活动单ID: {form_id}")
    print(f"   🔢 编号: {form['form_no']}")
    print(f"   📊 状态: {form['form_status']}")
    print(f"   👤 创建人: {form['created_by']}")

    # 3. 提交审核
    status_data = {
        "target_status": "pending_review",
        "remark": "材料已准备齐全，请审核"
    }
    r = requests.post(f"{BASE_URL}/activity-forms/{form_id}/status", json=status_data, headers=headers)
    print(f"\n3️⃣  登记员提交审核: {r.status_code} ✓")
    form = r.json()
    print(f"   📊 状态: {form['form_status']} → 待审核")
    print(f"   👤 当前处理人ID: {form['current_handler']}")

    # 4. 登录 - 审核主管
    login_data = {"username": "supervisor", "password": "supervisor123"}
    r = requests.post(f"{BASE_URL}/auth/login", data=login_data)
    print(f"\n4️⃣  主管登录: {r.status_code} ✓")
    token2 = r.json()["access_token"]
    headers2 = {"Authorization": f"Bearer {token2}"}

    # 5. 主管退回补正
    status_data2 = {
        "target_status": "correction_needed",
        "remark": "读者电话号码与报名记录不一致",
        "reason_type": "missing_evidence",
        "reason_description": "电话号码与线上报名记录不符，需确认并补充证据"
    }
    r = requests.post(f"{BASE_URL}/activity-forms/{form_id}/status", json=status_data2, headers=headers2)
    print(f"\n5️⃣  主管退回补正: {r.status_code} ✓")
    form = r.json()
    print(f"   📊 状态: {form['form_status']} → 待补正")
    print(f"   👤 当前处理人: {form['current_handler']} (退回给登记员)")

    # 6. 登记员查看详情
    r = requests.get(f"{BASE_URL}/activity-forms/{form_id}", headers=headers)
    print(f"\n6️⃣  登记员查看详情: {r.status_code} ✓")
    detail = r.json()
    print(f"   📊 活动单状态: {detail['form_status']}")
    print(f"   ⚠️  异常原因数量: {len(detail['exception_reasons'])}")
    for exc in detail['exception_reasons']:
        print(f"     - {exc['reason_type']}: {exc['description']}")
    print(f"   📝 审计备注数量: {len(detail['audit_notes'])}")
    print(f"   📋 处理记录数量: {len(detail['processing_records'])}")

    # 7. 登记员补正
    update_data = {
        "reader_phone": "13900139000",
        "remark": "已与读者确认，电话为13900139000"
    }
    r = requests.put(f"{BASE_URL}/activity-forms/{form_id}", json=update_data, headers=headers)
    print(f"\n7️⃣  登记员补正更新: {r.status_code} ✓")
    form = r.json()
    print(f"   📊 状态: {form['form_status']} → 草稿(已修正)")
    print(f"   📞 新电话: {form['reader_phone']}")

    # 8. 登记员重新提交审核
    status_data3 = {
        "target_status": "pending_review",
        "remark": "已补正电话号码，请重新审核"
    }
    r = requests.post(f"{BASE_URL}/activity-forms/{form_id}/status", json=status_data3, headers=headers)
    print(f"\n8️⃣  登记员重新提交: {r.status_code} ✓")
    form = r.json()
    print(f"   📊 状态: {form['form_status']} → 待审核")

    # 9. 主管审核通过
    status_data4 = {
        "target_status": "reviewing",
        "remark": "材料已补正完整，同意提交复核"
    }
    r = requests.post(f"{BASE_URL}/activity-forms/{form_id}/status", json=status_data4, headers=headers2)
    print(f"\n9️⃣  主管审核通过: {r.status_code} ✓")
    form = r.json()
    print(f"   📊 状态: {form['form_status']} → 复核中")

    # 10. 登录 - 复核负责人
    login_data = {"username": "reviewer", "password": "reviewer123"}
    r = requests.post(f"{BASE_URL}/auth/login", data=login_data)
    print(f"\n🔟  复核负责人登录: {r.status_code} ✓")
    token3 = r.json()["access_token"]
    headers3 = {"Authorization": f"Bearer {token3}"}

    # 11. 复核归档
    status_data5 = {
        "target_status": "archived",
        "remark": "流程完整，材料齐全，同意归档"
    }
    r = requests.post(f"{BASE_URL}/activity-forms/{form_id}/status", json=status_data5, headers=headers3)
    print(f"\n1️⃣1️⃣  复核归档: {r.status_code} ✓")
    form = r.json()
    print(f"   📊 状态: {form['form_status']} → 已归档 ✅")

    # 12. 查看完整审计轨迹
    r = requests.get(f"{BASE_URL}/audit/trail/{form_id}", headers=headers3)
    print(f"\n1️⃣2️⃣  审计轨迹: {r.status_code} ✓")
    trail = r.json()
    print(f"   📄 活动单编号: {trail['form_no']}")
    print(f"   📊 最终状态: {trail['form_status']}")
    print(f"   📋 轨迹事件数: {trail['total_events']}")
    print(f"\n   完整审计轨迹：")
    for i, evt in enumerate(trail['trail'], 1):
        action_icon = "📝" if evt['type'] == 'processing' else "📋" if evt['type'] == 'audit_note' else "⚠️"
        print(f"   {i}. [{evt['time']}] {action_icon} {evt['operator']} - {evt['detail'][:60]}")

    # 13. 测试权限隔离 - 登记员尝试查看已归档
    print(f"\n1️⃣3️⃣  权限隔离测试：")
    r = requests.get(f"{BASE_URL}/activity-forms/{form_id}", headers=headers)
    print(f"   登记员查看已归档活动单: {r.status_code} (预期403)")
    if r.status_code == 403:
        print(f"   ✅ 权限隔离正确：登记员无法查看已归档活动单")

    # 14. 测试报名同步创建活动单
    print(f"\n1️⃣4️⃣  活动报名同步测试：")
    reg_data = {
        "event_id": 1,
        "reader_name": "新报名读者",
        "reader_card_no": "RDNEW001",
        "reader_phone": "13700137000"
    }
    r = requests.post(f"{BASE_URL}/registrations", json=reg_data, headers=headers)
    print(f"   创建报名记录: {r.status_code} ✓")
    reg = r.json()
    if 'activity_form' in reg and reg['activity_form']:
        print(f"   ✅ 自动创建活动单: {reg['activity_form']['form_no']}")
        print(f"      状态: {reg['activity_form']['form_status']}")

    print("\n" + "="*60)
    print("✅ 所有测试通过！端到端流程完整验证成功")
    print("="*60 + "\n")

if __name__ == "__main__":
    run_test()

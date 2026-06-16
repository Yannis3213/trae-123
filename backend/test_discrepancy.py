import json
import sys

BASE_URL = "http://localhost:8009/api"


def test_login(session, username, password):
    print(f"\n=== 测试登录: {username} ===")
    resp = session.post(
        f"{BASE_URL}/auth/login",
        data={"username": username, "password": password},
        headers={"Content-Type": "application/x-www-form-urlencoded"},
    )
    print(f"  状态码: {resp.status_code}")
    if resp.status_code == 200:
        data = resp.json()
        token = data["access_token"]
        session.headers.update({"Authorization": f"Bearer {token}"})
        print(f"  ✓ 登录成功，用户: {data['user']['real_name']}")
        return True
    else:
        print(f"  ✗ 登录失败: {resp.text}")
        return False


def test_get_form_detail(session, form_id, expect_discrepancies=True):
    print(f"\n=== 测试获取活动单详情 #{form_id} ===")
    resp = session.get(f"{BASE_URL}/activity-forms/{form_id}")
    print(f"  状态码: {resp.status_code}")
    if resp.status_code == 200:
        data = resp.json()
        print(f"  活动单编号: {data['form_no']}")
        print(f"  状态: {data['form_status']}")
        print(f"  读者: {data['reader_name']} ({data['reader_card_no']})")
        print(f"  有差异: {data.get('has_discrepancy', False)}")

        if "discrepancies" in data and data["discrepancies"]:
            print(f"  ✓ 差异字段列表 ({len(data['discrepancies'])} 处):")
            for d in data["discrepancies"]:
                print(f"    - {d['field_label']} ({d['data_source']}):")
                print(f"      线上值: {d['online_value']}")
                print(f"      导入值: {d['import_value']}")

        if "exception_reasons" in data and data["exception_reasons"]:
            print(f"  ✓ 异常原因 ({len(data['exception_reasons'])} 条):")
            for ex in data["exception_reasons"]:
                print(f"    - {ex['description']}")
                print(f"      详情: {ex.get('detail', '')[:80]}...")

        if "audit_notes" in data and data["audit_notes"]:
            print(f"  ✓ 审计备注 ({len(data['audit_notes'])} 条):")
            for note in data["audit_notes"]:
                print(f"    - [{note['note_type']}] {note['operator_name']}: {note['content'][:60]}...")

        if expect_discrepancies and not data.get("discrepancies"):
            print(f"  ✗ 期望有差异但未返回差异数据")
            return False

        return True
    else:
        print(f"  ✗ 获取详情失败: {resp.text}")
        return False


def test_get_registrations_with_form(session, event_id):
    print(f"\n=== 测试获取报名列表（含活动单信息）===")
    resp = session.get(f"{BASE_URL}/registrations?event_id={event_id}&include_form=true")
    print(f"  状态码: {resp.status_code}")
    if resp.status_code == 200:
        data = resp.json()
        print(f"  报名记录数: {len(data)}")
        for reg in data:
            print(f"  - {reg['reader_name']} ({reg['reader_card_no']}):")
            if reg.get("activity_form"):
                af = reg["activity_form"]
                print(f"    活动单: {af['form_no']} [{af['form_status']}]")
                if af.get("has_discrepancy"):
                    print(f"    ⚠️  存在差异: {af.get('discrepancies', [])[:2]}")
                if af.get("discrepancies"):
                    print(f"    ✓ 差异详情已返回: {len(af['discrepancies'])} 处")
        return True
    else:
        print(f"  ✗ 获取报名列表失败: {resp.text}")
        return False


def test_get_checkins_with_form(session):
    print(f"\n=== 测试获取签到列表（含活动单信息）===")
    resp = session.get(f"{BASE_URL}/checkins?include_form=true")
    print(f"  状态码: {resp.status_code}")
    if resp.status_code == 200:
        data = resp.json()
        print(f"  签到记录数: {len(data)}")
        for c in data:
            print(f"  - {c['reader_name']} ({c['checkin_time'][:16]}):")
            if c.get("activity_form"):
                af = c["activity_form"]
                print(f"    活动单: {af['form_no']} [{af['form_status']}]")
                if af.get("has_discrepancy"):
                    print(f"    ⚠️  存在差异")
        return True
    else:
        print(f"  ✗ 获取签到列表失败: {resp.text}")
        return False


def test_create_form_with_discrepancy(session):
    print(f"\n=== 测试新建关联报名的活动单（检测差异）===")

    reg_resp = session.get(f"{BASE_URL}/registrations?include_form=false")
    if reg_resp.status_code != 200:
        print(f"  ✗ 获取报名记录失败")
        return False

    regs = reg_resp.json()
    if not regs:
        print(f"  ✗ 没有可用的报名记录")
        return False

    target_reg = regs[0]
    print(f"  选择报名记录: {target_reg['reader_name']} ({target_reg['reader_card_no']})")

    form_data = {
        "registration_id": target_reg["id"],
        "event_id": target_reg["event_id"],
        "reader_name": target_reg["reader_name"],
        "reader_card_no": target_reg["reader_card_no"],
        "reader_phone": "13999999999",
        "activity_title": "错误的活动名称",
        "activity_date": "2025-01-01",
        "source": "online",
    }

    resp = session.post(
        f"{BASE_URL}/activity-forms",
        json=form_data,
        headers={"Content-Type": "application/json"},
    )
    print(f"  状态码: {resp.status_code}")
    if resp.status_code == 200:
        data = resp.json()
        print(f"  ✓ 创建成功: {data['form_no']}")
        print(f"  有差异标记: {data.get('has_discrepancy', False)}")

        detail_resp = session.get(f"{BASE_URL}/activity-forms/{data['id']}")
        if detail_resp.status_code == 200:
            detail = detail_resp.json()
            if detail.get("discrepancies"):
                print(f"  ✓ 差异检测成功 ({len(detail['discrepancies'])} 处):")
                for d in detail["discrepancies"]:
                    print(f"    - {d['field_label']}: {d['import_value']} vs {d['online_value']}")
                return True
            else:
                print(f"  ✗ 应该检测到差异但没有")
                return False
    else:
        print(f"  ✗ 创建失败: {resp.text}")
        return False


def main():
    try:
        import requests
    except ImportError:
        print("安装 requests 库...")
        import subprocess
        subprocess.check_call([sys.executable, "-m", "pip", "install", "requests"])
        import requests

    session = requests.Session()

    print("=" * 70)
    print("读者活动单差异字段显示链路 - 端到端测试")
    print("=" * 70)

    passed = 0
    total = 5

    if test_login(session, "registrar", "registrar123"):
        passed += 1

    if test_get_form_detail(session, 4, expect_discrepancies=True):
        passed += 1

    if test_get_registrations_with_form(session, 1):
        passed += 1

    if test_get_checkins_with_form(session):
        passed += 1

    if test_create_form_with_discrepancy(session):
        passed += 1

    print("\n" + "=" * 70)
    print(f"测试结果: {passed}/{total} 通过")
    print("=" * 70)

    if passed == total:
        print("\n✅ 所有差异字段显示链路测试通过！")
        return 0
    else:
        print(f"\n❌ {total - passed} 个测试失败")
        return 1


if __name__ == "__main__":
    sys.exit(main())

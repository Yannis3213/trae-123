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
        print(f"  ✓ 登录成功，用户: {data['user']['real_name']}, 角色: {data['user']['role']}")
        return True
    else:
        print(f"  ✗ 登录失败: {resp.text}")
        return False


def test_registrations_with_form_summary(session, event_id):
    print(f"\n=== 测试活动报名列表 - 统一摘要 ===")
    resp = session.get(f"{BASE_URL}/registrations?event_id={event_id}&include_form=true")
    print(f"  状态码: {resp.status_code}")
    if resp.status_code == 200:
        data = resp.json()
        print(f"  报名记录数: {len(data)}")
        for reg in data:
            if reg.get("activity_form"):
                af = reg["activity_form"]
                print(f"\n  ✅ {reg['reader_name']} ({reg['reader_card_no']}):")
                print(f"    活动单: {af['form_no']} [{af['form_status']}")
                print(f"    有差异: {af['has_discrepancy']}")

                if af.get("discrepancies"):
                    print(f"    📊 差异字段 ({len(af['discrepancies'])} 处):")
                    for d in af["discrepancies"]:
                        print(f"      • {d['field_label']} ({d['data_source']}")
                        print(f"        线上: {d['online_value']}")
                        print(f"        导入: {d['import_value']}")

                if af.get("exception_reasons"):
                    print(f"    ❗ 异常原因 ({len(af['exception_reasons'])} 条):")
                    for e in af["exception_reasons"]:
                        print(f"      • [{e['reason_type']} {e['description']} (解决: {e['resolved']})")

                if af.get("processing_records"):
                    print(f"    📋 处理记录 ({len(af['processing_records'])} 条):")
                    for r in af["processing_records"]:
                        print(f"      • [{r['created_at'][r['created_at'].find(' ')+1:16]}] {r['operator_name']}: {r['action']}")

                if af.get("audit_notes"):
                    print(f"    📝 审计备注 ({len(af['audit_notes'])} 条):")
                    for n in af["audit_notes"]:
                        print(f"      • [{n['note_type']} {n['operator_name']}: {n['content'][:50]}...")

                if not (af.get("discrepancies") and af.get("exception_reasons") and af.get("processing_records")):
                    print(f"    ⚠️  缺少部分数据")

        return True
    else:
        print(f"  ✗ 获取失败: {resp.text}")
        return False


def test_checkins_with_form_summary(session):
    print(f"\n=== 测试签到核销列表 - 统一摘要 ===")
    resp = session.get(f"{BASE_URL}/checkins?include_form=true")
    print(f"  状态码: {resp.status_code}")
    if resp.status_code == 200:
        data = resp.json()
        print(f"  签到记录数: {len(data)}")
        for c in data:
            if c.get("activity_form"):
                af = c["activity_form"]
                print(f"\n  ✅ {c['reader_name']} ({c['reader_card_no']}):")
                print(f"    活动单: {af['form_no']} [{af['form_status']}")
                print(f"    有差异: {af['has_discrepancy']}")

                if af.get("discrepancies"):
                    print(f"    📊 差异字段 ({len(af['discrepancies'])} 处):")
                    for d in af["discrepancies"]:
                        print(f"      • {d['field_label']} ({d['data_source']}")

                if af.get("exception_reasons"):
                    print(f"    ❗ 异常原因 ({len(af['exception_reasons'])} 条):")
                    for e in af["exception_reasons"]:
                        print(f"      • [{e['reason_type']} {e['description']}")

        return True
    else:
        print(f"  ✗ 获取失败: {resp.text}")
        return False


def test_form_detail_consistency(session, form_id):
    print(f"\n=== 测试活动单详情与列表摘要一致性 ===")

    detail_resp = session.get(f"{BASE_URL}/activity-forms/{form_id}")
    list_resp = session.get(f"{BASE_URL}/registrations?include_form=true")

    if detail_resp.status_code != 200 or list_resp.status_code != 200:
        print(f"  ✗ 获取数据失败")
        return False

    detail = detail_resp.json()
    list_data = list_resp.json()

    list_form = None
    for reg in list_data:
        if reg.get("activity_form") and reg["activity_form"]["id"] == form_id:
            list_form = reg["activity_form"]
            break

    if list_form:
        print(f"  详情页差异数: {len(detail.get('discrepancies', []))}")
        print(f"  列表摘要差异数: {len(list_form.get('discrepancies', []))}")
        print(f"  详情页异常数: {len(detail.get('exception_reasons', []))}")
        print(f"  列表摘要异常数: {len(list_form.get('exception_reasons', []))}")
        print(f"  详情页处理记录数: {len(detail.get('processing_records', []))}")
        print(f"  列表摘要处理记录数: {len(list_form.get('processing_records', []))}")

        detail_disc = sorted([d['field_name'] for d in detail.get('discrepancies', [])])
        list_disc = sorted([d['field_name'] for d in list_form.get('discrepancies', [])])

        if detail_disc == list_disc:
            print(f"  ✓ 差异字段一致")
        else:
            print(f"  ✗ 差异字段不一致")
            return False

        if len(detail.get('exception_reasons', [])) == len(list_form.get('exception_reasons', [])):
            print(f"  ✓ 异常原因数量一致")
        else:
            print(f"  ✗ 异常原因数量不一致")
            return False

        return True
    else:
        print(f"  ✗ 列表中未找到活动单")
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
    print("三工作区统一详情摘要 - 端到端测试")
    print("=" * 70)

    passed = 0
    total = 4

    if test_login(session, "registrar", "registrar123"):
        passed += 1

    if test_registrations_with_form_summary(session, 1):
        passed += 1

    if test_checkins_with_form_summary(session):
        passed += 1

    if test_form_detail_consistency(session, 1):
        passed += 1

    print("\n" + "=" * 70)
    print(f"测试结果: {passed}/{total} 通过")
    print("=" * 70)

    if passed == total:
        print("\n✅ 所有三工作区统一摘要测试通过！")
        return 0
    else:
        print(f"\n❌ {total - passed} 个测试失败")
        return 1


if __name__ == "__main__":
    sys.exit(main())

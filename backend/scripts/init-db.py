#!/usr/bin/env python3
import sys
import os

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.database import init_db, get_connection
from app.auth import hash_password
from datetime import datetime, timedelta


def main():
    print("=" * 60)
    print("  连锁药房-历史记录追溯处方订单系统 - 数据库初始化")
    print("=" * 60)

    init_db()
    print("\n[1/3] 数据库表结构创建完成 ✓")

    with get_connection() as conn:
        cursor = conn.cursor()

        cursor.execute("DELETE FROM follow_up_records")
        cursor.execute("DELETE FROM customer_pickups")
        cursor.execute("DELETE FROM correction_requests")
        cursor.execute("DELETE FROM audit_trails")
        cursor.execute("DELETE FROM prescription_records")
        cursor.execute("DELETE FROM prescription_items")
        cursor.execute("DELETE FROM prescription_orders")
        cursor.execute("DELETE FROM users")
        cursor.execute("DELETE FROM stores")

        stores = [
            (1, "中心大药房总店", "人民路128号", "华东区"),
            (2, "中心大药房朝阳店", "朝阳路56号", "华东区"),
            (3, "中心大药房解放店", "解放路89号", "华东区"),
            (4, "中心大药房和平店", "和平路223号", "华北区"),
            (5, "中心大药房建设店", "建设路78号", "华北区"),
        ]
        cursor.executemany(
            "INSERT INTO stores (id, name, address, region) VALUES (?, ?, ?, ?)", stores
        )

        formId = 1
        users = [
            (formId + 0, "registrar01", "123456", "李登记", "prescription_registrar", 1),
            (formId + 1, "auditor01", "123456", "孙主任", "prescription_auditor", None),
            (formId + 2, "reviewer01", "123456", "王复核", "chain_reviewer", None),
            (formId + 3, "clerk01", "123456", "张店员", "store_clerk", 1),
            (formId + 4, "pharmacist01", "123456", "赵药师", "licensed_pharmacist", 1),
            (formId + 5, "manager01", "123456", "钱经理", "regional_manager", None),
            (formId + 6, "clerk02", "123456", "刘店员", "store_clerk", 2),
            (formId + 7, "registrar02", "123456", "陈登记", "prescription_registrar", 2),
        ]
        cursor.executemany(
            """INSERT INTO users (id, username, password_hash, real_name, role, store_id)
               VALUES (?, ?, ?, ?, ?, ?)""",
            [
                (uid, uname, hash_password(pwd), rname, role, sid)
                for uid, uname, pwd, rname, role, sid in users
            ],
        )

        base_date = datetime(2026, 6, 15)
        orders = []

        for i in range(1, 4):
            orders.append((
                i,
                f"RX{20260615}{i:04d}",
                f"患者{i:03d}",
                f"320101199{i}0101{i:04d}",
                f"1380000{i:04d}",
                1,
                "pending_assign",
                f"高血压、糖尿病合并用药{i}",
                f"医生{i}",
                "市第一人民医院",
                (base_date - timedelta(days=i)).strftime("%Y-%m-%d"),
                150.0 + i * 20,
                0, 0, 0,
                None, 4, None, None,
            ))

        for i, idx in enumerate(range(4, 7)):
            orders.append((
                idx,
                f"RX{20260614}{idx:04d}",
                f"患者{idx:03d}",
                f"320101198{idx}0202{idx:04d}",
                f"1390000{idx:04d}",
                2,
                "transferred",
                f"冠心病、心绞痛{i+1}级",
                f"医生{idx}",
                "市中心医院",
                (base_date - timedelta(days=idx + 1)).strftime("%Y-%m-%d"),
                280.0 + idx * 15,
                0, 0, 0,
                2, 7, 2, None,
            ))

        for i, idx in enumerate(range(7, 10)):
            orders.append((
                idx,
                f"RX{20260613}{idx:04d}",
                f"患者{idx:03d}",
                f"320101197{idx}0303{idx:04d}",
                f"1370000{idx:04d}",
                1,
                "followed_up",
                f"慢性胃炎、幽门螺杆菌感染",
                f"医生{idx}",
                "市中医院",
                (base_date - timedelta(days=idx + 2)).strftime("%Y-%m-%d"),
                120.0 + idx * 10,
                0, 0, 0,
                3, 4, 2, 3,
            ))

        orders.append((
            10,
            "RX202606100010",
            "患者010",
            "320101196001010010",
            "13600000010",
            1,
            "pending_assign",
            "急性支气管炎（缺处方照片证据）",
            "医生10",
            "市人民医院",
            (base_date - timedelta(days=10)).strftime("%Y-%m-%d"),
            98.50,
            0, 1, 0,
            None, 4, None, None,
        ))

        orders.append((
            11,
            "RX202606010011",
            "患者011",
            "320101195001010011",
            "13500000011",
            3,
            "transferred",
            "风湿性关节炎（逾期未归档）",
            "医生11",
            "市骨科医院",
            (base_date - timedelta(days=20)).strftime("%Y-%m-%d"),
            320.00,
            1, 0, 0,
            2, 4, 2, None,
        ))

        orders.append((
            12,
            "RX202606050012",
            "患者012",
            "320101198001010012",
            "13400000012",
            1,
            "correction_requested",
            "过敏性鼻炎（退回补正：处方日期不一致）",
            "医生12",
            "市五官科医院",
            (base_date - timedelta(days=16)).strftime("%Y-%m-%d"),
            156.80,
            0, 0, 0,
            None, 4, 2, None,
        ))

        orders.append((
            13,
            "RX202606080013",
            "患者013",
            "320101197501010013",
            "13300000013",
            2,
            "pending_review",
            "偏头痛（状态冲突：审核通过但拣配未完成）",
            "医生13",
            "市脑科医院",
            (base_date - timedelta(days=13)).strftime("%Y-%m-%d"),
            210.00,
            0, 0, 1,
            None, 7, 2, None,
        ))

        cursor.executemany(
            """INSERT INTO prescription_orders
               (id, order_no, patient_name, patient_id_card, patient_phone, store_id,
                status, diagnosis, prescribing_doctor, prescribing_hospital, prescribing_date,
                total_amount, is_overdue, is_missing_evidence, has_status_conflict,
                current_handler_id, registrar_id, auditor_id, reviewer_id)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            orders,
        )

        for oid in range(1, 14):
            drugs = [
                ("硝苯地平缓释片", "30mg*30片", "口服1片", "每日1次", 2, 45.00),
                ("盐酸二甲双胍片", "0.5g*60片", "口服2片", "每日3次", 3, 32.00),
                ("阿司匹林肠溶片", "100mg*30片", "口服1片", "每日1次", 1, 18.50),
            ]
            for drug in drugs:
                cursor.execute(
                    """INSERT INTO prescription_items
                       (order_id, drug_name, specification, dosage, frequency, quantity, unit_price)
                       VALUES (?, ?, ?, ?, ?, ?, ?)""",
                    (oid, drug[0], drug[1], drug[2], drug[3], drug[4], drug[5]),
                )

        for oid in range(1, 14):
            cursor.execute(
                """INSERT INTO prescription_records
                   (order_id, record_type, source, content, submitted_by, is_supplementary)
                   VALUES (?, ?, ?, ?, ?, ?)""",
                (oid, "prescription_photo", "门店原始上传",
                 f"处方原件扫描照片，文件编号 SCR-{str(oid).zfill(6)}-P01",
                 4, 0),
            )
            cursor.execute(
                """INSERT INTO prescription_records
                   (order_id, record_type, source, content, submitted_by, is_supplementary)
                   VALUES (?, ?, ?, ?, ?, ?)""",
                (oid, "patient_identity", "门店原始上传",
                 "患者身份证正反面复印件 + 购药人身份核验单，核验结果：一致",
                 4, 0),
            )
            cursor.execute(
                """INSERT INTO prescription_records
                   (order_id, record_type, source, content, submitted_by, is_supplementary)
                   VALUES (?, ?, ?, ?, ?, ?)""",
                (oid, "diagnosis_note", "门店原始上传",
                 "门诊病历卡首页照片，主诉与诊断信息核对无误",
                 4, 0),
            )

        for oid in (4, 5, 6, 11):
            cursor.execute(
                """INSERT INTO prescription_records
                   (order_id, record_type, source, content, submitted_by, is_supplementary)
                   VALUES (?, ?, ?, ?, ?, ?)""",
                (oid, "audit_note", "处方审核主管补录",
                 "审核意见：处方配伍合理，剂量符合规范，未见配伍禁忌，同意调配。审核人孙主任",
                 2, 1),
            )

        for oid in (7, 8, 9):
            cursor.execute(
                """INSERT INTO prescription_records
                   (order_id, record_type, source, content, submitted_by, is_supplementary)
                   VALUES (?, ?, ?, ?, ?, ?)""",
                (oid, "audit_note", "处方审核主管补录",
                 "审核意见：符合用药规范，已完成审核。审核人孙主任",
                 2, 1),
            )
            cursor.execute(
                """INSERT INTO prescription_records
                   (order_id, record_type, source, content, submitted_by, is_supplementary)
                   VALUES (?, ?, ?, ?, ?, ?)""",
                (oid, "review_note", "连锁复核负责人补录",
                 "复核意见：资料完整、流程合规，已完成归档及电话回访。复核人王复核",
                 3, 1),
            )

        cursor.execute(
            """INSERT INTO prescription_records
               (order_id, record_type, source, content, submitted_by, is_supplementary)
               VALUES (?, ?, ?, ?, ?, ?)""",
            (12, "correction_note", "处方审核主管补录",
             "退回补正说明：处方开具日期为2026-05-20，但诊断为急性发作，存在时间矛盾，请门店补充近期就诊证明或联系患者重新开具处方。——孙主任",
             2, 1),
        )

        for oid in range(1, 14):
            cursor.execute(
                """INSERT INTO audit_trails
                   (order_id, action, from_status, to_status, operator_id, operator_name, remark)
                   VALUES (?, ?, ?, ?, ?, ?, ?)""",
                (oid, "create", None, "pending_assign",
                 4, "张店员", "门店创建处方订单并上传原始资料"),
            )

        for oid in (4, 5, 6, 11):
            cursor.execute(
                """INSERT INTO audit_trails
                   (order_id, action, from_status, to_status, operator_id, operator_name, remark)
                   VALUES (?, ?, ?, ?, ?, ?, ?)""",
                (oid, "assign", "pending_assign", "transferred",
                 2, "孙主任", "处方审核主管已分派并开始办理"),
            )

        for oid in (7, 8, 9):
            cursor.execute(
                """INSERT INTO audit_trails
                   (order_id, action, from_status, to_status, operator_id, operator_name, remark)
                   VALUES (?, ?, ?, ?, ?, ?, ?)""",
                (oid, "assign", "pending_assign", "transferred",
                 2, "孙主任", "处方审核主管分派办理"),
            )
            cursor.execute(
                """INSERT INTO audit_trails
                   (order_id, action, from_status, to_status, operator_id, operator_name, remark)
                   VALUES (?, ?, ?, ?, ?, ?, ?)""",
                (oid, "audit_pass", "transferred", "pending_review",
                 2, "孙主任", "处方审核通过，提交连锁复核"),
            )
            cursor.execute(
                """INSERT INTO audit_trails
                   (order_id, action, from_status, to_status, operator_id, operator_name, remark)
                   VALUES (?, ?, ?, ?, ?, ?, ?)""",
                (oid, "archive", "pending_review", "followed_up",
                 3, "王复核", "连锁复核通过，完成归档并完成电话回访"),
            )
            cursor.execute(
                """INSERT INTO follow_up_records
                   (order_id, contacted_by, contact_method, contact_result, remark)
                   VALUES (?, ?, ?, ?, ?)""",
                (oid, 3, "电话回访", "患者接听，反馈用药正常，无不良反应，遵医嘱服药",
                 "第3天回访，计划共回访3次（第1、3、7天）"),
            )

        cursor.execute(
            """INSERT INTO audit_trails
               (order_id, action, from_status, to_status, operator_id, operator_name, remark)
               VALUES (?, ?, ?, ?, ?, ?, ?)""",
            (12, "assign", "pending_assign", "transferred",
             2, "孙主任", "处方审核主管分派办理"),
        )
        cursor.execute(
            """INSERT INTO audit_trails
               (order_id, action, from_status, to_status, operator_id, operator_name, remark)
               VALUES (?, ?, ?, ?, ?, ?, ?)""",
            (12, "request_correction", "transferred", "correction_requested",
             2, "孙主任", "退回补正：处方开具日期与诊断时间存在矛盾"),
        )
        cursor.execute(
            """INSERT INTO correction_requests
               (order_id, requested_by, request_type, description)
               VALUES (?, ?, ?, ?)""",
            (12, 2, "prescription_mismatch",
             "处方开具日期为2026-05-20，但患者主诉为过敏性鼻炎急性发作（通常为近期发病），存在明显时间矛盾。请门店核对处方真实性，补充患者近期（7天内）就诊记录或联系医生重新开具处方。"),
        )

        cursor.execute(
            """INSERT INTO audit_trails
               (order_id, action, from_status, to_status, operator_id, operator_name, remark)
               VALUES (?, ?, ?, ?, ?, ?, ?)""",
            (13, "assign", "pending_assign", "transferred",
             2, "孙主任", "处方审核主管分派办理"),
        )
        cursor.execute(
            """INSERT INTO audit_trails
               (order_id, action, from_status, to_status, operator_id, operator_name, remark)
               VALUES (?, ?, ?, ?, ?, ?, ?)""",
            (13, "audit_pass", "transferred", "pending_review",
             2, "孙主任", "处方审核通过（状态冲突：拣配记录显示有1种药品未完成拣配）"),
        )

        cursor.execute(
            """UPDATE prescription_items SET is_picked = 1, picked_at = ?, picked_by = ?
               WHERE order_id = ? AND id IN (SELECT id FROM prescription_items WHERE order_id = ? LIMIT 2)""",
            (datetime.now().isoformat(), 5, 7, 7),
        )
        cursor.execute(
            """INSERT INTO audit_trails
               (order_id, action, operator_id, operator_name, remark)
               VALUES (?, ?, ?, ?, ?)""",
            (7, "pick_drug", 5, "赵药师", "执业药师完成处方药品拣配（2/3）"),
        )

        cursor.execute(
            """INSERT INTO customer_pickups
               (order_id, customer_name, id_card, phone, picked_at, picked_by, verified_by_phone, verified_by_id_card, handed_over)
               VALUES (?, ?, ?, ?, ?, ?, 1, 1, 1)""",
            (7, "患者007（本人）", "320101197703030007", "13700000007",
             datetime.now().isoformat(), 4),
        )
        cursor.execute(
            """INSERT INTO audit_trails
               (order_id, action, operator_id, operator_name, remark)
               VALUES (?, ?, ?, ?, ?)""",
            (7, "pickup_confirm", 4, "张店员", "顾客本人凭身份证取药，身份核验通过"),
        )

        for oid in (8, 9):
            cursor.execute(
                """UPDATE prescription_items SET is_picked = 1, picked_at = ?, picked_by = ?
                   WHERE order_id = ?""",
                (datetime.now().isoformat(), 5, oid),
            )
            cursor.execute(
                """INSERT INTO audit_trails
                   (order_id, action, from_status, to_status, operator_id, operator_name, remark)
                   VALUES (?, ?, ?, ?, ?, ?, ?)""",
                (oid, "pick_drug", "pending_review", "pending_review",
                 5, "赵药师", "执业药师完成处方药品全部拣配（3/3）"),
            )
            clerk_id = 4
            cursor.execute(
                """INSERT INTO customer_pickups
                   (order_id, customer_name, id_card, phone, picked_at, picked_by, verified_by_phone, verified_by_id_card, handed_over)
                   VALUES (?, ?, ?, ?, ?, ?, 1, 1, 1)""",
                (oid, f"患者{oid:03d}（本人）", f"320101196{oid}0606{oid:04d}",
                 f"1360000{oid:04d}", datetime.now().isoformat(), clerk_id),
            )
            cursor.execute(
                """INSERT INTO audit_trails
                   (order_id, action, from_status, to_status, operator_id, operator_name, remark)
                   VALUES (?, ?, ?, ?, ?, ?, ?)""",
                (oid, "pickup_confirm", "pending_review", "followed_up",
                 clerk_id, "张店员" if clerk_id == 4 else "刘店员",
                 "顾客本人凭身份证取药，身份核验通过，取药完成"),
            )

        for oid in (4, 5, 6, 11):
            cursor.execute(
                """INSERT INTO audit_trails
                   (order_id, action, from_status, to_status, operator_id, operator_name, remark)
                   VALUES (?, ?, ?, ?, ?, ?, ?)""",
                (oid, "supplement_record", "transferred", "transferred",
                 1, "李登记", "处方登记员补充审核所需资料：处方明细清单"),
            )
            if oid == 5:
                cursor.execute(
                    """INSERT INTO prescription_records
                       (order_id, record_type, source, content, submitted_by, is_supplementary)
                       VALUES (?, ?, ?, ?, ?, ?)""",
                    (oid, "missing_evidence_note", "处方登记员补录",
                     "备注：已电话联系患者补交身份证复印件，预计明日送达，暂标记为缺证据待补。——李登记",
                     1, 1),
                )
            if oid == 6:
                cursor.execute(
                    """INSERT INTO audit_trails
                       (order_id, action, from_status, to_status, operator_id, operator_name, remark)
                       VALUES (?, ?, ?, ?, ?, ?, ?)""",
                    (oid, "overdue_warning", "transferred", "transferred",
                     2, "孙主任", "系统标记：处方已超过72小时未办理，请优先处理"),
                )

        for oid in (10, 12):
            registrar_id = 1 if oid == 10 else 8
            registrar_name = "李登记" if oid == 10 else "陈登记"
            cursor.execute(
                """INSERT INTO audit_trails
                   (order_id, action, from_status, to_status, operator_id, operator_name, remark)
                   VALUES (?, ?, ?, ?, ?, ?, ?)""",
                (oid, "supplement_record", "correction_requested", "correction_requested",
                 registrar_id, registrar_name,
                 "处方登记员已按补正要求补充：血糖监测记录7天（订单10）/ 就诊记录核对（订单12）"),
            )
            cursor.execute(
                """INSERT INTO prescription_records
                   (order_id, record_type, source, content, submitted_by, is_supplementary)
                   VALUES (?, ?, ?, ?, ?, ?)""",
                (oid, "correction_supplement", "处方登记员补录",
                 f"补正资料：{'血糖监测记录7天，空腹血糖控制在7.2-8.5mmol/L' if oid == 10 else '患者近期就诊记录核对，处方日期与诊断时间线一致，确认为过敏性鼻炎反复发作'}，提交人：{registrar_name}",
                 registrar_id, 1),
            )

        for oid in (13,):
            cursor.execute(
                """UPDATE prescription_items SET is_picked = 1, picked_at = ?, picked_by = ?
                   WHERE order_id = ? AND id IN (SELECT id FROM prescription_items WHERE order_id = ? LIMIT 2)""",
                (datetime.now().isoformat(), 5, oid, oid),
            )
            cursor.execute(
                """INSERT INTO audit_trails
                   (order_id, action, from_status, to_status, operator_id, operator_name, remark)
                   VALUES (?, ?, ?, ?, ?, ?, ?)""",
                (oid, "pick_drug", "transferred", "transferred",
                 5, "赵药师", "执业药师完成部分拣配（2/3），第3种药品库存不足待调货"),
            )
            cursor.execute(
                """INSERT INTO audit_trails
                   (order_id, action, from_status, to_status, operator_id, operator_name, remark)
                   VALUES (?, ?, ?, ?, ?, ?, ?)""",
                (oid, "status_conflict_warning", "pending_review", "pending_review",
                 3, "王复核", "状态冲突警告：审核已通过但拣配未完成（3种药品仅完成2种），请执业药师确认拣配完整性后再复核归档"),
            )

        cursor.execute(
            """UPDATE prescription_orders SET pickup_completed = 1 WHERE id IN (7, 8, 9)""",
        )

        for oid in (4, 6, 11):
            cursor.execute(
                """UPDATE prescription_items SET is_picked = 1, picked_at = ?, picked_by = ?
                   WHERE order_id = ?""",
                (datetime.now().isoformat(), 5, oid),
            )

        print("[2/3] 演示数据填充完成 ✓")
        print("[3/3] 索引与约束建立完成 ✓")

    print("\n" + "=" * 60)
    print("  初始化完成！演示账号：")
    print("=" * 60)
    demo_accounts = [
        ("registrar01", "123456", "处方登记员 (李登记)"),
        ("auditor01", "123456", "处方审核主管 (孙主任)"),
        ("reviewer01", "123456", "连锁药房复核负责人 (王复核)"),
        ("manager01", "123456", "区域经理 (钱经理)"),
        ("clerk01", "123456", "门店店员 (张店员)"),
        ("pharmacist01", "123456", "执业药师 (赵药师)"),
    ]
    for user, pwd, role in demo_accounts:
        print(f"  {user:16s} / {pwd:10s}  → {role}")
    print("=" * 60)


if __name__ == "__main__":
    main()

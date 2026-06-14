import os
import sys
from datetime import datetime, timedelta

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from app import create_app, db
from config import Config
from app.models import (
    User, ImmunePlan, ImmuneRecord, Attachment, ProcessLog, AuditNote
)
from app.utils import hash_password, generate_record_no


def seed_all():
    app = create_app(Config)
    with app.app_context():
        db.drop_all()
        db.create_all()

        print("=" * 60)
        print("开始初始化演示数据...")
        print("=" * 60)

        users = [
            {
                'username': 'breeder01',
                'password': 'breeder01',
                'role': 'breeder',
                'name': '李饲养员'
            },
            {
                'username': 'vet01',
                'password': 'vet01',
                'role': 'vet',
                'name': '王兽医'
            },
            {
                'username': 'manager01',
                'password': 'manager01',
                'role': 'manager',
                'name': '张场长'
            }
        ]

        created_users = {}
        for u in users:
            user = User(
                username=u['username'],
                password_hash=hash_password(u['password']),
                role=u['role'],
                name=u['name']
            )
            db.session.add(user)
            db.session.flush()
            created_users[u['role']] = user
            print(f"  ✓ 创建用户: {u['name']} ({u['username']}/{u['password']}) - 角色: {u['role']}")

        breeder = created_users['breeder']
        vet = created_users['vet']
        manager = created_users['manager']

        print()
        print("创建免疫计划...")

        today = datetime.now().date()

        plans = [
            {
                'plan_no': 'PLAN-2024-001',
                'animal_type': '生猪',
                'vaccine_name': '猪瘟活疫苗',
                'plan_date': today - timedelta(days=10),
                'dose': '2ml/头',
                'created_by': vet.id
            },
            {
                'plan_no': 'PLAN-2024-002',
                'animal_type': '生猪',
                'vaccine_name': '口蹄疫疫苗',
                'plan_date': today - timedelta(days=5),
                'dose': '1ml/头',
                'created_by': vet.id
            },
            {
                'plan_no': 'PLAN-2024-003',
                'animal_type': '肉牛',
                'vaccine_name': '牛口蹄疫疫苗',
                'plan_date': today - timedelta(days=3),
                'dose': '3ml/头',
                'created_by': vet.id
            }
        ]

        created_plans = {}
        for p in plans:
            plan = ImmunePlan(**p)
            db.session.add(plan)
            db.session.flush()
            created_plans[p['plan_no']] = plan
            print(f"  ✓ 免疫计划: {p['plan_no']} - {p['animal_type']} - {p['vaccine_name']}")

        plan1 = created_plans['PLAN-2024-001']
        plan2 = created_plans['PLAN-2024-002']
        plan3 = created_plans['PLAN-2024-003']

        print()
        print("创建演示免疫记录...")

        record1 = ImmuneRecord(
            record_no='IM-NORMAL-001',
            plan_id=plan1.id,
            animal_type='生猪',
            ear_tag='PIG-2024-0001',
            vaccine_name='猪瘟活疫苗',
            inoculate_date=today - timedelta(days=2),
            inoculator=breeder.name,
            batch_no='BATCH-2024-001',
            next_date=today + timedelta(days=180),
            status='pending_verify',
            current_handler=vet.id,
            created_by=breeder.id,
            version=2,
            deadline=today + timedelta(days=5),
            overdue_flag=0
        )
        db.session.add(record1)
        db.session.flush()
        print(f"  ✓ 正常流转样例: IM-NORMAL-001 (pending_verify)")

        log1_create = ProcessLog(
            record_id=record1.id,
            action='create',
            from_status=None,
            to_status='pending_submit',
            operator=breeder.id,
            operator_role=breeder.role,
            handler_after=breeder.id,
            comment='创建免疫记录',
            ip='127.0.0.1'
        )
        db.session.add(log1_create)

        log1_submit = ProcessLog(
            record_id=record1.id,
            action='submit',
            from_status='pending_submit',
            to_status='pending_verify',
            operator=breeder.id,
            operator_role=breeder.role,
            handler_after=vet.id,
            comment='提交核验',
            ip='127.0.0.1'
        )
        db.session.add(log1_submit)

        audit1 = AuditNote(
            record_id=record1.id,
            auditor=vet.id,
            auditor_role=vet.role,
            audit_status='pending_check',
            comment='待核验，请尽快处理',
            evidence_checked=0
        )
        db.session.add(audit1)

        record2 = ImmuneRecord(
            record_no='IM-EVIDENCE-001',
            plan_id=plan2.id,
            animal_type='生猪',
            ear_tag='PIG-2024-0002',
            vaccine_name='口蹄疫疫苗',
            inoculate_date=today - timedelta(days=1),
            inoculator=breeder.name,
            batch_no='BATCH-2024-002',
            next_date=today + timedelta(days=90),
            status='pending_verify',
            current_handler=vet.id,
            created_by=breeder.id,
            version=2,
            deadline=today + timedelta(days=3),
            overdue_flag=0
        )
        db.session.add(record2)
        db.session.flush()
        print(f"  ✓ 缺材料样例: IM-EVIDENCE-001 (pending_verify, 无接种登记附件)")

        log2_create = ProcessLog(
            record_id=record2.id,
            action='create',
            from_status=None,
            to_status='pending_submit',
            operator=breeder.id,
            operator_role=breeder.role,
            handler_after=breeder.id,
            comment='创建免疫记录',
            ip='127.0.0.1'
        )
        db.session.add(log2_create)

        log2_submit = ProcessLog(
            record_id=record2.id,
            action='submit',
            from_status='pending_submit',
            to_status='pending_verify',
            operator=breeder.id,
            operator_role=breeder.role,
            handler_after=vet.id,
            comment='提交核验（缺少接种登记附件）',
            ip='127.0.0.1'
        )
        db.session.add(log2_submit)

        record3 = ImmuneRecord(
            record_no='IM-OVERDUE-001',
            plan_id=plan1.id,
            animal_type='生猪',
            ear_tag='PIG-2024-0003',
            vaccine_name='猪瘟活疫苗',
            inoculate_date=None,
            inoculator=None,
            batch_no=None,
            next_date=None,
            status='pending_submit',
            current_handler=breeder.id,
            created_by=breeder.id,
            version=1,
            deadline=today - timedelta(days=7),
            overdue_flag=1
        )
        db.session.add(record3)
        db.session.flush()
        print(f"  ✓ 超期样例: IM-OVERDUE-001 (pending_submit, 超期7天)")

        log3_create = ProcessLog(
            record_id=record3.id,
            action='create',
            from_status=None,
            to_status='pending_submit',
            operator=breeder.id,
            operator_role=breeder.role,
            handler_after=breeder.id,
            comment='创建免疫记录（已超期）',
            ip='127.0.0.1'
        )
        db.session.add(log3_create)

        record4 = ImmuneRecord(
            record_no='IM-CONFLICT-001',
            plan_id=plan3.id,
            animal_type='肉牛',
            ear_tag='COW-2024-0001',
            vaccine_name='牛口蹄疫疫苗',
            inoculate_date=today - timedelta(days=3),
            inoculator=breeder.name,
            batch_no='BATCH-2024-003',
            next_date=today + timedelta(days=120),
            status='verify_reject',
            current_handler=breeder.id,
            created_by=breeder.id,
            version=3,
            deadline=today + timedelta(days=10),
            overdue_flag=0,
            reject_reason='接种登记图片不清晰，请重新上传后再次提交'
        )
        db.session.add(record4)
        db.session.flush()
        print(f"  ✓ 状态冲突/退回样例: IM-CONFLICT-001 (verify_reject)")

        log4_create = ProcessLog(
            record_id=record4.id,
            action='create',
            from_status=None,
            to_status='pending_submit',
            operator=breeder.id,
            operator_role=breeder.role,
            handler_after=breeder.id,
            comment='创建免疫记录',
            ip='127.0.0.1'
        )
        db.session.add(log4_create)

        log4_submit = ProcessLog(
            record_id=record4.id,
            action='submit',
            from_status='pending_submit',
            to_status='pending_verify',
            operator=breeder.id,
            operator_role=breeder.role,
            handler_after=vet.id,
            comment='提交核验',
            ip='127.0.0.1'
        )
        db.session.add(log4_submit)

        log4_reject = ProcessLog(
            record_id=record4.id,
            action='vet_reject',
            from_status='pending_verify',
            to_status='verify_reject',
            operator=vet.id,
            operator_role=vet.role,
            handler_after=breeder.id,
            comment='接种登记图片不清晰，请重新上传后再次提交',
            ip='127.0.0.1'
        )
        db.session.add(log4_reject)

        audit4_reject = AuditNote(
            record_id=record4.id,
            auditor=vet.id,
            auditor_role=vet.role,
            audit_status='check_failed',
            comment='接种登记图片不清晰，请重新上传后再次提交',
            evidence_checked=1
        )
        db.session.add(audit4_reject)

        print()
        print("创建附件证据占位...")

        record1_att1 = Attachment(
            record_id=record1.id,
            plan_id=None,
            type='record',
            filename='接种登记单_IM-NORMAL-001.jpg',
            file_path='placeholder_inoculate_normal_001.jpg',
            size=1024000,
            uploaded_by=breeder.id,
            evidence_type='inoculate_registry'
        )
        db.session.add(record1_att1)
        print(f"  ✓ IM-NORMAL-001: 接种登记附件")

        record1_att2 = Attachment(
            record_id=record1.id,
            plan_id=None,
            type='recheck',
            filename='兽医复核意见_IM-NORMAL-001.pdf',
            file_path='placeholder_vet_recheck_normal_001.pdf',
            size=512000,
            uploaded_by=vet.id,
            evidence_type='abnormal_recheck'
        )
        db.session.add(record1_att2)
        print(f"  ✓ IM-NORMAL-001: 兽医复核意见附件")

        record4_att1 = Attachment(
            record_id=record4.id,
            plan_id=None,
            type='record',
            filename='接种登记单_IM-CONFLICT-001.jpg',
            file_path='placeholder_inoculate_conflict_001.jpg',
            size=256000,
            uploaded_by=breeder.id,
            evidence_type='inoculate_registry'
        )
        db.session.add(record4_att1)
        print(f"  ✓ IM-CONFLICT-001: 接种登记附件（被退回不清晰）")

        plan1_att = Attachment(
            record_id=None,
            plan_id=plan1.id,
            type='plan',
            filename='免疫计划_PLAN-2024-001.pdf',
            file_path='placeholder_plan_001.pdf',
            size=256000,
            uploaded_by=vet.id,
            evidence_type='plan_evidence'
        )
        db.session.add(plan1_att)
        print(f"  ✓ PLAN-2024-001: 免疫计划附件")

        db.session.commit()

        print()
        print("=" * 60)
        print("演示数据初始化完成！")
        print("=" * 60)
        print()
        print("演示账号：")
        print(f"  饲养员: breeder01 / breeder01 (李饲养员)")
        print(f"  兽医:   vet01 / vet01         (王兽医)")
        print(f"  场长:   manager01 / manager01 (张场长)")
        print()
        print("演示记录：")
        print(f"  IM-NORMAL-001    - 正常流转样例 (pending_verify，有接种登记附件)")
        print(f"  IM-EVIDENCE-001  - 缺材料样例 (pending_verify，无接种登记附件)")
        print(f"  IM-OVERDUE-001   - 超期样例 (pending_submit，超期7天，overdue_flag=1)")
        print(f"  IM-CONFLICT-001  - 状态冲突/退回样例 (verify_reject，兽医退回)")
        print()
        print(f"数据库文件: data/immune.db")
        print()


if __name__ == '__main__':
    seed_all()

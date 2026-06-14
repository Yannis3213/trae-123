import os
import sys
import django

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
django.setup()

from datetime import date, timedelta, datetime
from decimal import Decimal
from apps.models import (
    User, Role, AppStatus, ExceptionType, ConflictType,
    ExtensionApplication, ImportBatch, Attachment,
    ProcessingRecord, AuditNote, ExceptionReason,
    BatchResult, VersionSnapshot, OfflineOnlineConflict,
    LedgerDifference, DutyQueue,
)


def seed():
    if User.objects.filter(username="credit_officer").exists():
        print("Seed data already exists, skipping...")
        return

    u1 = User.objects.create_user(
        username="credit_officer", password="123456",
        role=Role.CREDIT_OFFICER, display_name="张信贷",
    )
    u2 = User.objects.create_user(
        username="review_supervisor", password="123456",
        role=Role.REVIEW_SUPERVISOR, display_name="李审核",
    )
    u3 = User.objects.create_user(
        username="review_manager", password="123456",
        role=Role.REVIEW_MANAGER, display_name="王复核",
    )

    batch1 = ImportBatch.objects.create(
        batch_no="BATCH-20260610-001",
        source="offline_ledger",
        total_count=5,
        success_count=5,
        fail_count=0,
        operator=u1,
    )

    now = datetime.now()
    apps_data = [
        {
            "borrower_name": "深圳A科技有限公司",
            "borrower_id_no": "91440300MA5XXXX1",
            "loan_contract_no": "LOAN-2025-001",
            "original_loan_amount": Decimal("500000.00"),
            "original_maturity_date": date(2026, 6, 30),
            "extension_months": 6,
            "extension_reason": "经营困难，申请展期6个月",
            "repayment_plan": "按月付息，到期还本",
            "status": AppStatus.PENDING_CORRECTION,
            "current_handler": u1,
            "created_by": u1,
            "import_batch": batch1,
            "offline_ledger_ref": "LEDGER-A-001",
            "offline_ledger_snapshot": {
                "borrower_name": "深圳A科技有限公司",
                "loan_amount": "500000.00",
                "maturity_date": "2026-06-30",
                "extension_months": 6,
                "source_file": "2026Q2台账.xlsx"
            },
            "deadline_correction": now + timedelta(days=7),
            "deadline_review": None,
            "deadline_approval": None,
            "is_overdue": False,
            "overdue_days": 0,
        },
        {
            "borrower_name": "广州B贸易有限公司",
            "borrower_id_no": "91440100MA5XXXX2",
            "loan_contract_no": "LOAN-2025-002",
            "original_loan_amount": Decimal("300000.00"),
            "original_maturity_date": date(2026, 7, 15),
            "extension_months": 3,
            "extension_reason": "资金周转困难，申请展期3个月",
            "repayment_plan": "等额本息",
            "status": AppStatus.UNDER_REVIEW,
            "current_handler": u2,
            "created_by": u1,
            "import_batch": batch1,
            "offline_ledger_ref": "LEDGER-B-002",
            "offline_ledger_snapshot": {
                "borrower_name": "广州B贸易有限公司",
                "loan_amount": "300000.00",
                "maturity_date": "2026-07-15",
                "extension_months": 3,
                "source_file": "2026Q2台账.xlsx"
            },
            "deadline_correction": now - timedelta(days=1),
            "deadline_review": now + timedelta(days=3),
            "deadline_approval": None,
            "is_overdue": False,
            "overdue_days": 0,
        },
        {
            "borrower_name": "东莞C制造有限公司",
            "borrower_id_no": "91441900MA5XXXX3",
            "loan_contract_no": "LOAN-2025-003",
            "original_loan_amount": Decimal("800000.00"),
            "original_maturity_date": date(2026, 5, 31),
            "extension_months": 12,
            "extension_reason": "行业下行，申请展期12个月",
            "repayment_plan": "按季付息，到期还本",
            "status": AppStatus.COMPLETED,
            "current_handler": u3,
            "created_by": u1,
            "last_approved_by": u3,
            "import_batch": batch1,
            "offline_ledger_ref": "LEDGER-C-003",
            "offline_ledger_snapshot": {
                "borrower_name": "东莞C制造有限公司",
                "loan_amount": "800000.00",
                "maturity_date": "2026-05-31",
                "extension_months": 12,
                "source_file": "2026Q2台账.xlsx"
            },
            "deadline_correction": now - timedelta(days=20),
            "deadline_review": now - timedelta(days=15),
            "deadline_approval": now - timedelta(days=10),
            "is_overdue": False,
            "overdue_days": 0,
            "completed_at": now - timedelta(days=10),
        },
        {
            "borrower_name": "佛山D实业公司",
            "borrower_id_no": "91440600MA5XXXX4",
            "loan_contract_no": "LOAN-2025-004",
            "original_loan_amount": Decimal("200000.00"),
            "original_maturity_date": date(2026, 8, 20),
            "extension_months": 3,
            "extension_reason": "短期流动性不足",
            "repayment_plan": "到期一次还本付息",
            "status": AppStatus.PENDING_CORRECTION,
            "current_handler": u1,
            "created_by": u1,
            "import_batch": None,
            "offline_ledger_ref": "",
            "offline_ledger_snapshot": {},
            "deadline_correction": now - timedelta(days=2),
            "deadline_review": None,
            "deadline_approval": None,
            "is_overdue": True,
            "overdue_days": 2,
        },
        {
            "borrower_name": "惠州E电子有限公司",
            "borrower_id_no": "91441300MA5XXXX5",
            "loan_contract_no": "LOAN-2025-005",
            "original_loan_amount": Decimal("1500000.00"),
            "original_maturity_date": date(2026, 9, 15),
            "extension_months": 6,
            "extension_reason": "订单减少，现金流紧张",
            "repayment_plan": "等额本金",
            "status": AppStatus.UNDER_REVIEW,
            "current_handler": u2,
            "created_by": u1,
            "import_batch": None,
            "offline_ledger_ref": "",
            "offline_ledger_snapshot": {},
            "deadline_correction": now - timedelta(days=5),
            "deadline_review": now - timedelta(days=1),
            "deadline_approval": None,
            "is_overdue": True,
            "overdue_days": 1,
        },
    ]

    apps = []
    for i, data in enumerate(apps_data, 1):
        app = ExtensionApplication.objects.create(
            application_no=f"EXT-20260610-{i:04d}",
            **data,
        )
        apps.append(app)

        pr = ProcessingRecord.objects.create(
            application=app,
            action="create",
            from_status="",
            to_status=data["status"],
            operator=u1,
            operator_role=Role.CREDIT_OFFICER,
            previous_handler_id=None,
            next_handler_id=data["current_handler"].id if data["current_handler"] else None,
            version_before=0,
            version_after=1,
            remark="系统seed创建",
            diff_snapshot={
                "after": {
                    "application_no": app.application_no,
                    "borrower_name": app.borrower_name,
                    "status": app.status,
                }
            },
            check_items_passed={"create": "初始化通过"},
            check_items_failed={},
        )

        VersionSnapshot.objects.create(
            application=app,
            version=1,
            snapshot={
                "application_no": app.application_no,
                "borrower_name": app.borrower_name,
                "status": app.status,
                "current_handler": data["current_handler"].username if data["current_handler"] else None,
                "version": 1,
            },
            created_by=u1,
        )

    Attachment.objects.create(
        application=apps[0],
        file_name="展期申请书.pdf",
        file_type="pdf",
        file_size=102400,
        uploaded_by=u1,
        is_evidence=True,
        evidence_type="loan_contract",
        description="展期申请表",
        content_hash="sha256:a1b2c3d4e5f6",
    )
    Attachment.objects.create(
        application=apps[0],
        file_name="还款计划.xlsx",
        file_type="xlsx",
        file_size=204800,
        uploaded_by=u1,
        is_evidence=True,
        evidence_type="repayment_plan",
        description="展期后还款计划",
        content_hash="sha256:b2c3d4e5f6a7",
    )
    Attachment.objects.create(
        application=apps[0],
        file_name="借款人声明.pdf",
        file_type="pdf",
        file_size=51200,
        uploaded_by=u1,
        is_evidence=True,
        evidence_type="borrower_statement",
        description="借款人还款声明",
        content_hash="sha256:c3d4e5f6a7b8",
    )
    Attachment.objects.create(
        application=apps[1],
        file_name="展期申请书.pdf",
        file_type="pdf",
        file_size=98000,
        uploaded_by=u1,
        is_evidence=True,
        evidence_type="loan_contract",
        description="展期申请表",
        content_hash="sha256:d4e5f6a7b8c9",
    )
    Attachment.objects.create(
        application=apps[1],
        file_name="还款测算表.xlsx",
        file_type="xlsx",
        file_size=45000,
        uploaded_by=u1,
        is_evidence=True,
        evidence_type="repayment_plan",
        description="还款计划",
        content_hash="sha256:e5f6a7b8c9d0",
    )
    Attachment.objects.create(
        application=apps[1],
        file_name="借款人声明.pdf",
        file_type="pdf",
        file_size=52000,
        uploaded_by=u1,
        is_evidence=True,
        evidence_type="borrower_statement",
        description="借款人声明",
        content_hash="sha256:f6a7b8c9d0e1",
    )
    Attachment.objects.create(
        application=apps[3],
        file_name="贷款合同.pdf",
        file_type="pdf",
        file_size=51200,
        uploaded_by=u1,
        is_evidence=False,
        evidence_type="",
        description="原贷款合同(非正式证据)",
        content_hash="sha256:1a2b3c4d5e6f",
    )
    Attachment.objects.create(
        application=apps[4],
        file_name="展期申请书.pdf",
        file_type="pdf",
        file_size=99000,
        uploaded_by=u1,
        is_evidence=True,
        evidence_type="loan_contract",
        description="展期申请表",
        content_hash="sha256:2b3c4d5e6f7a",
    )
    Attachment.objects.create(
        application=apps[4],
        file_name="还款计划.xlsx",
        file_type="xlsx",
        file_size=47000,
        uploaded_by=u1,
        is_evidence=True,
        evidence_type="repayment_plan",
        description="还款计划",
        content_hash="sha256:3c4d5e6f7a8b",
    )

    AuditNote.objects.create(
        application=apps[1],
        note_type="review",
        content="材料齐全，建议通过",
        author=u2,
        version_tag=1,
    )
    AuditNote.objects.create(
        application=apps[2],
        note_type="approval",
        content="已复核确认，同意展期",
        author=u3,
        version_tag=1,
    )
    AuditNote.objects.create(
        application=apps[3],
        note_type="warning",
        content="该笔已逾期2天，请尽快补正",
        author=u1,
        version_tag=1,
    )

    ExceptionReason.objects.create(
        application=apps[3],
        exception_type=ExceptionType.MATERIAL,
        detail="缺少必填证据材料：loan_contract、repayment_plan、borrower_statement",
        field_name="attachments",
        check_value={"required": ["loan_contract", "repayment_plan", "borrower_statement"], "provided": []},
        is_resolved=False,
    )
    ExceptionReason.objects.create(
        application=apps[3],
        exception_type=ExceptionType.TIME_LIMIT,
        detail="补正时限已逾期 2 天",
        field_name="deadline_correction",
        check_value={"deadline": (now - timedelta(days=2)).isoformat(), "now": now.isoformat(), "overdue_days": 2},
        is_resolved=False,
    )
    ExceptionReason.objects.create(
        application=apps[4],
        exception_type=ExceptionType.TIME_LIMIT,
        detail="复核时限已逾期 1 天",
        field_name="deadline_review",
        check_value={"deadline": (now - timedelta(days=1)).isoformat(), "now": now.isoformat(), "overdue_days": 1},
        is_resolved=False,
    )

    DutyQueue.objects.create(
        user=u1,
        application=apps[0],
        queue_type="my_todo",
        status_at_queue=AppStatus.PENDING_CORRECTION,
        role_at_queue=Role.CREDIT_OFFICER,
        is_read=False,
    )
    DutyQueue.objects.create(
        user=u1,
        application=apps[3],
        queue_type="my_todo",
        status_at_queue=AppStatus.PENDING_CORRECTION,
        role_at_queue=Role.CREDIT_OFFICER,
        is_read=True,
    )
    DutyQueue.objects.create(
        user=u2,
        application=apps[1],
        queue_type="my_todo",
        status_at_queue=AppStatus.UNDER_REVIEW,
        role_at_queue=Role.REVIEW_SUPERVISOR,
        is_read=False,
    )
    DutyQueue.objects.create(
        user=u2,
        application=apps[4],
        queue_type="my_todo",
        status_at_queue=AppStatus.UNDER_REVIEW,
        role_at_queue=Role.REVIEW_SUPERVISOR,
        is_read=False,
    )
    DutyQueue.objects.create(
        user=u3,
        application=apps[2],
        queue_type="my_done",
        status_at_queue=AppStatus.COMPLETED,
        role_at_queue=Role.REVIEW_MANAGER,
        is_read=True,
        completed_at=now - timedelta(days=10),
    )

    OfflineOnlineConflict.objects.create(
        application=apps[0],
        conflict_type=ConflictType.OFFLINE_ONLINE,
        offline_ledger_ref="LEDGER-A-001",
        import_batch_no=batch1.batch_no,
        offline_snapshot={"extension_months": 12, "source": "2026Q2台账.xlsx"},
        online_snapshot={"extension_months": 6, "source": "系统录入"},
        diff_fields=["extension_months"],
        resolved=False,
    )
    LedgerDifference.objects.create(
        application=apps[0],
        offline_ledger_ref="LEDGER-A-001",
        field_name="extension_months",
        offline_value="12",
        online_value="6",
        severity="error",
        resolved=False,
    )
    LedgerDifference.objects.create(
        application=apps[0],
        offline_ledger_ref="LEDGER-A-001",
        field_name="source_file",
        offline_value="2026Q2台账.xlsx",
        online_value="(空)",
        severity="warning",
        resolved=False,
    )
    OfflineOnlineConflict.objects.create(
        application=apps[1],
        conflict_type=ConflictType.DUPLICATE_LEDGER,
        offline_ledger_ref="LEDGER-B-002",
        import_batch_no=batch1.batch_no,
        offline_snapshot={"note": "发现重复回填记录，上次批次 BATCH-20260515-003 已导入"},
        online_snapshot={"existing_batch": "BATCH-20260515-003"},
        diff_fields=["import_batch_no"],
        resolved=False,
    )

    print("Seed data created successfully!")
    print(f"  Users: {User.objects.count()}")
    print(f"  Applications: {ExtensionApplication.objects.count()}")
    print(f"  Attachments: {Attachment.objects.count()}")
    print(f"  ProcessingRecords: {ProcessingRecord.objects.count()}")
    print(f"  AuditNotes: {AuditNote.objects.count()}")
    print(f"  ExceptionReasons: {ExceptionReason.objects.count()}")
    print(f"  VersionSnapshots: {VersionSnapshot.objects.count()}")
    print(f"  OfflineOnlineConflicts: {OfflineOnlineConflict.objects.count()}")
    print(f"  LedgerDifferences: {LedgerDifference.objects.count()}")
    print(f"  DutyQueues: {DutyQueue.objects.count()}")
    print(f"  ImportBatches: {ImportBatch.objects.count()}")


if __name__ == "__main__":
    seed()

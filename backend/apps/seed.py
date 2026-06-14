import os
import sys
import django

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
django.setup()

from datetime import date, timedelta
from decimal import Decimal
from apps.models import (
    User, Role, AppStatus, ExceptionType,
    ExtensionApplication, ImportBatch, Attachment,
    ProcessingRecord, AuditNote, ExceptionReason,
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

    applications_data = [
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
            "import_batch": batch1,
            "offline_ledger_ref": "LEDGER-C-003",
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
        },
    ]

    apps = []
    for i, data in enumerate(applications_data, 1):
        app = ExtensionApplication.objects.create(
            application_no=f"EXT-20260610-{i:04d}",
            **data,
        )
        apps.append(app)
        ProcessingRecord.objects.create(
            application=app,
            action="create",
            from_status="",
            to_status=data["status"],
            operator=u1,
            operator_role=Role.CREDIT_OFFICER,
            remark="系统seed创建",
        )

    Attachment.objects.create(
        application=apps[0],
        file_name="展期申请书.pdf",
        file_type="pdf",
        file_size=102400,
        uploaded_by=u1,
        is_evidence=True,
        description="展期申请表",
    )
    Attachment.objects.create(
        application=apps[0],
        file_name="财务报表2025.xlsx",
        file_type="xlsx",
        file_size=204800,
        uploaded_by=u1,
        is_evidence=True,
        description="2025年度财务报表",
    )
    Attachment.objects.create(
        application=apps[1],
        file_name="展期申请书.pdf",
        file_type="pdf",
        file_size=98000,
        uploaded_by=u1,
        is_evidence=True,
        description="展期申请表",
    )
    Attachment.objects.create(
        application=apps[3],
        file_name="贷款合同.pdf",
        file_type="pdf",
        file_size=51200,
        uploaded_by=u1,
        is_evidence=False,
        description="原贷款合同",
    )

    AuditNote.objects.create(
        application=apps[1],
        note_type="review",
        content="材料齐全，建议通过",
        author=u2,
    )
    AuditNote.objects.create(
        application=apps[2],
        note_type="approval",
        content="已复核确认，同意展期",
        author=u3,
    )

    ExceptionReason.objects.create(
        application=apps[3],
        exception_type=ExceptionType.MATERIAL,
        detail="缺少还款能力证明材料",
    )

    print("Seed data created successfully!")
    print(f"  Users: {User.objects.count()}")
    print(f"  Applications: {ExtensionApplication.objects.count()}")
    print(f"  Attachments: {Attachment.objects.count()}")
    print(f"  Import Batches: {ImportBatch.objects.count()}")


if __name__ == "__main__":
    seed()

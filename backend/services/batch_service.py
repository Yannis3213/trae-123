from datetime import datetime
from app import db
from models import MerchantFiling, ProcessingRecord, User, BatchItemResult
from utils import generate_filing_no


def process_single_item(item, row_idx, user, batch_id, handler_street):
    merchant_name = item.get('merchant_name', '')
    business_license = item.get('business_license', '')
    from models import ImportBatch, BatchItemResult
    error_code = None
    error_message = None
    filing_id = None

    if not merchant_name:
        error_code = BatchItemResult.ERROR_MISSING_FIELD
        error_message = f'第{row_idx}行：缺少商户名称'
    elif business_license and MerchantFiling.query.filter_by(business_license=business_license).first():
        existing = MerchantFiling.query.filter_by(business_license=business_license).first()
        error_code = BatchItemResult.ERROR_DUPLICATE
        error_message = f'第{row_idx}行：统一社会信用代码【{business_license}】已存在，备案单号：{existing.filing_no}'

    if not error_code:
        from datetime import timedelta
        deadline = None
        if item.get('deadline'):
            try:
                deadline = datetime.strptime(item['deadline'], '%Y-%m-%d')
            except:
                deadline = datetime.now() + timedelta(days=10)
        else:
            deadline = datetime.now() + timedelta(days=10)

        filing = MerchantFiling(
            filing_no=generate_filing_no(),
            merchant_name=merchant_name,
            merchant_type=item.get('merchant_type'),
            business_license=business_license or None,
            legal_person=item.get('legal_person'),
            contact_phone=item.get('contact_phone'),
            address=item.get('address'),
            business_scope=item.get('business_scope'),
            responsible_person=user.real_name,
            priority=item.get('priority', MerchantFiling.PRIORITY_NORMAL),
            deadline=deadline,
            current_handler=handler_street.real_name if handler_street else None,
            current_handler_id=handler_street.id if handler_street else None,
            status=MerchantFiling.STATUS_PENDING_SIGN,
            workflow_stage=MerchantFiling.STAGE_REVIEW,
            batch_id=batch_id,
            created_by=user.id,
            review_deadline=datetime.now() + timedelta(days=3),
            site_check_deadline=datetime.now() + timedelta(days=7)
        )
        db.session.add(filing)
        db.session.flush()
        filing_id = filing.id

        record = ProcessingRecord(
            filing_id=filing.id,
            action=ProcessingRecord.ACTION_SUBMIT,
            from_status=MerchantFiling.STATUS_DRAFT,
            to_status=MerchantFiling.STATUS_PENDING_SIGN,
            operator_id=user.id,
            operator_name=user.real_name,
            operator_role=user.role,
            result=ProcessingRecord.RESULT_SUCCESS,
            remark=f'批量导入提交（批次ID：{batch_id}）'
        )
        db.session.add(record)

    return filing_id, error_code, error_message

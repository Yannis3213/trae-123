import uuid
import json
from ninja import Router, File, UploadedFile
from django.http import HttpRequest
from django.db import transaction
from datetime import datetime
from settlement.models import (
    BatchImport, BatchImportDetail, SettlementApplication,
    SupplierSettlement, InvoiceVerification, PaymentRequest,
    UserProfile
)

router = Router()


def get_user_role(user):
    if not user.is_authenticated:
        return ''
    profile = UserProfile.objects.filter(user=user).first()
    return profile.role if profile else ''


@router.get('')
def list_imports(request: HttpRequest, page: int = 1, page_size: int = 20):
    query = BatchImport.objects.all().order_by('-created_at')
    total = query.count()
    start = (page - 1) * page_size
    items = query[start:start + page_size]

    result = []
    for item in items:
        result.append({
            'id': item.id,
            'import_no': item.import_no,
            'file_name': item.file_name,
            'total_count': item.total_count,
            'success_count': item.success_count,
            'fail_count': item.fail_count,
            'status': item.status,
            'imported_by': item.imported_by.username if item.imported_by else None,
            'created_at': item.created_at,
            'completed_at': item.completed_at,
            'remark': item.remark,
        })

    return {
        'items': result,
        'total': total,
        'page': page,
        'page_size': page_size,
    }


@router.get('/{batch_id}')
def get_import_detail(request: HttpRequest, batch_id: int):
    try:
        batch = BatchImport.objects.get(id=batch_id)
    except BatchImport.DoesNotExist:
        return 404, {'error': '批次不存在'}

    details = batch.details.all().order_by('row_number')
    detail_list = []
    for d in details:
        detail_list.append({
            'id': d.id,
            'row_number': d.row_number,
            'application_no': d.application_no,
            'success': d.success,
            'fail_reason': d.fail_reason,
            'application_id': d.application_id,
            'raw_data': d.raw_data,
            'created_at': d.created_at,
        })

    return {
        'batch': {
            'id': batch.id,
            'import_no': batch.import_no,
            'file_name': batch.file_name,
            'total_count': batch.total_count,
            'success_count': batch.success_count,
            'fail_count': batch.fail_count,
            'status': batch.status,
            'imported_by': batch.imported_by.username if batch.imported_by else None,
            'created_at': batch.created_at,
            'completed_at': batch.completed_at,
            'remark': batch.remark,
        },
        'details': detail_list,
    }


@router.post('/upload')
def upload_batch(request: HttpRequest, file: UploadedFile = File(...)):
    user = request.user
    if not user.is_authenticated:
        return 401, {'error': '请先登录'}

    import_no = f'IMP{datetime.now().strftime("%Y%m%d%H%M%S")}{uuid.uuid4().hex[:6].upper()}'

    batch = BatchImport.objects.create(
        import_no=import_no,
        file_name=file.name,
        imported_by=user,
        status='processing',
    )

    try:
        content = file.read().decode('utf-8')
        lines = content.strip().split('\n')

        if not lines:
            batch.status = 'completed'
            batch.save()
            return {'batch_id': batch.id, 'import_no': import_no, 'total_count': 0}

        headers = [h.strip() for h in lines[0].split(',')]
        data_lines = lines[1:]

        batch.total_count = len(data_lines)
        batch.save()

        success_count = 0
        fail_count = 0

        for idx, line in enumerate(data_lines, start=1):
            try:
                values = [v.strip() for v in line.split(',')]
                row_data = dict(zip(headers, values))

                application_no = row_data.get('申请单号', '') or row_data.get('application_no', '')
                supplier_name = row_data.get('供应商名称', '') or row_data.get('supplier_name', '')
                total_amount_str = row_data.get('结算金额', '') or row_data.get('total_amount', '0')
                settlement_type = row_data.get('结算类型', '') or row_data.get('settlement_type', '')
                travel_group_no = row_data.get('团号', '') or row_data.get('travel_group_no', '')

                errors = []
                if not application_no:
                    errors.append('缺少申请单号')
                if not supplier_name:
                    errors.append('缺少供应商名称')
                try:
                    total_amount = float(total_amount_str) if total_amount_str else 0
                except ValueError:
                    errors.append('结算金额格式错误')
                    total_amount = 0
                if not settlement_type:
                    errors.append('缺少结算类型')

                if errors:
                    fail_count += 1
                    BatchImportDetail.objects.create(
                        batch=batch,
                        row_number=idx,
                        application_no=application_no,
                        success=False,
                        fail_reason='; '.join(errors),
                        raw_data=line,
                    )
                    continue

                existing = SettlementApplication.objects.filter(application_no=application_no).first()
                if existing:
                    fail_count += 1
                    BatchImportDetail.objects.create(
                        batch=batch,
                        row_number=idx,
                        application_no=application_no,
                        success=False,
                        fail_reason='申请单号已存在',
                        raw_data=line,
                    )
                    continue

                with transaction.atomic():
                    app = SettlementApplication.objects.create(
                        application_no=application_no,
                        supplier_name=supplier_name,
                        total_amount=total_amount,
                        settlement_type=settlement_type,
                        travel_group_no=travel_group_no,
                        created_by=user,
                        status='pending',
                    )
                    SupplierSettlement.objects.create(application=app)
                    InvoiceVerification.objects.create(application=app)
                    PaymentRequest.objects.create(application=app)

                    success_count += 1
                    BatchImportDetail.objects.create(
                        batch=batch,
                        row_number=idx,
                        application_no=application_no,
                        success=True,
                        raw_data=line,
                        application=app,
                    )

            except Exception as e:
                fail_count += 1
                BatchImportDetail.objects.create(
                    batch=batch,
                    row_number=idx,
                    success=False,
                    fail_reason=f'解析错误: {str(e)}',
                    raw_data=line,
                )

        batch.success_count = success_count
        batch.fail_count = fail_count
        batch.status = 'completed'
        batch.completed_at = datetime.now()
        batch.remark = f'导入完成，成功{success_count}条，失败{fail_count}条'
        batch.save()

    except Exception as e:
        batch.status = 'failed'
        batch.remark = f'导入失败: {str(e)}'
        batch.save()
        return 500, {'error': str(e)}

    return {
        'batch_id': batch.id,
        'import_no': import_no,
        'total_count': batch.total_count,
        'success_count': success_count,
        'fail_count': fail_count,
    }


@router.post('/generate-sample')
def generate_sample(request: HttpRequest):
    sample = """申请单号,供应商名称,团号,结算金额,结算类型,币种
JS2024001,北京山水旅行社,TSH20240101,15000.00,地接费,CNY
JS2024002,上海风华酒店,TSH20240102,28000.50,住宿费,CNY
JS2024003,广州美食餐饮,TSH20240103,8500.00,餐饮费,CNY
"""
    return {'content': sample, 'filename': 'settlement_sample.csv'}

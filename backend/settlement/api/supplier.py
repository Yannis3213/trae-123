from ninja import Router
from django.http import HttpRequest
from datetime import datetime
from settlement.models import (
    SupplierSettlement, SettlementApplication, UserProfile, OperationLog
)
from settlement.schemas import SupplierSettlementSchema, SupplierSettlementUpdate

router = Router()


def get_user_role(user):
    if not user.is_authenticated:
        return ''
    profile = UserProfile.objects.filter(user=user).first()
    return profile.role if profile else ''


def add_log(application, action, operator, remark=''):
    role = get_user_role(operator) if operator and operator.is_authenticated else ''
    OperationLog.objects.create(
        application=application,
        action=action,
        operator=operator if operator and operator.is_authenticated else None,
        operator_role=role,
        remark=remark,
        old_status=application.status,
        new_status=application.status,
    )


@router.get('/{app_id}', response=SupplierSettlementSchema)
def get_supplier_settlement(request: HttpRequest, app_id: int):
    try:
        ss = SupplierSettlement.objects.get(application_id=app_id)
    except SupplierSettlement.DoesNotExist:
        return 404, None

    return SupplierSettlementSchema(
        id=ss.id,
        supplier_contact=ss.supplier_contact,
        supplier_phone=ss.supplier_phone,
        bank_name=ss.bank_name,
        bank_account=ss.bank_account,
        contract_no=ss.contract_no,
        settlement_items=ss.settlement_items,
        verified=ss.verified,
        verified_by=ss.verified_by.username if ss.verified_by else None,
        verified_at=ss.verified_at,
    )


@router.put('/{app_id}')
def update_supplier_settlement(request: HttpRequest, app_id: int, payload: SupplierSettlementUpdate):
    user = request.user
    role = get_user_role(user)

    if not role:
        return 401, {'error': '请先登录'}

    if role not in ('supplier_settlement', 'operation_specialist', 'guide_supervisor', 'operation_head'):
        return 403, {'error': '您没有权限修改供应商结算信息'}

    try:
        ss = SupplierSettlement.objects.get(application_id=app_id)
        app = ss.application
    except SupplierSettlement.DoesNotExist:
        try:
            app = SettlementApplication.objects.get(id=app_id)
            ss = SupplierSettlement.objects.create(application=app)
        except SettlementApplication.DoesNotExist:
            return 404, {'error': '申请单不存在'}

    if app.status == 'approved':
        return 400, {'error': '申请单已验收通过，不可再修改'}

    changes = []
    if ss.supplier_contact != payload.supplier_contact:
        changes.append(f'联系人: {ss.supplier_contact or "空"} → {payload.supplier_contact or "空"}')
    if ss.bank_name != payload.bank_name:
        changes.append(f'开户银行: {ss.bank_name or "空"} → {payload.bank_name or "空"}')
    if ss.bank_account != payload.bank_account:
        changes.append(f'银行账号变更')
    if ss.contract_no != payload.contract_no:
        changes.append(f'合同编号: {ss.contract_no or "空"} → {payload.contract_no or "空"}')

    ss.supplier_contact = payload.supplier_contact
    ss.supplier_phone = payload.supplier_phone
    ss.bank_name = payload.bank_name
    ss.bank_account = payload.bank_account
    ss.contract_no = payload.contract_no
    ss.settlement_items = payload.settlement_items

    if ss.verified and role != 'operation_head':
        ss.verified = False
        ss.verified_by = None
        ss.verified_at = None
        changes.append('已核对状态被重置（修改后需重新核对）')

    ss.save()

    remark = '更新供应商结算信息'
    if changes:
        remark += '；' + '; '.join(changes)
    add_log(app, 'supplier_update', user, remark)

    return {'message': '供应商结算信息更新成功', 'verified': ss.verified}


@router.post('/{app_id}/verify')
def verify_supplier_settlement(request: HttpRequest, app_id: int):
    user = request.user
    role = get_user_role(user)

    if role not in ('supplier_settlement', 'operation_head'):
        return 403, {'error': '只有供应商结算角色或运营负责人可以核对'}

    try:
        ss = SupplierSettlement.objects.get(application_id=app_id)
        app = ss.application
    except SupplierSettlement.DoesNotExist:
        return 404, {'error': '供应商结算记录不存在'}

    if not ss.supplier_contact or not ss.bank_name or not ss.bank_account:
        return 400, {'error': '供应商联系人、开户银行、银行账号为必填项，请先完善信息'}

    if not ss.contract_no:
        return 400, {'error': '合同编号不能为空，核对前请完善'}

    ss.verified = True
    ss.verified_by = user
    ss.verified_at = datetime.now()
    ss.save()

    add_log(app, 'supplier_verify', user, f'供应商结算信息核对通过，核对人：{user.username}')

    return {'message': '核对成功', 'verified': True}

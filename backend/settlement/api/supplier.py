from ninja import Router
from django.http import HttpRequest
from datetime import datetime
from settlement.models import SupplierSettlement, SettlementApplication, UserProfile
from settlement.schemas import SupplierSettlementSchema, SupplierSettlementUpdate

router = Router()


def get_user_role(user):
    if not user.is_authenticated:
        return ''
    profile = UserProfile.objects.filter(user=user).first()
    return profile.role if profile else ''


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

    try:
        ss = SupplierSettlement.objects.get(application_id=app_id)
    except SupplierSettlement.DoesNotExist:
        try:
            app = SettlementApplication.objects.get(id=app_id)
            ss = SupplierSettlement.objects.create(application=app)
        except SettlementApplication.DoesNotExist:
            return 404, {'error': '申请单不存在'}

    ss.supplier_contact = payload.supplier_contact
    ss.supplier_phone = payload.supplier_phone
    ss.bank_name = payload.bank_name
    ss.bank_account = payload.bank_account
    ss.contract_no = payload.contract_no
    ss.settlement_items = payload.settlement_items
    ss.save()

    return {'message': '供应商结算信息更新成功'}


@router.post('/{app_id}/verify')
def verify_supplier_settlement(request: HttpRequest, app_id: int):
    user = request.user
    role = get_user_role(user)

    if role not in ('supplier_settlement', 'operation_head'):
        return 403, {'error': '只有供应商结算角色或运营负责人可以核对'}

    try:
        ss = SupplierSettlement.objects.get(application_id=app_id)
    except SupplierSettlement.DoesNotExist:
        return 404, {'error': '供应商结算记录不存在'}

    ss.verified = True
    ss.verified_by = user
    ss.verified_at = datetime.now()
    ss.save()

    return {'message': '核对成功', 'verified': True}

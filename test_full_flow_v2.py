import os
import sys
import django
from datetime import timedelta

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
sys.path.insert(0, '/Users/kuzhiluoya/Desktop/zqzl/yannis3213/trae-123-6/backend')
django.setup()

from django.utils import timezone
from apps.contract.models import ContractReview, User, Status, Stage
from apps.contract.api import execute_contract_action
from apps.contract.schemas import ProcessRequest

try:
    registrar = User.objects.get(username='contract_registrar')
    lawyer = User.objects.get(username='lawyer')
    leader = User.objects.get(username='review_leader')
    
    # 找一个合同并设置为待分派、未逾期
    contract = ContractReview.objects.first()
    if not contract:
        print('No contract found')
        sys.exit(1)
    
    # 重置状态并设置未来的截止时间
    contract.status = Status.PENDING_ASSIGN
    contract.current_stage = Stage.CONTRACT_REVIEW
    contract.current_handler = None
    contract.deadline = timezone.now() + timedelta(days=7)
    contract.save()
    
    print(f'Contract: {contract.contract_no}, v{contract.version}')
    print(f'Status: {contract.status}, Stage: {contract.current_stage}')
    print(f'Deadline: {contract.deadline}')
    print(f'Evidence flags: review={contract.review_entry_complete}, correction={contract.correction_complete}, archive={contract.archive_evidence_complete}')
    
    # Step 1: 分派
    print('\n--- Step 1: Assign ---')
    payload = ProcessRequest(
        action='assign',
        version=contract.version,
        remarks='test assign'
    )
    
    result = execute_contract_action(
        contract, registrar, 'assign', contract.version,
        payload=payload, assignee=lawyer
    )
    
    print(f'Success: {result.success}')
    if not result.success:
        print(f'Error: {result.error_code} - {result.error_message}')
        sys.exit(1)
    
    contract = result.contract
    print(f'New status: {contract.get_status_display()}')
    print(f'New stage: {contract.get_current_stage_display()}')
    print(f'New version: v{contract.version}')
    print(f'Handler: {contract.current_handler.username}')
    print(f'Records: {contract.records.count()}')
    print(f'Audit notes: {contract.audit_notes.count()}')
    
    # Step 2: 审核
    print('\n--- Step 2: Review ---')
    payload = ProcessRequest(
        action='review',
        version=contract.version,
        remarks='test review',
        evidence_complete=True
    )
    
    result = execute_contract_action(
        contract, lawyer, 'review', contract.version,
        payload=payload
    )
    
    print(f'Success: {result.success}')
    if not result.success:
        print(f'Error: {result.error_code} - {result.error_message}')
        print('(如果是证据缺失，检查是否要求了archive证据)')
    else:
        contract = result.contract
        print(f'New status: {contract.get_status_display()}')
        print(f'New stage: {contract.get_current_stage_display()}')
        print(f'New version: v{contract.version}')
        print(f'Records: {contract.records.count()}')
        print(f'Audit notes: {contract.audit_notes.count()}')
    
    # Step 3: 尝试归档（应该失败，因为缺少archive证据）
    print('\n--- Step 3: Archive without evidence (should fail) ---')
    payload = ProcessRequest(
        action='archive',
        version=contract.version,
        remarks='test archive',
        evidence_complete=True
    )
    
    result = execute_contract_action(
        contract, leader, 'archive', contract.version,
        payload=payload
    )
    
    print(f'Success: {result.success}')
    print(f'Error code: {result.error_code}')
    print(f'Error message: {result.error_message}')
    
    if result.error_code == '42201':
        print('✓ 正确拦截：缺少定稿归档证据')
    else:
        print('⚠️  拦截错误或未拦截')
    
    # 检查数据落库
    print('\n--- Data verification ---')
    records = list(contract.records.all()[:5])
    for r in records:
        print(f'Record: {r.action} by {r.operator.username}')
        if r.from_status or r.to_status:
            print(f'  Status: {r.from_status} → {r.to_status}')
        if r.from_stage or r.to_stage:
            print(f'  Stage: {r.from_stage} → {r.to_stage}')
    
    notes = list(contract.audit_notes.all()[:5])
    for n in notes:
        print(f'Audit: {n.note_type} - {n.content[:60]}...')
        
except Exception as e:
    print(f'Error: {e}')
    import traceback
    traceback.print_exc()

import os
import sys
import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
sys.path.insert(0, '/Users/kuzhiluoya/Desktop/zqzl/yannis3213/trae-123-6/backend')
django.setup()

from apps.contract.models import ContractReview, User, Status, Stage
from apps.contract.api import execute_contract_action
from apps.contract.schemas import ProcessRequest

try:
    registrar = User.objects.get(username='contract_registrar')
    lawyer = User.objects.get(username='lawyer')
    
    contract = ContractReview.objects.filter(status=Status.PENDING_ASSIGN).first()
    if not contract:
        contract = ContractReview.objects.first()
        contract.status = Status.PENDING_ASSIGN
        contract.current_stage = Stage.CONTRACT_REVIEW
        contract.current_handler = None
        contract.save()
    
    print(f'Contract: {contract.contract_no}, v{contract.version}, {contract.status}')
    print(f'Registrar: {registrar.username}, role={registrar.role}')
    print(f'Lawyer: {lawyer.username}, role={lawyer.role}')
    
    payload = ProcessRequest(
        action='assign',
        version=contract.version,
        remarks='test'
    )
    
    print('Calling execute_contract_action...')
    result = execute_contract_action(
        contract, registrar, 'assign', contract.version,
        payload=payload, assignee=lawyer
    )
    
    print(f'Result: success={result.success}')
    if not result.success:
        print(f'Error: {result.error_code} - {result.error_message}')
    else:
        print(f'New status: {result.contract.status}, v{result.contract.version}')
        print(f'Records: {result.contract.records.count()}')
        print(f'Audit notes: {result.contract.audit_notes.count()}')
        
except Exception as e:
    print(f'Error: {e}')
    import traceback
    traceback.print_exc()

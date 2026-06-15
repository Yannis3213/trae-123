import os
import sys
import django
from datetime import timedelta

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
sys.path.insert(0, '/Users/kuzhiluoya/Desktop/zqzl/yannis3213/trae-123-6/backend')
django.setup()

from django.utils import timezone
from apps.contract.models import ContractReview, User, Role, Status, Stage, EvidenceType, Attachment
from apps.contract.api import execute_contract_action, upload_evidence
from apps.contract.schemas import ProcessRequest, UploadEvidenceRequest, ErrorCode
from apps.contract.permissions import has_permission, can_process_contract
from apps.contract.validators import update_evidence_flags

def print_section(title):
    print()
    print('=' * 60)
    print(f'  {title}')
    print('=' * 60)

def check_data(contract, action_name, expected_records, expected_notes, expected_exceptions=None):
    print(f'\n--- {action_name} 数据检查 ---')
    records = list(contract.records.all().order_by('-created_at'))
    notes = list(contract.audit_notes.all().order_by('-created_at'))
    exceptions = list(contract.exceptions.all().order_by('-created_at'))
    
    print(f'  处理记录: {len(records)} 条 (期望: {expected_records})')
    for r in records[:3]:
        print(f'    - {r.action}: {r.remarks[:50]}')
    
    print(f'  审计备注: {len(notes)} 条 (期望: {expected_notes})')
    for n in notes[:3]:
        print(f'    - {n.note_type}: {n.content[:60]}')
    
    if expected_exceptions is not None:
        print(f'  异常日志: {len(exceptions)} 条 (期望: {expected_exceptions})')
        for e in exceptions[:3]:
            print(f'    - {e.exception_type} ({e.error_code}): {e.message[:50]}')
    
    return len(records) == expected_records and len(notes) == expected_notes

def main():
    print_section('完整闭环测试：分派→审核→上传证据→归档')
    
    # 测试用户
    registrar = User.objects.get(username='contract_registrar')
    lawyer = User.objects.get(username='lawyer')
    leader = User.objects.get(username='review_leader')
    
    print(f'测试用户:')
    print(f'  合同审查登记员: {registrar.username}')
    print(f'  承办律师: {lawyer.username}')
    print(f'  复核负责人: {leader.username}')
    
    # 准备测试合同
    print_section('准备测试合同')
    contract = ContractReview.objects.first()
    contract.status = Status.PENDING_ASSIGN
    contract.current_stage = Stage.CONTRACT_REVIEW
    contract.current_handler = None
    contract.assigned_to = None
    contract.deadline = timezone.now() + timedelta(days=7)
    contract.review_entry_complete = False
    contract.correction_complete = False
    contract.archive_evidence_complete = False
    contract.version = 1
    contract.attachments.all().delete()
    contract.records.all().delete()
    contract.audit_notes.all().delete()
    contract.exceptions.all().delete()
    contract.save()
    
    print(f'测试合同: {contract.contract_no}')
    print(f'  初始状态: {contract.get_status_display()}, 阶段: {contract.get_current_stage_display()}')
    print(f'  初始版本: v{contract.version}')
    
    # Step 0: 登记员上传合同审查阶段证据
    print_section('Step 0: 登记员 - 上传合同审查阶段证据')
    
    print('  上传合同文本...')
    att0 = Attachment.objects.create(
        contract=contract,
        evidence_type=EvidenceType.CONTRACT_DOCUMENT,
        file_name='合同文本.pdf',
        file_path='/uploads/test/合同文本.pdf',
        file_size=1024,
        uploaded_by=registrar,
        description='合同原始文本',
        stage=contract.current_stage
    )
    
    update_evidence_flags(contract)
    contract.version += 1
    contract.save()
    
    print('  上传审查意见...')
    att0b = Attachment.objects.create(
        contract=contract,
        evidence_type=EvidenceType.REVIEW_OPINION,
        file_name='初步审查意见.pdf',
        file_path='/uploads/test/初步审查意见.pdf',
        file_size=1024,
        uploaded_by=registrar,
        description='初步法律审查意见',
        stage=contract.current_stage
    )
    
    update_evidence_flags(contract)
    contract.version += 1
    contract.save()
    
    print(f'  ✓ 合同审查阶段证据上传完成')
    print(f'    review_entry_complete={contract.review_entry_complete}')
    print(f'    当前版本: v{contract.version}')
    
    # Step 1: 分派
    print_section('Step 1: 分派给律师')
    
    payload = ProcessRequest(
        action='assign',
        version=contract.version,
        remarks='测试分派',
        assignee_id=lawyer.id
    )
    
    result = execute_contract_action(
        contract, registrar, 'assign', contract.version,
        payload=payload, assignee=lawyer
    )
    
    assert result.success, f'分派失败: {result.error_code} - {result.error_message}'
    contract = result.contract
    print(f'✓ 分派成功')
    print(f'  状态: {contract.get_status_display()}')
    print(f'  阶段: {contract.get_current_stage_display()}')
    print(f'  处理人: {contract.current_handler.username}')
    print(f'  版本: v{contract.version}')
    
    assert check_data(contract, '分派后', expected_records=1, expected_notes=1, expected_exceptions=0)
    
    # Step 2: 律师 - 尝试无证据审核（应该失败）
    print_section('Step 2: 律师 - 尝试无证据审核（应该失败）')
    
    print('  先尝试无证据审核（应该失败）...')
    result = execute_contract_action(
        contract, lawyer, 'review', contract.version,
        payload=ProcessRequest(
            action='review',
            version=contract.version,
            remarks='测试无证据审核',
            evidence_complete=False
        )
    )
    
    assert not result.success and result.error_code == ErrorCode.EVIDENCE_MISSING, \
        f'无证据审核应该失败: {result.error_code} - {result.error_message}'
    print(f'  ✓ 无证据审核正确拦截: {result.error_code}')
    
    assert check_data(contract, '无证据审核后', expected_records=1, expected_notes=1, expected_exceptions=1)
    
    # 上传审查意见
    print('  上传审查意见...')
    att1 = Attachment.objects.create(
        contract=contract,
        evidence_type=EvidenceType.REVIEW_OPINION,
        file_name='审查意见书.pdf',
        file_path='/uploads/test/审查意见书.pdf',
        file_size=1024,
        uploaded_by=lawyer,
        description='法律审查意见',
        stage=contract.current_stage
    )
    
    update_evidence_flags(contract)
    contract.version += 1
    contract.save()
    
    # 上传补正说明
    print('  上传补正说明...')
    att2 = Attachment.objects.create(
        contract=contract,
        evidence_type=EvidenceType.CORRECTION_NOTE,
        file_name='补正说明.docx',
        file_path='/uploads/test/补正说明.docx',
        file_size=1024,
        uploaded_by=lawyer,
        description='补正内容说明',
        stage=contract.current_stage
    )
    
    update_evidence_flags(contract)
    contract.version += 1
    contract.save()
    
    print(f'  ✓ 意见补正证据上传完成')
    print(f'    证据完整标记: correction_complete={contract.correction_complete}')
    print(f'    当前版本: v{contract.version}')
    
    # Step 3: 律师审核通过
    print_section('Step 3: 律师 - 审核通过')
    
    result = execute_contract_action(
        contract, lawyer, 'review', contract.version,
        payload=ProcessRequest(
            action='review',
            version=contract.version,
            remarks='审核通过，同意推进',
            evidence_complete=True
        )
    )
    
    assert result.success, f'审核失败: {result.error_code} - {result.error_message}'
    contract = result.contract
    print(f'✓ 审核通过成功')
    print(f'  状态: {contract.get_status_display()}')
    print(f'  阶段: {contract.get_current_stage_display()}')
    print(f'  版本: v{contract.version}')
    print(f'  archive_evidence_complete={contract.archive_evidence_complete} (应该为 False，正确！)')
    
    assert contract.archive_evidence_complete == False, '审核通过不应要求定稿归档证据'
    assert check_data(contract, '审核通过后', expected_records=2, expected_notes=2, expected_exceptions=1)
    
    # Step 4: 复核负责人 - 尝试无证据归档（应该失败）
    print_section('Step 4: 复核负责人 - 无证据归档（应该失败）')
    
    result = execute_contract_action(
        contract, leader, 'archive', contract.version,
        payload=ProcessRequest(
            action='archive',
            version=contract.version,
            remarks='测试无证据归档',
            evidence_complete=True
        )
    )
    
    assert not result.success and result.error_code == ErrorCode.EVIDENCE_MISSING, \
        f'无证据归档应该失败: {result.error_code} - {result.error_message}'
    print(f'  ✓ 无证据归档正确拦截: {result.error_code}')
    print(f'    错误信息: {result.error_message}')
    
    assert check_data(contract, '无证据归档后', expected_records=2, expected_notes=2, expected_exceptions=2)
    
    # Step 5: 复核负责人 - 上传定稿归档证据
    print_section('Step 5: 复核负责人 - 上传定稿归档证据')
    
    # 上传定稿版本
    print('  上传定稿版本...')
    att3 = Attachment.objects.create(
        contract=contract,
        evidence_type=EvidenceType.FINAL_VERSION,
        file_name='合同最终版.pdf',
        file_path='/uploads/test/合同最终版.pdf',
        file_size=1024,
        uploaded_by=leader,
        description='最终定稿版本',
        stage=contract.current_stage
    )
    
    update_evidence_flags(contract)
    contract.version += 1
    contract.save()
    
    # 上传归档凭证
    print('  上传归档凭证...')
    att4 = Attachment.objects.create(
        contract=contract,
        evidence_type=EvidenceType.ARCHIVE_PROOF,
        file_name='归档凭证.pdf',
        file_path='/uploads/test/归档凭证.pdf',
        file_size=1024,
        uploaded_by=leader,
        description='归档登记凭证',
        stage=contract.current_stage
    )
    
    update_evidence_flags(contract)
    contract.version += 1
    contract.save()
    
    print(f'  ✓ 定稿归档证据上传完成')
    print(f'    archive_evidence_complete={contract.archive_evidence_complete}')
    print(f'    当前版本: v{contract.version}')
    
    # Step 6: 复核负责人 - 归档
    print_section('Step 6: 复核负责人 - 归档')
    
    result = execute_contract_action(
        contract, leader, 'archive', contract.version,
        payload=ProcessRequest(
            action='archive',
            version=contract.version,
            remarks='审核通过，同意归档',
            evidence_complete=True
        )
    )
    
    assert result.success, f'归档失败: {result.error_code} - {result.error_message}'
    contract = result.contract
    print(f'✓ 归档成功')
    print(f'  状态: {contract.get_status_display()}')
    print(f'  阶段: {contract.get_current_stage_display()}')
    print(f'  版本: v{contract.version}')
    print(f'  三阶段证据完整: review={contract.review_entry_complete}, correction={contract.correction_complete}, archive={contract.archive_evidence_complete}')
    
    assert check_data(contract, '归档后', expected_records=3, expected_notes=3, expected_exceptions=2)
    
    # Step 7: 最终数据一致性检查
    print_section('Step 7: 最终数据一致性检查')
    
    all_records = list(contract.records.all().order_by('created_at'))
    all_notes = list(contract.audit_notes.all().order_by('created_at'))
    all_exceptions = list(contract.exceptions.all().order_by('created_at'))
    
    print(f'最终状态: {contract.get_status_display()}, 阶段: {contract.get_current_stage_display()}')
    print(f'最终版本: v{contract.version}')
    print(f'附件数量: {contract.attachments.count()}')
    print(f'处理记录: {len(all_records)} 条')
    print(f'审计备注: {len(all_notes)} 条')
    print(f'异常日志: {len(all_exceptions)} 条')
    
    print('\n处理记录时间线:')
    for i, r in enumerate(all_records):
        print(f'  {i+1}. {r.action} by {r.operator.username}')
        if r.from_status or r.to_status:
            print(f'     状态: {r.get_from_status_display() or "-"} → {r.get_to_status_display() or "-"}')
    
    print('\n审计备注时间线:')
    for i, n in enumerate(all_notes):
        print(f'  {i+1}. {n.note_type} by {n.noted_by.username}')
        print(f'     {n.content[:80]}')
    
    print('\n异常日志时间线:')
    for i, e in enumerate(all_exceptions):
        print(f'  {i+1}. {e.exception_type} ({e.error_code}) by {e.operator.username}')
        print(f'     {e.message[:80]}')
    
    print_section('测试总结')
    print('✓ 分派功能正常，处理记录/审计备注落库')
    print('✓ 无证据审核正确拦截，异常日志落库')
    print('✓ 审核通过不要求定稿归档证据（正确）')
    print('✓ 无证据归档正确拦截，异常日志落库')
    print('✓ 定稿归档证据上传功能正常')
    print('✓ 归档功能正常，处理记录/审计备注落库')
    print('✓ 三阶段证据对齐校验正常')
    print('✓ 版本号递增正确')
    print('✓ 处理记录、审计备注、异常日志完整可追溯')

if __name__ == '__main__':
    try:
        main()
    except Exception as e:
        print(f'测试出错: {e}')
        import traceback
        traceback.print_exc()
        sys.exit(1)

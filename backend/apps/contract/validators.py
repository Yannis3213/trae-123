from datetime import timedelta
from django.utils import timezone
from .models import ContractReview, Attachment, EvidenceType, Stage, Status, WarningStatus
from .permissions import STAGE_EVIDENCE_REQUIREMENTS
from .schemas import ErrorCode
from django.db import transaction


class ValidationResult:
    def __init__(self, success: bool, error_code: str = None, error_message: str = None, missing_evidence=None):
        self.success = success
        self.error_code = error_code
        self.error_message = error_message
        self.missing_evidence = missing_evidence or []

    def __bool__(self):
        return self.success


def validate_evidence(contract: ContractReview, target_stage: Stage = None) -> ValidationResult:
    stage = target_stage or contract.current_stage
    stage_config = STAGE_EVIDENCE_REQUIREMENTS.get(stage, {})
    if not stage_config:
        return ValidationResult(True)

    required_types = stage_config.get('required_types', set())
    existing_types = set(
        contract.attachments.filter(stage=stage).values_list('evidence_type', flat=True)
    )

    missing = required_types - existing_types

    if missing:
        missing_labels = [dict(EvidenceType.choices).get(t, t) for t in missing]
        return ValidationResult(
            False,
            ErrorCode.EVIDENCE_MISSING,
            f'{stage_config.get("label", "当前阶段")}缺少必填证据：{", ".join(missing_labels)}',
            missing_evidence=list(missing)
        )

    return ValidationResult(True)


def validate_stage_alignment(contract: ContractReview) -> ValidationResult:
    review_ok = contract.review_entry_complete or contract.current_stage != Stage.CONTRACT_REVIEW
    correction_ok = contract.correction_complete or contract.current_stage != Stage.OPINION_CORRECTION
    archive_ok = contract.archive_evidence_complete or contract.current_stage != Stage.FINAL_ARCHIVE

    issues = []
    if contract.current_stage == Stage.CONTRACT_REVIEW and not review_ok:
        issues.append('合同审查入口数据未完成')
    if contract.current_stage == Stage.OPINION_CORRECTION and not correction_ok:
        issues.append('意见补正过程核对未完成')
    if contract.current_stage == Stage.FINAL_ARCHIVE and not archive_ok:
        issues.append('定稿归档最终证据未完成')

    if issues:
        return ValidationResult(
            False,
            ErrorCode.STAGE_MISMATCH,
            '阶段数据不完整：' + '; '.join(issues)
        )

    if contract.current_stage == Stage.FINAL_ARCHIVE:
        if not contract.review_entry_complete:
            return ValidationResult(
                False,
                ErrorCode.STAGE_MISMATCH,
                '合同审查、意见补正、定稿归档数据未对齐：合同审查入口数据不完整'
            )
        if not contract.correction_complete:
            return ValidationResult(
                False,
                ErrorCode.STAGE_MISMATCH,
                '合同审查、意见补正、定稿归档数据未对齐：意见补正过程核对不完整'
            )
        if not contract.archive_evidence_complete:
            return ValidationResult(
                False,
                ErrorCode.STAGE_MISMATCH,
                '合同审查、意见补正、定稿归档数据未对齐：定稿归档最终证据不完整'
            )

    return ValidationResult(True)


def validate_version(contract: ContractReview, expected_version: int) -> ValidationResult:
    if contract.version != expected_version:
        return ValidationResult(
            False,
            ErrorCode.VERSION_CONFLICT,
            f'版本冲突：当前版本为{contract.version}，您提交的版本为{expected_version}，请刷新后重试'
        )
    return ValidationResult(True)


def validate_deadline(contract: ContractReview) -> ValidationResult:
    if contract.deadline and timezone.now() > contract.deadline:
        return ValidationResult(
            False,
            ErrorCode.DEADLINE_PASSED,
            f'单据已逾期，截止时间为{contract.deadline.strftime("%Y-%m-%d %H:%M")}'
        )
    return ValidationResult(True)


def validate_stage_deadline(contract: ContractReview) -> ValidationResult:
    if contract.stage_deadline and timezone.now() > contract.stage_deadline:
        return ValidationResult(
            False,
            ErrorCode.OVERDUE_BLOCKED,
            f'阶段处理已超期，阶段截止时间为{contract.stage_deadline.strftime("%Y-%m-%d %H:%M")}'
        )
    return ValidationResult(True)


def validate_no_duplicate_submit(contract: ContractReview, action: str, user) -> ValidationResult:
    recent = contract.records.filter(
        action=action,
        operator=user,
        created_at__gte=timezone.now() - timedelta(minutes=5)
    ).first()
    if recent:
        return ValidationResult(
            False,
            ErrorCode.DUPLICATE_SUBMIT,
            f'5分钟内已执行过[{action}]操作，请勿重复提交'
        )
    return ValidationResult(True)


def validate_complete_transition(contract: ContractReview, target_stage: Stage) -> ValidationResult:
    if target_stage == Stage.OPINION_CORRECTION:
        result = validate_evidence(contract, Stage.CONTRACT_REVIEW)
        if not result:
            result.error_message = '进入意见补正前需先完成合同审查：' + result.error_message
            return result
    if target_stage == Stage.FINAL_ARCHIVE:
        result1 = validate_evidence(contract, Stage.CONTRACT_REVIEW)
        if not result1:
            result1.error_message = '进入定稿归档前需先完成：' + result1.error_message
            return result1
        result2 = validate_evidence(contract, Stage.OPINION_CORRECTION)
        if not result2:
            result2.error_message = '进入定稿归档前需先完成：' + result2.error_message
            return result2
    return ValidationResult(True)


@transaction.atomic
def update_evidence_flags(contract: ContractReview):
    for stage, config in STAGE_EVIDENCE_REQUIREMENTS.items():
        required_types = config.get('required_types', set())
        existing_types = set(
            contract.attachments.filter(stage=stage).values_list('evidence_type', flat=True)
        )
        field_name = config.get('field')
        if field_name:
            setattr(contract, field_name, required_types.issubset(existing_types))

    all_complete = all([
        contract.review_entry_complete,
        contract.correction_complete,
        contract.archive_evidence_complete,
    ])
    contract.has_required_evidence = all_complete
    contract.save()


@transaction.atomic
def update_warning_status(contract: ContractReview):
    warning_status = contract.warning_status
    contract.is_overdue = (warning_status == WarningStatus.OVERDUE)
    contract.is_approaching = (warning_status == WarningStatus.APPROACHING)
    contract.save()


def update_all_warning_statuses():
    for contract in ContractReview.objects.exclude(status=Status.REVIEWED).filter(deadline__isnull=False):
        update_warning_status(contract)


def validate_all(contract: ContractReview, user, action: str, expected_version: int = None,
                 target_stage: Stage = None, target_status: Status = None,
                 skip_deadline: bool = False) -> ValidationResult:
    if expected_version is not None:
        result = validate_version(contract, expected_version)
        if not result:
            return result

    result = validate_no_duplicate_submit(contract, action, user)
    if not result:
        return result

    if not skip_deadline:
        result = validate_deadline(contract)
        if not result:
            return result
        result = validate_stage_deadline(contract)
        if not result:
            return result

    if target_stage:
        result = validate_complete_transition(contract, target_stage)
        if not result:
            return result
        result = validate_stage_alignment(contract)
        if not result:
            return result

    check_stage = target_stage or contract.current_stage
    if target_status == Status.REVIEWED or (target_stage and target_stage == Stage.FINAL_ARCHIVE):
        result = validate_evidence(contract, Stage.CONTRACT_REVIEW)
        if not result:
            return result
        result = validate_evidence(contract, Stage.OPINION_CORRECTION)
        if not result:
            return result
        result = validate_evidence(contract, Stage.FINAL_ARCHIVE)
        if not result:
            return result
        result = validate_stage_alignment(contract)
        if not result:
            return result
    else:
        result = validate_evidence(contract, check_stage)
        if not result:
            return result

    return ValidationResult(True)

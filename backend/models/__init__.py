from datetime import datetime
from app import db


class User(db.Model):
    __tablename__ = 'users'

    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(50), unique=True, nullable=False)
    password = db.Column(db.String(100), nullable=False)
    real_name = db.Column(db.String(50), nullable=False)
    role = db.Column(db.String(20), nullable=False)
    department = db.Column(db.String(100))
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    ROLE_COMMUNITY = 'community_worker'
    ROLE_STREET = 'street_clerk'
    ROLE_LEADER = 'leader'

    ROLE_NAMES = {
        ROLE_COMMUNITY: '社区专干',
        ROLE_STREET: '街道科员',
        ROLE_LEADER: '分管领导'
    }

    def to_dict(self):
        return {
            'id': self.id,
            'username': self.username,
            'real_name': self.real_name,
            'role': self.role,
            'role_name': self.ROLE_NAMES.get(self.role, self.role),
            'department': self.department
        }


class MerchantFiling(db.Model):
    __tablename__ = 'merchant_filings'

    id = db.Column(db.Integer, primary_key=True)
    filing_no = db.Column(db.String(50), unique=True, nullable=False)
    merchant_name = db.Column(db.String(200), nullable=False)
    merchant_type = db.Column(db.String(50))
    business_license = db.Column(db.String(50))
    legal_person = db.Column(db.String(50))
    contact_phone = db.Column(db.String(20))
    address = db.Column(db.String(300))
    business_scope = db.Column(db.String(500))
    responsible_person = db.Column(db.String(50))
    priority = db.Column(db.String(10), default='normal')
    deadline = db.Column(db.DateTime)
    current_handler = db.Column(db.String(50))
    current_handler_id = db.Column(db.Integer, db.ForeignKey('users.id'))
    status = db.Column(db.String(20), nullable=False, default='pending_sign')
    workflow_stage = db.Column(db.String(30), default='filing')
    version = db.Column(db.Integer, default=1)
    has_materials = db.Column(db.Boolean, default=False)
    has_evidence = db.Column(db.Boolean, default=False)
    review_deadline = db.Column(db.DateTime)
    site_check_deadline = db.Column(db.DateTime)
    return_reason = db.Column(db.Text)
    exception_tags = db.Column(db.String(500))
    batch_id = db.Column(db.Integer, db.ForeignKey('import_batches.id'))
    created_by = db.Column(db.Integer, db.ForeignKey('users.id'))
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    STATUS_PENDING_SIGN = 'pending_sign'
    STATUS_EXCEPTION_RETURN = 'exception_return'
    STATUS_SIGN_COMPLETE = 'sign_complete'
    STATUS_DRAFT = 'draft'
    STATUS_REVIEWING = 'reviewing'
    STATUS_SITE_CHECKING = 'site_checking'

    STATUS_NAMES = {
        STATUS_DRAFT: '草稿',
        STATUS_PENDING_SIGN: '待签收',
        STATUS_REVIEWING: '材料审核中',
        STATUS_SITE_CHECKING: '现场核查中',
        STATUS_EXCEPTION_RETURN: '异常回传',
        STATUS_SIGN_COMPLETE: '签收完成'
    }

    PRIORITY_HIGH = 'high'
    PRIORITY_NORMAL = 'normal'
    PRIORITY_LOW = 'low'

    PRIORITY_NAMES = {
        PRIORITY_HIGH: '高',
        PRIORITY_NORMAL: '中',
        PRIORITY_LOW: '低'
    }

    STAGE_FILING = 'filing'
    STAGE_REVIEW = 'review'
    STAGE_SITE_CHECK = 'site_check'
    STAGE_CONFIRM = 'confirm'

    STAGE_NAMES = {
        STAGE_FILING: '商户备案',
        STAGE_REVIEW: '材料审核',
        STAGE_SITE_CHECK: '现场核查',
        STAGE_CONFIRM: '确认签收'
    }

    def to_dict(self, include_relations=False):
        data = {
            'id': self.id,
            'filing_no': self.filing_no,
            'merchant_name': self.merchant_name,
            'merchant_type': self.merchant_type,
            'business_license': self.business_license,
            'legal_person': self.legal_person,
            'contact_phone': self.contact_phone,
            'address': self.address,
            'business_scope': self.business_scope,
            'responsible_person': self.responsible_person,
            'priority': self.priority,
            'priority_name': self.PRIORITY_NAMES.get(self.priority, self.priority),
            'deadline': self.deadline.strftime('%Y-%m-%d %H:%M:%S') if self.deadline else None,
            'current_handler': self.current_handler,
            'current_handler_id': self.current_handler_id,
            'status': self.status,
            'status_name': self.STATUS_NAMES.get(self.status, self.status),
            'workflow_stage': self.workflow_stage,
            'workflow_stage_name': self.STAGE_NAMES.get(self.workflow_stage, self.workflow_stage),
            'version': self.version,
            'has_materials': self.has_materials,
            'has_evidence': self.has_evidence,
            'review_deadline': self.review_deadline.strftime('%Y-%m-%d %H:%M:%S') if self.review_deadline else None,
            'site_check_deadline': self.site_check_deadline.strftime('%Y-%m-%d %H:%M:%S') if self.site_check_deadline else None,
            'return_reason': self.return_reason,
            'exception_tags': self.exception_tags.split(',') if self.exception_tags else [],
            'batch_id': self.batch_id,
            'created_by': self.created_by,
            'created_at': self.created_at.strftime('%Y-%m-%d %H:%M:%S') if self.created_at else None,
            'updated_at': self.updated_at.strftime('%Y-%m-%d %H:%M:%S') if self.updated_at else None
        }
        if include_relations:
            data['attachments'] = [a.to_dict() for a in self.attachments]
            data['processing_records'] = [r.to_dict() for r in self.processing_records]
            data['audit_notes'] = [n.to_dict() for n in self.audit_notes]
            data['exception_reasons'] = [e.to_dict() for e in self.exception_reasons]
        return data


class Attachment(db.Model):
    __tablename__ = 'attachments'

    id = db.Column(db.Integer, primary_key=True)
    filing_id = db.Column(db.Integer, db.ForeignKey('merchant_filings.id'), nullable=False)
    file_name = db.Column(db.String(200), nullable=False)
    file_type = db.Column(db.String(50))
    file_size = db.Column(db.Integer)
    file_path = db.Column(db.String(300))
    category = db.Column(db.String(50))
    uploaded_by = db.Column(db.Integer, db.ForeignKey('users.id'))
    uploaded_at = db.Column(db.DateTime, default=datetime.utcnow)

    filing = db.relationship('MerchantFiling', backref=db.backref('attachments', lazy='dynamic'))

    CATEGORY_MATERIAL = 'material'
    CATEGORY_EVIDENCE = 'evidence'
    CATEGORY_OTHER = 'other'

    CATEGORY_NAMES = {
        CATEGORY_MATERIAL: '备案材料',
        CATEGORY_EVIDENCE: '核查证据',
        CATEGORY_OTHER: '其他'
    }

    def to_dict(self):
        return {
            'id': self.id,
            'filing_id': self.filing_id,
            'file_name': self.file_name,
            'file_type': self.file_type,
            'file_size': self.file_size,
            'category': self.category,
            'category_name': self.CATEGORY_NAMES.get(self.category, self.category),
            'uploaded_by': self.uploaded_by,
            'uploaded_at': self.uploaded_at.strftime('%Y-%m-%d %H:%M:%S') if self.uploaded_at else None
        }


class ProcessingRecord(db.Model):
    __tablename__ = 'processing_records'

    id = db.Column(db.Integer, primary_key=True)
    filing_id = db.Column(db.Integer, db.ForeignKey('merchant_filings.id'), nullable=False)
    action = db.Column(db.String(50), nullable=False)
    from_status = db.Column(db.String(20))
    to_status = db.Column(db.String(20))
    operator_id = db.Column(db.Integer, db.ForeignKey('users.id'))
    operator_name = db.Column(db.String(50))
    operator_role = db.Column(db.String(20))
    result = db.Column(db.String(20))
    remark = db.Column(db.Text)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    filing = db.relationship('MerchantFiling', backref=db.backref('processing_records', lazy='dynamic', order_by='ProcessingRecord.created_at.desc()'))

    ACTION_SUBMIT = 'submit'
    ACTION_REVIEW = 'review'
    ACTION_RETURN = 'return'
    ACTION_SITE_CHECK = 'site_check'
    ACTION_CONFIRM = 'confirm'
    ACTION_RE_SUBMIT = 'resubmit'
    ACTION_OVERRIDE = 'override'

    ACTION_NAMES = {
        ACTION_SUBMIT: '提交',
        ACTION_REVIEW: '材料审核',
        ACTION_RETURN: '退回',
        ACTION_SITE_CHECK: '现场核查',
        ACTION_CONFIRM: '确认签收',
        ACTION_RE_SUBMIT: '重新提交',
        ACTION_OVERRIDE: '覆盖导入'
    }

    RESULT_SUCCESS = 'success'
    RESULT_FAIL = 'fail'

    def to_dict(self):
        return {
            'id': self.id,
            'filing_id': self.filing_id,
            'action': self.action,
            'action_name': self.ACTION_NAMES.get(self.action, self.action),
            'from_status': self.from_status,
            'from_status_name': MerchantFiling.STATUS_NAMES.get(self.from_status, self.from_status) if self.from_status else None,
            'to_status': self.to_status,
            'to_status_name': MerchantFiling.STATUS_NAMES.get(self.to_status, self.to_status) if self.to_status else None,
            'operator_id': self.operator_id,
            'operator_name': self.operator_name,
            'operator_role': self.operator_role,
            'operator_role_name': User.ROLE_NAMES.get(self.operator_role, self.operator_role) if self.operator_role else None,
            'result': self.result,
            'remark': self.remark,
            'created_at': self.created_at.strftime('%Y-%m-%d %H:%M:%S') if self.created_at else None
        }


class AuditNote(db.Model):
    __tablename__ = 'audit_notes'

    id = db.Column(db.Integer, primary_key=True)
    filing_id = db.Column(db.Integer, db.ForeignKey('merchant_filings.id'), nullable=False)
    note_content = db.Column(db.Text, nullable=False)
    operator_id = db.Column(db.Integer, db.ForeignKey('users.id'))
    operator_name = db.Column(db.String(50))
    operator_role = db.Column(db.String(20))
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    filing = db.relationship('MerchantFiling', backref=db.backref('audit_notes', lazy='dynamic', order_by='AuditNote.created_at.desc()'))

    def to_dict(self):
        return {
            'id': self.id,
            'filing_id': self.filing_id,
            'note_content': self.note_content,
            'operator_id': self.operator_id,
            'operator_name': self.operator_name,
            'operator_role': self.operator_role,
            'operator_role_name': User.ROLE_NAMES.get(self.operator_role, self.operator_role) if self.operator_role else None,
            'created_at': self.created_at.strftime('%Y-%m-%d %H:%M:%S') if self.created_at else None
        }


class ExceptionReason(db.Model):
    __tablename__ = 'exception_reasons'

    id = db.Column(db.Integer, primary_key=True)
    filing_id = db.Column(db.Integer, db.ForeignKey('merchant_filings.id'), nullable=False)
    reason_type = db.Column(db.String(50), nullable=False)
    reason_detail = db.Column(db.Text)
    operator_id = db.Column(db.Integer, db.ForeignKey('users.id'))
    operator_name = db.Column(db.String(50))
    resolved = db.Column(db.Boolean, default=False)
    resolved_at = db.Column(db.DateTime)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    filing = db.relationship('MerchantFiling', backref=db.backref('exception_reasons', lazy='dynamic'))

    TYPE_MISSING_MATERIAL = 'missing_material'
    TYPE_OVERDUE = 'overdue'
    TYPE_STATE_CONFLICT = 'state_conflict'
    TYPE_DATA_ERROR = 'data_error'
    TYPE_EVIDENCE_INSUFFICIENT = 'evidence_insufficient'

    TYPE_NAMES = {
        TYPE_MISSING_MATERIAL: '缺材料',
        TYPE_OVERDUE: '超时逾期',
        TYPE_STATE_CONFLICT: '状态冲突',
        TYPE_DATA_ERROR: '数据错误',
        TYPE_EVIDENCE_INSUFFICIENT: '证据不足'
    }

    def to_dict(self):
        return {
            'id': self.id,
            'filing_id': self.filing_id,
            'reason_type': self.reason_type,
            'reason_type_name': self.TYPE_NAMES.get(self.reason_type, self.reason_type),
            'reason_detail': self.reason_detail,
            'operator_id': self.operator_id,
            'operator_name': self.operator_name,
            'resolved': self.resolved,
            'resolved_at': self.resolved_at.strftime('%Y-%m-%d %H:%M:%S') if self.resolved_at else None,
            'created_at': self.created_at.strftime('%Y-%m-%d %H:%M:%S') if self.created_at else None
        }


class ImportBatch(db.Model):
    __tablename__ = 'import_batches'

    id = db.Column(db.Integer, primary_key=True)
    batch_no = db.Column(db.String(50), unique=True, nullable=False)
    batch_name = db.Column(db.String(200))
    source = db.Column(db.String(100))
    total_count = db.Column(db.Integer, default=0)
    success_count = db.Column(db.Integer, default=0)
    fail_count = db.Column(db.Integer, default=0)
    status = db.Column(db.String(20), default='processing')
    imported_by = db.Column(db.Integer, db.ForeignKey('users.id'))
    imported_by_name = db.Column(db.String(50))
    audit_note = db.Column(db.Text)
    audited = db.Column(db.Boolean, default=False)
    audited_by = db.Column(db.Integer, db.ForeignKey('users.id'))
    audited_at = db.Column(db.DateTime)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    STATUS_PROCESSING = 'processing'
    STATUS_PARTIAL = 'partial'
    STATUS_COMPLETED = 'completed'
    STATUS_AUDITED = 'audited'

    STATUS_NAMES = {
        STATUS_PROCESSING: '处理中',
        STATUS_PARTIAL: '部分成功',
        STATUS_COMPLETED: '全部成功',
        STATUS_AUDITED: '已审计'
    }

    filings = db.relationship('MerchantFiling', backref='batch', lazy='dynamic')

    def to_dict(self, include_items=False):
        data = {
            'id': self.id,
            'batch_no': self.batch_no,
            'batch_name': self.batch_name,
            'source': self.source,
            'total_count': self.total_count,
            'success_count': self.success_count,
            'fail_count': self.fail_count,
            'status': self.status,
            'status_name': self.STATUS_NAMES.get(self.status, self.status),
            'imported_by': self.imported_by,
            'imported_by_name': self.imported_by_name,
            'audit_note': self.audit_note,
            'audited': self.audited,
            'audited_by': self.audited_by,
            'audited_at': self.audited_at.strftime('%Y-%m-%d %H:%M:%S') if self.audited_at else None,
            'created_at': self.created_at.strftime('%Y-%m-%d %H:%M:%S') if self.created_at else None
        }
        if include_items:
            data['items'] = [item.to_dict() for item in self.batch_items]
        return data


class BatchItemResult(db.Model):
    __tablename__ = 'batch_item_results'

    id = db.Column(db.Integer, primary_key=True)
    batch_id = db.Column(db.Integer, db.ForeignKey('import_batches.id'), nullable=False)
    filing_id = db.Column(db.Integer, db.ForeignKey('merchant_filings.id'))
    row_index = db.Column(db.Integer)
    merchant_name = db.Column(db.String(200))
    business_license = db.Column(db.String(50))
    success = db.Column(db.Boolean, default=False)
    error_code = db.Column(db.String(50))
    error_message = db.Column(db.Text)
    conflict_filing_id = db.Column(db.Integer)
    conflict_filing_no = db.Column(db.String(50))
    conflict_status = db.Column(db.String(30))
    is_override = db.Column(db.Boolean, default=False)
    retry_count = db.Column(db.Integer, default=0)
    last_retry_at = db.Column(db.DateTime)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    batch = db.relationship('ImportBatch', backref=db.backref('batch_items', lazy='dynamic', order_by='BatchItemResult.row_index'))

    ERROR_DUPLICATE = 'duplicate'
    ERROR_MISSING_FIELD = 'missing_field'
    ERROR_FORMAT = 'format_error'
    ERROR_CONFLICT = 'conflict'
    ERROR_PERMISSION = 'permission_denied'
    ERROR_VALIDATION = 'validation_failed'

    ERROR_NAMES = {
        ERROR_DUPLICATE: '重复数据',
        ERROR_MISSING_FIELD: '缺少必填字段',
        ERROR_FORMAT: '格式错误',
        ERROR_CONFLICT: '数据冲突',
        ERROR_PERMISSION: '权限不足',
        ERROR_VALIDATION: '校验失败'
    }

    def to_dict(self):
        return {
            'id': self.id,
            'batch_id': self.batch_id,
            'filing_id': self.filing_id,
            'row_index': self.row_index,
            'merchant_name': self.merchant_name,
            'business_license': self.business_license,
            'success': self.success,
            'error_code': self.error_code,
            'error_code_name': self.ERROR_NAMES.get(self.error_code, self.error_code) if self.error_code else None,
            'error_message': self.error_message,
            'conflict_filing_id': self.conflict_filing_id,
            'conflict_filing_no': self.conflict_filing_no,
            'conflict_status': self.conflict_status,
            'is_override': self.is_override,
            'retry_count': self.retry_count,
            'last_retry_at': self.last_retry_at.strftime('%Y-%m-%d %H:%M:%S') if self.last_retry_at else None,
            'created_at': self.created_at.strftime('%Y-%m-%d %H:%M:%S') if self.created_at else None
        }


def init_models():
    pass

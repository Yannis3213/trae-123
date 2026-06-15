from datetime import datetime
from . import db

ROLE_INSPECTOR = 'inspector'
ROLE_ENGINEER = 'engineer'
ROLE_MANAGER = 'manager'

STATUS_PENDING = '待审核'
STATUS_APPROVED = '审核通过'
STATUS_SYNCED = '已同步'

STATUS_LABELS = [STATUS_PENDING, STATUS_APPROVED, STATUS_SYNCED]

EXCEPTION_MISSING_EVIDENCE = 'missing_evidence'
EXCEPTION_OVERDUE = 'overdue'
EXCEPTION_RETURNED = 'returned'
EXCEPTION_STATUS_CONFLICT = 'status_conflict'
EXCEPTION_VERSION_CONFLICT = 'version_conflict'
EXCEPTION_DUPLICATE_SUBMIT = 'duplicate_submit'
EXCEPTION_UNAUTHORIZED = 'unauthorized'
EXCEPTION_PERMISSION_DENIED = 'permission_denied'

WARNING_NORMAL = 'normal'
WARNING_WARNING = 'warning'
WARNING_OVERDUE = 'overdue'

NODE_REGISTRATION = 'registration'
NODE_VERIFICATION = 'verification'
NODE_REVIEW = 'review'

NODE_NAMES = {
    NODE_REGISTRATION: '发电分析单登记',
    NODE_VERIFICATION: '过程核验',
    NODE_REVIEW: '复核归档',
}

ACTION_SUBMIT = 'submit'
ACTION_APPROVE = 'approve'
ACTION_RETURN = 'return'
ACTION_REVIEW = 'review'
ACTION_SYNC = 'sync'
ACTION_CORRECT = 'correct'
ACTION_EXCEPTION_RESOLVE = 'exception_resolve'

ACTION_NAMES = {
    ACTION_SUBMIT: '提交登记',
    ACTION_APPROVE: '核验通过',
    ACTION_RETURN: '退回补正',
    ACTION_REVIEW: '复核通过',
    ACTION_SYNC: '同步归档',
    ACTION_CORRECT: '补正提交',
    ACTION_EXCEPTION_RESOLVE: '异常处理',
}

class User(db.Model):
    __tablename__ = 'users'
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(50), unique=True, nullable=False)
    name = db.Column(db.String(100), nullable=False)
    role = db.Column(db.String(20), nullable=False)
    station = db.Column(db.String(200))
    region = db.Column(db.String(200))
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    def to_dict(self):
        return {
            'id': self.id,
            'username': self.username,
            'name': self.name,
            'role': self.role,
            'station': self.station,
            'region': self.region,
        }

class PowerGenerationAnalysis(db.Model):
    __tablename__ = 'power_generation_analyses'
    id = db.Column(db.Integer, primary_key=True)
    analysis_no = db.Column(db.String(50), unique=True, nullable=False)
    station_name = db.Column(db.String(200), nullable=False)
    month = db.Column(db.String(7), nullable=False)
    power_generation = db.Column(db.Float, nullable=False)
    theoretical_power = db.Column(db.Float, nullable=False)
    efficiency = db.Column(db.Float, nullable=False)
    abnormal_loss = db.Column(db.Float, default=0.0)
    status = db.Column(db.String(20), default=STATUS_PENDING, nullable=False)
    current_node = db.Column(db.String(20), default=NODE_REGISTRATION, nullable=False)
    current_handler_id = db.Column(db.Integer, db.ForeignKey('users.id'))
    registration_user_id = db.Column(db.Integer, db.ForeignKey('users.id'))
    verification_user_id = db.Column(db.Integer, db.ForeignKey('users.id'))
    review_user_id = db.Column(db.Integer, db.ForeignKey('users.id'))
    registration_at = db.Column(db.DateTime)
    verification_at = db.Column(db.DateTime)
    review_at = db.Column(db.DateTime)
    deadline = db.Column(db.DateTime, nullable=False)
    version = db.Column(db.Integer, default=1, nullable=False)
    is_overdue = db.Column(db.Boolean, default=False)
    warning_status = db.Column(db.String(20), default=WARNING_NORMAL)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    current_handler = db.relationship('User', foreign_keys=[current_handler_id], backref='handling_analyses')
    registration_user = db.relationship('User', foreign_keys=[registration_user_id], backref='registered_analyses')
    verification_user = db.relationship('User', foreign_keys=[verification_user_id], backref='verified_analyses')
    review_user = db.relationship('User', foreign_keys=[review_user_id], backref='reviewed_analyses')
    attachments = db.relationship('Attachment', backref='analysis', lazy='dynamic', cascade='all, delete-orphan')
    processing_records = db.relationship('ProcessingRecord', backref='analysis', lazy='dynamic', cascade='all, delete-orphan', order_by='ProcessingRecord.created_at.desc()')
    audit_notes = db.relationship('AuditNote', backref='analysis', lazy='dynamic', cascade='all, delete-orphan', order_by='AuditNote.created_at.desc()')
    exception_reasons = db.relationship('ExceptionReason', backref='analysis', lazy='dynamic', cascade='all, delete-orphan', order_by='ExceptionReason.created_at.desc()')

    @property
    def current_node_name(self):
        return NODE_NAMES.get(self.current_node, self.current_node)

    def to_dict(self, include_details=False):
        data = {
            'id': self.id,
            'analysis_no': self.analysis_no,
            'station_name': self.station_name,
            'month': self.month,
            'power_generation': self.power_generation,
            'theoretical_power': self.theoretical_power,
            'efficiency': self.efficiency,
            'abnormal_loss': self.abnormal_loss,
            'status': self.status,
            'current_node': self.current_node,
            'current_node_name': NODE_NAMES.get(self.current_node, self.current_node),
            'current_handler_id': self.current_handler_id,
            'registration_user_id': self.registration_user_id,
            'verification_user_id': self.verification_user_id,
            'review_user_id': self.review_user_id,
            'deadline': self.deadline.isoformat() if self.deadline else None,
            'version': self.version,
            'is_overdue': self.is_overdue,
            'warning_status': self.warning_status,
            'registration_at': self.registration_at.isoformat() if self.registration_at else None,
            'verification_at': self.verification_at.isoformat() if self.verification_at else None,
            'review_at': self.review_at.isoformat() if self.review_at else None,
            'created_at': self.created_at.isoformat(),
            'updated_at': self.updated_at.isoformat(),
        }
        if include_details:
            if self.current_handler:
                data['current_handler'] = self.current_handler.to_dict()
            if self.registration_user:
                data['registration_user'] = self.registration_user.to_dict()
            if self.verification_user:
                data['verification_user'] = self.verification_user.to_dict()
            if self.review_user:
                data['review_user'] = self.review_user.to_dict()
            data['attachments'] = [a.to_dict() for a in self.attachments]
            data['processing_records'] = [r.to_dict() for r in self.processing_records]
            data['audit_notes'] = [n.to_dict() for n in self.audit_notes]
            data['exception_reasons'] = [e.to_dict() for e in self.exception_reasons]
        return data

class Attachment(db.Model):
    __tablename__ = 'attachments'
    id = db.Column(db.Integer, primary_key=True)
    analysis_id = db.Column(db.Integer, db.ForeignKey('power_generation_analyses.id'), nullable=False)
    file_name = db.Column(db.String(255), nullable=False)
    file_path = db.Column(db.String(500), nullable=False)
    file_type = db.Column(db.String(50))
    file_size = db.Column(db.Integer)
    category = db.Column(db.String(50))
    uploaded_by = db.Column(db.Integer, db.ForeignKey('users.id'))
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    uploader = db.relationship('User', foreign_keys=[uploaded_by])

    def to_dict(self):
        return {
            'id': self.id,
            'analysis_id': self.analysis_id,
            'file_name': self.file_name,
            'file_type': self.file_type,
            'file_size': self.file_size,
            'category': self.category,
            'uploaded_by': self.uploaded_by,
            'uploader_name': self.uploader.name if self.uploader else None,
            'created_at': self.created_at.isoformat(),
        }

class ProcessingRecord(db.Model):
    __tablename__ = 'processing_records'
    id = db.Column(db.Integer, primary_key=True)
    analysis_id = db.Column(db.Integer, db.ForeignKey('power_generation_analyses.id'), nullable=False)
    node = db.Column(db.String(20), nullable=False)
    node_name = db.Column(db.String(50), nullable=False)
    action = db.Column(db.String(20), nullable=False)
    action_name = db.Column(db.String(50), nullable=False)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    previous_status = db.Column(db.String(20))
    new_status = db.Column(db.String(20))
    previous_handler_id = db.Column(db.Integer, db.ForeignKey('users.id'))
    new_handler_id = db.Column(db.Integer, db.ForeignKey('users.id'))
    version_before = db.Column(db.Integer)
    version_after = db.Column(db.Integer)
    comment = db.Column(db.Text)
    correction_reason = db.Column(db.Text)
    return_opinion = db.Column(db.Text)
    processing_time = db.Column(db.DateTime)
    is_timeout = db.Column(db.Boolean, default=False)
    timeout_responsible_id = db.Column(db.Integer, db.ForeignKey('users.id'))
    is_failed = db.Column(db.Boolean, default=False)
    failure_reason = db.Column(db.String(100))
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    user = db.relationship('User', foreign_keys=[user_id])
    previous_handler = db.relationship('User', foreign_keys=[previous_handler_id])
    new_handler = db.relationship('User', foreign_keys=[new_handler_id])
    timeout_responsible = db.relationship('User', foreign_keys=[timeout_responsible_id])

    def to_dict(self):
        return {
            'id': self.id,
            'analysis_id': self.analysis_id,
            'node': self.node,
            'node_name': self.node_name,
            'action': self.action,
            'action_name': self.action_name,
            'user_id': self.user_id,
            'user_name': self.user.name if self.user else None,
            'previous_status': self.previous_status,
            'new_status': self.new_status,
            'previous_handler_id': self.previous_handler_id,
            'previous_handler_name': self.previous_handler.name if self.previous_handler else None,
            'new_handler_id': self.new_handler_id,
            'new_handler_name': self.new_handler.name if self.new_handler else None,
            'version_before': self.version_before,
            'version_after': self.version_after,
            'comment': self.comment,
            'correction_reason': self.correction_reason,
            'return_opinion': self.return_opinion,
            'processing_time': self.processing_time.isoformat() if self.processing_time else None,
            'is_timeout': self.is_timeout,
            'timeout_responsible_id': self.timeout_responsible_id,
            'timeout_responsible_name': self.timeout_responsible.name if self.timeout_responsible else None,
            'is_failed': self.is_failed,
            'failure_reason': self.failure_reason,
            'created_at': self.created_at.isoformat(),
        }

class AuditNote(db.Model):
    __tablename__ = 'audit_notes'
    id = db.Column(db.Integer, primary_key=True)
    analysis_id = db.Column(db.Integer, db.ForeignKey('power_generation_analyses.id'), nullable=False)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    note_type = db.Column(db.String(20), nullable=False)
    content = db.Column(db.Text, nullable=False)
    reference_record_id = db.Column(db.Integer, db.ForeignKey('processing_records.id'))
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    user = db.relationship('User', foreign_keys=[user_id])

    def to_dict(self):
        return {
            'id': self.id,
            'analysis_id': self.analysis_id,
            'user_id': self.user_id,
            'user_name': self.user.name if self.user else None,
            'note_type': self.note_type,
            'content': self.content,
            'reference_record_id': self.reference_record_id,
            'created_at': self.created_at.isoformat(),
        }

class ExceptionReason(db.Model):
    __tablename__ = 'exception_reasons'
    id = db.Column(db.Integer, primary_key=True)
    analysis_id = db.Column(db.Integer, db.ForeignKey('power_generation_analyses.id'), nullable=False)
    exception_type = db.Column(db.String(50), nullable=False)
    exception_type_name = db.Column(db.String(100), nullable=False)
    description = db.Column(db.Text, nullable=False)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id'))
    processing_record_id = db.Column(db.Integer, db.ForeignKey('processing_records.id'))
    resolved = db.Column(db.Boolean, default=False)
    resolved_at = db.Column(db.DateTime)
    resolved_by = db.Column(db.Integer, db.ForeignKey('users.id'))
    resolution_note = db.Column(db.Text)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    user = db.relationship('User', foreign_keys=[user_id])
    resolver = db.relationship('User', foreign_keys=[resolved_by])

    def to_dict(self):
        return {
            'id': self.id,
            'analysis_id': self.analysis_id,
            'exception_type': self.exception_type,
            'exception_type_name': self.exception_type_name,
            'description': self.description,
            'user_id': self.user_id,
            'user_name': self.user.name if self.user else None,
            'processing_record_id': self.processing_record_id,
            'resolved': self.resolved,
            'resolved_at': self.resolved_at.isoformat() if self.resolved_at else None,
            'resolved_by': self.resolved_by,
            'resolved_by_name': self.resolver.name if self.resolver else None,
            'resolution_note': self.resolution_note,
            'created_at': self.created_at.isoformat(),
        }

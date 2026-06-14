from datetime import datetime
from app import db


class User(db.Model):
    __tablename__ = 'users'
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(50), unique=True, nullable=False)
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(20), nullable=False)
    name = db.Column(db.String(50), nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.now)

    def to_dict(self):
        return {
            'id': self.id,
            'username': self.username,
            'role': self.role,
            'name': self.name,
            'created_at': self.created_at.strftime('%Y-%m-%d %H:%M:%S') if self.created_at else None
        }


class ImmunePlan(db.Model):
    __tablename__ = 'immune_plans'
    id = db.Column(db.Integer, primary_key=True)
    plan_no = db.Column(db.String(50), unique=True, nullable=False)
    animal_type = db.Column(db.String(50), nullable=False)
    vaccine_name = db.Column(db.String(100), nullable=False)
    plan_date = db.Column(db.Date, nullable=False)
    dose = db.Column(db.String(100))
    created_by = db.Column(db.Integer, db.ForeignKey('users.id'))
    created_at = db.Column(db.DateTime, default=datetime.now)

    def to_dict(self):
        return {
            'id': self.id,
            'plan_no': self.plan_no,
            'animal_type': self.animal_type,
            'vaccine_name': self.vaccine_name,
            'plan_date': self.plan_date.strftime('%Y-%m-%d') if self.plan_date else None,
            'dose': self.dose,
            'created_by': self.created_by,
            'created_at': self.created_at.strftime('%Y-%m-%d %H:%M:%S') if self.created_at else None
        }


class ImmuneRecord(db.Model):
    __tablename__ = 'immune_records'
    id = db.Column(db.Integer, primary_key=True)
    record_no = db.Column(db.String(50), unique=True, nullable=False)
    plan_id = db.Column(db.Integer, db.ForeignKey('immune_plans.id'))
    animal_type = db.Column(db.String(50), nullable=False)
    ear_tag = db.Column(db.String(100), nullable=False)
    vaccine_name = db.Column(db.String(100), nullable=False)
    inoculate_date = db.Column(db.Date)
    inoculator = db.Column(db.String(50))
    batch_no = db.Column(db.String(100))
    next_date = db.Column(db.Date)
    status = db.Column(db.String(30), nullable=False, default='pending_submit')
    current_handler = db.Column(db.Integer, db.ForeignKey('users.id'))
    created_by = db.Column(db.Integer, db.ForeignKey('users.id'))
    created_at = db.Column(db.DateTime, default=datetime.now)
    version = db.Column(db.Integer, nullable=False, default=1)
    deadline = db.Column(db.Date)
    overdue_flag = db.Column(db.Integer, nullable=False, default=0)
    abnormal_reason = db.Column(db.Text)
    reject_reason = db.Column(db.Text)
    is_deleted = db.Column(db.Integer, nullable=False, default=0)

    plan = db.relationship('ImmunePlan', backref='records', foreign_keys=[plan_id])
    creator = db.relationship('User', backref='created_records', foreign_keys=[created_by])
    handler = db.relationship('User', backref='handling_records', foreign_keys=[current_handler])

    def to_dict(self):
        return {
            'id': self.id,
            'record_no': self.record_no,
            'plan_id': self.plan_id,
            'animal_type': self.animal_type,
            'ear_tag': self.ear_tag,
            'vaccine_name': self.vaccine_name,
            'inoculate_date': self.inoculate_date.strftime('%Y-%m-%d') if self.inoculate_date else None,
            'inoculator': self.inoculator,
            'batch_no': self.batch_no,
            'next_date': self.next_date.strftime('%Y-%m-%d') if self.next_date else None,
            'status': self.status,
            'current_handler': self.current_handler,
            'current_handler_name': self.handler.name if self.handler else None,
            'created_by': self.created_by,
            'created_by_name': self.creator.name if self.creator else None,
            'created_at': self.created_at.strftime('%Y-%m-%d %H:%M:%S') if self.created_at else None,
            'version': self.version,
            'deadline': self.deadline.strftime('%Y-%m-%d') if self.deadline else None,
            'overdue_flag': self.overdue_flag,
            'abnormal_reason': self.abnormal_reason,
            'reject_reason': self.reject_reason,
            'plan': self.plan.to_dict() if self.plan else None
        }


class Attachment(db.Model):
    __tablename__ = 'attachments'
    id = db.Column(db.Integer, primary_key=True)
    record_id = db.Column(db.Integer, db.ForeignKey('immune_records.id'))
    plan_id = db.Column(db.Integer, db.ForeignKey('immune_plans.id'))
    type = db.Column(db.String(20), nullable=False)
    filename = db.Column(db.String(255), nullable=False)
    file_path = db.Column(db.String(500), nullable=False)
    size = db.Column(db.Integer)
    uploaded_by = db.Column(db.Integer, db.ForeignKey('users.id'))
    uploaded_at = db.Column(db.DateTime, default=datetime.now)
    evidence_type = db.Column(db.String(50))

    def to_dict(self):
        return {
            'id': self.id,
            'record_id': self.record_id,
            'plan_id': self.plan_id,
            'type': self.type,
            'filename': self.filename,
            'size': self.size,
            'uploaded_by': self.uploaded_by,
            'uploaded_at': self.uploaded_at.strftime('%Y-%m-%d %H:%M:%S') if self.uploaded_at else None,
            'evidence_type': self.evidence_type
        }


class ProcessLog(db.Model):
    __tablename__ = 'process_logs'
    id = db.Column(db.Integer, primary_key=True)
    record_id = db.Column(db.Integer, db.ForeignKey('immune_records.id'))
    action = db.Column(db.String(50), nullable=False)
    from_status = db.Column(db.String(30))
    to_status = db.Column(db.String(30))
    operator = db.Column(db.Integer, db.ForeignKey('users.id'))
    operator_role = db.Column(db.String(20))
    handler_after = db.Column(db.Integer, db.ForeignKey('users.id'))
    comment = db.Column(db.Text)
    created_at = db.Column(db.DateTime, default=datetime.now)
    ip = db.Column(db.String(50))

    operator_user = db.relationship('User', foreign_keys=[operator])

    def to_dict(self):
        return {
            'id': self.id,
            'record_id': self.record_id,
            'action': self.action,
            'from_status': self.from_status,
            'to_status': self.to_status,
            'operator': self.operator,
            'operator_name': self.operator_user.name if self.operator_user else None,
            'operator_role': self.operator_role,
            'handler_after': self.handler_after,
            'comment': self.comment,
            'created_at': self.created_at.strftime('%Y-%m-%d %H:%M:%S') if self.created_at else None,
            'ip': self.ip
        }


class AuditNote(db.Model):
    __tablename__ = 'audit_notes'
    id = db.Column(db.Integer, primary_key=True)
    record_id = db.Column(db.Integer, db.ForeignKey('immune_records.id'))
    auditor = db.Column(db.Integer, db.ForeignKey('users.id'))
    auditor_role = db.Column(db.String(20))
    audit_status = db.Column(db.String(30))
    comment = db.Column(db.Text)
    evidence_checked = db.Column(db.Integer, default=0)
    created_at = db.Column(db.DateTime, default=datetime.now)

    auditor_user = db.relationship('User', foreign_keys=[auditor])

    def to_dict(self):
        return {
            'id': self.id,
            'record_id': self.record_id,
            'auditor': self.auditor,
            'auditor_name': self.auditor_user.name if self.auditor_user else None,
            'auditor_role': self.auditor_role,
            'audit_status': self.audit_status,
            'comment': self.comment,
            'evidence_checked': self.evidence_checked,
            'created_at': self.created_at.strftime('%Y-%m-%d %H:%M:%S') if self.created_at else None
        }


class ImportBatch(db.Model):
    __tablename__ = 'import_batches'
    id = db.Column(db.Integer, primary_key=True)
    batch_no = db.Column(db.String(50), unique=True, nullable=False)
    source = db.Column(db.String(100))
    file_name = db.Column(db.String(255))
    total_count = db.Column(db.Integer, default=0)
    success_count = db.Column(db.Integer, default=0)
    fail_count = db.Column(db.Integer, default=0)
    imported_by = db.Column(db.Integer, db.ForeignKey('users.id'))
    imported_at = db.Column(db.DateTime, default=datetime.now)
    status = db.Column(db.String(20), default='completed')
    remark = db.Column(db.Text)

    def to_dict(self):
        return {
            'id': self.id,
            'batch_no': self.batch_no,
            'source': self.source,
            'file_name': self.file_name,
            'total_count': self.total_count,
            'success_count': self.success_count,
            'fail_count': self.fail_count,
            'imported_by': self.imported_by,
            'imported_at': self.imported_at.strftime('%Y-%m-%d %H:%M:%S') if self.imported_at else None,
            'status': self.status,
            'remark': self.remark
        }


class ImportRecord(db.Model):
    __tablename__ = 'import_records'
    id = db.Column(db.Integer, primary_key=True)
    batch_id = db.Column(db.Integer, db.ForeignKey('import_batches.id'))
    record_no = db.Column(db.String(50))
    raw_data = db.Column(db.Text)
    status = db.Column(db.String(20), default='pending')
    error_msg = db.Column(db.Text)
    conflict_flag = db.Column(db.Integer, default=0)
    duplicate_flag = db.Column(db.Integer, default=0)
    override_flag = db.Column(db.Integer, default=0)
    process_log_id = db.Column(db.Integer)
    audit_note_id = db.Column(db.Integer)
    created_at = db.Column(db.DateTime, default=datetime.now)

    def to_dict(self):
        return {
            'id': self.id,
            'batch_id': self.batch_id,
            'record_no': self.record_no,
            'raw_data': self.raw_data,
            'status': self.status,
            'error_msg': self.error_msg,
            'conflict_flag': self.conflict_flag,
            'duplicate_flag': self.duplicate_flag,
            'override_flag': self.override_flag,
            'process_log_id': self.process_log_id,
            'audit_note_id': self.audit_note_id,
            'created_at': self.created_at.strftime('%Y-%m-%d %H:%M:%S') if self.created_at else None
        }

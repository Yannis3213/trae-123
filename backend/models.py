from datetime import datetime, timedelta
from flask_sqlalchemy import SQLAlchemy
from werkzeug.security import generate_password_hash, check_password_hash

db = SQLAlchemy()


class User(db.Model):
    __tablename__ = 'users'

    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(80), unique=True, nullable=False)
    password_hash = db.Column(db.String(255), nullable=False)
    name = db.Column(db.String(80), nullable=False)
    role = db.Column(db.String(50), nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    ROLE_REGISTRAR = 'registrar'
    ROLE_SUPERVISOR = 'supervisor'
    ROLE_PRINCIPAL = 'principal'

    ROLE_NAMES = {
        ROLE_REGISTRAR: '膳食确认登记员',
        ROLE_SUPERVISOR: '膳食确认审核主管',
        ROLE_PRINCIPAL: '幼儿园复核负责人'
    }

    def set_password(self, password):
        self.password_hash = generate_password_hash(password)

    def check_password(self, password):
        return check_password_hash(self.password_hash, password)

    def to_dict(self):
        return {
            'id': self.id,
            'username': self.username,
            'name': self.name,
            'role': self.role,
            'role_name': self.ROLE_NAMES.get(self.role, self.role)
        }


class MealConfirmation(db.Model):
    __tablename__ = 'meal_confirmations'

    id = db.Column(db.Integer, primary_key=True)
    confirmation_no = db.Column(db.String(50), unique=True, nullable=False)
    child_name = db.Column(db.String(80), nullable=False)
    child_class = db.Column(db.String(50), nullable=False)
    month = db.Column(db.String(20), nullable=False)
    status = db.Column(db.String(50), nullable=False, default='pending')
    tab_category = db.Column(db.String(50), nullable=False, default='pending')
    urgency = db.Column(db.String(50), nullable=False, default='normal')

    meal_plan_id = db.Column(db.Integer, db.ForeignKey('meal_plans.id'))
    allergy_check_id = db.Column(db.Integer, db.ForeignKey('allergy_checks.id'))
    parent_feedback_id = db.Column(db.Integer, db.ForeignKey('parent_feedbacks.id'))

    created_by = db.Column(db.Integer, db.ForeignKey('users.id'))
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    deadline = db.Column(db.DateTime, nullable=False)

    version = db.Column(db.Integer, default=1)
    correction_count = db.Column(db.Integer, default=0)
    last_correction_note = db.Column(db.Text)
    archive_note = db.Column(db.Text)

    STATUS_PENDING = 'pending'
    STATUS_CORRECTION_REQUESTED = 'correction_requested'
    STATUS_CORRECTED = 'corrected'
    STATUS_ABNORMAL = 'abnormal'
    STATUS_REVIEWED = 'reviewed'
    STATUS_ARCHIVED = 'archived'

    STATUS_NAMES = {
        STATUS_PENDING: '待确认',
        STATUS_CORRECTION_REQUESTED: '待补正',
        STATUS_CORRECTED: '已补正',
        STATUS_ABNORMAL: '异常',
        STATUS_REVIEWED: '已复查',
        STATUS_ARCHIVED: '已归档'
    }

    QUEUE_LABELS = {
        STATUS_PENDING: '待确认',
        STATUS_CORRECTION_REQUESTED: '待确认',
        STATUS_CORRECTED: '待确认',
        STATUS_ABNORMAL: '异常',
        STATUS_REVIEWED: '已复查',
        STATUS_ARCHIVED: '已复查'
    }

    TAB_PENDING = 'pending'
    TAB_ABNORMAL = 'abnormal'
    TAB_REVIEWED = 'reviewed'

    URGENCY_NORMAL = 'normal'
    URGENCY_EXPIRING = 'expiring'
    URGENCY_OVERDUE = 'overdue'

    meal_plan = db.relationship('MealPlan', backref='confirmations', foreign_keys=[meal_plan_id])
    allergy_check = db.relationship('AllergyCheck', backref='confirmations', foreign_keys=[allergy_check_id])
    parent_feedback = db.relationship('ParentFeedback', backref='confirmations', foreign_keys=[parent_feedback_id])
    creator = db.relationship('User', backref='created_confirmations', foreign_keys=[created_by])

    def calculate_urgency(self):
        now = datetime.utcnow()
        if self.deadline < now:
            return self.URGENCY_OVERDUE
        elif self.deadline - now < timedelta(days=3):
            return self.URGENCY_EXPIRING
        return self.URGENCY_NORMAL

    def update_tab_category(self):
        if self.status in [self.STATUS_ABNORMAL, self.STATUS_CORRECTION_REQUESTED]:
            self.tab_category = self.TAB_ABNORMAL
        elif self.status in [self.STATUS_REVIEWED, self.STATUS_ARCHIVED]:
            self.tab_category = self.TAB_REVIEWED
        else:
            self.tab_category = self.TAB_PENDING

    def to_dict(self, include_details=False):
        self.urgency = self.calculate_urgency()
        data = {
            'id': self.id,
            'confirmation_no': self.confirmation_no,
            'child_name': self.child_name,
            'child_class': self.child_class,
            'month': self.month,
            'status': self.status,
            'status_name': self.STATUS_NAMES.get(self.status, self.status),
            'queue_label': self.QUEUE_LABELS.get(self.status, self.status),
            'tab_category': self.tab_category,
            'urgency': self.urgency,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None,
            'deadline': self.deadline.isoformat() if self.deadline else None,
            'version': self.version,
            'correction_count': self.correction_count,
            'last_correction_note': self.last_correction_note,
            'has_meal_plan': self.meal_plan_id is not None,
            'has_allergy_check': self.allergy_check_id is not None,
            'has_parent_feedback': self.parent_feedback_id is not None
        }
        if include_details:
            if self.meal_plan:
                data['meal_plan'] = self.meal_plan.to_dict()
            if self.allergy_check:
                data['allergy_check'] = self.allergy_check.to_dict()
            if self.parent_feedback:
                data['parent_feedback'] = self.parent_feedback.to_dict()
        return data


class MealPlan(db.Model):
    __tablename__ = 'meal_plans'

    id = db.Column(db.Integer, primary_key=True)
    confirmation_id = db.Column(db.Integer, db.ForeignKey('meal_confirmations.id'))
    breakfast = db.Column(db.Text)
    lunch = db.Column(db.Text)
    dinner = db.Column(db.Text)
    snacks = db.Column(db.Text)
    notes = db.Column(db.Text)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    def to_dict(self):
        return {
            'id': self.id,
            'breakfast': self.breakfast,
            'lunch': self.lunch,
            'dinner': self.dinner,
            'snacks': self.snacks,
            'notes': self.notes,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None
        }


class AllergyCheck(db.Model):
    __tablename__ = 'allergy_checks'

    id = db.Column(db.Integer, primary_key=True)
    confirmation_id = db.Column(db.Integer, db.ForeignKey('meal_confirmations.id'))
    has_allergies = db.Column(db.Boolean, default=False)
    allergies = db.Column(db.Text)
    checked_by = db.Column(db.String(80))
    check_date = db.Column(db.Date)
    result = db.Column(db.String(50))
    notes = db.Column(db.Text)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    RESULT_PASS = 'pass'
    RESULT_FAIL = 'fail'
    RESULT_PENDING = 'pending'

    def to_dict(self):
        return {
            'id': self.id,
            'has_allergies': self.has_allergies,
            'allergies': self.allergies,
            'checked_by': self.checked_by,
            'check_date': self.check_date.isoformat() if self.check_date else None,
            'result': self.result,
            'notes': self.notes,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None
        }


class ParentFeedback(db.Model):
    __tablename__ = 'parent_feedbacks'

    id = db.Column(db.Integer, primary_key=True)
    confirmation_id = db.Column(db.Integer, db.ForeignKey('meal_confirmations.id'))
    parent_name = db.Column(db.String(80))
    feedback_date = db.Column(db.Date)
    content = db.Column(db.Text)
    satisfaction = db.Column(db.String(50))
    has_special_request = db.Column(db.Boolean, default=False)
    special_request = db.Column(db.Text)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    def to_dict(self):
        return {
            'id': self.id,
            'parent_name': self.parent_name,
            'feedback_date': self.feedback_date.isoformat() if self.feedback_date else None,
            'content': self.content,
            'satisfaction': self.satisfaction,
            'has_special_request': self.has_special_request,
            'special_request': self.special_request,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None
        }


class AuditLog(db.Model):
    __tablename__ = 'audit_logs'

    id = db.Column(db.Integer, primary_key=True)
    confirmation_id = db.Column(db.Integer, db.ForeignKey('meal_confirmations.id'))
    user_id = db.Column(db.Integer, db.ForeignKey('users.id'))
    user_name = db.Column(db.String(80))
    user_role = db.Column(db.String(50))
    action = db.Column(db.String(100), nullable=False)
    old_status = db.Column(db.String(50))
    new_status = db.Column(db.String(50))
    details = db.Column(db.Text)
    ip_address = db.Column(db.String(50))
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    confirmation = db.relationship('MealConfirmation', backref='audit_logs')
    user = db.relationship('User', backref='audit_logs')

    def to_dict(self):
        from services import get_action_description
        old_queue = MealConfirmation.QUEUE_LABELS.get(self.old_status, self.old_status) if self.old_status else None
        new_queue = MealConfirmation.QUEUE_LABELS.get(self.new_status, self.new_status) if self.new_status else None
        return {
            'id': self.id,
            'confirmation_id': self.confirmation_id,
            'user_id': self.user_id,
            'user_name': self.user_name,
            'user_role': self.user_role,
            'action': self.action,
            'action_description': get_action_description(self.action),
            'old_status': self.old_status,
            'new_status': self.new_status,
            'old_queue_label': old_queue,
            'new_queue_label': new_queue,
            'details': self.details,
            'created_at': self.created_at.isoformat() if self.created_at else None
        }


class BatchResult(db.Model):
    __tablename__ = 'batch_results'

    id = db.Column(db.Integer, primary_key=True)
    batch_no = db.Column(db.String(50), nullable=False)
    confirmation_id = db.Column(db.Integer, db.ForeignKey('meal_confirmations.id'))
    confirmation_no = db.Column(db.String(50))
    success = db.Column(db.Boolean, default=False)
    error_type = db.Column(db.String(50))
    error_message = db.Column(db.Text)
    processed_by = db.Column(db.Integer, db.ForeignKey('users.id'))
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    ERROR_MISSING_EVIDENCE = 'missing_evidence'
    ERROR_PERMISSION_DENIED = 'permission_denied'
    ERROR_VERSION_CONFLICT = 'version_conflict'
    ERROR_STATUS_CONFLICT = 'status_conflict'

    ERROR_NAMES = {
        ERROR_MISSING_EVIDENCE: '缺证据',
        ERROR_PERMISSION_DENIED: '越权',
        ERROR_VERSION_CONFLICT: '旧版本',
        ERROR_STATUS_CONFLICT: '状态冲突'
    }

    confirmation = db.relationship('MealConfirmation', backref='batch_results')

    def to_dict(self):
        queue_label = None
        if self.confirmation:
            queue_label = MealConfirmation.QUEUE_LABELS.get(self.confirmation.status, self.confirmation.status)
        return {
            'id': self.id,
            'batch_no': self.batch_no,
            'confirmation_id': self.confirmation_id,
            'confirmation_no': self.confirmation_no,
            'success': self.success,
            'error_type': self.error_type,
            'error_type_name': self.ERROR_NAMES.get(self.error_type, self.error_type) if self.error_type else None,
            'error_message': self.error_message,
            'queue_label': queue_label,
            'created_at': self.created_at.isoformat() if self.created_at else None
        }

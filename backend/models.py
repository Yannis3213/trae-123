from datetime import datetime, timedelta
from flask_sqlalchemy import SQLAlchemy
from werkzeug.security import generate_password_hash, check_password_hash

db = SQLAlchemy()


class User(db.Model):
    __tablename__ = 'users'

    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(64), unique=True, nullable=False)
    password_hash = db.Column(db.String(256), nullable=False)
    full_name = db.Column(db.String(64), nullable=False)
    role = db.Column(db.String(32), nullable=False)
    department = db.Column(db.String(64))
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    # role 取值:
    #   meeting_registrar  -> 会议登记员 / 前厅接待（创建、补正）
    #   meeting_auditor    -> 会议审核主管 / 客房主管（处理、办理）
    #   group_reviewer    -> 酒店集团复核负责人 / 值班经理（复核、归档）

    def set_password(self, password):
        self.password_hash = generate_password_hash(password)

    def check_password(self, password):
        return check_password_hash(self.password_hash, password)

    def to_dict(self):
        return {
            'id': self.id,
            'username': self.username,
            'full_name': self.full_name,
            'role': self.role,
            'department': self.department,
            'role_label': {
                'meeting_registrar': '前厅接待（会议登记员）',
                'meeting_auditor': '客房主管（会议审核主管）',
                'group_reviewer': '值班经理（集团复核负责人）',
            }.get(self.role, self.role)
        }


class MeetingOrder(db.Model):
    __tablename__ = 'meeting_orders'

    id = db.Column(db.Integer, primary_key=True)
    order_no = db.Column(db.String(32), unique=True, nullable=False)
    title = db.Column(db.String(128), nullable=False)
    meeting_type = db.Column(db.String(32))
    host_department = db.Column(db.String(64))
    host_contact = db.Column(db.String(64))
    host_phone = db.Column(db.String(32))

    # 会议预订
    meeting_date = db.Column(db.Date)
    start_time = db.Column(db.String(16))
    end_time = db.Column(db.String(16))
    venue = db.Column(db.String(64))
    expected_attendees = db.Column(db.Integer)

    # 场地布置
    layout_requirement = db.Column(db.String(256))
    equipment = db.Column(db.String(256))
    catering = db.Column(db.String(256))

    # 费用确认
    budget_amount = db.Column(db.Float, default=0)
    actual_amount = db.Column(db.Float, default=0)
    invoice_info = db.Column(db.String(256))
    settlement_status = db.Column(db.String(32))

    # 状态流转三段：待签收 -> 异常回传 -> 签收完成
    status = db.Column(db.String(32), nullable=False, default='pending_sign')
    # pending_sign   -> 待签收（前厅接待创建后，等待客房主管签收）
    # exception_return -> 异常回传（客房主管或集团复核退回补正）
    # signed_completed  -> 签收完成（集团复核归档）

    current_handler_role = db.Column(db.String(32), default='meeting_auditor')
    exception_reason = db.Column(db.String(512))
    exception_type = db.Column(db.String(32))
    # missing_material / overdue / returned / concurrency_conflict

    deadline = db.Column(db.DateTime)
    warning_level = db.Column(db.String(16), default='normal')
    # normal / warn / danger

    created_by = db.Column(db.Integer, db.ForeignKey('users.id'))
    assigned_to = db.Column(db.Integer, db.ForeignKey('users.id'))
    version = db.Column(db.Integer, default=1)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    creator = db.relationship('User', foreign_keys=[created_by], backref='created_orders')
    assignee = db.relationship('User', foreign_keys=[assigned_to], backref='assigned_orders')
    logs = db.relationship('MeetingOrderLog', backref='meeting_order', cascade='all, delete-orphan', order_by='MeetingOrderLog.created_at')

    def update_warning_level(self):
        if not self.deadline:
            self.warning_level = 'normal'
            return
        now = datetime.utcnow()
        remaining = self.deadline - now
        if remaining < timedelta(hours=0):
            self.warning_level = 'danger'
        elif remaining < timedelta(hours=24):
            self.warning_level = 'warn'
        else:
            self.warning_level = 'normal'

    def to_dict(self, include_details=True):
        self.update_warning_level()
        data = {
            'id': self.id,
            'order_no': self.order_no,
            'title': self.title,
            'meeting_type': self.meeting_type,
            'host_department': self.host_department,
            'host_contact': self.host_contact,
            'host_phone': self.host_phone,
            'meeting_date': self.meeting_date.isoformat() if self.meeting_date else None,
            'start_time': self.start_time,
            'end_time': self.end_time,
            'venue': self.venue,
            'expected_attendees': self.expected_attendees,
            'layout_requirement': self.layout_requirement,
            'equipment': self.equipment,
            'catering': self.catering,
            'budget_amount': self.budget_amount,
            'actual_amount': self.actual_amount,
            'invoice_info': self.invoice_info,
            'settlement_status': self.settlement_status,
            'status': self.status,
            'status_label': {
                'pending_sign': '待签收',
                'exception_return': '异常回传',
                'signed_completed': '签收完成',
            }.get(self.status, self.status),
            'current_handler_role': self.current_handler_role,
            'current_handler_label': {
                'meeting_registrar': '前厅接待（待补正）',
                'meeting_auditor': '客房主管（待办理）',
                'group_reviewer': '值班经理（待复核）',
            }.get(self.current_handler_role, self.current_handler_role),
            'exception_reason': self.exception_reason,
            'exception_type': self.exception_type,
            'exception_type_label': {
                'missing_material': '缺材料',
                'overdue': '逾期',
                'returned': '退回',
                'concurrency_conflict': '并发冲突',
            }.get(self.exception_type, None),
            'deadline': self.deadline.isoformat() if self.deadline else None,
            'warning_level': self.warning_level,
            'warning_label': {
                'normal': '正常',
                'warn': '预警',
                'danger': '紧急',
            }.get(self.warning_level, '正常'),
            'created_by': self.created_by,
            'assigned_to': self.assigned_to,
            'version': self.version,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None,
            'creator': self.creator.to_dict() if self.creator else None,
            'assignee': self.assignee.to_dict() if self.assignee else None,
        }
        if include_details:
            data['logs'] = [log.to_dict() for log in self.logs]
        return data


class MeetingOrderLog(db.Model):
    __tablename__ = 'meeting_order_logs'

    id = db.Column(db.Integer, primary_key=True)
    meeting_order_id = db.Column(db.Integer, db.ForeignKey('meeting_orders.id'), nullable=False)
    action = db.Column(db.String(32), nullable=False)
    # create / submit_for_sign / correct / sign_off / review / return_for_correction / archive
    action_label = db.Column(db.String(64))
    from_status = db.Column(db.String(32))
    to_status = db.Column(db.String(32))
    from_handler_role = db.Column(db.String(32))
    to_handler_role = db.Column(db.String(32))
    handler_role = db.Column(db.String(32))
    handler_id = db.Column(db.Integer, db.ForeignKey('users.id'))
    handler_name = db.Column(db.String(64))
    version_before = db.Column(db.Integer)
    version_after = db.Column(db.Integer)
    exception_reason = db.Column(db.String(512))
    exception_type = db.Column(db.String(32))
    remark = db.Column(db.String(512))
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    handler = db.relationship('User', foreign_keys=[handler_id])

    def to_dict(self):
        return {
            'id': self.id,
            'meeting_order_id': self.meeting_order_id,
            'action': self.action,
            'action_label': self.action_label,
            'from_status': self.from_status,
            'to_status': self.to_status,
            'from_handler_role': self.from_handler_role,
            'to_handler_role': self.to_handler_role,
            'handler_role': self.handler_role,
            'handler_id': self.handler_id,
            'handler_name': self.handler_name,
            'version_before': self.version_before,
            'version_after': self.version_after,
            'exception_reason': self.exception_reason,
            'exception_type': self.exception_type,
            'remark': self.remark,
            'created_at': self.created_at.isoformat() if self.created_at else None,
        }

from datetime import datetime
from flask_sqlalchemy import SQLAlchemy
from werkzeug.security import generate_password_hash, check_password_hash
import json

db = SQLAlchemy()


class User(db.Model):
    __tablename__ = 'users'

    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(50), unique=True, nullable=False)
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(50), nullable=False)
    name = db.Column(db.String(50), nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    def set_password(self, password):
        self.password_hash = generate_password_hash(password)

    def check_password(self, password):
        return check_password_hash(self.password_hash, password)

    def to_dict(self):
        return {
            'id': self.id,
            'username': self.username,
            'role': self.role,
            'name': self.name,
            'created_at': self.created_at.strftime('%Y-%m-%d %H:%M:%S') if self.created_at else None
        }


class DemandTicket(db.Model):
    __tablename__ = 'demand_tickets'

    id = db.Column(db.Integer, primary_key=True)
    ticket_no = db.Column(db.String(20), unique=True, nullable=False)
    title = db.Column(db.String(200), nullable=False)
    customer_name = db.Column(db.String(100), nullable=False)
    customer_contact = db.Column(db.String(100))
    demand_desc = db.Column(db.Text, nullable=False)
    priority = db.Column(db.String(10), nullable=False, default='中')
    due_date = db.Column(db.Date)
    status = db.Column(db.String(20), nullable=False, default='待补正')
    csm_id = db.Column(db.Integer, db.ForeignKey('users.id'))
    delivery_id = db.Column(db.Integer, db.ForeignKey('users.id'))
    leader_id = db.Column(db.Integer, db.ForeignKey('users.id'))
    evidence_urls = db.Column(db.Text, default='[]')
    anomaly_reason = db.Column(db.Text)
    current_handler_role = db.Column(db.String(50))
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    csm = db.relationship('User', foreign_keys=[csm_id], backref='submitted_tickets')
    delivery = db.relationship('User', foreign_keys=[delivery_id], backref='handling_tickets')
    leader = db.relationship('User', foreign_keys=[leader_id], backref='reviewing_tickets')
    timeline = db.relationship('TicketTimeline', backref='ticket', lazy='dynamic',
                               order_by='TicketTimeline.created_at.desc()')

    def get_evidence_urls(self):
        try:
            return json.loads(self.evidence_urls) if self.evidence_urls else []
        except (json.JSONDecodeError, TypeError):
            return []

    def set_evidence_urls(self, urls):
        self.evidence_urls = json.dumps(urls, ensure_ascii=False)

    def to_dict(self, include_timeline=False):
        data = {
            'id': self.id,
            'ticket_no': self.ticket_no,
            'title': self.title,
            'customer_name': self.customer_name,
            'customer_contact': self.customer_contact,
            'demand_desc': self.demand_desc,
            'priority': self.priority,
            'due_date': self.due_date.strftime('%Y-%m-%d') if self.due_date else None,
            'status': self.status,
            'csm_id': self.csm_id,
            'csm_name': self.csm.name if self.csm else None,
            'delivery_id': self.delivery_id,
            'delivery_name': self.delivery.name if self.delivery else None,
            'leader_id': self.leader_id,
            'leader_name': self.leader.name if self.leader else None,
            'evidence_urls': self.get_evidence_urls(),
            'anomaly_reason': self.anomaly_reason,
            'current_handler_role': self.current_handler_role,
            'created_at': self.created_at.strftime('%Y-%m-%d %H:%M:%S') if self.created_at else None,
            'updated_at': self.updated_at.strftime('%Y-%m-%d %H:%M:%S') if self.updated_at else None
        }
        if include_timeline:
            data['timeline'] = [t.to_dict() for t in self.timeline]
        return data


class TicketTimeline(db.Model):
    __tablename__ = 'ticket_timeline'

    id = db.Column(db.Integer, primary_key=True)
    ticket_id = db.Column(db.Integer, db.ForeignKey('demand_tickets.id'), nullable=False)
    action = db.Column(db.String(20), nullable=False)
    operator_id = db.Column(db.Integer, db.ForeignKey('users.id'))
    operator_name = db.Column(db.String(50))
    operator_role = db.Column(db.String(50))
    status_before = db.Column(db.String(20))
    status_after = db.Column(db.String(20))
    remark = db.Column(db.Text)
    evidence = db.Column(db.Text)
    anomaly_reason = db.Column(db.Text)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    operator = db.relationship('User', foreign_keys=[operator_id])

    def get_evidence_list(self):
        try:
            return json.loads(self.evidence) if self.evidence else []
        except (json.JSONDecodeError, TypeError):
            return []

    def set_evidence_list(self, urls):
        self.evidence = json.dumps(urls, ensure_ascii=False)

    def to_dict(self):
        return {
            'id': self.id,
            'ticket_id': self.ticket_id,
            'action': self.action,
            'operator_id': self.operator_id,
            'operator_name': self.operator_name,
            'operator_role': self.operator_role,
            'status_before': self.status_before,
            'status_after': self.status_after,
            'remark': self.remark,
            'evidence': self.get_evidence_list(),
            'anomaly_reason': self.anomaly_reason,
            'created_at': self.created_at.strftime('%Y-%m-%d %H:%M:%S') if self.created_at else None
        }


class BatchResult(db.Model):
    __tablename__ = 'batch_results'

    id = db.Column(db.String(50), primary_key=True)
    action = db.Column(db.String(50), nullable=False)
    total_count = db.Column(db.Integer, default=0)
    success_count = db.Column(db.Integer, default=0)
    fail_count = db.Column(db.Integer, default=0)
    results = db.Column(db.Text, default='[]')
    operator_id = db.Column(db.Integer, db.ForeignKey('users.id'))
    operator_name = db.Column(db.String(50))
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    def get_results(self):
        try:
            return json.loads(self.results) if self.results else []
        except (json.JSONDecodeError, TypeError):
            return []

    def set_results(self, results):
        self.results = json.dumps(results, ensure_ascii=False)

    def to_dict(self):
        return {
            'id': self.id,
            'action': self.action,
            'total_count': self.total_count,
            'success_count': self.success_count,
            'fail_count': self.fail_count,
            'results': self.get_results(),
            'operator_id': self.operator_id,
            'operator_name': self.operator_name,
            'created_at': self.created_at.strftime('%Y-%m-%d %H:%M:%S') if self.created_at else None
        }

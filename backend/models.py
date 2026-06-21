import os
from datetime import datetime, timedelta
from flask import Flask, request, jsonify
from flask_cors import CORS
from flask_sqlalchemy import SQLAlchemy
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship
from sqlalchemy import String, Integer, DateTime, Text, ForeignKey, Boolean
import json

class Base(DeclarativeBase):
    pass

db = SQLAlchemy(model_class=Base)

def create_app():
    app = Flask(__name__)
    app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///' + os.path.join(os.path.dirname(os.path.abspath(__file__)), 'hotel_group.db')
    app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
    app.config['JSON_AS_ASCII'] = False
    app.config['SECRET_KEY'] = 'hotel-group-secret-key-2026'

    db.init_app(app)
    CORS(app, resources={r"/api/*": {"origins": ["http://localhost:3002", "http://127.0.0.1:3002"]}}, supports_credentials=True)

    return app


class User(db.Model):
    __tablename__ = 'users'
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    username: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)
    password: Mapped[str] = mapped_column(String(100), nullable=False)
    role: Mapped[str] = mapped_column(String(30), nullable=False)
    display_name: Mapped[str] = mapped_column(String(50), nullable=False)
    department: Mapped[str] = mapped_column(String(50), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class GuestOrder(db.Model):
    __tablename__ = 'guest_orders'
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    order_no: Mapped[str] = mapped_column(String(30), unique=True, nullable=False)
    guest_name: Mapped[str] = mapped_column(String(50), nullable=False)
    id_card: Mapped[str] = mapped_column(String(30), nullable=True)
    phone: Mapped[str] = mapped_column(String(30), nullable=True)
    room_no: Mapped[str] = mapped_column(String(20), nullable=True)
    room_type: Mapped[str] = mapped_column(String(30), nullable=True)
    check_in_date: Mapped[datetime] = mapped_column(DateTime, nullable=True)
    check_out_date: Mapped[datetime] = mapped_column(DateTime, nullable=True)
    planned_check_in: Mapped[datetime] = mapped_column(DateTime, nullable=True)
    planned_check_out: Mapped[datetime] = mapped_column(DateTime, nullable=True)
    total_amount: Mapped[float] = mapped_column(Integer, default=0)
    paid_amount: Mapped[float] = mapped_column(Integer, default=0)

    status: Mapped[str] = mapped_column(String(20), default='待确认', nullable=False)
    current_handler: Mapped[str] = mapped_column(String(30), nullable=True)
    version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    audit_remark: Mapped[str] = mapped_column(Text, nullable=True)

    booking_confirmed: Mapped[bool] = mapped_column(Boolean, default=False)
    check_in_registered: Mapped[bool] = mapped_column(Boolean, default=False)
    check_out_settled: Mapped[bool] = mapped_column(Boolean, default=False)

    booking_evidence: Mapped[str] = mapped_column(Text, nullable=True)
    check_in_evidence: Mapped[str] = mapped_column(Text, nullable=True)
    check_out_evidence: Mapped[str] = mapped_column(Text, nullable=True)

    abnormal_reason: Mapped[str] = mapped_column(Text, nullable=True)
    overdue_days: Mapped[int] = mapped_column(Integer, default=0)

    created_by: Mapped[str] = mapped_column(String(50), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    audit_trails = relationship('AuditTrail', backref='guest_order', cascade='all, delete-orphan', order_by='AuditTrail.created_at.desc()')
    appeals = relationship('AbnormalAppeal', backref='guest_order', cascade='all, delete-orphan', order_by='AbnormalAppeal.created_at.desc()')


class AuditTrail(db.Model):
    __tablename__ = 'audit_trails'
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    order_id: Mapped[int] = mapped_column(Integer, ForeignKey('guest_orders.id'), nullable=False)
    operator: Mapped[str] = mapped_column(String(50), nullable=False)
    operator_role: Mapped[str] = mapped_column(String(30), nullable=False)
    action: Mapped[str] = mapped_column(String(50), nullable=False)
    from_status: Mapped[str] = mapped_column(String(20), nullable=True)
    to_status: Mapped[str] = mapped_column(String(20), nullable=True)
    remark: Mapped[str] = mapped_column(Text, nullable=True)
    evidence: Mapped[str] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class AbnormalAppeal(db.Model):
    __tablename__ = 'abnormal_appeals'
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    order_id: Mapped[int] = mapped_column(Integer, ForeignKey('guest_orders.id'), nullable=False)
    appeal_no: Mapped[str] = mapped_column(String(30), unique=True, nullable=False)
    submitter: Mapped[str] = mapped_column(String(50), nullable=False)
    submitter_role: Mapped[str] = mapped_column(String(30), nullable=False)
    appeal_reason: Mapped[str] = mapped_column(Text, nullable=False)
    appeal_status: Mapped[str] = mapped_column(String(20), default='待受理', nullable=False)
    acceptor: Mapped[str] = mapped_column(String(50), nullable=True)
    reject_reason: Mapped[str] = mapped_column(Text, nullable=True)
    resubmit_count: Mapped[int] = mapped_column(Integer, default=0)
    evidence: Mapped[str] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class BatchResult(db.Model):
    __tablename__ = 'batch_results'
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    batch_no: Mapped[str] = mapped_column(String(30), unique=True, nullable=False)
    operator: Mapped[str] = mapped_column(String(50), nullable=False)
    operator_role: Mapped[str] = mapped_column(String(30), nullable=False)
    action: Mapped[str] = mapped_column(String(50), nullable=False)
    total_count: Mapped[int] = mapped_column(Integer, default=0)
    success_count: Mapped[int] = mapped_column(Integer, default=0)
    fail_count: Mapped[int] = mapped_column(Integer, default=0)
    details: Mapped[str] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

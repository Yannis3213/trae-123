from datetime import datetime, timedelta
from flask import Blueprint, request
from sqlalchemy import func
from app import db
from app.models import ImmuneRecord, User
from app.utils import (
    login_required, error_response, success_response
)

stats_bp = Blueprint('stats', __name__)


@stats_bp.route('/summary', methods=['GET'])
@login_required
def get_summary():
    user = request.current_user
    role = user.role
    user_id = user.id

    all_statuses = [
        'pending_submit', 'pending_verify', 'vet_pass', 'verify_reject',
        'pending_confirm', 'confirm_pass', 'confirm_reject', 'abnormal'
    ]

    status_counts = {}
    todo_count = 0
    overdue_count = 0
    abnormal_count = 0

    base_query = ImmuneRecord.query.filter_by(is_deleted=0)

    if role == 'breeder':
        filtered_query = base_query.filter(ImmuneRecord.created_by == user_id)
        todo_count = filtered_query.filter(
            ImmuneRecord.status.in_(['pending_submit', 'verify_reject'])
        ).count()
        overdue_count = filtered_query.filter(
            ImmuneRecord.overdue_flag == 1,
            ImmuneRecord.status.in_(['pending_submit', 'pending_verify'])
        ).count()
    elif role == 'vet':
        filtered_query = base_query.filter(ImmuneRecord.status.in_(
            ['pending_verify', 'vet_pass', 'verify_reject', 'abnormal']
        ))
        todo_count = filtered_query.filter(
            ImmuneRecord.status.in_(['pending_verify', 'confirm_reject'])
        ).count()
        overdue_count = filtered_query.filter(
            ImmuneRecord.overdue_flag == 1
        ).count()
    else:
        filtered_query = base_query.filter(ImmuneRecord.status.in_(
            ['pending_confirm', 'confirm_pass', 'confirm_reject', 'abnormal', 'vet_pass', 'pending_verify']
        ))
        todo_count = filtered_query.filter(
            ImmuneRecord.status.in_(['pending_confirm', 'vet_pass'])
        ).count()
        overdue_count = filtered_query.filter(
            ImmuneRecord.overdue_flag == 1
        ).count()

    for s in all_statuses:
        if role == 'breeder':
            count = ImmuneRecord.query.filter_by(
                is_deleted=0, status=s, created_by=user_id
            ).count()
        elif role == 'vet':
            if s in ['pending_verify', 'vet_pass', 'verify_reject', 'abnormal']:
                count = ImmuneRecord.query.filter_by(
                    is_deleted=0, status=s
                ).count()
            else:
                count = 0
        else:
            if s in ['pending_confirm', 'confirm_pass', 'confirm_reject', 'abnormal', 'vet_pass', 'pending_verify']:
                count = ImmuneRecord.query.filter_by(
                    is_deleted=0, status=s
                ).count()
            else:
                count = 0
        status_counts[s] = count

    abnormal_count = status_counts.get('abnormal', 0)

    now = datetime.now().date()
    last_7_days = now - timedelta(days=7)

    created_7_days = base_query.filter(
        func.date(ImmuneRecord.created_at) >= last_7_days
    ).count()

    completed_7_days = base_query.filter(
        ImmuneRecord.status == 'confirm_pass'
    ).count()

    breeders = User.query.filter_by(role='breeder').count()
    vets = User.query.filter_by(role='vet').count()
    managers = User.query.filter_by(role='manager').count()

    today_str = now.strftime('%Y-%m-%d')
    today_deadline = base_query.filter(
        ImmuneRecord.deadline == now,
        ImmuneRecord.status.in_(['pending_submit', 'pending_verify']),
        ImmuneRecord.is_deleted == 0
    ).count()

    return success_response({
        'role': role,
        'user_id': user_id,
        'todo_count': todo_count,
        'overdue_count': overdue_count,
        'abnormal_count': abnormal_count,
        'today_deadline': today_deadline,
        'status_counts': status_counts,
        'created_last_7_days': created_7_days,
        'completed_total': completed_7_days,
        'user_stats': {
            'breeders': breeders,
            'vets': vets,
            'managers': managers
        }
    })


@stats_bp.route('/trend', methods=['GET'])
@login_required
def get_trend():
    days = int(request.args.get('days', 7))
    now = datetime.now().date()

    trend_data = []
    for i in range(days - 1, -1, -1):
        day = now - timedelta(days=i)
        day_str = day.strftime('%Y-%m-%d')

        created = ImmuneRecord.query.filter(
            func.date(ImmuneRecord.created_at) == day,
            ImmuneRecord.is_deleted == 0
        ).count()

        completed = ImmuneRecord.query.filter(
            ImmuneRecord.status == 'confirm_pass',
            ImmuneRecord.is_deleted == 0
        ).count()

        trend_data.append({
            'date': day_str,
            'created': created,
            'completed': completed
        })

    return success_response({
        'days': days,
        'trend': trend_data
    })


@stats_bp.route('/by-animal-type', methods=['GET'])
@login_required
def get_by_animal_type():
    from app.models import ImmuneRecord
    results = db.session.query(
        ImmuneRecord.animal_type,
        func.count(ImmuneRecord.id).label('count')
    ).filter(
        ImmuneRecord.is_deleted == 0
    ).group_by(ImmuneRecord.animal_type).all()

    data = [{'animal_type': r[0], 'count': r[1]} for r in results]
    return success_response(data)


@stats_bp.route('/by-vaccine', methods=['GET'])
@login_required
def get_by_vaccine():
    from app.models import ImmuneRecord
    results = db.session.query(
        ImmuneRecord.vaccine_name,
        func.count(ImmuneRecord.id).label('count')
    ).filter(
        ImmuneRecord.is_deleted == 0
    ).group_by(ImmuneRecord.vaccine_name).all()

    data = [{'vaccine_name': r[0], 'count': r[1]} for r in results]
    return success_response(data)

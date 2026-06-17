import os
import uuid
from datetime import datetime, timedelta, date
from flask import Flask, request, jsonify, g
from flask_cors import CORS
from models import db, User, MealConfirmation, MealPlan, AllergyCheck, ParentFeedback, AuditLog, BatchResult
from auth import require_auth, require_role, get_current_user, get_allowed_actions

app = Flask(__name__)
app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///kindergarten_meal.db'
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
app.config['SECRET_KEY'] = 'kindergarten-meal-secret-key-2024'

CORS(app, resources={r"/api/*": {"origins": "http://localhost:3008"}}, supports_credentials=True)

db.init_app(app)


@app.before_request
def before_request():
    g.db = db.session


@app.teardown_request
def teardown_request(exception=None):
    if exception:
        db.session.rollback()
    db.session.remove()


def log_audit(confirmation_id, action, old_status=None, new_status=None, details=None):
    user = get_current_user()
    if not user:
        return
    log = AuditLog(
        confirmation_id=confirmation_id,
        user_id=user.id,
        user_name=user.name,
        user_role=user.role,
        action=action,
        old_status=old_status,
        new_status=new_status,
        details=details,
        ip_address=request.remote_addr
    )
    db.session.add(log)


def generate_confirmation_no(month_str):
    count = MealConfirmation.query.filter_by(month=month_str).count() + 1
    return f"MC-{month_str}-{count:04d}"


@app.route('/api/auth/login', methods=['POST'])
def login():
    data = request.get_json()
    username = data.get('username')
    password = data.get('password')

    if not username or not password:
        return jsonify({'error': '请输入用户名和密码'}), 400

    user = User.query.filter_by(username=username).first()
    if not user or not user.check_password(password):
        return jsonify({'error': '用户名或密码错误'}), 401

    return jsonify({
        'token': username,
        'user': user.to_dict()
    })


@app.route('/api/auth/logout', methods=['POST'])
def logout():
    return jsonify({'message': '退出登录成功'})


@app.route('/api/auth/me', methods=['GET'])
@require_auth
def get_me():
    user = get_current_user()
    return jsonify({'user': user.to_dict()})


@app.route('/api/auth/explanation', methods=['GET'])
def get_auth_explanation():
    return jsonify({
        'title': '膳食确认单权限校验说明',
        'content': '''
为保障幼儿园膳食管理的规范性和安全性，系统采用三级岗位权限分离机制：

【为什么需要权限校验】
1. 岗位职责明确：不同岗位处理不同环节，避免权责不清
2. 数据安全隔离：敏感信息仅授权人员可见
3. 流程可追溯：每一步操作都有明确的经办人记录
4. 合规性要求：符合教育部门幼儿园膳食管理规范

【三类岗位职责】
1. 膳食确认登记员：
   - 发起补正申请
   - 提交补正材料
   - 查看待确认和异常单据

2. 膳食确认审核主管：
   - 办理膳食确认
   - 标记异常状态
   - 复查异常单据

3. 幼儿园复核负责人：
   - 最终复核确认
   - 归档完成的确认单
   - 查看全量统计数据

【队列流转顺序】
班主任建单 → 保健老师推进 → 园长复核

每个环节只能由对应岗位处理，确保流程规范。
        ''',
        'roles': [
            {'role': 'registrar', 'name': '膳食确认登记员', 'description': '发起补正、提交补正材料'},
            {'role': 'supervisor', 'name': '膳食确认审核主管', 'description': '办理确认、标记异常、复查'},
            {'role': 'principal', 'name': '幼儿园复核负责人', 'description': '复核、归档、查看统计'}
        ]
    })


@app.route('/api/confirmations', methods=['GET'])
@require_auth
def get_confirmations():
    user = get_current_user()
    tab = request.args.get('tab', 'pending')
    page = int(request.args.get('page', 1))
    per_page = int(request.args.get('per_page', 10))

    query = MealConfirmation.query

    if tab == 'pending':
        query = query.filter(MealConfirmation.tab_category == MealConfirmation.TAB_PENDING)
    elif tab == 'abnormal':
        query = query.filter(MealConfirmation.tab_category == MealConfirmation.TAB_ABNORMAL)
    elif tab == 'reviewed':
        query = query.filter(MealConfirmation.tab_category == MealConfirmation.TAB_REVIEWED)

    if user.role == User.ROLE_REGISTRAR:
        query = query.filter(MealConfirmation.status.in_([
            MealConfirmation.STATUS_PENDING,
            MealConfirmation.STATUS_CORRECTION_REQUESTED,
            MealConfirmation.STATUS_CORRECTED
        ]))
    elif user.role == User.ROLE_SUPERVISOR:
        query = query.filter(MealConfirmation.status.in_([
            MealConfirmation.STATUS_PENDING,
            MealConfirmation.STATUS_CORRECTED,
            MealConfirmation.STATUS_ABNORMAL,
            MealConfirmation.STATUS_REVIEWED
        ]))

    total = query.count()
    items = query.order_by(MealConfirmation.deadline.asc(), MealConfirmation.created_at.desc()).all()

    normal_items = []
    expiring_items = []
    overdue_items = []

    for item in items:
        urgency = item.calculate_urgency()
        item_dict = item.to_dict()
        item_dict['allowed_actions'] = get_allowed_actions(user, item)
        if urgency == MealConfirmation.URGENCY_OVERDUE:
            overdue_items.append(item_dict)
        elif urgency == MealConfirmation.URGENCY_EXPIRING:
            expiring_items.append(item_dict)
        else:
            normal_items.append(item_dict)

    return jsonify({
        'total': total,
        'page': page,
        'per_page': per_page,
        'groups': {
            'overdue': {'name': '已逾期', 'items': overdue_items},
            'expiring': {'name': '临期（3天内）', 'items': expiring_items},
            'normal': {'name': '正常', 'items': normal_items}
        },
        'counts': {
            'overdue': len(overdue_items),
            'expiring': len(expiring_items),
            'normal': len(normal_items)
        }
    })


@app.route('/api/confirmations/<int:id>', methods=['GET'])
@require_auth
def get_confirmation(id):
    user = get_current_user()
    confirmation = MealConfirmation.query.get_or_404(id)
    data = confirmation.to_dict(include_details=True)
    data['allowed_actions'] = get_allowed_actions(user, confirmation)
    return jsonify({'confirmation': data})


@app.route('/api/confirmations', methods=['POST'])
@require_auth
@require_role(User.ROLE_REGISTRAR)
def create_confirmation():
    user = get_current_user()
    data = request.get_json()

    today = date.today()
    month_str = today.strftime('%Y%m')
    deadline = datetime.utcnow() + timedelta(days=7)

    confirmation = MealConfirmation(
        confirmation_no=generate_confirmation_no(month_str),
        child_name=data.get('child_name'),
        child_class=data.get('child_class'),
        month=month_str,
        status=MealConfirmation.STATUS_PENDING,
        tab_category=MealConfirmation.TAB_PENDING,
        created_by=user.id,
        deadline=deadline
    )

    db.session.add(confirmation)
    db.session.flush()

    if data.get('meal_plan'):
        mp = data['meal_plan']
        meal_plan = MealPlan(
            confirmation_id=confirmation.id,
            breakfast=mp.get('breakfast'),
            lunch=mp.get('lunch'),
            dinner=mp.get('dinner'),
            snacks=mp.get('snacks'),
            notes=mp.get('notes')
        )
        db.session.add(meal_plan)
        db.session.flush()
        confirmation.meal_plan_id = meal_plan.id

    if data.get('allergy_check'):
        ac = data['allergy_check']
        allergy_check = AllergyCheck(
            confirmation_id=confirmation.id,
            has_allergies=ac.get('has_allergies', False),
            allergies=ac.get('allergies'),
            checked_by=ac.get('checked_by'),
            check_date=datetime.strptime(ac.get('check_date'), '%Y-%m-%d').date() if ac.get('check_date') else None,
            result=ac.get('result'),
            notes=ac.get('notes')
        )
        db.session.add(allergy_check)
        db.session.flush()
        confirmation.allergy_check_id = allergy_check.id

    if data.get('parent_feedback'):
        pf = data['parent_feedback']
        parent_feedback = ParentFeedback(
            confirmation_id=confirmation.id,
            parent_name=pf.get('parent_name'),
            feedback_date=datetime.strptime(pf.get('feedback_date'), '%Y-%m-%d').date() if pf.get('feedback_date') else None,
            content=pf.get('content'),
            satisfaction=pf.get('satisfaction'),
            has_special_request=pf.get('has_special_request', False),
            special_request=pf.get('special_request')
        )
        db.session.add(parent_feedback)
        db.session.flush()
        confirmation.parent_feedback_id = parent_feedback.id

    confirmation.update_tab_category()
    db.session.commit()

    log_audit(confirmation.id, '创建膳食确认单', new_status=confirmation.status)
    db.session.commit()

    return jsonify({'confirmation': confirmation.to_dict(include_details=True)}), 201


@app.route('/api/confirmations/<int:id>/request-correction', methods=['POST'])
@require_auth
@require_role(User.ROLE_REGISTRAR)
def request_correction(id):
    user = get_current_user()
    confirmation = MealConfirmation.query.get_or_404(id)
    data = request.get_json()

    if confirmation.status not in [MealConfirmation.STATUS_PENDING, MealConfirmation.STATUS_CORRECTED]:
        return jsonify({'error': '当前状态不允许发起补正'}), 400

    old_status = confirmation.status
    confirmation.status = MealConfirmation.STATUS_CORRECTION_REQUESTED
    confirmation.last_correction_note = data.get('note', '')
    confirmation.correction_count += 1
    confirmation.update_tab_category()
    db.session.commit()

    log_audit(
        confirmation.id,
        '发起补正申请',
        old_status=old_status,
        new_status=confirmation.status,
        details=data.get('note', '')
    )
    db.session.commit()

    return jsonify({'confirmation': confirmation.to_dict(include_details=True)})


@app.route('/api/confirmations/<int:id>/submit-correction', methods=['POST'])
@require_auth
@require_role(User.ROLE_REGISTRAR)
def submit_correction(id):
    user = get_current_user()
    confirmation = MealConfirmation.query.get_or_404(id)
    data = request.get_json()

    if confirmation.status != MealConfirmation.STATUS_CORRECTION_REQUESTED:
        return jsonify({'error': '当前状态不允许提交补正'}), 400

    old_status = confirmation.status
    confirmation.status = MealConfirmation.STATUS_CORRECTED
    confirmation.version += 1
    confirmation.update_tab_category()

    if data.get('meal_plan'):
        if confirmation.meal_plan:
            mp = confirmation.meal_plan
            mp.breakfast = data['meal_plan'].get('breakfast', mp.breakfast)
            mp.lunch = data['meal_plan'].get('lunch', mp.lunch)
            mp.dinner = data['meal_plan'].get('dinner', mp.dinner)
            mp.snacks = data['meal_plan'].get('snacks', mp.snacks)
            mp.notes = data['meal_plan'].get('notes', mp.notes)
        else:
            mp_data = data['meal_plan']
            meal_plan = MealPlan(
                confirmation_id=confirmation.id,
                breakfast=mp_data.get('breakfast'),
                lunch=mp_data.get('lunch'),
                dinner=mp_data.get('dinner'),
                snacks=mp_data.get('snacks'),
                notes=mp_data.get('notes')
            )
            db.session.add(meal_plan)
            db.session.flush()
            confirmation.meal_plan_id = meal_plan.id

    if data.get('allergy_check'):
        if confirmation.allergy_check:
            ac = confirmation.allergy_check
            ac.has_allergies = data['allergy_check'].get('has_allergies', ac.has_allergies)
            ac.allergies = data['allergy_check'].get('allergies', ac.allergies)
            ac.checked_by = data['allergy_check'].get('checked_by', ac.checked_by)
            if data['allergy_check'].get('check_date'):
                ac.check_date = datetime.strptime(data['allergy_check']['check_date'], '%Y-%m-%d').date()
            ac.result = data['allergy_check'].get('result', ac.result)
            ac.notes = data['allergy_check'].get('notes', ac.notes)
        else:
            ac_data = data['allergy_check']
            allergy_check = AllergyCheck(
                confirmation_id=confirmation.id,
                has_allergies=ac_data.get('has_allergies', False),
                allergies=ac_data.get('allergies'),
                checked_by=ac_data.get('checked_by'),
                check_date=datetime.strptime(ac_data.get('check_date'), '%Y-%m-%d').date() if ac_data.get('check_date') else None,
                result=ac_data.get('result'),
                notes=ac_data.get('notes')
            )
            db.session.add(allergy_check)
            db.session.flush()
            confirmation.allergy_check_id = allergy_check.id

    if data.get('parent_feedback'):
        if confirmation.parent_feedback:
            pf = confirmation.parent_feedback
            pf.parent_name = data['parent_feedback'].get('parent_name', pf.parent_name)
            if data['parent_feedback'].get('feedback_date'):
                pf.feedback_date = datetime.strptime(data['parent_feedback']['feedback_date'], '%Y-%m-%d').date()
            pf.content = data['parent_feedback'].get('content', pf.content)
            pf.satisfaction = data['parent_feedback'].get('satisfaction', pf.satisfaction)
            pf.has_special_request = data['parent_feedback'].get('has_special_request', pf.has_special_request)
            pf.special_request = data['parent_feedback'].get('special_request', pf.special_request)
        else:
            pf_data = data['parent_feedback']
            parent_feedback = ParentFeedback(
                confirmation_id=confirmation.id,
                parent_name=pf_data.get('parent_name'),
                feedback_date=datetime.strptime(pf_data.get('feedback_date'), '%Y-%m-%d').date() if pf_data.get('feedback_date') else None,
                content=pf_data.get('content'),
                satisfaction=pf_data.get('satisfaction'),
                has_special_request=pf_data.get('has_special_request', False),
                special_request=pf_data.get('special_request')
            )
            db.session.add(parent_feedback)
            db.session.flush()
            confirmation.parent_feedback_id = parent_feedback.id

    db.session.commit()

    log_audit(
        confirmation.id,
        '提交补正材料',
        old_status=old_status,
        new_status=confirmation.status,
        details=f"版本更新至 v{confirmation.version}"
    )
    db.session.commit()

    return jsonify({'confirmation': confirmation.to_dict(include_details=True)})


@app.route('/api/confirmations/<int:id>/review', methods=['POST'])
@require_auth
@require_role(User.ROLE_SUPERVISOR)
def review_confirmation(id):
    user = get_current_user()
    confirmation = MealConfirmation.query.get_or_404(id)
    data = request.get_json()

    if confirmation.status not in [MealConfirmation.STATUS_PENDING, MealConfirmation.STATUS_CORRECTED]:
        return jsonify({'error': '当前状态不允许办理'}), 400

    old_status = confirmation.status
    confirmation.status = MealConfirmation.STATUS_REVIEWED
    confirmation.update_tab_category()
    db.session.commit()

    log_audit(
        confirmation.id,
        '办理膳食确认',
        old_status=old_status,
        new_status=confirmation.status,
        details=data.get('note', '')
    )
    db.session.commit()

    return jsonify({'confirmation': confirmation.to_dict(include_details=True)})


@app.route('/api/confirmations/<int:id>/mark-abnormal', methods=['POST'])
@require_auth
@require_role(User.ROLE_SUPERVISOR)
def mark_abnormal(id):
    user = get_current_user()
    confirmation = MealConfirmation.query.get_or_404(id)
    data = request.get_json()

    if confirmation.status != MealConfirmation.STATUS_PENDING:
        return jsonify({'error': '当前状态不允许标记异常'}), 400

    old_status = confirmation.status
    confirmation.status = MealConfirmation.STATUS_ABNORMAL
    confirmation.update_tab_category()
    db.session.commit()

    log_audit(
        confirmation.id,
        '标记异常',
        old_status=old_status,
        new_status=confirmation.status,
        details=data.get('note', '')
    )
    db.session.commit()

    return jsonify({'confirmation': confirmation.to_dict(include_details=True)})


@app.route('/api/confirmations/<int:id>/re-review', methods=['POST'])
@require_auth
@require_role(User.ROLE_SUPERVISOR)
def re_review(id):
    user = get_current_user()
    confirmation = MealConfirmation.query.get_or_404(id)
    data = request.get_json()

    if confirmation.status != MealConfirmation.STATUS_ABNORMAL:
        return jsonify({'error': '当前状态不允许复查'}), 400

    old_status = confirmation.status
    confirmation.status = MealConfirmation.STATUS_REVIEWED
    confirmation.update_tab_category()
    db.session.commit()

    log_audit(
        confirmation.id,
        '复查异常单据',
        old_status=old_status,
        new_status=confirmation.status,
        details=data.get('note', '')
    )
    db.session.commit()

    return jsonify({'confirmation': confirmation.to_dict(include_details=True)})


@app.route('/api/confirmations/<int:id>/archive', methods=['POST'])
@require_auth
@require_role(User.ROLE_PRINCIPAL)
def archive_confirmation(id):
    user = get_current_user()
    confirmation = MealConfirmation.query.get_or_404(id)
    data = request.get_json()

    if confirmation.status != MealConfirmation.STATUS_REVIEWED:
        return jsonify({'error': '当前状态不允许归档'}), 400

    old_status = confirmation.status
    confirmation.status = MealConfirmation.STATUS_ARCHIVED
    confirmation.archive_note = data.get('note', '')
    confirmation.update_tab_category()
    db.session.commit()

    log_audit(
        confirmation.id,
        '归档膳食确认单',
        old_status=old_status,
        new_status=confirmation.status,
        details=data.get('note', '')
    )
    db.session.commit()

    return jsonify({'confirmation': confirmation.to_dict(include_details=True)})


@app.route('/api/confirmations/batch', methods=['POST'])
@require_auth
def batch_process():
    user = get_current_user()
    data = request.get_json()
    ids = data.get('ids', [])
    action = data.get('action', '')
    note = data.get('note', '')

    if not ids:
        return jsonify({'error': '请选择要处理的单据'}), 400

    batch_no = f"BATCH-{datetime.utcnow().strftime('%Y%m%d%H%M%S')}"
    results = []

    for id in ids:
        confirmation = MealConfirmation.query.get(id)
        if not confirmation:
            result = BatchResult(
                batch_no=batch_no,
                confirmation_id=id,
                confirmation_no=f'UNKNOWN-{id}',
                success=False,
                error_type=BatchResult.ERROR_MISSING_EVIDENCE,
                error_message=f'确认单ID {id} 不存在',
                processed_by=user.id
            )
            db.session.add(result)
            results.append(result.to_dict())
            continue

        has_permission = False
        if action == 'review' and user.role == User.ROLE_SUPERVISOR:
            has_permission = confirmation.status in [MealConfirmation.STATUS_PENDING, MealConfirmation.STATUS_CORRECTED]
        elif action == 'archive' and user.role == User.ROLE_PRINCIPAL:
            has_permission = confirmation.status == MealConfirmation.STATUS_REVIEWED
        elif action == 'request_correction' and user.role == User.ROLE_REGISTRAR:
            has_permission = confirmation.status in [MealConfirmation.STATUS_PENDING, MealConfirmation.STATUS_CORRECTED]

        if not has_permission:
            if user.role not in [User.ROLE_SUPERVISOR, User.ROLE_PRINCIPAL, User.ROLE_REGISTRAR]:
                error_type = BatchResult.ERROR_PERMISSION_DENIED
                error_msg = '您没有权限执行此操作'
            elif confirmation.status not in [MealConfirmation.STATUS_PENDING, MealConfirmation.STATUS_CORRECTED, MealConfirmation.STATUS_REVIEWED]:
                error_type = BatchResult.ERROR_STATUS_CONFLICT
                error_msg = f'当前状态「{confirmation.status_name}」不允许此操作'
            else:
                error_type = BatchResult.ERROR_PERMISSION_DENIED
                error_msg = '权限不足'

            result = BatchResult(
                batch_no=batch_no,
                confirmation_id=confirmation.id,
                confirmation_no=confirmation.confirmation_no,
                success=False,
                error_type=error_type,
                error_message=error_msg,
                processed_by=user.id
            )
            db.session.add(result)
            results.append(result.to_dict())
            continue

        if data.get('version') and confirmation.version != data.get('version'):
            result = BatchResult(
                batch_no=batch_no,
                confirmation_id=confirmation.id,
                confirmation_no=confirmation.confirmation_no,
                success=False,
                error_type=BatchResult.ERROR_VERSION_CONFLICT,
                error_message=f'版本冲突：当前版本 v{confirmation.version}，您提交的版本 v{data.get("version")}',
                processed_by=user.id
            )
            db.session.add(result)
            results.append(result.to_dict())
            continue

        has_all_evidence = True
        missing_evidence = []
        if action == 'review' or action == 'archive':
            if not confirmation.meal_plan_id:
                missing_evidence.append('餐食计划')
            if not confirmation.allergy_check_id:
                missing_evidence.append('过敏校验')
            if not confirmation.parent_feedback_id:
                missing_evidence.append('家长反馈')

        if missing_evidence:
            result = BatchResult(
                batch_no=batch_no,
                confirmation_id=confirmation.id,
                confirmation_no=confirmation.confirmation_no,
                success=False,
                error_type=BatchResult.ERROR_MISSING_EVIDENCE,
                error_message=f'缺少必要材料：{", ".join(missing_evidence)}',
                processed_by=user.id
            )
            db.session.add(result)
            results.append(result.to_dict())
            continue

        old_status = confirmation.status
        if action == 'review':
            confirmation.status = MealConfirmation.STATUS_REVIEWED
        elif action == 'archive':
            confirmation.status = MealConfirmation.STATUS_ARCHIVED
            confirmation.archive_note = note
        elif action == 'request_correction':
            confirmation.status = MealConfirmation.STATUS_CORRECTION_REQUESTED
            confirmation.last_correction_note = note
            confirmation.correction_count += 1

        confirmation.update_tab_category()
        confirmation.version += 1
        db.session.flush()

        result = BatchResult(
            batch_no=batch_no,
            confirmation_id=confirmation.id,
            confirmation_no=confirmation.confirmation_no,
            success=True,
            processed_by=user.id
        )
        db.session.add(result)
        results.append(result.to_dict())

        action_name = {
            'review': '批量办理',
            'archive': '批量归档',
            'request_correction': '批量发起补正'
        }.get(action, '批量处理')

        log_audit(
            confirmation.id,
            action_name,
            old_status=old_status,
            new_status=confirmation.status,
            details=f'批次号：{batch_no}，{note}'
        )

    db.session.commit()

    success_count = sum(1 for r in results if r['success'])
    fail_count = len(results) - success_count

    return jsonify({
        'batch_no': batch_no,
        'total': len(results),
        'success_count': success_count,
        'fail_count': fail_count,
        'results': results
    })


@app.route('/api/batch-results/<batch_no>', methods=['GET'])
@require_auth
def get_batch_results(batch_no):
    results = BatchResult.query.filter_by(batch_no=batch_no).order_by(BatchResult.id.asc()).all()
    success_items = [r.to_dict() for r in results if r.success]
    fail_items = [r.to_dict() for r in results if not r.success]

    return jsonify({
        'batch_no': batch_no,
        'total': len(results),
        'success_count': len(success_items),
        'fail_count': len(fail_items),
        'success_items': success_items,
        'fail_items': fail_items
    })


@app.route('/api/confirmations/<int:id>/audit-logs', methods=['GET'])
@require_auth
def get_audit_logs(id):
    logs = AuditLog.query.filter_by(confirmation_id=id).order_by(AuditLog.created_at.desc()).all()
    return jsonify({'logs': [log.to_dict() for log in logs]})


@app.route('/api/statistics', methods=['GET'])
@require_auth
def get_statistics():
    user = get_current_user()
    month = request.args.get('month', datetime.utcnow().strftime('%Y%m'))

    base_query = MealConfirmation.query.filter_by(month=month)

    total = base_query.count()
    pending = base_query.filter_by(status=MealConfirmation.STATUS_PENDING).count()
    correction_requested = base_query.filter_by(status=MealConfirmation.STATUS_CORRECTION_REQUESTED).count()
    corrected = base_query.filter_by(status=MealConfirmation.STATUS_CORRECTED).count()
    abnormal = base_query.filter_by(status=MealConfirmation.STATUS_ABNORMAL).count()
    reviewed = base_query.filter_by(status=MealConfirmation.STATUS_REVIEWED).count()
    archived = base_query.filter_by(status=MealConfirmation.STATUS_ARCHIVED).count()

    overdue = 0
    expiring = 0
    for item in base_query.all():
        urgency = item.calculate_urgency()
        if urgency == MealConfirmation.URGENCY_OVERDUE:
            overdue += 1
        elif urgency == MealConfirmation.URGENCY_EXPIRING:
            expiring += 1

    return jsonify({
        'month': month,
        'total': total,
        'status_counts': {
            'pending': pending,
            'correction_requested': correction_requested,
            'corrected': corrected,
            'abnormal': abnormal,
            'reviewed': reviewed,
            'archived': archived
        },
        'urgency_counts': {
            'overdue': overdue,
            'expiring': expiring,
            'normal': total - overdue - expiring
        },
        'completion_rate': round((archived / total * 100), 1) if total > 0 else 0
    })


@app.route('/api/meal-plans/<int:id>', methods=['GET'])
@require_auth
def get_meal_plan(id):
    meal_plan = MealPlan.query.get_or_404(id)
    return jsonify({'meal_plan': meal_plan.to_dict(), 'confirmation_id': meal_plan.confirmation_id})


@app.route('/api/allergy-checks/<int:id>', methods=['GET'])
@require_auth
def get_allergy_check(id):
    allergy_check = AllergyCheck.query.get_or_404(id)
    return jsonify({'allergy_check': allergy_check.to_dict(), 'confirmation_id': allergy_check.confirmation_id})


@app.route('/api/parent-feedbacks/<int:id>', methods=['GET'])
@require_auth
def get_parent_feedback(id):
    parent_feedback = ParentFeedback.query.get_or_404(id)
    return jsonify({'parent_feedback': parent_feedback.to_dict(), 'confirmation_id': parent_feedback.confirmation_id})


if __name__ == '__main__':
    app.run(host='0.0.0.0', port=8008, debug=True)

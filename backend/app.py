import os
import json
import secrets
from datetime import datetime
from functools import wraps
from flask import Flask, request, jsonify, g
from flask_cors import CORS
from werkzeug.security import check_password_hash

from database import init_db, get_conn, DB_PATH

app = Flask(__name__)
CORS(app, resources={r"/api/*": {"origins": "http://localhost:3007"}}, supports_credentials=True)

TOKENS = {}


def ok(data=None, message='ok'):
    return jsonify({'code': 0, 'message': message, 'data': data})


def fail(message, code=1, http_status=400):
    return jsonify({'code': code, 'message': message, 'data': None}), http_status


def token_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        token = request.headers.get('X-Token') or request.args.get('token')
        if not token or token not in TOKENS:
            return fail('未登录或登录已过期', code=401, http_status=401)
        g.current_user = TOKENS[token]
        return f(*args, **kwargs)
    return decorated


def row_to_dict(row):
    if row is None:
        return None
    return {k: row[k] for k in row.keys()}


def rows_to_list(rows):
    return [row_to_dict(r) for r in rows]


def write_log(conn, business_id, action, old_status, new_status, remark=''):
    user = getattr(g, 'current_user', None)
    conn.execute(
        """INSERT INTO processing_logs
        (business_type, business_id, action, old_status, new_status, operator_id, operator_name, remark, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        ('treatment_card', business_id, action, old_status, new_status,
         user['id'] if user else None, user['real_name'] if user else '', remark,
         datetime.now().strftime('%Y-%m-%d %H:%M:%S'))
    )


def is_overdue(deadline_at):
    if not deadline_at:
        return False
    try:
        return datetime.strptime(deadline_at, '%Y-%m-%d %H:%M:%S') < datetime.now()
    except Exception:
        try:
            return datetime.strptime(deadline_at, '%Y-%m-%d') < datetime.now()
        except Exception:
            return False


def is_approaching(deadline_at, days=7):
    if not deadline_at:
        return False
    try:
        d = datetime.strptime(deadline_at, '%Y-%m-%d %H:%M:%S')
    except Exception:
        try:
            d = datetime.strptime(deadline_at, '%Y-%m-%d')
        except Exception:
            return False
    delta = (d - datetime.now()).days
    return 0 <= delta <= days


def enrich_card(card_dict):
    if not card_dict:
        return card_dict
    card_dict['overdue'] = is_overdue(card_dict.get('deadline_at'))
    card_dict['approaching'] = is_approaching(card_dict.get('deadline_at'))
    card_dict['has_evidence'] = bool(card_dict.get('evidence_json')) or card_dict.get('attachment_count', 0) > 0
    card_dict['remaining_alert'] = 0 < card_dict.get('remaining_times', 0) <= 3
    card_dict['archived'] = card_dict.get('sub_status') == '已归档'
    ic = card_dict.get('interception_count') or 0
    lc = card_dict.get('latest_interception_cause')
    lo = card_dict.get('latest_interception_operator')
    card_dict['interception_summary'] = {
        'count': ic,
        'has_interception': ic > 0,
        'latest_cause': lc,
        'latest_operator': lo,
        'latest_cause_short': lc[:20] + '…' if lc and len(lc) > 20 else lc,
    } if card_dict['archived'] else {
        'count': 0, 'has_interception': False, 'latest_cause': None, 'latest_operator': None, 'latest_cause_short': None,
    }
    return card_dict


ROLE_PERMISSIONS = {
    '疗程卡登记员': {'create', 'update', 'evidence', 'consume', 'view', 'attachment_create', 'attachment_delete', 'archive'},
    '疗程卡审核主管': {'approve', 'reject', 'view', 'note', 'anomaly', 'attachment_create', 'attachment_delete', 'archive'},
    '美容连锁门店复核负责人': {'review', 'view', 'note', 'archive'},
    '门店店长': {'review', 'view', 'note', 'archive'},
}


def role_can(action, user_role):
    return action in ROLE_PERMISSIONS.get(user_role, set())


@app.route('/', methods=['GET'])
def index():
    return '美容连锁门店-月底集中处理疗程卡记录系统 API Server 运行中 :8007'


@app.route('/api/auth/login', methods=['POST'])
def login():
    body = request.get_json(force=True, silent=True) or {}
    username = body.get('username', '').strip()
    password = body.get('password', '')
    if not username or not password:
        return fail('请输入用户名和密码')
    conn = get_conn()
    row = conn.execute("SELECT * FROM users WHERE username = ?", (username,)).fetchone()
    conn.close()
    if not row:
        return fail('用户不存在', http_status=404)
    if not check_password_hash(row['password_hash'], password):
        return fail('密码错误', http_status=401)
    user = row_to_dict(row)
    user.pop('password_hash', None)
    token = secrets.token_hex(32)
    TOKENS[token] = user
    return ok({'token': token, 'user': user})


@app.route('/api/auth/logout', methods=['POST'])
@token_required
def logout():
    token = request.headers.get('X-Token')
    if token in TOKENS:
        del TOKENS[token]
    return ok()


@app.route('/api/auth/me', methods=['GET'])
@token_required
def auth_me():
    return ok(g.current_user)


@app.route('/api/auth/users', methods=['GET'])
@token_required
def auth_users():
    conn = get_conn()
    rows = conn.execute("SELECT id, username, real_name, role, created_at FROM users ORDER BY id").fetchall()
    conn.close()
    return ok(rows_to_list(rows))


@app.route('/api/treatment-cards', methods=['GET'])
@token_required
def list_cards():
    status = request.args.get('status', '').strip()
    keyword = request.args.get('keyword', '').strip()
    conn = get_conn()
    sql = """SELECT tc.*,
             (SELECT COUNT(*) FROM attachments WHERE business_type='treatment_card' AND business_id=tc.id) as attachment_count,
             (SELECT COUNT(*) FROM anomaly_causes WHERE card_id=tc.id AND cause_type='越权操作') as interception_count,
             (SELECT description FROM anomaly_causes WHERE card_id=tc.id AND cause_type='越权操作' ORDER BY id DESC LIMIT 1) as latest_interception_cause,
             (SELECT operator_name FROM anomaly_causes WHERE card_id=tc.id AND cause_type='越权操作' ORDER BY id DESC LIMIT 1) as latest_interception_operator
             FROM treatment_cards tc WHERE 1=1"""
    params = []
    if status:
        sql += " AND tc.status = ?"
        params.append(status)
    if keyword:
        sql += " AND (tc.card_no LIKE ? OR tc.customer_name LIKE ? OR tc.card_type LIKE ?)"
        kw = f"%{keyword}%"
        params += [kw, kw, kw]
    sql += " ORDER BY tc.id DESC"
    rows = conn.execute(sql, params).fetchall()
    conn.close()
    cards = [enrich_card(row_to_dict(r)) for r in rows]
    return ok(cards)


@app.route('/api/treatment-cards/<int:card_id>', methods=['GET'])
@token_required
def get_card(card_id):
    conn = get_conn()
    row = conn.execute("""SELECT tc.*,
        (SELECT COUNT(*) FROM attachments WHERE business_type='treatment_card' AND business_id=tc.id) as attachment_count,
        (SELECT COUNT(*) FROM anomaly_causes WHERE card_id=tc.id AND cause_type='越权操作') as interception_count,
        (SELECT description FROM anomaly_causes WHERE card_id=tc.id AND cause_type='越权操作' ORDER BY id DESC LIMIT 1) as latest_interception_cause,
        (SELECT operator_name FROM anomaly_causes WHERE card_id=tc.id AND cause_type='越权操作' ORDER BY id DESC LIMIT 1) as latest_interception_operator
        FROM treatment_cards tc WHERE tc.id = ?""", (card_id,)).fetchone()
    if not row:
        conn.close()
        return fail('疗程卡记录不存在', http_status=404)
    card = enrich_card(row_to_dict(row))
    consumptions = rows_to_list(conn.execute(
        """SELECT cc.*, u.real_name as operator_name
           FROM card_consumptions cc LEFT JOIN users u ON cc.created_by = u.id
           WHERE cc.card_id = ? ORDER BY cc.id DESC""", (card_id,)).fetchall())
    attachments = rows_to_list(conn.execute(
        """SELECT a.*, u.real_name as operator_name
           FROM attachments a LEFT JOIN users u ON a.created_by = u.id
           WHERE a.business_type='treatment_card' AND a.business_id = ? ORDER BY a.id DESC""",
        (card_id,)).fetchall())
    logs = rows_to_list(conn.execute(
        "SELECT * FROM processing_logs WHERE business_type='treatment_card' AND business_id = ? ORDER BY id DESC",
        (card_id,)).fetchall())
    notes = rows_to_list(conn.execute(
        "SELECT * FROM audit_notes WHERE card_id = ? ORDER BY id DESC", (card_id,)).fetchall())
    causes = rows_to_list(conn.execute(
        "SELECT * FROM anomaly_causes WHERE card_id = ? ORDER BY id DESC", (card_id,)).fetchall())
    conn.close()
    card['consumptions'] = consumptions
    card['attachments'] = attachments
    card['logs'] = logs
    card['audit_notes'] = notes
    card['anomaly_causes'] = causes
    return ok(card)


@app.route('/api/treatment-cards', methods=['POST'])
@token_required
def create_card():
    user = g.current_user
    if not role_can('create', user['role']):
        return fail('无权限：仅疗程卡登记员可创建', code=403, http_status=403)
    body = request.get_json(force=True, silent=True) or {}
    required = ['customer_name', 'card_type', 'total_times']
    for k in required:
        if not body.get(k):
            return fail(f'缺少必填项：{k}')
    conn = get_conn()
    max_no = conn.execute("SELECT MAX(id) FROM treatment_cards").fetchone()[0] or 0
    card_no = body.get('card_no') or f"TC{datetime.now().strftime('%Y%m')}{max_no + 1:04d}"
    now = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    total = int(body.get('total_times', 0))
    evidence_json = body.get('evidence_json', '')
    sub_status = '顺利' if evidence_json else '缺证据'
    cur = conn.execute(
        """INSERT INTO treatment_cards
        (card_no, customer_name, card_type, total_times, used_times, remaining_times,
         consultant, therapist, store_name, status, sub_status, evidence_json, deadline_at,
         version, created_by, created_at, updated_at)
        VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, '待核验', ?, ?, ?, 1, ?, ?, ?)""",
        (card_no, body['customer_name'], body['card_type'], total, total,
         body.get('consultant', ''), body.get('therapist', ''), body.get('store_name', ''),
         sub_status, evidence_json, body.get('deadline_at'),
         user['id'], now, now)
    )
    new_id = cur.lastrowid
    write_log(conn, new_id, '创建疗程卡', '', '待核验', f'新建 {body["card_type"]}；子状态 {sub_status}')
    if sub_status == '缺证据':
        conn.execute(
            """INSERT INTO anomaly_causes (card_id, cause_type, description, operator_id, operator_name, created_at)
            VALUES (?, '缺证据', '新建时未提供证据材料', ?, ?, ?)""",
            (new_id, user['id'], user['real_name'], now)
        )
    conn.commit()
    conn.close()
    return ok({'id': new_id, 'card_no': card_no})


@app.route('/api/treatment-cards/<int:card_id>', methods=['PUT'])
@token_required
def update_card(card_id):
    user = g.current_user
    if not role_can('update', user['role']):
        return fail('无权限：仅疗程卡登记员可更新', code=403, http_status=403)
    body = request.get_json(force=True, silent=True) or {}
    conn = get_conn()
    row = conn.execute("SELECT * FROM treatment_cards WHERE id = ?", (card_id,)).fetchone()
    if not row:
        conn.close()
        return fail('疗程卡记录不存在', http_status=404)
    if row['sub_status'] == '已归档':
        write_log(conn, card_id, '操作拦截-已归档', row['status'], row['status'], '已归档记录禁止变更基本信息')
        conn.execute(
            """INSERT INTO anomaly_causes (card_id, cause_type, description, operator_id, operator_name, created_at)
            VALUES (?, '越权操作', '已归档记录禁止更新基本信息', ?, ?, ?)""",
            (card_id, user['id'], user['real_name'], datetime.now().strftime('%Y-%m-%d %H:%M:%S'))
        )
        conn.commit()
        conn.close()
        return fail('该疗程卡已复核归档，禁止变更基本信息')
    client_version = int(body.get('version', row['version']))
    if client_version != row['version']:
        conn.close()
        return fail('状态冲突：数据版本不一致，请刷新后重试', code=409, http_status=409)
    now = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    fields = []
    vals = []
    for k in ['customer_name', 'card_type', 'consultant', 'therapist', 'store_name', 'deadline_at', 'evidence_json']:
        if k in body:
            fields.append(f"{k} = ?")
            vals.append(body[k])
    if 'total_times' in body:
        tt = int(body['total_times'])
        fields.append('total_times = ?')
        vals.append(tt)
        fields.append('remaining_times = ?')
        vals.append(max(tt - row['used_times'], 0))
    fields.append('version = ?')
    vals.append(row['version'] + 1)
    fields.append('updated_at = ?')
    vals.append(now)
    vals.append(card_id)
    conn.execute(f"UPDATE treatment_cards SET {', '.join(fields)} WHERE id = ?", vals)
    write_log(conn, card_id, '更新疗程卡', row['status'], row['status'], '登记员更新信息')
    conn.commit()
    conn.close()
    return ok()


@app.route('/api/treatment-cards/<int:card_id>/evidence', methods=['PUT'])
@token_required
def update_evidence(card_id):
    user = g.current_user
    if not role_can('evidence', user['role']):
        return fail('无权限：仅疗程卡登记员可补正证据', code=403, http_status=403)
    body = request.get_json(force=True, silent=True) or {}
    evidence_json = body.get('evidence_json', '')
    conn = get_conn()
    row = conn.execute("SELECT * FROM treatment_cards WHERE id = ?", (card_id,)).fetchone()
    if not row:
        conn.close()
        return fail('疗程卡记录不存在', http_status=404)
    if row['sub_status'] == '已归档':
        write_log(conn, card_id, '操作拦截-已归档', row['status'], row['status'], '已归档记录禁止补正证据')
        conn.execute(
            """INSERT INTO anomaly_causes (card_id, cause_type, description, operator_id, operator_name, created_at)
            VALUES (?, '越权操作', '已归档记录禁止补正证据材料', ?, ?, ?)""",
            (card_id, user['id'], user['real_name'], datetime.now().strftime('%Y-%m-%d %H:%M:%S'))
        )
        conn.commit()
        conn.close()
        return fail('该疗程卡已复核归档，禁止补正证据')
    now = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    old_sub = row['sub_status']
    if evidence_json and old_sub in ('缺证据', '退回补正'):
        new_sub = '顺利'
    else:
        new_sub = old_sub
    conn.execute(
        "UPDATE treatment_cards SET evidence_json=?, sub_status=?, version=version+1, updated_at=? WHERE id=?",
        (evidence_json, new_sub, now, card_id)
    )
    write_log(conn, card_id, '补正证据', row['status'], row['status'],
              f'补正 evidence_json；子状态 {old_sub}→{new_sub}')
    if old_sub in ('缺证据', '退回补正') and new_sub == '顺利':
        conn.execute(
            """INSERT INTO audit_notes (card_id, content, operator_id, operator_name, created_at)
            VALUES (?, ?, ?, ?, ?)""",
            (card_id, f'证据材料已补正，子状态从「{old_sub}」恢复为「顺利」',
             user['id'], user['real_name'], now)
        )
    conn.commit()
    conn.close()
    return ok()


@app.route('/api/treatment-cards/<int:card_id>/consumptions', methods=['POST'])
@token_required
def add_consumption(card_id):
    user = g.current_user
    if not role_can('consume', user['role']):
        return fail('无权限：仅疗程卡登记员可登记消耗', code=403, http_status=403)
    body = request.get_json(force=True, silent=True) or {}
    if not body.get('service_item'):
        return fail('请填写服务项目')
    conn = get_conn()
    row = conn.execute("SELECT * FROM treatment_cards WHERE id = ?", (card_id,)).fetchone()
    if not row:
        conn.close()
        return fail('疗程卡记录不存在', http_status=404)
    if row['sub_status'] == '已归档':
        write_log(conn, card_id, '操作拦截-已归档', row['status'], row['status'], '已归档记录禁止登记消耗')
        conn.execute(
            """INSERT INTO anomaly_causes (card_id, cause_type, description, operator_id, operator_name, created_at)
            VALUES (?, '越权操作', '已归档记录禁止登记消耗记录', ?, ?, ?)""",
            (card_id, user['id'], user['real_name'], datetime.now().strftime('%Y-%m-%d %H:%M:%S'))
        )
        conn.commit()
        conn.close()
        return fail('该疗程卡已复核归档，禁止登记消耗')
    if row['remaining_times'] <= 0:
        conn.close()
        return fail('剩余次数为 0，无法继续消耗')
    now = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    service_date = body.get('service_date') or datetime.now().strftime('%Y-%m-%d')
    conn.execute(
        """INSERT INTO card_consumptions (card_id, service_date, service_item, therapist, remark, created_by, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)""",
        (card_id, service_date, body['service_item'], body.get('therapist', row['therapist']),
         body.get('remark', ''), user['id'], now)
    )
    new_used = row['used_times'] + 1
    new_remaining = row['remaining_times'] - 1
    remark_suffix = ''
    if new_remaining <= 3 and new_remaining > 0:
        remark_suffix = f'；剩余提醒：剩余{new_remaining}次，需跟进客户预约'
    elif new_remaining == 0:
        remark_suffix = '；疗程次数已用完'
    conn.execute(
        "UPDATE treatment_cards SET used_times=?, remaining_times=?, version=version+1, updated_at=? WHERE id=?",
        (new_used, new_remaining, now, card_id)
    )
    write_log(conn, card_id, '消耗登记', row['status'], row['status'],
              f'{body["service_item"]}；剩余 {new_remaining}/{row["total_times"]}{remark_suffix}')
    conn.commit()
    conn.close()
    return ok({'remaining_times': new_remaining})


@app.route('/api/treatment-cards/<int:card_id>/approve', methods=['POST'])
@token_required
def approve_card(card_id):
    user = g.current_user
    if not role_can('approve', user['role']):
        return fail('无权限：仅疗程卡审核主管可办理核验', code=403, http_status=403)
    body = request.get_json(force=True, silent=True) or {}
    conn = get_conn()
    row = conn.execute("""SELECT tc.*,
        (SELECT COUNT(*) FROM attachments WHERE business_type='treatment_card' AND business_id=tc.id) as attachment_count
        FROM treatment_cards tc WHERE tc.id = ?""", (card_id,)).fetchone()
    if not row:
        conn.close()
        return fail('疗程卡记录不存在', http_status=404)
    if row['sub_status'] == '已归档':
        write_log(conn, card_id, '操作拦截-已归档', row['status'], row['status'], '已归档记录禁止办理核验')
        conn.execute(
            """INSERT INTO anomaly_causes (card_id, cause_type, description, operator_id, operator_name, created_at)
            VALUES (?, '越权操作', '已归档记录禁止办理核验', ?, ?, ?)""",
            (card_id, user['id'], user['real_name'], datetime.now().strftime('%Y-%m-%d %H:%M:%S'))
        )
        conn.commit()
        conn.close()
        return fail('该疗程卡已复核归档，禁止办理核验')
    if row['status'] not in ('待核验', '核验失败'):
        conn.close()
        return fail(f'当前状态「{row["status"]}」不可办理核验')
    if is_overdue(row['deadline_at']):
        conn.execute(
            """INSERT INTO anomaly_causes (card_id, cause_type, description, operator_id, operator_name, created_at)
            VALUES (?, '逾期', ?, ?, ?, ?)""",
            (card_id, f'逾期单据不能办理核验，截止日{row["deadline_at"]}', user['id'], user['real_name'],
             datetime.now().strftime('%Y-%m-%d %H:%M:%S'))
        )
        write_log(conn, card_id, '核验拦截-逾期', row['status'], row['status'], '逾期单据不能办理核验')
        conn.commit()
        conn.close()
        return fail('逾期单据不能办理核验，请登记异常原因后单独处理')
    has_evidence = bool(row['evidence_json']) or (row['attachment_count'] or 0) > 0
    if not has_evidence:
        conn.execute(
            """INSERT INTO anomaly_causes (card_id, cause_type, description, operator_id, operator_name, created_at)
            VALUES (?, '缺证据', ?, ?, ?, ?)""",
            (card_id, '剩余提醒缺记录时不能悄悄放行，缺少证据材料', user['id'], user['real_name'],
             datetime.now().strftime('%Y-%m-%d %H:%M:%S'))
        )
        conn.execute("UPDATE treatment_cards SET sub_status='缺证据', updated_at=? WHERE id=?",
                     (datetime.now().strftime('%Y-%m-%d %H:%M:%S'), card_id))
        write_log(conn, card_id, '核验拦截-缺证据', row['status'], row['status'], '剩余提醒缺记录，证据缺失不能放行')
        conn.commit()
        conn.close()
        return fail('剩余提醒缺记录时不能悄悄放行，请先补正证据或上传附件')
    client_version = int(body.get('version', row['version']))
    if client_version != row['version']:
        conn.execute(
            """INSERT INTO anomaly_causes (card_id, cause_type, description, operator_id, operator_name, created_at)
            VALUES (?, '状态冲突', '提交版本与当前版本不一致，请刷新后重试', ?, ?, ?)""",
            (card_id, user['id'], user['real_name'], datetime.now().strftime('%Y-%m-%d %H:%M:%S'))
        )
        write_log(conn, card_id, '核验拦截-状态冲突', row['status'], row['status'], '版本不一致')
        conn.commit()
        conn.close()
        return fail('状态冲突：数据版本不一致，请刷新后重试', code=409, http_status=409)
    now = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    conn.execute(
        "UPDATE treatment_cards SET status='核验完成', sub_status='顺利', version=version+1, updated_at=? WHERE id=?",
        (now, card_id)
    )
    write_log(conn, card_id, '办理核验', row['status'], '核验完成', body.get('remark', '审核主管核验通过'))
    conn.commit()
    conn.close()
    return ok()


@app.route('/api/treatment-cards/<int:card_id>/reject', methods=['POST'])
@token_required
def reject_card(card_id):
    user = g.current_user
    if not role_can('reject', user['role']):
        return fail('无权限：仅疗程卡审核主管可退回补正', code=403, http_status=403)
    body = request.get_json(force=True, silent=True) or {}
    reason = (body.get('reason') or '').strip()
    if not reason:
        return fail('请填写退回原因')
    conn = get_conn()
    row = conn.execute("SELECT * FROM treatment_cards WHERE id = ?", (card_id,)).fetchone()
    if not row:
        conn.close()
        return fail('疗程卡记录不存在', http_status=404)
    if row['sub_status'] == '已归档':
        write_log(conn, card_id, '操作拦截-已归档', row['status'], row['status'], '已归档记录禁止退回补正')
        conn.execute(
            """INSERT INTO anomaly_causes (card_id, cause_type, description, operator_id, operator_name, created_at)
            VALUES (?, '越权操作', '已归档记录禁止退回补正', ?, ?, ?)""",
            (card_id, user['id'], user['real_name'], datetime.now().strftime('%Y-%m-%d %H:%M:%S'))
        )
        conn.commit()
        conn.close()
        return fail('该疗程卡已复核归档，禁止退回补正')
    if row['status'] not in ('待核验', '核验失败'):
        conn.close()
        return fail(f'当前状态「{row["status"]}」不可退回补正')
    now = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    conn.execute(
        "UPDATE treatment_cards SET status='核验失败', sub_status='退回补正', version=version+1, updated_at=? WHERE id=?",
        (now, card_id)
    )
    conn.execute(
        """INSERT INTO anomaly_causes (card_id, cause_type, description, operator_id, operator_name, created_at)
        VALUES (?, '退回补正', ?, ?, ?, ?)""",
        (card_id, reason, user['id'], user['real_name'], now)
    )
    write_log(conn, card_id, '退回补正', row['status'], '核验失败', f'原因：{reason}')
    conn.commit()
    conn.close()
    return ok()


@app.route('/api/treatment-cards/<int:card_id>/review', methods=['POST'])
@token_required
def review_card(card_id):
    user = g.current_user
    if not role_can('review', user['role']):
        return fail('无权限：仅复核负责人或门店店长可复核归档', code=403, http_status=403)
    conn = get_conn()
    row = conn.execute("SELECT * FROM treatment_cards WHERE id = ?", (card_id,)).fetchone()
    if not row:
        conn.close()
        return fail('疗程卡记录不存在', http_status=404)
    if row['status'] != '核验完成':
        conn.close()
        return fail(f'当前状态「{row["status"]}」不可复核归档，请先办理核验')
    if row['sub_status'] == '已归档':
        conn.close()
        return fail('该记录已复核归档，不可重复操作')
    now = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    conn.execute(
        "UPDATE treatment_cards SET sub_status='已归档', version=version+1, updated_at=? WHERE id=?",
        (now, card_id)
    )
    write_log(conn, card_id, '复核归档', '核验完成', '核验完成',
              f'{user["role"]}（{user["real_name"]}）复核归档完成，子状态→已归档')
    conn.commit()
    conn.close()
    return ok()


@app.route('/api/treatment-cards/batch', methods=['POST'])
@token_required
def batch_process():
    user = g.current_user
    body = request.get_json(force=True, silent=True) or {}
    ids = body.get('ids', []) or []
    action = body.get('action', '')
    if not ids:
        return fail('请选择要处理的记录')
    if action not in ('approve', 'review'):
        return fail('不支持的批量操作')
    if action == 'approve' and not role_can('approve', user['role']):
        return fail('无权限：仅审核主管可批量核验', code=403, http_status=403)
    if action == 'review' and not role_can('review', user['role']):
        return fail('无权限：仅复核负责人/店长可批量归档', code=403, http_status=403)
    conn = get_conn()
    successes = []
    failures = []
    now = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    for cid in ids:
        row = conn.execute("""SELECT tc.*,
            (SELECT COUNT(*) FROM attachments WHERE business_type='treatment_card' AND business_id=tc.id) as attachment_count
            FROM treatment_cards tc WHERE tc.id = ?""", (cid,)).fetchone()
        if not row:
            failures.append({'id': cid, 'reason': '记录不存在'})
            continue
        if action == 'approve':
            if row['sub_status'] == '已归档':
                write_log(conn, cid, '批量核验拦截-已归档', row['status'], row['status'], '批量核验时已归档记录被拦截')
                conn.execute(
                    """INSERT INTO anomaly_causes (card_id, cause_type, description, operator_id, operator_name, created_at)
                    VALUES (?, '越权操作', '月底批量拦截：已归档记录禁止办理核验', ?, ?, ?)""",
                    (cid, user['id'], user['real_name'], now)
                )
                failures.append({'id': cid, 'card_no': row['card_no'], 'customer': row['customer_name'],
                                 'reason': '已归档记录禁止办理核验', 'cause_type': '已归档'})
                continue
            if is_overdue(row['deadline_at']):
                conn.execute(
                    """INSERT INTO anomaly_causes (card_id, cause_type, description, operator_id, operator_name, created_at)
                    VALUES (?, '逾期', ?, ?, ?, ?)""",
                    (cid, f'月底批量拦截：逾期单据不能整批放行，截止日{row["deadline_at"]}',
                     user['id'], user['real_name'], now)
                )
                write_log(conn, cid, '批量核验拦截-逾期', row['status'], row['status'], '月底处理逾期拦截')
                failures.append({'id': cid, 'card_no': row['card_no'], 'customer': row['customer_name'],
                                 'reason': '逾期单据不能整批放行', 'cause_type': '逾期'})
                continue
            if row['status'] not in ('待核验', '核验失败'):
                failures.append({'id': cid, 'card_no': row['card_no'], 'customer': row['customer_name'],
                                 'reason': f'状态「{row["status"]}」不可核验', 'cause_type': '状态不符'})
                continue
            has_evidence = bool(row['evidence_json']) or (row['attachment_count'] or 0) > 0
            if not has_evidence:
                conn.execute(
                    """INSERT INTO anomaly_causes (card_id, cause_type, description, operator_id, operator_name, created_at)
                    VALUES (?, '缺证据', '月底批量拦截：缺少证据材料', ?, ?, ?)""",
                    (cid, user['id'], user['real_name'], now)
                )
                conn.execute("UPDATE treatment_cards SET sub_status='缺证据', updated_at=? WHERE id=?", (now, cid))
                write_log(conn, cid, '批量核验拦截-缺证据', row['status'], row['status'], '证据缺失拦截')
                failures.append({'id': cid, 'card_no': row['card_no'], 'customer': row['customer_name'],
                                 'reason': '剩余提醒缺记录，证据缺失不能放行', 'cause_type': '缺证据'})
                continue
            conn.execute(
                "UPDATE treatment_cards SET status='核验完成', sub_status='顺利', version=version+1, updated_at=? WHERE id=?",
                (now, cid)
            )
            write_log(conn, cid, '批量办理核验', row['status'], '核验完成', '月底批量核验通过')
            successes.append({'id': cid, 'card_no': row['card_no'], 'customer': row['customer_name']})
        elif action == 'review':
            if row['status'] != '核验完成':
                failures.append({'id': cid, 'card_no': row['card_no'], 'customer': row['customer_name'],
                                 'reason': f'状态「{row["status"]}」不可复核归档', 'cause_type': '状态不符'})
                continue
            if row['sub_status'] == '已归档':
                write_log(conn, cid, '批量归档拦截-已归档', row['status'], row['status'], '批量归档时已归档记录被拦截')
                conn.execute(
                    """INSERT INTO anomaly_causes (card_id, cause_type, description, operator_id, operator_name, created_at)
                    VALUES (?, '越权操作', '月底批量拦截：已归档记录禁止重复归档', ?, ?, ?)""",
                    (cid, user['id'], user['real_name'], now)
                )
                failures.append({'id': cid, 'card_no': row['card_no'], 'customer': row['customer_name'],
                                 'reason': '已归档，不可重复操作', 'cause_type': '已归档'})
                continue
            conn.execute(
                "UPDATE treatment_cards SET sub_status='已归档', version=version+1, updated_at=? WHERE id=?",
                (now, cid)
            )
            write_log(conn, cid, '批量复核归档', '核验完成', '核验完成',
                      f'{user["role"]}（{user["real_name"]}）月底批量复核归档')
            successes.append({'id': cid, 'card_no': row['card_no'], 'customer': row['customer_name']})
    conn.commit()
    conn.close()
    return ok({'successes': successes, 'failures': failures,
               'success_count': len(successes), 'failure_count': len(failures)})


@app.route('/api/treatment-cards/<int:card_id>/archive', methods=['GET'])
@token_required
def get_archive(card_id):
    user = g.current_user
    if not role_can('view', user['role']):
        return fail('无权限查看归档包', code=403, http_status=403)
    conn = get_conn()
    row = conn.execute("""SELECT tc.*,
        (SELECT COUNT(*) FROM attachments WHERE business_type='treatment_card' AND business_id=tc.id) as attachment_count,
        (SELECT COUNT(*) FROM anomaly_causes WHERE card_id=tc.id AND cause_type='越权操作') as interception_count,
        (SELECT description FROM anomaly_causes WHERE card_id=tc.id AND cause_type='越权操作' ORDER BY id DESC LIMIT 1) as latest_interception_cause,
        (SELECT operator_name FROM anomaly_causes WHERE card_id=tc.id AND cause_type='越权操作' ORDER BY id DESC LIMIT 1) as latest_interception_operator
        FROM treatment_cards tc WHERE tc.id = ?""", (card_id,)).fetchone()
    if not row:
        conn.close()
        return fail('疗程卡记录不存在', http_status=404)
    if row['sub_status'] != '已归档':
        conn.close()
        return fail('该记录尚未归档，无法查看归档包')
    card = enrich_card(row_to_dict(row))
    consumptions = rows_to_list(conn.execute(
        """SELECT cc.*, u.real_name as operator_name
           FROM card_consumptions cc LEFT JOIN users u ON cc.created_by = u.id
           WHERE cc.card_id = ? ORDER BY cc.id""", (card_id,)).fetchall())
    attachments = rows_to_list(conn.execute(
        """SELECT a.*, u.real_name as operator_name
           FROM attachments a LEFT JOIN users u ON a.created_by = u.id
           WHERE a.business_type='treatment_card' AND a.business_id = ? ORDER BY a.id""",
        (card_id,)).fetchall())
    logs = rows_to_list(conn.execute(
        "SELECT * FROM processing_logs WHERE business_type='treatment_card' AND business_id = ? ORDER BY id",
        (card_id,)).fetchall())
    notes = rows_to_list(conn.execute(
        "SELECT * FROM audit_notes WHERE card_id = ? ORDER BY id", (card_id,)).fetchall())
    causes = rows_to_list(conn.execute(
        "SELECT * FROM anomaly_causes WHERE card_id = ? ORDER BY id", (card_id,)).fetchall())
    conn.close()
    interception_logs = [l for l in logs if '拦截' in l.get('action', '')]
    interception_causes = [c for c in causes if c.get('cause_type') == '越权操作']
    archive_summary = {
        'card': card,
        'consumptions': consumptions,
        'attachments': attachments,
        'logs': logs,
        'audit_notes': notes,
        'anomaly_causes': causes,
        'interception': {
            'total_attempts': len(interception_causes),
            'log_entries': interception_logs,
            'cause_entries': interception_causes,
            'actions_blocked': list(set(l['action'] for l in interception_logs)),
        },
        'stats': {
            'total_consumptions': len(consumptions),
            'total_attachments': len(attachments),
            'total_logs': len(logs),
            'total_notes': len(notes),
            'total_causes': len(causes),
            'total_interceptions': len(interception_causes),
        },
        'viewed_by': {'id': user['id'], 'name': user['real_name'], 'role': user['role']},
        'viewed_at': datetime.now().strftime('%Y-%m-%d %H:%M:%S'),
    }
    return ok(archive_summary)


@app.route('/api/treatment-cards/<int:card_id>/audit-note', methods=['POST'])
@token_required
def add_audit_note(card_id):
    user = g.current_user
    if not role_can('note', user['role']):
        return fail('无权限', code=403, http_status=403)
    body = request.get_json(force=True, silent=True) or {}
    content = (body.get('content') or '').strip()
    if not content:
        return fail('请填写备注内容')
    conn = get_conn()
    row = conn.execute("SELECT id, status FROM treatment_cards WHERE id = ?", (card_id,)).fetchone()
    if not row:
        conn.close()
        return fail('疗程卡记录不存在', http_status=404)
    now = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    conn.execute(
        "INSERT INTO audit_notes (card_id, content, operator_id, operator_name, created_at) VALUES (?, ?, ?, ?, ?)",
        (card_id, content, user['id'], user['real_name'], now)
    )
    write_log(conn, card_id, '添加审核备注', row['status'], row['status'], content[:80])
    conn.commit()
    conn.close()
    return ok()


@app.route('/api/treatment-cards/<int:card_id>/anomaly-cause', methods=['POST'])
@token_required
def add_anomaly_cause(card_id):
    user = g.current_user
    if not role_can('anomaly', user['role']):
        return fail('无权限：仅审核主管可登记异常原因', code=403, http_status=403)
    body = request.get_json(force=True, silent=True) or {}
    cause_type = (body.get('cause_type') or '').strip()
    description = (body.get('description') or '').strip()
    if not cause_type or not description:
        return fail('请填写异常类型和描述')
    conn = get_conn()
    row = conn.execute("SELECT id, status FROM treatment_cards WHERE id = ?", (card_id,)).fetchone()
    if not row:
        conn.close()
        return fail('疗程卡记录不存在', http_status=404)
    now = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    conn.execute(
        """INSERT INTO anomaly_causes (card_id, cause_type, description, operator_id, operator_name, created_at)
        VALUES (?, ?, ?, ?, ?, ?)""",
        (card_id, cause_type, description, user['id'], user['real_name'], now)
    )
    write_log(conn, card_id, f'登记异常原因-{cause_type}', row['status'], row['status'], description[:80])
    conn.commit()
    conn.close()
    return ok()


@app.route('/api/attachments/<biz_type>/<int:biz_id>', methods=['GET'])
@token_required
def list_attachments(biz_type, biz_id):
    conn = get_conn()
    rows = conn.execute(
        """SELECT a.*, u.real_name as operator_name
           FROM attachments a LEFT JOIN users u ON a.created_by = u.id
           WHERE a.business_type=? AND a.business_id=? ORDER BY a.id DESC""",
        (biz_type, biz_id)
    ).fetchall()
    conn.close()
    return ok(rows_to_list(rows))


@app.route('/api/attachments', methods=['POST'])
@token_required
def create_attachment():
    user = g.current_user
    if not role_can('attachment_create', user['role']):
        return fail('无权限：仅登记员或审核主管可上传附件', code=403, http_status=403)
    body = request.get_json(force=True, silent=True) or {}
    biz_type = body.get('business_type', 'treatment_card')
    biz_id = body.get('business_id')
    file_name = body.get('file_name', '')
    file_url = body.get('file_url', '')
    if not biz_id or not file_name or not file_url:
        return fail('缺少必填项')
    conn = get_conn()
    if biz_type == 'treatment_card':
        card = conn.execute("SELECT * FROM treatment_cards WHERE id = ?", (biz_id,)).fetchone()
        if not card:
            conn.close()
            return fail('关联疗程卡不存在', http_status=404)
        if card['sub_status'] == '已归档':
            write_log(conn, biz_id, '操作拦截-已归档', card['status'], card['status'], '已归档记录禁止上传附件')
            conn.execute(
                """INSERT INTO anomaly_causes (card_id, cause_type, description, operator_id, operator_name, created_at)
                VALUES (?, '越权操作', '已归档记录禁止上传附件', ?, ?, ?)""",
                (biz_id, user['id'], user['real_name'], datetime.now().strftime('%Y-%m-%d %H:%M:%S'))
            )
            conn.commit()
            conn.close()
            return fail('该疗程卡已复核归档，禁止上传附件')
    now = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    cur = conn.execute(
        """INSERT INTO attachments
        (business_type, business_id, file_name, file_url, file_size, created_by, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)""",
        (biz_type, biz_id, file_name, file_url, body.get('file_size', 0), user['id'], now)
    )
    if biz_type == 'treatment_card':
        write_log(conn, biz_id, '上传附件', '', '', f'上传文件 {file_name}')
    conn.commit()
    conn.close()
    return ok({'id': cur.lastrowid})


@app.route('/api/attachments/<int:aid>', methods=['DELETE'])
@token_required
def delete_attachment(aid):
    user = g.current_user
    if not role_can('attachment_delete', user['role']):
        return fail('无权限：仅登记员或审核主管可删除附件', code=403, http_status=403)
    conn = get_conn()
    row = conn.execute("SELECT * FROM attachments WHERE id = ?", (aid,)).fetchone()
    if not row:
        conn.close()
        return fail('附件不存在', http_status=404)
    if row['business_type'] == 'treatment_card':
        card = conn.execute("SELECT * FROM treatment_cards WHERE id = ?", (row['business_id'],)).fetchone()
        if card and card['sub_status'] == '已归档':
            write_log(conn, row['business_id'], '操作拦截-已归档', card['status'], card['status'], '已归档记录禁止删除附件')
            conn.execute(
                """INSERT INTO anomaly_causes (card_id, cause_type, description, operator_id, operator_name, created_at)
                VALUES (?, '越权操作', '已归档记录禁止删除附件', ?, ?, ?)""",
                (row['business_id'], user['id'], user['real_name'], datetime.now().strftime('%Y-%m-%d %H:%M:%S'))
            )
            conn.commit()
            conn.close()
            return fail('该疗程卡已复核归档，禁止删除附件')
    conn.execute("DELETE FROM attachments WHERE id = ?", (aid,))
    if row['business_type'] == 'treatment_card':
        write_log(conn, row['business_id'], '删除附件', '', '', f'删除文件 {row["file_name"]}')
    conn.commit()
    conn.close()
    return ok()


@app.route('/api/logs/<biz_type>/<int:biz_id>', methods=['GET'])
@token_required
def list_logs(biz_type, biz_id):
    conn = get_conn()
    rows = conn.execute(
        "SELECT * FROM processing_logs WHERE business_type=? AND business_id=? ORDER BY id DESC",
        (biz_type, biz_id)
    ).fetchall()
    conn.close()
    return ok(rows_to_list(rows))


@app.route('/api/stats/summary', methods=['GET'])
@token_required
def stats_summary():
    conn = get_conn()
    total = conn.execute("SELECT COUNT(*) FROM treatment_cards").fetchone()[0]
    pending = conn.execute("SELECT COUNT(*) FROM treatment_cards WHERE status='待核验'").fetchone()[0]
    failed = conn.execute("SELECT COUNT(*) FROM treatment_cards WHERE status='核验失败'").fetchone()[0]
    completed = conn.execute("SELECT COUNT(*) FROM treatment_cards WHERE status='核验完成'").fetchone()[0]
    now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    overdue = conn.execute(
        "SELECT COUNT(*) FROM treatment_cards WHERE deadline_at IS NOT NULL AND deadline_at < ?",
        (now_str,)
    ).fetchone()[0]
    remaining_alert = conn.execute(
        "SELECT COUNT(*) FROM treatment_cards WHERE remaining_times <= 3 AND remaining_times > 0"
    ).fetchone()[0]
    lack_evidence = conn.execute("SELECT COUNT(*) FROM treatment_cards WHERE sub_status='缺证据'").fetchone()[0]
    archived = conn.execute("SELECT COUNT(*) FROM treatment_cards WHERE sub_status='已归档'").fetchone()[0]
    latest = conn.execute(
        "SELECT id, card_no, customer_name, card_type, status, sub_status, remaining_times, updated_at "
        "FROM treatment_cards ORDER BY updated_at DESC LIMIT 5"
    ).fetchall()
    conn.close()
    return ok({
        'total': total,
        'pending': pending,
        'failed': failed,
        'completed': completed,
        'overdue': overdue,
        'remaining_alert': remaining_alert,
        'lack_evidence': lack_evidence,
        'archived': archived,
        'latest': rows_to_list(latest)
    })


@app.route('/api/export/treatment-cards', methods=['GET'])
@token_required
def export_cards():
    conn = get_conn()
    rows = conn.execute("SELECT * FROM treatment_cards ORDER BY id").fetchall()
    conn.close()
    return ok(rows_to_list(rows))


if __name__ == '__main__':
    init_db()
    print('=' * 60)
    print('美容连锁门店-月底集中处理疗程卡记录系统 API Server')
    print(f'数据库已初始化: {os.path.abspath(DB_PATH)}')
    print('服务地址: http://127.0.0.1:8007')
    print('=' * 60)
    app.run(host='127.0.0.1', port=8007, debug=False)

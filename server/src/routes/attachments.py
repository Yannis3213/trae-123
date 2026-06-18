import os
import uuid
from werkzeug.utils import secure_filename
from flask import Blueprint, request, jsonify, g, send_from_directory, current_app
from config import Config
from src.database import get_db
from src.auth import login_required

bp = Blueprint('attachments', __name__)

def allowed_file(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in Config.ALLOWED_EXTENSIONS

@bp.route('/upload/<int:order_id>', methods=['POST'])
@login_required
def upload(order_id):
    conn = get_db()
    row = conn.execute('SELECT id FROM inspection_orders WHERE id = ?', (order_id,)).fetchone()
    if not row:
        conn.close()
        return jsonify({'error': '单据不存在', 'code': 404}), 404
    if 'file' not in request.files:
        conn.close()
        return jsonify({'error': '未找到上传的文件', 'code': 400}), 400
    file = request.files['file']
    if not file or file.filename == '':
        conn.close()
        return jsonify({'error': '未选择文件', 'code': 400}), 400
    if not allowed_file(file.filename):
        conn.close()
        return jsonify({'error': f'不支持的文件类型，允许：{sorted(Config.ALLOWED_EXTENSIONS)}', 'code': 400}), 400

    filename_secure = secure_filename(file.filename)
    ext = filename_secure.rsplit('.', 1)[1].lower()
    new_filename = f'{uuid.uuid4().hex}_{order_id}.{ext}'
    save_path = os.path.join(Config.UPLOAD_DIR, new_filename)
    file.save(save_path)
    file_size = os.path.getsize(save_path)
    stage = request.form.get('stage', 'attachment')

    cur = conn.execute('''
        INSERT INTO attachments
        (order_id, file_name, file_path, file_size, file_type, upload_user_id, upload_user_name, stage)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ''', (
        order_id, filename_secure, f'/uploads/{new_filename}', file_size,
        file.content_type or f'application/{ext}',
        g.current_user['id'], g.current_user['name'], stage
    ))
    conn.execute('''
        INSERT INTO audit_trails
        (order_id, action_type, old_status, new_status, action_user_id, action_user_name, action_user_role, comment, ip_address)
        VALUES (?, '附件上传', NULL, NULL, ?, ?, ?, ?, ?)
    ''', (
        order_id, g.current_user['id'], g.current_user['name'], g.current_user['role'],
        f'上传附件：{filename_secure}（{file_size // 1024}KB）',
        request.remote_addr
    ))
    conn.commit()
    new_id = cur.lastrowid
    conn.close()
    return jsonify({
        'code': 0,
        'message': '上传成功',
        'data': {
            'id': new_id,
            'file_name': filename_secure,
            'file_path': f'/uploads/{new_filename}',
            'file_size': file_size,
            'stage': stage
        }
    })

@bp.route('/download/<int:attach_id>', methods=['GET'])
@login_required
def download(attach_id):
    conn = get_db()
    a = conn.execute('SELECT * FROM attachments WHERE id = ?', (attach_id,)).fetchone()
    conn.close()
    if not a:
        return jsonify({'error': '附件不存在', 'code': 404}), 404
    filename = os.path.basename(a['file_path'])
    return send_from_directory(
        Config.UPLOAD_DIR, filename,
        as_attachment=True, download_name=a['file_name']
    )

@bp.route('/<int:order_id>', methods=['GET'])
@login_required
def list_by_order(order_id):
    conn = get_db()
    rows = conn.execute(
        'SELECT * FROM attachments WHERE order_id = ? ORDER BY created_at DESC',
        (order_id,)
    ).fetchall()
    conn.close()
    return jsonify({'code': 0, 'data': [dict(r) for r in rows]})

@bp.route('/<int:attach_id>', methods=['DELETE'])
@login_required
def delete(attach_id):
    conn = get_db()
    a = conn.execute('SELECT * FROM attachments WHERE id = ?', (attach_id,)).fetchone()
    if not a:
        conn.close()
        return jsonify({'error': '附件不存在', 'code': 404}), 404
    if a['upload_user_id'] != g.current_user['id'] and g.current_user['role'] != 'manager':
        conn.close()
        return jsonify({'error': '无权限删除他人附件（仅本人或厂务经理可删）', 'code': 403}), 403
    conn.execute('DELETE FROM attachments WHERE id = ?', (attach_id,))
    filepath = os.path.join(Config.UPLOAD_DIR, os.path.basename(a['file_path']))
    if os.path.exists(filepath):
        try:
            os.remove(filepath)
        except OSError:
            pass
    conn.execute('''
        INSERT INTO audit_trails
        (order_id, action_type, old_status, new_status, action_user_id, action_user_name, action_user_role, comment, ip_address)
        VALUES (?, '附件删除', NULL, NULL, ?, ?, ?, ?, ?)
    ''', (
        a['order_id'], g.current_user['id'], g.current_user['name'], g.current_user['role'],
        f'删除附件：{a["file_name"]}',
        request.remote_addr
    ))
    conn.commit()
    conn.close()
    return jsonify({'code': 0, 'message': '附件已删除'})

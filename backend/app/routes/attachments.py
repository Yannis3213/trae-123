import os
import uuid
from datetime import datetime
from flask import Blueprint, request, send_from_directory, current_app
from app import db
from app.models import Attachment
from app.utils import (
    login_required, allowed_file, error_response, success_response
)

attachments_bp = Blueprint('attachments', __name__)


@attachments_bp.route('/upload', methods=['POST'])
@login_required
def upload_attachment():
    if 'file' not in request.files:
        return error_response('400', '未找到上传文件')

    file = request.files['file']
    if file.filename == '':
        return error_response('400', '未选择文件')

    record_id = request.form.get('record_id', type=int)
    plan_id = request.form.get('plan_id', type=int)
    attachment_type = request.form.get('type', 'record')
    evidence_type = request.form.get('evidence_type')

    if not record_id and not plan_id:
        return error_response('400', '必须指定 record_id 或 plan_id')

    if not allowed_file(file.filename, current_app.config['ALLOWED_EXTENSIONS']):
        return error_response('400', '不支持的文件格式')

    user = request.current_user
    ext = file.filename.rsplit('.', 1)[1].lower()
    unique_filename = f"{uuid.uuid4().hex}_{datetime.now().strftime('%Y%m%d%H%M%S')}.{ext}"
    save_path = os.path.join(current_app.config['UPLOAD_FOLDER'], unique_filename)
    file.save(save_path)

    file_size = os.path.getsize(save_path)

    attachment = Attachment(
        record_id=record_id,
        plan_id=plan_id,
        type=attachment_type,
        filename=file.filename,
        file_path=unique_filename,
        size=file_size,
        uploaded_by=user.id,
        evidence_type=evidence_type
    )
    db.session.add(attachment)
    db.session.commit()

    return success_response(attachment.to_dict(), '上传成功')


@attachments_bp.route('/<int:attachment_id>/download', methods=['GET'])
@login_required
def download_attachment(attachment_id):
    attachment = Attachment.query.get(attachment_id)
    if not attachment:
        return error_response('404', '附件不存在', 404)

    if not os.path.exists(os.path.join(current_app.config['UPLOAD_FOLDER'], attachment.file_path)):
        return error_response('404', '文件不存在', 404)

    return send_from_directory(
        current_app.config['UPLOAD_FOLDER'],
        attachment.file_path,
        as_attachment=True,
        download_name=attachment.filename
    )


@attachments_bp.route('/<int:attachment_id>', methods=['DELETE'])
@login_required
def delete_attachment(attachment_id):
    attachment = Attachment.query.get(attachment_id)
    if not attachment:
        return error_response('404', '附件不存在', 404)

    user = request.current_user
    if user.role == 'breeder' and attachment.uploaded_by != user.id:
        return error_response('403', '无权删除此附件', 403)

    file_path = os.path.join(current_app.config['UPLOAD_FOLDER'], attachment.file_path)
    if os.path.exists(file_path):
        try:
            os.remove(file_path)
        except Exception:
            pass

    db.session.delete(attachment)
    db.session.commit()

    return success_response(None, '删除成功')


@attachments_bp.route('/record/<int:record_id>', methods=['GET'])
@login_required
def list_record_attachments(record_id):
    attachments = Attachment.query.filter_by(record_id=record_id).order_by(Attachment.uploaded_at.desc()).all()
    return success_response([a.to_dict() for a in attachments])


@attachments_bp.route('/plan/<int:plan_id>', methods=['GET'])
@login_required
def list_plan_attachments(plan_id):
    attachments = Attachment.query.filter_by(plan_id=plan_id).order_by(Attachment.uploaded_at.desc()).all()
    return success_response([a.to_dict() for a in attachments])

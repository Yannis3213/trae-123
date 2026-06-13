from datetime import datetime
from starlette.requests import Request
from starlette.responses import JSONResponse
from starlette.routing import Route
from app.core.database import get_db
from app.models import Attachment
from app.services.auth_service import get_user_by_username, get_warn_level, add_audit_log
from app.services.record_service import (
    create_record,
    update_record,
    get_record,
    list_records,
    get_statistics,
    can_access_record,
)
from app.core.config import RECORD_STATUS
from app.services.workflow_service import (
    submit_for_qc,
    qc_review,
    issue_rectification_notice,
    submit_rectification,
    review_rectification,
    batch_submit_for_qc,
    batch_qc_review,
    batch_review_rectification,
)
from app.services.export_service import export_records
from app.schemas import (
    MedicalRecordCreate,
    MedicalRecordUpdate,
    MedicalRecordResponse,
    MedicalRecordListResponse,
    PaginatedResponse,
    QCReviewRequest,
    RectificationNoticeRequest,
    RectificationSubmitRequest,
    ReviewRequest,
    StatisticsResponse,
    BatchOperationResult,
    BatchOperationResponse,
    AttachmentUploadResponse,
)


def get_current_user_from_request(request: Request):
    db = next(get_db())
    username = request.headers.get("X-User-Username")
    if not username:
        return None, db
    user = get_user_by_username(db, username)
    return user, db


async def create_record_endpoint(request: Request):
    user, db = get_current_user_from_request(request)
    if not user:
        return JSONResponse({"detail": "未授权"}, status_code=401)

    try:
        body = await request.json()
        data = MedicalRecordCreate(**body)
    except Exception as e:
        db.close()
        return JSONResponse({"detail": f"请求参数错误：{str(e)}"}, status_code=400)

    try:
        record = create_record(db, data, user)
        db.commit()
        result = MedicalRecordResponse.model_validate(record)
        result_dict = result.model_dump(mode="json")
        result_dict["warn_level"] = get_warn_level(record)
        return JSONResponse(result_dict)
    except PermissionError as e:
            db.rollback()
            return JSONResponse({"detail": str(e)}, status_code=403)
    except ValueError as e:
        db.rollback()
        return JSONResponse({"detail": str(e)}, status_code=400)
    except Exception as e:
        db.rollback()
        return JSONResponse({"detail": str(e)}, status_code=500)
    finally:
        db.close()


async def list_records_endpoint(request: Request):
    user, db = get_current_user_from_request(request)
    if not user:
        return JSONResponse({"detail": "未授权"}, status_code=401)

    try:
        params = request.query_params
        page = int(params.get("page", 1))
        page_size = int(params.get("page_size", 20))
        status = params.get("status")
        department = params.get("department")
        warn_level = params.get("warn_level")
        keyword = params.get("keyword")
        group_by = params.get("group_by")

        records, total, groups = list_records(
            db, user, status, department, warn_level, keyword, page, page_size, group_by
        )

        items = []
        for record in records:
            item = MedicalRecordListResponse.model_validate(record).model_dump(mode="json")
            item["warn_level"] = get_warn_level(record)
            items.append(item)

        result = PaginatedResponse(
            items=items,
            total=total,
            page=page,
            page_size=page_size,
            groups=groups,
        )
        return JSONResponse(result.model_dump(mode="json"))
    except Exception as e:
        return JSONResponse({"detail": str(e)}, status_code=500)
    finally:
        db.close()


async def get_record_endpoint(request: Request):
    user, db = get_current_user_from_request(request)
    if not user:
        return JSONResponse({"detail": "未授权"}, status_code=401)

    try:
        record_id = int(request.path_params["id"])
        record = get_record(db, record_id, user)

        result = MedicalRecordResponse.model_validate(record)
        result_dict = result.model_dump(mode="json")
        result_dict["warn_level"] = get_warn_level(record)
        return JSONResponse(result_dict)
    except PermissionError as e:
        return JSONResponse({"detail": str(e)}, status_code=403)
    except ValueError as e:
        return JSONResponse({"detail": str(e)}, status_code=404)
    except Exception as e:
        return JSONResponse({"detail": str(e)}, status_code=500)
    finally:
        db.close()


async def update_record_endpoint(request: Request):
    user, db = get_current_user_from_request(request)
    if not user:
        return JSONResponse({"detail": "未授权"}, status_code=401)

    try:
        record_id = int(request.path_params["id"])
        body = await request.json()
        data = MedicalRecordUpdate(**body)
    except Exception as e:
        db.close()
        return JSONResponse({"detail": f"请求参数错误：{str(e)}"}, status_code=400)

    try:
        record = update_record(db, record_id, data, user)
        db.commit()
        result = MedicalRecordResponse.model_validate(record)
        result_dict = result.model_dump(mode="json")
        result_dict["warn_level"] = get_warn_level(record)
        return JSONResponse(result_dict)
    except PermissionError as e:
        db.rollback()
        return JSONResponse({"detail": str(e)}, status_code=403)
    except ValueError as e:
        db.rollback()
        return JSONResponse({"detail": str(e)}, status_code=400)
    except Exception as e:
        db.rollback()
        return JSONResponse({"detail": str(e)}, status_code=500)
    finally:
        db.close()


async def submit_qc_endpoint(request: Request):
    user, db = get_current_user_from_request(request)
    if not user:
        return JSONResponse({"detail": "未授权"}, status_code=401)

    try:
        body = await request.json()
        record_id = int(body.get("record_id", 0))
        version = int(body.get("version", 0))
    except Exception as e:
        db.close()
        return JSONResponse({"detail": "请求参数错误"}, status_code=400)

    try:
        record = submit_for_qc(db, record_id, user, version)
        db.commit()
        result = MedicalRecordResponse.model_validate(record)
        result_dict = result.model_dump(mode="json")
        result_dict["warn_level"] = get_warn_level(record)
        return JSONResponse(result_dict)
    except PermissionError as e:
        db.rollback()
        add_audit_log(db, record_id, "提交质控", user.name, user.role, fail_reason=str(e))
        db.commit()
        return JSONResponse({"detail": str(e)}, status_code=403)
    except ValueError as e:
        db.rollback()
        add_audit_log(db, record_id, "提交质控", user.name, user.role, fail_reason=str(e))
        db.commit()
        return JSONResponse({"detail": str(e)}, status_code=400)
    except Exception as e:
        db.rollback()
        return JSONResponse({"detail": str(e)}, status_code=500)
    finally:
        db.close()


async def qc_review_endpoint(request: Request):
    user, db = get_current_user_from_request(request)
    if not user:
        return JSONResponse({"detail": "未授权"}, status_code=401)

    try:
        body = await request.json()
        data = QCReviewRequest(**body)
    except Exception as e:
        db.close()
        return JSONResponse({"detail": f"请求参数错误：{str(e)}"}, status_code=400)

    try:
        record = qc_review(db, data, user)
        db.commit()
        result = MedicalRecordResponse.model_validate(record)
        result_dict = result.model_dump(mode="json")
        result_dict["warn_level"] = get_warn_level(record)
        return JSONResponse(result_dict)
    except PermissionError as e:
        db.rollback()
        add_audit_log(db, data.record_id, "质控审核", user.name, user.role, fail_reason=str(e))
        db.commit()
        return JSONResponse({"detail": str(e)}, status_code=403)
    except ValueError as e:
        db.rollback()
        add_audit_log(db, data.record_id, "质控审核", user.name, user.role, fail_reason=str(e))
        db.commit()
        return JSONResponse({"detail": str(e)}, status_code=400)
    except Exception as e:
        db.rollback()
        return JSONResponse({"detail": str(e)}, status_code=500)
    finally:
        db.close()


async def issue_notice_endpoint(request: Request):
    user, db = get_current_user_from_request(request)
    if not user:
        return JSONResponse({"detail": "未授权"}, status_code=401)

    try:
        body = await request.json()
        data = RectificationNoticeRequest(**body)
    except Exception as e:
        db.close()
        return JSONResponse({"detail": f"请求参数错误：{str(e)}"}, status_code=400)

    try:
        record = issue_rectification_notice(db, data, user)
        db.commit()
        result = MedicalRecordResponse.model_validate(record)
        result_dict = result.model_dump(mode="json")
        result_dict["warn_level"] = get_warn_level(record)
        return JSONResponse(result_dict)
    except PermissionError as e:
        db.rollback()
        add_audit_log(db, data.record_id, "下发整改通知", user.name, user.role, fail_reason=str(e))
        db.commit()
        return JSONResponse({"detail": str(e)}, status_code=403)
    except ValueError as e:
        db.rollback()
        add_audit_log(db, data.record_id, "下发整改通知", user.name, user.role, fail_reason=str(e))
        db.commit()
        return JSONResponse({"detail": str(e)}, status_code=400)
    except Exception as e:
        db.rollback()
        return JSONResponse({"detail": str(e)}, status_code=500)
    finally:
        db.close()


async def submit_rectification_endpoint(request: Request):
    user, db = get_current_user_from_request(request)
    if not user:
        return JSONResponse({"detail": "未授权"}, status_code=401)

    try:
        body = await request.json()
        data = RectificationSubmitRequest(**body)
    except Exception as e:
        db.close()
        return JSONResponse({"detail": f"请求参数错误：{str(e)}"}, status_code=400)

    try:
        record = submit_rectification(db, data, user)
        db.commit()
        result = MedicalRecordResponse.model_validate(record)
        result_dict = result.model_dump(mode="json")
        result_dict["warn_level"] = get_warn_level(record)
        return JSONResponse(result_dict)
    except PermissionError as e:
        db.rollback()
        add_audit_log(db, data.record_id, "提交整改", user.name, user.role, fail_reason=str(e))
        db.commit()
        return JSONResponse({"detail": str(e)}, status_code=403)
    except ValueError as e:
        db.rollback()
        add_audit_log(db, data.record_id, "提交整改", user.name, user.role, fail_reason=str(e))
        db.commit()
        return JSONResponse({"detail": str(e)}, status_code=400)
    except Exception as e:
        db.rollback()
        return JSONResponse({"detail": str(e)}, status_code=500)
    finally:
        db.close()


async def review_rectification_endpoint(request: Request):
    user, db = get_current_user_from_request(request)
    if not user:
        return JSONResponse({"detail": "未授权"}, status_code=401)

    try:
        body = await request.json()
        data = ReviewRequest(**body)
    except Exception as e:
        db.close()
        return JSONResponse({"detail": f"请求参数错误：{str(e)}"}, status_code=400)

    try:
        record = review_rectification(db, data, user)
        db.commit()
        result = MedicalRecordResponse.model_validate(record)
        result_dict = result.model_dump(mode="json")
        result_dict["warn_level"] = get_warn_level(record)
        return JSONResponse(result_dict)
    except PermissionError as e:
        db.rollback()
        add_audit_log(db, data.record_id, "复核归档", user.name, user.role, fail_reason=str(e))
        db.commit()
        return JSONResponse({"detail": str(e)}, status_code=403)
    except ValueError as e:
        db.rollback()
        add_audit_log(db, data.record_id, "复核归档", user.name, user.role, fail_reason=str(e))
        db.commit()
        return JSONResponse({"detail": str(e)}, status_code=400)
    except Exception as e:
        db.rollback()
        return JSONResponse({"detail": str(e)}, status_code=500)
    finally:
        db.close()


async def statistics_endpoint(request: Request):
    user, db = get_current_user_from_request(request)
    if not user:
        return JSONResponse({"detail": "未授权"}, status_code=401)

    try:
        stats = get_statistics(db, user)
        return JSONResponse(stats.model_dump(mode="json"))
    except Exception as e:
        return JSONResponse({"detail": str(e)}, status_code=500)
    finally:
        db.close()


async def batch_submit_endpoint(request: Request):
    user, db = get_current_user_from_request(request)
    if not user:
        return JSONResponse({"detail": "未授权"}, status_code=401)

    try:
        body = await request.json()
        record_ids = body.get("record_ids", [])
        if not record_ids:
            return JSONResponse({"detail": "请选择要提交的病历"}, status_code=400)

        results = batch_submit_for_qc(db, record_ids, user)
        success_count = sum(1 for r in results if r.success)
        fail_count = len(results) - success_count

        return JSONResponse(BatchOperationResponse(
            total=len(results),
            success_count=success_count,
            fail_count=fail_count,
            results=results,
        ).model_dump(mode="json"))
    except PermissionError as e:
        return JSONResponse({"detail": str(e)}, status_code=403)
    except Exception as e:
        return JSONResponse({"detail": str(e)}, status_code=500)
    finally:
        db.close()


async def batch_qc_endpoint(request: Request):
    user, db = get_current_user_from_request(request)
    if not user:
        return JSONResponse({"detail": "未授权"}, status_code=401)

    try:
        body = await request.json()
        record_ids = body.get("record_ids", [])
        passed = body.get("passed", True)
        opinion = body.get("opinion", "")

        if not record_ids:
            return JSONResponse({"detail": "请选择要质控的病历"}, status_code=400)

        results = batch_qc_review(db, record_ids, passed, opinion, user)
        success_count = sum(1 for r in results if r.success)
        fail_count = len(results) - success_count

        return JSONResponse(BatchOperationResponse(
            total=len(results),
            success_count=success_count,
            fail_count=fail_count,
            results=results,
        ).model_dump(mode="json"))
    except PermissionError as e:
        return JSONResponse({"detail": str(e)}, status_code=403)
    except Exception as e:
        return JSONResponse({"detail": str(e)}, status_code=500)
    finally:
        db.close()


async def batch_review_endpoint(request: Request):
    user, db = get_current_user_from_request(request)
    if not user:
        return JSONResponse({"detail": "未授权"}, status_code=401)

    try:
        body = await request.json()
        record_ids = body.get("record_ids", [])
        passed = body.get("passed", True)
        opinion = body.get("opinion", "")

        if not record_ids:
            return JSONResponse({"detail": "请选择要复核的病历"}, status_code=400)

        results = batch_review_rectification(db, record_ids, passed, opinion, user)
        success_count = sum(1 for r in results if r.success)
        fail_count = len(results) - success_count

        return JSONResponse(BatchOperationResponse(
            total=len(results),
            success_count=success_count,
            fail_count=fail_count,
            results=results,
        ).model_dump(mode="json"))
    except PermissionError as e:
        return JSONResponse({"detail": str(e)}, status_code=403)
    except Exception as e:
        return JSONResponse({"detail": str(e)}, status_code=500)
    finally:
        db.close()


async def export_endpoint(request: Request):
    user, db = get_current_user_from_request(request)
    if not user:
        return JSONResponse({"detail": "未授权"}, status_code=401)

    try:
        params = request.query_params
        status = params.get("status")
        department = params.get("department")
        warn_level = params.get("warn_level")
        keyword = params.get("keyword")

        csv_data = export_records(db, user, status, department, warn_level, keyword)
        from starlette.responses import Response
        filename = f"病历整改单_{datetime.now().strftime('%Y%m%d_%H%M%S')}.csv"
        return Response(
            content=csv_data,
            media_type="text/csv; charset=utf-8-sig",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )
    except Exception as e:
        return JSONResponse({"detail": str(e)}, status_code=500)
    finally:
        db.close()


async def upload_attachment_endpoint(request: Request):
    user, db = get_current_user_from_request(request)
    if not user:
        return JSONResponse({"detail": "未授权"}, status_code=401)

    try:
        record_id = int(request.path_params["id"])
    except Exception:
        db.close()
        return JSONResponse({"detail": "无效的病历ID"}, status_code=400)

    try:
        form = await request.form()
        upload_file = form.get("file")
        if not upload_file:
            return JSONResponse({"detail": "请选择要上传的文件"}, status_code=400)

        file_name = upload_file.filename
        file_type = upload_file.content_type
        file_content = await upload_file.read()
        file_size = len(file_content)
        category = form.get("category", "其他")

        from app.models import MedicalRecord
        record = db.query(MedicalRecord).filter(MedicalRecord.id == record_id).first()
        if not record:
            return JSONResponse({"detail": "病历整改单不存在"}, status_code=404)

        if user.role != "DEPT_SECRETARY":
            raise PermissionError("只有科室秘书可以上传附件")

        if not can_access_record(user, record):
            raise PermissionError("无权操作该病历整改单")

        if record.status not in ["DRAFT", "QC_REJECTED", "RECTIFICATION_REJECTED", "PENDING_RECTIFICATION"]:
            raise ValueError(f"当前状态 [{RECORD_STATUS[record.status]}] 不支持上传附件")

        if record.current_handler and record.current_handler != user.name:
            raise ValueError(f"当前处理人为 {record.current_handler}，您无法上传附件")

        attachment = Attachment(
            record_id=record_id,
            file_name=file_name,
            file_type=file_type,
            file_size=file_size,
            category=category,
            uploaded_by=user.name,
        )
        db.add(attachment)
        db.flush()

        add_audit_log(db, record_id, "上传附件", user.name, user.role, fail_reason=None)
        db.commit()

        result = AttachmentUploadResponse.model_validate(attachment)
        return JSONResponse(result.model_dump(mode="json"))
    except PermissionError as e:
        db.rollback()
        add_audit_log(db, record_id, "上传附件", user.name, user.role, fail_reason=str(e))
        db.commit()
        return JSONResponse({"detail": str(e)}, status_code=403)
    except ValueError as e:
        db.rollback()
        add_audit_log(db, record_id, "上传附件", user.name, user.role, fail_reason=str(e))
        db.commit()
        return JSONResponse({"detail": str(e)}, status_code=400)
    except Exception as e:
        db.rollback()
        return JSONResponse({"detail": str(e)}, status_code=500)
    finally:
        db.close()


async def delete_attachment_endpoint(request: Request):
    user, db = get_current_user_from_request(request)
    if not user:
        return JSONResponse({"detail": "未授权"}, status_code=401)

    try:
        record_id = int(request.path_params["id"])
        attachment_id = int(request.path_params["attachment_id"])
    except Exception:
        db.close()
        return JSONResponse({"detail": "无效的参数"}, status_code=400)

    try:
        attachment = db.query(Attachment).filter(
            Attachment.id == attachment_id,
            Attachment.record_id == record_id,
        ).first()
        if not attachment:
            return JSONResponse({"detail": "附件不存在"}, status_code=404)

        if user.role != "DEPT_SECRETARY":
            raise PermissionError("只有科室秘书可以删除附件")

        from app.models import MedicalRecord
        record = db.query(MedicalRecord).filter(MedicalRecord.id == record_id).first()
        if not can_access_record(user, record):
            raise PermissionError("无权操作该病历整改单")

        if record.status not in ["DRAFT", "QC_REJECTED", "RECTIFICATION_REJECTED", "PENDING_RECTIFICATION"]:
            raise ValueError(f"当前状态 [{RECORD_STATUS[record.status]}] 不支持删除附件")

        if attachment.uploaded_by != user.name:
            raise PermissionError(f"只能删除自己上传的附件，该附件由 {attachment.uploaded_by} 上传")

        if record.current_handler and record.current_handler != user.name:
            raise ValueError(f"当前处理人为 {record.current_handler}，您无法删除附件")

        file_name = attachment.file_name
        db.delete(attachment)
        db.flush()

        add_audit_log(db, record_id, "删除附件", user.name, user.role, fail_reason=None)
        db.commit()

        return JSONResponse({"detail": f"附件 {file_name} 已删除"})
    except PermissionError as e:
        db.rollback()
        add_audit_log(db, record_id, "删除附件", user.name, user.role, fail_reason=str(e))
        db.commit()
        return JSONResponse({"detail": str(e)}, status_code=403)
    except ValueError as e:
        db.rollback()
        add_audit_log(db, record_id, "删除附件", user.name, user.role, fail_reason=str(e))
        db.commit()
        return JSONResponse({"detail": str(e)}, status_code=400)
    except Exception as e:
        db.rollback()
        return JSONResponse({"detail": str(e)}, status_code=500)
    finally:
        db.close()


routes = [
    Route("/api/records", create_record_endpoint, methods=["POST"]),
    Route("/api/records", list_records_endpoint, methods=["GET"]),
    Route("/api/records/{id:int}", get_record_endpoint, methods=["GET"]),
    Route("/api/records/{id:int}", update_record_endpoint, methods=["PUT"]),
    Route("/api/records/submit-qc", submit_qc_endpoint, methods=["POST"]),
    Route("/api/records/qc-review", qc_review_endpoint, methods=["POST"]),
    Route("/api/records/issue-notice", issue_notice_endpoint, methods=["POST"]),
    Route("/api/records/submit-rectification", submit_rectification_endpoint, methods=["POST"]),
    Route("/api/records/review-rectification", review_rectification_endpoint, methods=["POST"]),
    Route("/api/records/statistics", statistics_endpoint, methods=["GET"]),
    Route("/api/records/batch-submit", batch_submit_endpoint, methods=["POST"]),
    Route("/api/records/batch-qc", batch_qc_endpoint, methods=["POST"]),
    Route("/api/records/batch-review", batch_review_endpoint, methods=["POST"]),
    Route("/api/records/export", export_endpoint, methods=["GET"]),
    Route("/api/records/{id:int}/attachments", upload_attachment_endpoint, methods=["POST"]),
    Route("/api/records/{id:int}/attachments/{attachment_id:int}", delete_attachment_endpoint, methods=["DELETE"]),
]

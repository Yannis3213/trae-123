from datetime import datetime
from starlette.requests import Request
from starlette.responses import JSONResponse
from starlette.routing import Route
from app.core.database import get_db
from app.services.auth_service import get_user_by_username, get_warn_level
from app.services.record_service import (
    create_record,
    update_record,
    get_record,
    list_records,
    get_statistics,
)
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
        return JSONResponse({"detail": str(e)}, status_code=403)
    except ValueError as e:
        db.rollback()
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
        return JSONResponse({"detail": str(e)}, status_code=403)
    except ValueError as e:
        db.rollback()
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
        return JSONResponse({"detail": str(e)}, status_code=403)
    except ValueError as e:
        db.rollback()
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
        return JSONResponse({"detail": str(e)}, status_code=403)
    except ValueError as e:
        db.rollback()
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
        return JSONResponse({"detail": str(e)}, status_code=403)
    except ValueError as e:
        db.rollback()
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
]

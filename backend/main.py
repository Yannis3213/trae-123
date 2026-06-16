from fastapi import FastAPI, Depends, HTTPException, status, Body, File, UploadFile, Form
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy.orm import Session
from datetime import datetime, timedelta
from typing import List, Optional
import os
import shutil
import uuid

from database import get_db, engine, Base
from models import User, TestReport, ProcessTrace, Attachment
from schemas import (
    UserLogin, LoginResponse, UserResponse,
    TestReportCreate, TestReportUpdate, TestReportResponse,
    TestReportListResponse, ReportListResponse,
    StatusTransitionRequest, BatchOperationRequest,
    FilterParams, ApiResponse, AttachmentCreate, AttachmentResponse
)
from auth import verify_password, create_access_token, get_current_user
from services import (
    validate_transition, apply_transition,
    get_filtered_reports, calculate_statistics,
    enrich_report_response, enrich_report_list_item,
    get_permission_explanation, update_overdue_status,
    check_permission, ROLE_PERMISSIONS, check_attachment_permission
)

Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="环境检测公司-月底集中处理检测报告单系统",
    description="环境检测报告单全流程管理系统",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3006"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

UPLOAD_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)

if not os.path.exists(UPLOAD_DIR):
    os.makedirs(UPLOAD_DIR)

app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")


@app.post("/api/auth/login", response_model=ApiResponse)
async def login(request: UserLogin, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.username == request.username).first()
    if not user or not verify_password(request.password, user.password_hash):
        return ApiResponse(
            success=False,
            message="用户名或密码错误",
            error_code="INVALID_CREDENTIALS"
        )
    
    access_token = create_access_token(
        data={"sub": user.username, "role": user.role}
    )
    
    return ApiResponse(
        success=True,
        message="登录成功",
        data=LoginResponse(
            access_token=access_token,
            user=UserResponse.model_validate(user)
        )
    )


@app.get("/api/auth/me", response_model=ApiResponse)
async def get_current_user_info(current_user: User = Depends(get_current_user)):
    return ApiResponse(
        success=True,
        message="获取成功",
        data=UserResponse.model_validate(current_user)
    )


@app.get("/api/users", response_model=ApiResponse)
async def get_users(
    role: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(User)
    if role:
        query = query.filter(User.role == role)
    users = query.all()
    return ApiResponse(
        success=True,
        message="获取成功",
        data=[UserResponse.model_validate(u) for u in users]
    )


@app.get("/api/permission-explanation", response_model=ApiResponse)
async def permission_explanation():
    return ApiResponse(
        success=True,
        message="获取成功",
        data=get_permission_explanation()
    )


@app.get("/api/reports", response_model=ApiResponse)
async def get_reports(
    status: Optional[str] = None,
    test_type: Optional[str] = None,
    priority: Optional[str] = None,
    is_overdue: Optional[bool] = None,
    evidence_missing: Optional[bool] = None,
    has_correction: Optional[bool] = None,
    creator_id: Optional[int] = None,
    current_handler_id: Optional[int] = None,
    keyword: Optional[str] = None,
    start_date: Optional[datetime] = None,
    end_date: Optional[datetime] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    filters = FilterParams(
        status=status,
        test_type=test_type,
        priority=priority,
        is_overdue=is_overdue,
        evidence_missing=evidence_missing,
        has_correction=has_correction,
        creator_id=creator_id,
        current_handler_id=current_handler_id,
        keyword=keyword,
        start_date=start_date,
        end_date=end_date
    )
    
    pending, processing, closed = get_filtered_reports(db, current_user, filters)
    
    statistics = calculate_statistics(pending, processing, closed)
    
    return ApiResponse(
        success=True,
        message="获取成功",
        data=ReportListResponse(
            pending=[enrich_report_list_item(r, db) for r in pending],
            processing=[enrich_report_list_item(r, db) for r in processing],
            closed=[enrich_report_list_item(r, db) for r in closed],
            statistics=statistics
        )
    )


@app.get("/api/reports/{report_id}", response_model=ApiResponse)
async def get_report(
    report_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    report = db.query(TestReport).filter(TestReport.id == report_id).first()
    if not report:
        return ApiResponse(
            success=False,
            message="报告单不存在",
            error_code="NOT_FOUND"
        )
    
    can_view_all = ROLE_PERMISSIONS.get(current_user.role, {}).get("can_view_all", False)
    if not can_view_all and report.creator_id != current_user.id and report.current_handler_id != current_user.id:
        return ApiResponse(
            success=False,
            message="【权限不足】您无权查看此报告单",
            error_code="PERMISSION_DENIED"
        )
    
    update_overdue_status(db, report)
    db.commit()
    
    return ApiResponse(
        success=True,
        message="获取成功",
        data=enrich_report_response(report, db)
    )


@app.post("/api/reports", response_model=ApiResponse)
async def create_report(
    request: TestReportCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    permission_ok, permission_msg = check_permission(current_user, "创建报告单", "登记")
    if not permission_ok:
        return ApiResponse(
            success=False,
            message=f"【权限不足】{permission_msg}",
            error_code="PERMISSION_DENIED"
        )
    
    existing = db.query(TestReport).filter(TestReport.report_no == request.report_no).first()
    if existing:
        return ApiResponse(
            success=False,
            message="报告单编号已存在",
            error_code="DUPLICATE_REPORT_NO"
        )
    
    report = TestReport(
        report_no=request.report_no,
        project_name=request.project_name,
        sample_no=request.sample_no,
        test_type=request.test_type,
        test_items=request.test_items,
        priority=request.priority,
        deadline=request.deadline,
        remarks=request.remarks,
        test_data=request.test_data,
        creator_id=current_user.id,
        status="待派发"
    )
    
    if report.deadline:
        now = datetime.utcnow()
        report.is_overdue = now > report.deadline
        report.is_near_deadline = (report.deadline - now) <= timedelta(days=1) and not report.is_overdue
    
    db.add(report)
    db.flush()
    
    trace = ProcessTrace(
        report_id=report.id,
        operator_id=current_user.id,
        action="创建报告单",
        from_status=None,
        to_status="待派发",
        stage="登记",
        remarks=request.remarks or "检测报告单创建完成"
    )
    db.add(trace)
    db.commit()
    db.refresh(report)
    
    return ApiResponse(
        success=True,
        message="创建成功",
        data=enrich_report_response(report, db)
    )


@app.put("/api/reports/{report_id}", response_model=ApiResponse)
async def update_report(
    report_id: int,
    request: TestReportUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    report = db.query(TestReport).filter(TestReport.id == report_id).first()
    if not report:
        return ApiResponse(
            success=False,
            message="报告单不存在",
            error_code="NOT_FOUND"
        )
    
    can_edit = ROLE_PERMISSIONS.get(current_user.role, {}).get("can_edit_others", False)
    if not can_edit and report.creator_id != current_user.id:
        return ApiResponse(
            success=False,
            message="【权限不足】您无权修改此报告单",
            error_code="PERMISSION_DENIED"
        )
    
    if report.status != "待派发":
        return ApiResponse(
            success=False,
            message="【状态错误】只有待派发状态的报告单可以修改基本信息",
            error_code="INVALID_STATUS"
        )
    
    update_data = request.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(report, key, value)
    
    if report.deadline:
        now = datetime.utcnow()
        report.is_overdue = now > report.deadline
        report.is_near_deadline = (report.deadline - now) <= timedelta(days=1) and not report.is_overdue
    
    db.commit()
    db.refresh(report)
    
    return ApiResponse(
        success=True,
        message="更新成功",
        data=enrich_report_response(report, db)
    )


@app.post("/api/reports/{report_id}/transition", response_model=ApiResponse)
async def transition_report(
    report_id: int,
    request: StatusTransitionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    report = db.query(TestReport).filter(TestReport.id == report_id).first()
    if not report:
        return ApiResponse(
            success=False,
            message="报告单不存在",
            error_code="NOT_FOUND"
        )

    valid, message, extra_info = validate_transition(db, report, current_user, request)
    if not valid:
        return ApiResponse(
            success=False,
            message=message,
            error_code=extra_info.get("error_code", "VALIDATION_ERROR")
        )

    from_status = extra_info.get("from_status", report.status)
    merged_data = extra_info.get("merged_data", {})

    report = apply_transition(db, report, current_user, request, from_status, merged_data)
    db.commit()
    db.refresh(report)

    return ApiResponse(
        success=True,
        message=f"{request.action}操作成功",
        data=enrich_report_response(report, db)
    )


@app.post("/api/reports/batch-operation", response_model=ApiResponse)
async def batch_operation(
    request: BatchOperationRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    results = []
    success_count = 0
    fail_count = 0

    for report_id in request.report_ids:
        report = db.query(TestReport).filter(TestReport.id == report_id).first()
        if not report:
            results.append({"report_id": report_id, "success": False, "message": "报告单不存在"})
            fail_count += 1
            continue

        transition_request = StatusTransitionRequest(
            action=request.action,
            to_status=request.to_status,
            remarks=request.remarks
        )

        valid, message, extra_info = validate_transition(db, report, current_user, transition_request)
        if not valid:
            results.append({"report_id": report_id, "success": False, "message": message, "error_code": extra_info.get("error_code")})
            fail_count += 1
            continue

        from_status = extra_info.get("from_status", report.status)
        merged_data = extra_info.get("merged_data", {})

        apply_transition(db, report, current_user, transition_request, from_status, merged_data)
        success_count += 1
        results.append({"report_id": report_id, "success": True, "message": "操作成功"})

    db.commit()

    return ApiResponse(
        success=True,
        message=f"批量操作完成，成功{success_count}条，失败{fail_count}条",
        data={
            "success_count": success_count,
            "fail_count": fail_count,
            "total_count": len(request.report_ids),
            "results": results
        }
    )


@app.get("/api/reports/{report_id}/traces", response_model=ApiResponse)
async def get_report_traces(
    report_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    report = db.query(TestReport).filter(TestReport.id == report_id).first()
    if not report:
        return ApiResponse(
            success=False,
            message="报告单不存在",
            error_code="NOT_FOUND"
        )
    
    traces = db.query(ProcessTrace).filter(ProcessTrace.report_id == report_id).order_by(ProcessTrace.created_at.asc()).all()
    
    traces_response = []
    for trace in traces:
        operator = db.query(User).filter(User.id == trace.operator_id).first()
        traces_response.append({
            "id": trace.id,
            "report_id": trace.report_id,
            "operator_id": trace.operator_id,
            "operator_name": operator.real_name if operator else "未知",
            "action": trace.action,
            "from_status": trace.from_status,
            "to_status": trace.to_status,
            "stage": trace.stage,
            "remarks": trace.remarks,
            "fail_reason": trace.fail_reason,
            "correction_content": trace.correction_content,
            "created_at": trace.created_at
        })
    
    return ApiResponse(
        success=True,
        message="获取成功",
        data=traces_response
    )


@app.get("/api/reports/{report_id}/attachments", response_model=ApiResponse)
async def get_report_attachments(
    report_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    report = db.query(TestReport).filter(TestReport.id == report_id).first()
    if not report:
        return ApiResponse(
            success=False,
            message="报告单不存在",
            error_code="NOT_FOUND"
        )

    role_config = ROLE_PERMISSIONS.get(current_user.role, {})
    if not role_config.get("can_view_all", False) and report.creator_id != current_user.id and report.current_handler_id != current_user.id:
        return ApiResponse(
            success=False,
            message="【权限不足】您无权查看此报告单的附件",
            error_code="PERMISSION_DENIED"
        )

    attachments = db.query(Attachment).filter(Attachment.report_id == report_id).all()

    return ApiResponse(
        success=True,
        message="获取成功",
        data=[AttachmentResponse.model_validate(a) for a in attachments]
    )


@app.post("/api/reports/{report_id}/attachments", response_model=ApiResponse)
async def add_attachment(
    report_id: int,
    request: AttachmentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    report = db.query(TestReport).filter(TestReport.id == report_id).first()
    if not report:
        return ApiResponse(
            success=False,
            message="报告单不存在",
            error_code="NOT_FOUND"
        )

    perm_ok, perm_msg = check_attachment_permission(current_user, report, "upload")
    if not perm_ok:
        return ApiResponse(
            success=False,
            message=f"【权限不足】{perm_msg}",
            error_code="PERMISSION_DENIED"
        )

    try:
        attachment = Attachment(
            report_id=report_id,
            file_name=request.file_name,
            file_path=request.file_path,
            file_type=request.file_type,
            file_size=request.file_size,
            uploaded_by=current_user.id,
            description=request.description
        )
        db.add(attachment)
        db.flush()

        trace = ProcessTrace(
            report_id=report_id,
            operator_id=current_user.id,
            action="上传附件",
            from_status=report.status,
            to_status=report.status,
            stage=None,
            remarks=f"上传附件: {request.file_name}",
            fail_reason=None,
            correction_content=None
        )
        db.add(trace)

        report.updated_at = datetime.utcnow()
        db.commit()
        db.refresh(attachment)

        return ApiResponse(
            success=True,
            message="附件上传成功",
            data=AttachmentResponse.model_validate(attachment)
        )
    except Exception as e:
        db.rollback()
        return ApiResponse(
            success=False,
            message=f"附件上传失败: {str(e)}",
            error_code="UPLOAD_ERROR"
        )


@app.delete("/api/reports/{report_id}/attachments/{attachment_id}", response_model=ApiResponse)
async def delete_attachment(
    report_id: int,
    attachment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    report = db.query(TestReport).filter(TestReport.id == report_id).first()
    if not report:
        return ApiResponse(
            success=False,
            message="报告单不存在",
            error_code="NOT_FOUND"
        )

    perm_ok, perm_msg = check_attachment_permission(current_user, report, "delete")
    if not perm_ok:
        return ApiResponse(
            success=False,
            message=f"【权限不足】{perm_msg}",
            error_code="PERMISSION_DENIED"
        )

    attachment = db.query(Attachment).filter(
        Attachment.id == attachment_id,
        Attachment.report_id == report_id
    ).first()

    if not attachment:
        return ApiResponse(
            success=False,
            message="附件不存在",
            error_code="NOT_FOUND"
        )

    file_full_path = os.path.join(UPLOAD_DIR, os.path.basename(attachment.file_path))
    file_removed = False
    if os.path.exists(file_full_path):
        try:
            os.remove(file_full_path)
            file_removed = True
        except Exception as e:
            return ApiResponse(
                success=False,
                message=f"文件删除失败: {str(e)}",
                error_code="FILE_DELETE_ERROR"
            )

    try:
        trace = ProcessTrace(
            report_id=report_id,
            operator_id=current_user.id,
            action="删除附件",
            from_status=report.status,
            to_status=report.status,
            stage=None,
            remarks=f"删除附件: {attachment.file_name}",
            fail_reason=None,
            correction_content=None
        )
        db.add(trace)
        db.delete(attachment)
        report.updated_at = datetime.utcnow()
        db.commit()

        return ApiResponse(
            success=True,
            message="删除成功"
        )
    except Exception as e:
        db.rollback()
        return ApiResponse(
            success=False,
            message=f"删除失败: {str(e)}",
            error_code="DELETE_ERROR"
        )


@app.get("/api/statistics/dashboard", response_model=ApiResponse)
async def get_dashboard_statistics(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    filters = FilterParams()
    pending, processing, closed = get_filtered_reports(db, current_user, filters)
    statistics = calculate_statistics(pending, processing, closed)
    
    return ApiResponse(
        success=True,
        message="获取成功",
        data=statistics
    )


@app.post("/api/upload", response_model=ApiResponse)
async def upload_file(
    report_id: Optional[int] = Form(None),
    file: UploadFile = File(...),
    description: Optional[str] = Form(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    report = None
    if report_id:
        report = db.query(TestReport).filter(TestReport.id == report_id).first()
        if not report:
            return ApiResponse(
                success=False,
                message="报告单不存在",
                error_code="NOT_FOUND"
            )

        perm_ok, perm_msg = check_attachment_permission(current_user, report, "upload")
        if not perm_ok:
            return ApiResponse(
                success=False,
                message=f"【权限不足】{perm_msg}",
                error_code="PERMISSION_DENIED"
            )

    saved_file_path = None
    saved_filename = None
    file_saved = False

    try:
        file_extension = os.path.splitext(file.filename)[1] if file.filename else ""
        file_uuid = str(uuid.uuid4())
        saved_filename = f"{file_uuid}{file_extension}"
        saved_file_path = os.path.join(UPLOAD_DIR, saved_filename)

        with open(saved_file_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)

        file_saved = True
        file_size = os.path.getsize(saved_file_path)

        attachment = Attachment(
            report_id=report_id,
            file_name=file.filename or saved_filename,
            file_path=f"/uploads/{saved_filename}",
            file_type=file.content_type or "application/octet-stream",
            file_size=file_size,
            uploaded_by=current_user.id,
            description=description
        )
        db.add(attachment)
        db.flush()

        if report:
            trace = ProcessTrace(
                report_id=report_id,
                operator_id=current_user.id,
                action="上传附件",
                from_status=report.status,
                to_status=report.status,
                stage=None,
                remarks=f"上传附件: {file.filename}",
                fail_reason=None,
                correction_content=None
            )
            db.add(trace)
            report.updated_at = datetime.utcnow()

        db.commit()
        db.refresh(attachment)

        return ApiResponse(
            success=True,
            message="文件上传成功",
            data=AttachmentResponse.model_validate(attachment)
        )
    except Exception as e:
        db.rollback()
        if file_saved and saved_file_path and os.path.exists(saved_file_path):
            try:
                os.remove(saved_file_path)
            except:
                pass
        return ApiResponse(
            success=False,
            message=f"文件上传失败: {str(e)}",
            error_code="UPLOAD_ERROR"
        )


@app.get("/api/health")
async def health_check():
    return {"status": "healthy", "service": "test-report-system", "port": 8006}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8006)

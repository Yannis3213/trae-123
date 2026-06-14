import os
import io
from datetime import datetime
from typing import Optional, List
from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import and_, or_
from sqlalchemy.orm import Session
from openpyxl import Workbook
from openpyxl.styles import Font, Alignment, PatternFill, Border, Side

from app.database import get_db
from app.dependencies import get_current_user
from app.models import (
    User, Role, Status, ReleaseApplication
)
from app.schemas import ReleaseApplicationFilter
from app.core.response import fail

router = APIRouter(prefix="/export", tags=["数据导出管理"])

STATUS_CN = {
    Status.PENDING_CORRECTION: "待补正",
    Status.REVIEWING: "复核中",
    Status.COMPLETED: "已办结",
}

ROLE_CN = {
    Role.REGISTRAR: "发布登记员",
    Role.AUDITOR: "发布审核主管",
    Role.REVIEWER: "复核负责人",
    Role.PM_ASSISTANT: "PM助理",
    Role.DEV_LEAD: "开发负责人",
    Role.DELIVERY_MGR: "交付经理",
}

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def build_queue_filter(query, current_user: User):
    role = current_user.role
    if role == Role.PM_ASSISTANT:
        query = query.filter(
            or_(
                ReleaseApplication.project_manager == current_user.full_name,
                ReleaseApplication.status == Status.PENDING_CORRECTION
            )
        )
    elif role == Role.DEV_LEAD:
        query = query.filter(
            and_(
                ReleaseApplication.dev_lead_id == current_user.id,
                ReleaseApplication.status == Status.REVIEWING
            )
        )
    elif role == Role.DELIVERY_MGR:
        query = query.filter(
            ReleaseApplication.delivery_mgr_id == current_user.id
        )
    return query


def build_export_query(
    db: Session,
    current_user: User,
    keyword: Optional[str] = None,
    status_filter: Optional[Status] = None,
    project_code: Optional[str] = None,
    project_manager: Optional[str] = None,
    dev_lead_id: Optional[int] = None,
    delivery_mgr_id: Optional[int] = None,
    apply_date_from: Optional[datetime] = None,
    apply_date_to: Optional[datetime] = None,
    is_timeout: Optional[bool] = None,
):
    query = db.query(ReleaseApplication)
    query = build_queue_filter(query, current_user)
    if keyword:
        search_pattern = f"%{keyword}%"
        query = query.filter(
            or_(
                ReleaseApplication.apply_no.like(search_pattern),
                ReleaseApplication.project_code.like(search_pattern),
                ReleaseApplication.project_name.like(search_pattern)
            )
        )
    if status_filter:
        query = query.filter(ReleaseApplication.status == status_filter)
    if project_code:
        query = query.filter(ReleaseApplication.project_code == project_code)
    if project_manager:
        query = query.filter(
            ReleaseApplication.project_manager.like(f"%{project_manager}%")
        )
    if dev_lead_id:
        query = query.filter(ReleaseApplication.dev_lead_id == dev_lead_id)
    if delivery_mgr_id:
        query = query.filter(
            ReleaseApplication.delivery_mgr_id == delivery_mgr_id
        )
    if apply_date_from:
        query = query.filter(ReleaseApplication.apply_date >= apply_date_from)
    if apply_date_to:
        query = query.filter(ReleaseApplication.apply_date <= apply_date_to)
    if is_timeout is not None:
        query = query.filter(ReleaseApplication.is_timeout == is_timeout)
    return query


def generate_excel(applications: List[ReleaseApplication], export_time: datetime) -> bytes:
    wb = Workbook()
    ws = wb.active
    ws.title = "发布申请导出"
    header_font = Font(bold=True, size=11, color="FFFFFF")
    header_fill = PatternFill(start_color="4472C4", end_color="4472C4", fill_type="solid")
    header_alignment = Alignment(horizontal="center", vertical="center")
    cell_alignment = Alignment(horizontal="left", vertical="center", wrap_text=True)
    thin_border = Border(
        left=Side(style="thin"),
        right=Side(style="thin"),
        top=Side(style="thin"),
        bottom=Side(style="thin")
    )
    export_time_str = export_time.strftime("%Y-%m-%d %H:%M:%S")
    ws.merge_cells("A1:Q1")
    title_cell = ws["A1"]
    title_cell.value = f"数据导出时间：{export_time_str}"
    title_cell.font = Font(bold=True, size=12, color="FF0000")
    title_cell.alignment = Alignment(horizontal="left", vertical="center")
    title_cell.fill = PatternFill(start_color="FFF2CC", end_color="FFF2CC", fill_type="solid")
    headers = [
        "序号", "申请单号", "项目编码", "项目名称",
        "承包方", "项目经理", "开发负责人", "交付经理",
        "申请日期", "当前状态", "版本号", "是否超时",
        "当前处理人", "必填附件", "截止时间",
        "创建时间", "更新时间", "描述"
    ]
    for col_idx, header in enumerate(headers, 1):
        cell = ws.cell(row=2, column=col_idx, value=header)
        cell.font = header_font
        cell.fill = header_fill
        cell.alignment = header_alignment
        cell.border = thin_border
    user_cache = {}
    for row_idx, app in enumerate(applications, 1):
        dev_lead_name = ""
        if app.dev_lead_id:
            if app.dev_lead_id not in user_cache and app.dev_lead:
                user_cache[app.dev_lead_id] = app.dev_lead.full_name
            dev_lead_name = user_cache.get(app.dev_lead_id, "")
        delivery_mgr_name = ""
        if app.delivery_mgr_id:
            if app.delivery_mgr_id not in user_cache and app.delivery_mgr:
                user_cache[app.delivery_mgr_id] = app.delivery_mgr.full_name
            delivery_mgr_name = user_cache.get(app.delivery_mgr_id, "")
        handler_name = ""
        if app.current_handler_id:
            if app.current_handler_id not in user_cache and app.current_handler:
                user_cache[app.current_handler_id] = app.current_handler.full_name
            handler_name = user_cache.get(app.current_handler_id, "")
        row_data = [
            row_idx,
            app.apply_no,
            app.project_code,
            app.project_name,
            app.contractor or "",
            app.project_manager or "",
            dev_lead_name,
            delivery_mgr_name,
            app.apply_date.strftime("%Y-%m-%d %H:%M:%S") if app.apply_date else "",
            STATUS_CN.get(app.status, app.status.value),
            app.import_version,
            "是" if app.is_timeout else "否",
            handler_name,
            ", ".join(app.required_attachments) if app.required_attachments else "",
            app.deadline.strftime("%Y-%m-%d %H:%M:%S") if app.deadline else "",
            app.created_at.strftime("%Y-%m-%d %H:%M:%S") if app.created_at else "",
            app.updated_at.strftime("%Y-%m-%d %H:%M:%S") if app.updated_at else "",
            app.description or ""
        ]
        for col_idx, value in enumerate(row_data, 1):
            cell = ws.cell(row=row_idx + 2, column=col_idx, value=value)
            cell.alignment = cell_alignment
            cell.border = thin_border
    col_widths = [
        6, 22, 18, 30, 20, 14, 14, 14,
        20, 12, 8, 10, 14, 25, 20,
        20, 20, 40
    ]
    for idx, width in enumerate(col_widths, 1):
        ws.column_dimensions[chr(64 + idx)].width = width
    ws.freeze_panes = "A3"
    output = io.BytesIO()
    wb.save(output)
    return output.getvalue()


@router.post("/release-applications")
def export_release_applications(
    filters: ReleaseApplicationFilter,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    query = build_export_query(
        db=db,
        current_user=current_user,
        keyword=filters.keyword,
        status_filter=filters.status,
        project_code=filters.project_code,
        project_manager=filters.project_manager,
        dev_lead_id=filters.dev_lead_id,
        delivery_mgr_id=filters.delivery_mgr_id,
        apply_date_from=filters.apply_date_from,
        apply_date_to=filters.apply_date_to,
        is_timeout=filters.is_timeout
    )
    applications = query.order_by(ReleaseApplication.created_at.desc()).all()
    export_time = datetime.now()
    excel_data = generate_excel(applications, export_time)
    filename = f"发布申请导出_{export_time.strftime('%Y%m%d_%H%M%S')}.xlsx"
    headers = {
        "Content-Disposition": f"attachment; filename*=UTF-8''{filename}",
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    }
    return StreamingResponse(
        io.BytesIO(excel_data),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers=headers
    )


@router.get("/release-applications")
def export_release_applications_get(
    keyword: Optional[str] = None,
    status_filter: Optional[Status] = None,
    project_code: Optional[str] = None,
    project_manager: Optional[str] = None,
    dev_lead_id: Optional[int] = None,
    delivery_mgr_id: Optional[int] = None,
    apply_date_from: Optional[datetime] = None,
    apply_date_to: Optional[datetime] = None,
    is_timeout: Optional[bool] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    query = build_export_query(
        db=db,
        current_user=current_user,
        keyword=keyword,
        status_filter=status_filter,
        project_code=project_code,
        project_manager=project_manager,
        dev_lead_id=dev_lead_id,
        delivery_mgr_id=delivery_mgr_id,
        apply_date_from=apply_date_from,
        apply_date_to=apply_date_to,
        is_timeout=is_timeout
    )
    applications = query.order_by(ReleaseApplication.created_at.desc()).all()
    export_time = datetime.now()
    excel_data = generate_excel(applications, export_time)
    filename = f"发布申请导出_{export_time.strftime('%Y%m%d_%H%M%S')}.xlsx"
    headers = {
        "Content-Disposition": f"attachment; filename*=UTF-8''{filename}",
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    }
    return StreamingResponse(
        io.BytesIO(excel_data),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers=headers
    )

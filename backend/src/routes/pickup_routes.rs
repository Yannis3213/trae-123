use crate::auth::{
    abnormal_reason_type_name, action_name, calculate_deadline, generate_record_no,
    get_deadline_status, new_id, require_role, role_name, status_name, CurrentUser,
    ROLE_AUDITOR_SUPERVISOR, ROLE_KINDERGARTEN_PRINCIPAL, ROLE_REGISTRAR,
};
use crate::db::DbPool;
use crate::errors::{ApiResponse, AppError};
use crate::models::*;
use chrono::{NaiveDateTime, Utc};
use rocket::{
    response::content::RawJson,
    Route,
    serde::json::Json,
    State,
};

fn raw_ok<T: serde::Serialize>(data: T) -> RawJson<String> {
    RawJson(serde_json::to_string(&ApiResponse::ok(data)).unwrap())
}

fn raw_msg(msg: &str) -> RawJson<String> {
    RawJson(serde_json::to_string(&ApiResponse::<()>::ok_msg(msg)).unwrap())
}

fn add_processing_record(
    conn: &rusqlite::Connection,
    record_id: &str,
    action: &str,
    from_status: Option<&str>,
    to_status: &str,
    handler: &CurrentUser,
    opinion: &str,
    evidence_required: Option<&str>,
    evidence_provided: Option<&str>,
    version_before: Option<i32>,
    version_after: i32,
) -> rusqlite::Result<()> {
    conn.execute(
        "INSERT INTO processing_records (id, pickup_record_id, action, from_status, to_status, handler_id, handler_role, handler_name, processing_time, opinion, evidence_required, evidence_provided, version_before, version_after) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,datetime('now'),?9,?10,?11,?12,?13)",
        rusqlite::params![
            new_id(),
            record_id,
            action,
            from_status,
            to_status,
            handler.id,
            handler.role,
            handler.real_name,
            opinion,
            evidence_required,
            evidence_provided,
            version_before,
            version_after,
        ],
    )?;
    Ok(())
}

fn add_audit_remark(
    conn: &rusqlite::Connection,
    record_id: &str,
    remark: &str,
    remark_type: &str,
    created_by: Option<&str>,
) -> rusqlite::Result<()> {
    conn.execute(
        "INSERT INTO audit_remarks (id, pickup_record_id, remark, remark_type, created_by, created_at) VALUES (?1,?2,?3,?4,?5,datetime('now'))",
        rusqlite::params![new_id(), record_id, remark, remark_type, created_by],
    )?;
    Ok(())
}

fn check_version(
    conn: &rusqlite::Connection,
    record_id: &str,
    submitted: i32,
) -> Result<i32, AppError> {
    let current: i32 = conn.query_row(
        "SELECT version FROM pickup_records WHERE id = ?1",
        [record_id],
        |r| r.get(0),
    )?;
    if current != submitted {
        let record_no: String = conn.query_row(
            "SELECT record_no FROM pickup_records WHERE id = ?1",
            [record_id],
            |r| r.get(0),
        ).unwrap_or_default();
        return Err(AppError::VersionConflict {
            record_no,
            current_version: current,
            submitted_version: submitted,
        });
    }
    Ok(current)
}

fn check_status_allowed(
    conn: &rusqlite::Connection,
    record_id: &str,
    allowed: &[&str],
    action: &str,
) -> Result<String, AppError> {
    let (record_no, current): (String, String) = conn.query_row(
        "SELECT record_no, status FROM pickup_records WHERE id = ?1",
        [record_id],
        |r| Ok((r.get(0)?, r.get(1)?)),
    )?;
    if !allowed.contains(&current.as_str()) {
        return Err(AppError::StatusConflict {
            record_no,
            current_status: status_name(&current).to_string(),
            action: action.to_string(),
            allowed_statuses: allowed.iter().map(|s| status_name(s)).collect::<Vec<_>>().join("、"),
        });
    }
    Ok(current)
}

fn check_deadline(conn: &rusqlite::Connection, record_id: &str) -> Result<(), AppError> {
    let deadline: Option<String> = conn.query_row(
        "SELECT deadline FROM pickup_records WHERE id = ?1",
        [record_id],
        |r| r.get(0),
    )?;
    if let Some(dl) = deadline {
        if let Ok(dl_dt) = NaiveDateTime::parse_from_str(&dl, "%Y-%m-%d %H:%M:%S") {
            let now = Utc::now().naive_utc();
            if now > dl_dt {
                return Err(AppError::DeadlineExceeded {
                    deadline: dl,
                    now: now.format("%Y-%m-%d %H:%M:%S").to_string(),
                });
            }
        }
    }
    Ok(())
}

fn update_status_and_version(
    conn: &rusqlite::Connection,
    record_id: &str,
    new_status: &str,
    new_version: i32,
    extra: Option<(&str, &dyn rusqlite::ToSql)>,
) -> rusqlite::Result<()> {
    if let Some((col, val)) = extra {
        conn.execute(
            &format!("UPDATE pickup_records SET status = ?1, version = ?2, updated_at = datetime('now'), {} = ?3 WHERE id = ?4", col),
            rusqlite::params![new_status, new_version, val, record_id],
        )?;
    } else {
        conn.execute(
            "UPDATE pickup_records SET status = ?1, version = ?2, updated_at = datetime('now') WHERE id = ?3",
            rusqlite::params![new_status, new_version, record_id],
        )?;
    }
    Ok(())
}

fn check_handler_matches(
    conn: &rusqlite::Connection,
    record_id: &str,
    user: &CurrentUser,
    action: &str,
) -> Result<(), AppError> {
    let (_record_no, handler_id, handler_role): (String, Option<String>, Option<String>) = conn.query_row(
        "SELECT record_no, current_handler_id, current_handler_role FROM pickup_records WHERE id = ?1",
        [record_id],
        |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
    )?;

    if let Some(h_role) = &handler_role {
        if !h_role.is_empty() && h_role != &user.role {
            return Err(AppError::PermissionDenied {
                current_role: role_name(&user.role).to_string(),
                action: action.to_string(),
                required_roles: role_name(h_role).to_string(),
            });
        }
    }

    if let Some(h_id) = &handler_id {
        if !h_id.is_empty() && h_id != &user.id {
            let expected_name: String = conn.query_row(
                "SELECT real_name FROM users WHERE id = ?1",
                [h_id],
                |r| r.get(0),
            ).unwrap_or_else(|_| h_id.clone());
            return Err(AppError::HandlerMismatch {
                expected_handler: expected_name,
                current_handler: user.real_name.clone(),
            });
        }
    }
    Ok(())
}

fn check_kindergarten_access(
    conn: &rusqlite::Connection,
    record_id: &str,
    user: &CurrentUser,
    action: &str,
) -> Result<(), AppError> {
    if user.kindergarten_id.is_none() {
        return Ok(());
    }
    let (record_no, kg_id): (String, String) = conn.query_row(
        "SELECT record_no, kindergarten_id FROM pickup_records WHERE id = ?1",
        [record_id],
        |r| Ok((r.get(0)?, r.get(1)?)),
    )?;
    let expected = user.kindergarten_id.as_deref().unwrap_or("");
    if kg_id != expected {
        return Err(AppError::PermissionDenied {
            current_role: format!("{}({})", role_name(&user.role), user.real_name),
            action: format!("{}[{}]", action, record_no),
            required_roles: "本园员工".to_string(),
        });
    }
    Ok(())
}

fn count_unresolved_abnormal(
    conn: &rusqlite::Connection,
    record_id: &str,
) -> i64 {
    conn.query_row(
        "SELECT COUNT(*) FROM abnormal_reasons WHERE pickup_record_id = ?1 AND resolved = 0",
        [record_id],
        |r| r.get(0),
    ).unwrap_or(0)
}

fn insert_failed_processing_remark(
    conn: &rusqlite::Connection,
    record_id: &str,
    action: &str,
    handler: &CurrentUser,
    error_code: &str,
    error_message: &str,
) {
    let _ = conn.execute(
        "INSERT INTO audit_remarks (id, pickup_record_id, remark, remark_type, created_by, created_at) VALUES (?1,?2,?3,'manual',?4,datetime('now'))",
        rusqlite::params![
            new_id(),
            record_id,
            &format!("[操作失败] {}：[{}] {}", action, error_code, error_message),
            handler.id,
        ],
    );
}

#[get("/pickup-records?<status>&<pickup_type>&<pickup_date_start>&<pickup_date_end>&<keyword>&<class>&<deadline_status>&<page>&<page_size>")]
fn list_records(
    user: CurrentUser,
    pool: &State<DbPool>,
    status: Option<String>,
    pickup_type: Option<String>,
    pickup_date_start: Option<String>,
    pickup_date_end: Option<String>,
    keyword: Option<String>,
    class: Option<String>,
    deadline_status: Option<String>,
    page: Option<u32>,
    page_size: Option<u32>,
) -> Result<RawJson<String>, AppError> {
    let page = page.unwrap_or(1).max(1);
    let page_size = page_size.unwrap_or(20).min(100).max(1);
    let offset = (page - 1) * page_size;

    let conn = pool.get()?;
    let mut conditions: Vec<String> = vec![];
    let mut params: Vec<String> = vec![];

    if let Some(kg_id) = &user.kindergarten_id {
        conditions.push("pr.kindergarten_id = ?".to_string());
        params.push(kg_id.clone());
    }

    if let Some(s) = status {
        if !s.is_empty() {
            let parts: Vec<&str> = s.split(',').filter(|p| !p.is_empty()).collect();
            if !parts.is_empty() {
                let placeholders: Vec<String> = parts.iter().map(|_| "?".to_string()).collect();
                conditions.push(format!("pr.status IN ({})", placeholders.join(",")));
                for p in parts {
                    params.push(p.to_string());
                }
            }
        }
    }

    if let Some(pt) = pickup_type {
        if !pt.is_empty() {
            conditions.push("pr.pickup_type = ?".to_string());
            params.push(pt);
        }
    }

    if let Some(ds) = pickup_date_start {
        if !ds.is_empty() {
            conditions.push("pr.pickup_date >= ?".to_string());
            params.push(ds);
        }
    }
    if let Some(de) = pickup_date_end {
        if !de.is_empty() {
            conditions.push("pr.pickup_date <= ?".to_string());
            params.push(de);
        }
    }

    if let Some(c) = class {
        if !c.is_empty() {
            conditions.push("c.class = ?".to_string());
            params.push(c);
        }
    }

    if let Some(kw) = keyword {
        if !kw.is_empty() {
            conditions.push("(pr.record_no LIKE ? OR c.name LIKE ? OR pr.actual_pickup_person LIKE ?)".to_string());
            params.push(format!("%{}%", kw));
            params.push(format!("%{}%", kw));
            params.push(format!("%{}%", kw));
        }
    }

    if let Some(ds) = deadline_status {
        if !ds.is_empty() {
            let now_str = Utc::now().format("%Y-%m-%d %H:%M:%S").to_string();
            let approaching_str = (Utc::now() + chrono::Duration::hours(24)).format("%Y-%m-%d %H:%M:%S").to_string();
            match ds.as_str() {
                "overdue" => {
                    conditions.push("pr.deadline IS NOT NULL AND pr.deadline <= ?".to_string());
                    params.push(now_str);
                }
                "approaching" => {
                    conditions.push("pr.deadline IS NOT NULL AND pr.deadline > ? AND pr.deadline <= ?".to_string());
                    params.push(now_str);
                    params.push(approaching_str);
                }
                "normal" => {
                    conditions.push("(pr.deadline IS NULL OR pr.deadline > ?)".to_string());
                    params.push(approaching_str);
                }
                _ => {}
            }
        }
    }

    let where_sql = if conditions.is_empty() {
        "".to_string()
    } else {
        format!("WHERE {}", conditions.join(" AND "))
    };

    let count_sql = format!(
        "SELECT COUNT(*) FROM pickup_records pr LEFT JOIN children c ON pr.child_id = c.id {}",
        where_sql
    );
    let total: i64 = conn.query_row(&count_sql, rusqlite::params_from_iter(params.iter()), |r| r.get(0))?;

    let list_sql = format!(
        "SELECT pr.id, pr.record_no, pr.child_id, c.name, c.class, pr.kindergarten_id, k.name,
         pr.pickup_date, pr.pickup_type, pr.authorized_person_id, ap.name,
         pr.actual_pickup_person, pr.actual_pickup_phone, pr.actual_pickup_relationship,
         pr.authorization_evidence, pr.pickup_time, pr.confirm_time,
         pr.status, pr.current_handler_role, pr.current_handler_id, u.real_name,
         pr.deadline, pr.head_teacher_record, pr.health_teacher_record,
         pr.version, pr.created_by, cr.real_name, pr.created_at, pr.updated_at
         FROM pickup_records pr
         LEFT JOIN children c ON pr.child_id = c.id
         LEFT JOIN kindergartens k ON pr.kindergarten_id = k.id
         LEFT JOIN authorized_persons ap ON pr.authorized_person_id = ap.id
         LEFT JOIN users u ON pr.current_handler_id = u.id
         LEFT JOIN users cr ON pr.created_by = cr.id
         {}
         ORDER BY pr.created_at DESC, pr.record_no DESC
         LIMIT ? OFFSET ?",
        where_sql
    );
    let mut all_params: Vec<Box<dyn rusqlite::ToSql>> = params.iter().map(|s| Box::new(s.clone()) as Box<dyn rusqlite::ToSql>).collect();
    all_params.push(Box::new(page_size as i64));
    all_params.push(Box::new(offset as i64));

    let mut stmt = conn.prepare(&list_sql)?;
    let rows = stmt.query_map(rusqlite::params_from_iter(all_params.iter().map(|p| &**p)), |row| {
        let deadline: Option<String> = row.get(20)?;
        let status: String = row.get(17)?;
        let deadline_status = get_deadline_status(&deadline);
        Ok(serde_json::json!({
            "id": row.get::<_, String>(0)?,
            "record_no": row.get::<_, String>(1)?,
            "child_id": row.get::<_, String>(2)?,
            "child_name": row.get::<_, Option<String>>(3)?,
            "child_class": row.get::<_, Option<String>>(4)?,
            "kindergarten_id": row.get::<_, String>(5)?,
            "kindergarten_name": row.get::<_, Option<String>>(6)?,
            "pickup_date": row.get::<_, String>(7)?,
            "pickup_type": row.get::<_, String>(8)?,
            "authorized_person_id": row.get::<_, Option<String>>(9)?,
            "authorized_person_name": row.get::<_, Option<String>>(10)?,
            "actual_pickup_person": row.get::<_, Option<String>>(11)?,
            "actual_pickup_phone": row.get::<_, Option<String>>(12)?,
            "actual_pickup_relationship": row.get::<_, Option<String>>(13)?,
            "authorization_evidence": row.get::<_, Option<String>>(14)?,
            "pickup_time": row.get::<_, Option<String>>(15)?,
            "confirm_time": row.get::<_, Option<String>>(16)?,
            "status": status,
            "status_name": status_name(&status),
            "current_handler_role": row.get::<_, Option<String>>(18)?,
            "current_handler_id": row.get::<_, Option<String>>(19)?,
            "current_handler_name": row.get::<_, Option<String>>(21)?,
            "deadline": deadline,
            "deadline_status": deadline_status,
            "head_teacher_record": row.get::<_, Option<String>>(22)?,
            "health_teacher_record": row.get::<_, Option<String>>(23)?,
            "version": row.get::<_, i32>(24)?,
            "created_by": row.get::<_, String>(25)?,
            "created_by_name": row.get::<_, Option<String>>(26)?,
            "created_at": row.get::<_, String>(27)?,
            "updated_at": row.get::<_, String>(28)?,
        }))
    })?;
    let list: Vec<serde_json::Value> = rows.filter_map(|r| r.ok()).collect();

    Ok(raw_ok(serde_json::json!({
        "list": list,
        "total": total,
        "page": page,
        "page_size": page_size,
    })))
}

#[get("/pickup-records/<id>")]
fn get_record_detail(_user: CurrentUser, pool: &State<DbPool>, id: String) -> Result<RawJson<String>, AppError> {
    let conn = pool.get()?;
    let row = conn.query_row(
        "SELECT pr.id, pr.record_no, pr.child_id, c.name, c.class, c.head_teacher, c.health_teacher, pr.kindergarten_id, k.name,
         pr.pickup_date, pr.pickup_type, pr.authorized_person_id, ap.name,
         pr.actual_pickup_person, pr.actual_pickup_phone, pr.actual_pickup_relationship,
         pr.authorization_evidence, pr.pickup_time, pr.confirm_time,
         pr.status, pr.current_handler_role, pr.current_handler_id, u.real_name,
         pr.deadline, pr.head_teacher_record, pr.health_teacher_record,
         pr.version, pr.created_by, cr.real_name, pr.created_at, pr.updated_at
         FROM pickup_records pr
         LEFT JOIN children c ON pr.child_id = c.id
         LEFT JOIN kindergartens k ON pr.kindergarten_id = k.id
         LEFT JOIN authorized_persons ap ON pr.authorized_person_id = ap.id
         LEFT JOIN users u ON pr.current_handler_id = u.id
         LEFT JOIN users cr ON pr.created_by = cr.id
         WHERE pr.id = ?1",
        [&id],
        |row| {
            let deadline: Option<String> = row.get(23)?;
            let status: String = row.get(19)?;
            Ok(serde_json::json!({
                "id": row.get::<_, String>(0)?,
                "record_no": row.get::<_, String>(1)?,
                "child_id": row.get::<_, String>(2)?,
                "child_name": row.get::<_, Option<String>>(3)?,
                "child_class": row.get::<_, Option<String>>(4)?,
                "child_head_teacher": row.get::<_, Option<String>>(5)?,
                "child_health_teacher": row.get::<_, Option<String>>(6)?,
                "kindergarten_id": row.get::<_, String>(7)?,
                "kindergarten_name": row.get::<_, Option<String>>(8)?,
                "pickup_date": row.get::<_, String>(9)?,
                "pickup_type": row.get::<_, String>(10)?,
                "authorized_person_id": row.get::<_, Option<String>>(11)?,
                "authorized_person_name": row.get::<_, Option<String>>(12)?,
                "actual_pickup_person": row.get::<_, Option<String>>(13)?,
                "actual_pickup_phone": row.get::<_, Option<String>>(14)?,
                "actual_pickup_relationship": row.get::<_, Option<String>>(15)?,
                "authorization_evidence": row.get::<_, Option<String>>(16)?,
                "pickup_time": row.get::<_, Option<String>>(17)?,
                "confirm_time": row.get::<_, Option<String>>(18)?,
                "status": status,
                "status_name": status_name(&status),
                "current_handler_role": row.get::<_, Option<String>>(20)?,
                "current_handler_id": row.get::<_, Option<String>>(21)?,
                "current_handler_name": row.get::<_, Option<String>>(22)?,
                "deadline": deadline,
                "deadline_status": get_deadline_status(&deadline),
                "head_teacher_record": row.get::<_, Option<String>>(24)?,
                "health_teacher_record": row.get::<_, Option<String>>(25)?,
                "version": row.get::<_, i32>(26)?,
                "created_by": row.get::<_, String>(27)?,
                "created_by_name": row.get::<_, Option<String>>(28)?,
                "created_at": row.get::<_, String>(29)?,
                "updated_at": row.get::<_, String>(30)?,
            }))
        },
    )?;

    let mut stmt = conn.prepare("SELECT id, file_name, file_type, file_size, file_url, uploaded_by, upload_time, category FROM attachments WHERE pickup_record_id = ?1 ORDER BY upload_time")?;
    let attachments: Vec<serde_json::Value> = stmt.query_map([&id], |r| {
        Ok(serde_json::json!({
            "id": r.get::<_, String>(0)?,
            "file_name": r.get::<_, String>(1)?,
            "file_type": r.get::<_, Option<String>>(2)?,
            "file_size": r.get::<_, Option<i64>>(3)?,
            "file_url": r.get::<_, String>(4)?,
            "uploaded_by": r.get::<_, String>(5)?,
            "upload_time": r.get::<_, String>(6)?,
            "category": r.get::<_, Option<String>>(7)?,
        }))
    })?.filter_map(|r| r.ok()).collect();

    let mut stmt2 = conn.prepare(
        "SELECT pr.id, pr.action, pr.from_status, pr.to_status, pr.handler_id, pr.handler_role, pr.handler_name,
         pr.processing_time, pr.opinion, pr.evidence_required, pr.evidence_provided, pr.version_before, pr.version_after
         FROM processing_records pr WHERE pr.pickup_record_id = ?1 ORDER BY pr.processing_time, pr.id",
    )?;
    let processing: Vec<serde_json::Value> = stmt2.query_map([&id], |r| {
        let from: Option<String> = r.get(2)?;
        let to: String = r.get(3)?;
        let hr: String = r.get(5)?;
        let act: String = r.get(1)?;
        Ok(serde_json::json!({
            "id": r.get::<_, String>(0)?,
            "action": act,
            "action_name": action_name(&act),
            "from_status": from,
            "from_status_name": from.as_ref().map(|s| status_name(s)),
            "to_status": to,
            "to_status_name": status_name(&to),
            "handler_id": r.get::<_, String>(4)?,
            "handler_role": hr,
            "handler_role_name": role_name(&hr),
            "handler_name": r.get::<_, String>(6)?,
            "processing_time": r.get::<_, String>(7)?,
            "opinion": r.get::<_, String>(8)?,
            "evidence_required": r.get::<_, Option<String>>(9)?,
            "evidence_provided": r.get::<_, Option<String>>(10)?,
            "version_before": r.get::<_, Option<i32>>(11)?,
            "version_after": r.get::<_, i32>(12)?,
        }))
    })?.filter_map(|r| r.ok()).collect();

    let mut stmt3 = conn.prepare(
        "SELECT ar.id, ar.remark, ar.remark_type, ar.created_by, u.real_name, ar.created_at
         FROM audit_remarks ar LEFT JOIN users u ON ar.created_by = u.id WHERE ar.pickup_record_id = ?1 ORDER BY ar.created_at",
    )?;
    let remarks: Vec<serde_json::Value> = stmt3.query_map([&id], |r| {
        Ok(serde_json::json!({
            "id": r.get::<_, String>(0)?,
            "remark": r.get::<_, String>(1)?,
            "remark_type": r.get::<_, String>(2)?,
            "created_by": r.get::<_, Option<String>>(3)?,
            "created_by_name": r.get::<_, Option<String>>(4)?,
            "created_at": r.get::<_, String>(5)?,
        }))
    })?.filter_map(|r| r.ok()).collect();

    let mut stmt4 = conn.prepare(
        "SELECT ar.id, ar.reason_type, ar.description, ar.reported_by, ru.real_name, ar.reported_time,
         ar.resolved, ar.resolved_by, su.real_name, ar.resolved_time, ar.resolution_note
         FROM abnormal_reasons ar LEFT JOIN users ru ON ar.reported_by = ru.id
         LEFT JOIN users su ON ar.resolved_by = su.id WHERE ar.pickup_record_id = ?1 ORDER BY ar.reported_time",
    )?;
    let abnormals: Vec<serde_json::Value> = stmt4.query_map([&id], |r| {
        let rt: String = r.get(1)?;
        let resolved: i32 = r.get(6)?;
        Ok(serde_json::json!({
            "id": r.get::<_, String>(0)?,
            "reason_type": rt,
            "reason_type_name": abnormal_reason_type_name(&rt),
            "description": r.get::<_, String>(2)?,
            "reported_by": r.get::<_, String>(3)?,
            "reported_by_name": r.get::<_, Option<String>>(4)?,
            "reported_time": r.get::<_, String>(5)?,
            "resolved": resolved != 0,
            "resolved_by": r.get::<_, Option<String>>(7)?,
            "resolved_by_name": r.get::<_, Option<String>>(8)?,
            "resolved_time": r.get::<_, Option<String>>(9)?,
            "resolution_note": r.get::<_, Option<String>>(10)?,
        }))
    })?.filter_map(|r| r.ok()).collect();

    Ok(raw_ok(serde_json::json!({
        "record": row,
        "attachments": attachments,
        "processing_records": processing,
        "audit_remarks": remarks,
        "abnormal_reasons": abnormals,
    })))
}

#[post("/pickup-records", format = "application/json", data = "<req>")]
fn create_record(user: CurrentUser, pool: &State<DbPool>, req: Json<CreatePickupRecordRequest>) -> Result<RawJson<String>, AppError> {
    require_role(&user, &[ROLE_REGISTRAR], "创建接送记录")?;

    let conn = pool.get()?;
    let tx = conn.unchecked_transaction()?;

    let child: (String, String) = tx.query_row(
        "SELECT kindergarten_id, name FROM children WHERE id = ?1",
        [&req.child_id],
        |r| Ok((r.get(0)?, r.get(1)?)),
    ).map_err(|_| AppError::ValidationError(format!("儿童不存在: {}", req.child_id)))?;

    let kindergarten_id = child.0;
    if let Some(user_kg) = &user.kindergarten_id {
        if user_kg != &kindergarten_id {
            return Err(AppError::PermissionDenied {
                current_role: role_name(&user.role).to_string(),
                action: "创建该幼儿园接送记录".to_string(),
                required_roles: format!("本园{}", role_name(ROLE_REGISTRAR)),
            });
        }
    }

    if req.pickup_type != "入园" && req.pickup_type != "离园" {
        return Err(AppError::ValidationError(format!("接送类型无效: {}", req.pickup_type)));
    }

    let record_id = new_id();
    let record_no = generate_record_no("CS");
    let deadline = calculate_deadline(48);

    tx.execute(
        "INSERT INTO pickup_records (id, record_no, child_id, kindergarten_id, pickup_date, pickup_type,
         authorized_person_id, actual_pickup_person, actual_pickup_phone, actual_pickup_relationship,
         authorization_evidence, pickup_time, status, current_handler_role, current_handler_id, deadline, version, created_by)
         VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,'pending_review',?13,NULL,?14,1,?15)",
        rusqlite::params![
            record_id, record_no, req.child_id, kindergarten_id, req.pickup_date, req.pickup_type,
            req.authorized_person_id, req.actual_pickup_person, req.actual_pickup_phone, req.actual_pickup_relationship,
            req.authorization_evidence, req.pickup_time,
            ROLE_AUDITOR_SUPERVISOR,
            deadline, user.id,
        ],
    )?;

    add_processing_record(
        &tx, &record_id, "create", None, "pending_review", &user,
        "登记员创建接送记录，待接送审核主管审核",
        None, None, None, 1,
    )?;
    add_audit_remark(&tx, &record_id, "系统自动创建，流程进入待审核阶段", "system", None)?;

    if let Some(ap_id) = &req.authorized_person_id {
        if let (Some(name), Some(rel), Some(phone)) = (
            req.actual_pickup_person.as_ref(),
            req.actual_pickup_relationship.as_ref(),
            req.actual_pickup_phone.as_ref(),
        ) {
            let authorized: (String, String, String) = tx.query_row(
                "SELECT name, relationship, phone FROM authorized_persons WHERE id = ?1",
                [ap_id],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
            ).unwrap_or_default();
            if &authorized.0 != name || &authorized.1 != rel || &authorized.2 != phone {
                add_audit_remark(&tx, &record_id, &format!("提示：实际接送人与授权信息不一致，需重点审核（授权：{}/{}，实际：{}/{}）", authorized.0, authorized.1, name, rel), "system", None)?;
            }
        }
    }

    tx.commit()?;
    Ok(raw_ok(serde_json::json!({ "id": record_id, "record_no": record_no })))
}

#[post("/pickup-records/<id>/submit", format = "application/json", data = "<req>")]
fn submit_record(user: CurrentUser, pool: &State<DbPool>, id: String, req: Json<ReviewRecordRequest>) -> Result<RawJson<String>, AppError> {
    require_role(&user, &[ROLE_REGISTRAR], "提交接送记录")?;
    let conn = pool.get()?;
    let tx = conn.unchecked_transaction()?;

    check_kindergarten_access(&tx, &id, &user, "提交补正")?;
    check_handler_matches(&tx, &id, &user, "提交补正")?;
    let current = check_status_allowed(&tx, &id, &["returned_for_correction"], "提交补正")?;
    let submitted_version = req.version.unwrap_or(1);
    let cur_ver = check_version(&tx, &id, submitted_version)?;
    check_deadline(&tx, &id)?;

    let deadline = calculate_deadline(24);
    let new_ver = cur_ver + 1;
    update_status_and_version(&tx, &id, "pending_review", new_ver, Some(("deadline", &deadline as &dyn rusqlite::ToSql)))?;
    tx.execute("UPDATE pickup_records SET current_handler_role = ?1, current_handler_id = NULL WHERE id = ?2",
        rusqlite::params![ROLE_AUDITOR_SUPERVISOR, id])?;

    add_processing_record(&tx, &id, "resubmit", Some(&current), "pending_review", &user,
        &req.opinion, None, req.evidence.as_deref(), Some(cur_ver), new_ver)?;
    add_audit_remark(&tx, &id, &format!("登记员补正后重新提交审核：{}", req.opinion), "manual", Some(&user.id))?;

    tx.commit()?;
    Ok(raw_msg("提交审核成功"))
}

#[post("/pickup-records/batch-submit", format = "application/json", data = "<req>")]
fn batch_submit_records(user: CurrentUser, pool: &State<DbPool>, req: Json<BatchSubmitRequest>) -> Result<RawJson<String>, AppError> {
    require_role(&user, &[ROLE_REGISTRAR], "批量提交补正")?;
    let conn = pool.get()?;
    let record_ids = req.record_ids.clone().unwrap_or_default();
    let version_map = req.version_map.clone().unwrap_or_default();

    let batch_no = generate_record_no("BS");
    let batch_id = new_id();
    let total = record_ids.len().max(1) as i32;
    let mut success_count = 0;
    let mut fail_count = 0;
    let mut results: Vec<serde_json::Value> = vec![];

    conn.execute(
        "INSERT INTO batch_operations (id, batch_no, operation_type, total_count, operator_id, operator_role) VALUES (?1,?2,'batch_submit',?3,?4,?5)",
        rusqlite::params![batch_id, batch_no, total, user.id, user.role],
    )?;

    if record_ids.is_empty() {
        fail_count += 1;
        let reason = "[MISSING_PARAMS] 未选择记录：请至少选择一条要提交补正的记录".to_string();
        conn.execute("INSERT INTO batch_results VALUES (?1,?2,?3,?4,0,?5)",
            rusqlite::params![new_id(), batch_id, "batch-input", "(未选记录)", reason])?;
        results.push(serde_json::json!({"record_no": "(未选记录)", "success": false, "reason": reason}));
        conn.execute("UPDATE batch_operations SET success_count=?1, fail_count=?2 WHERE id=?3",
            rusqlite::params![success_count, fail_count, batch_id])?;
        return Ok(raw_ok(serde_json::json!({
            "batch_no": batch_no,
            "total": total,
            "success": success_count,
            "fail": fail_count,
            "results": results,
        })));
    }

    for rid in &record_ids {
        if version_map.is_empty() {
            fail_count += 1;
            let (rno, cur_ver) = conn.query_row::<(String, i32), _, _>(
                "SELECT record_no, version FROM pickup_records WHERE id = ?1",
                [rid], |r| Ok((r.get(0)?, r.get(1)?))
            ).unwrap_or_else(|_| (rid.clone(), -1));
            let reason = if cur_ver == -1 {
                format!("[NOT_FOUND] 记录不存在，同时请求 version_map 为空：请刷新页面后带版本号重新提交")
            } else {
                format!("[MISSING_VERSION] 请求 version_map 为空：当前版本={}，请刷新页面后带完整版本号重新提交", cur_ver)
            };
            insert_failed_processing_remark(&conn, rid, "批量提交补正", &user, "MISSING_VERSION", &reason);
            conn.execute("INSERT INTO batch_results VALUES (?1,?2,?3,?4,0,?5)",
                rusqlite::params![new_id(), batch_id, rid, rno, reason])?;
            results.push(serde_json::json!({"record_no": rno, "success": false, "reason": reason}));
            continue;
        }

        let submitted_ver = match version_map.get(rid).copied() {
            Some(v) => v,
            None => {
                fail_count += 1;
                let (rno, cur_ver) = conn.query_row::<(String, i32), _, _>(
                    "SELECT record_no, version FROM pickup_records WHERE id = ?1",
                    [rid], |r| Ok((r.get(0)?, r.get(1)?))
                ).unwrap_or_else(|_| (rid.clone(), -1));
                let r = if cur_ver == -1 {
                    format!("[NOT_FOUND] 记录不存在，且未在 version_map 中提供其版本号")
                } else {
                    format!("[MISSING_VERSION] 未提供该记录版本号：当前版本={}，请刷新页面后携带完整版本号重新提交", cur_ver)
                };
                insert_failed_processing_remark(&conn, rid, "批量提交补正", &user, "MISSING_VERSION", &r);
                conn.execute("INSERT INTO batch_results VALUES (?1,?2,?3,?4,0,?5)",
                    rusqlite::params![new_id(), batch_id, rid, rno, r])?;
                results.push(serde_json::json!({"record_no": rno, "success": false, "reason": r}));
                continue;
            }
        };

        let (record_no, cur_status, cur_ver): (String, String, i32) = match conn.query_row(
            "SELECT record_no, status, version FROM pickup_records WHERE id = ?1",
            [rid],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        ) {
            Ok(v) => v,
            Err(_) => {
                fail_count += 1;
                let reason = "[NOT_FOUND] 记录不存在".to_string();
                conn.execute("INSERT INTO batch_results VALUES (?1,?2,?3,?4,0,?5)",
                    rusqlite::params![new_id(), batch_id, rid, "(未知)", reason])?;
                results.push(serde_json::json!({"record_no": "(未知)", "success": false, "reason": reason}));
                continue;
            }
        };

        if submitted_ver != cur_ver {
            fail_count += 1;
            let reason = format!("[VERSION_CONFLICT] 版本冲突：当前版本={}，提交版本={}，请刷新页面重试", cur_ver, submitted_ver);
            insert_failed_processing_remark(&conn, rid, "批量提交补正", &user, "VERSION_CONFLICT", &reason);
            conn.execute("INSERT INTO batch_results VALUES (?1,?2,?3,?4,0,?5)",
                rusqlite::params![new_id(), batch_id, rid, record_no, reason])?;
            results.push(serde_json::json!({"record_no": record_no, "success": false, "reason": reason}));
            continue;
        }

        if let Err(e) = check_kindergarten_access(&conn, rid, &user, "批量提交补正") {
            fail_count += 1;
            let reason = format!("[{}] {}", e.code(), e);
            insert_failed_processing_remark(&conn, rid, "批量提交补正", &user, e.code(), &e.to_string());
            conn.execute("INSERT INTO batch_results VALUES (?1,?2,?3,?4,0,?5)",
                rusqlite::params![new_id(), batch_id, rid, record_no, reason])?;
            results.push(serde_json::json!({"record_no": record_no, "success": false, "reason": reason}));
            continue;
        }

        if let Err(e) = check_handler_matches(&conn, rid, &user, "批量提交补正") {
            fail_count += 1;
            let reason = format!("[{}] {}", e.code(), e);
            insert_failed_processing_remark(&conn, rid, "批量提交补正", &user, e.code(), &e.to_string());
            conn.execute("INSERT INTO batch_results VALUES (?1,?2,?3,?4,0,?5)",
                rusqlite::params![new_id(), batch_id, rid, record_no, reason])?;
            results.push(serde_json::json!({"record_no": record_no, "success": false, "reason": reason}));
            continue;
        }

        if cur_status != "returned_for_correction" {
            fail_count += 1;
            let reason = format!("[STATUS_CONFLICT] 状态冲突：当前状态[{}]不允许提交，仅允许[退回补正]", status_name(&cur_status));
            insert_failed_processing_remark(&conn, rid, "批量提交补正", &user, "STATUS_CONFLICT", &reason);
            conn.execute("INSERT INTO batch_results VALUES (?1,?2,?3,?4,0,?5)",
                rusqlite::params![new_id(), batch_id, rid, record_no, reason])?;
            results.push(serde_json::json!({"record_no": record_no, "success": false, "reason": reason}));
            continue;
        }

        if let Err(e) = check_deadline(&conn, rid) {
            fail_count += 1;
            let reason = format!("[{}] {}", e.code(), e);
            insert_failed_processing_remark(&conn, rid, "批量提交补正", &user, e.code(), &e.to_string());
            conn.execute("INSERT INTO batch_results VALUES (?1,?2,?3,?4,0,?5)",
                rusqlite::params![new_id(), batch_id, rid, record_no, reason])?;
            results.push(serde_json::json!({"record_no": record_no, "success": false, "reason": reason}));
            continue;
        }

        let new_ver = cur_ver + 1;
        let deadline = calculate_deadline(48);
        conn.execute(
            "UPDATE pickup_records SET status='pending_review', version=?1, current_handler_role='auditor_supervisor', current_handler_id=NULL, deadline=?2, updated_at=datetime('now') WHERE id=?3",
            rusqlite::params![new_ver, deadline, rid],
        )?;
        add_processing_record(&conn, rid, "batch_submit", Some(&cur_status), "pending_review", &user,
            &req.opinion, None, None, Some(cur_ver), new_ver)?;
        add_audit_remark(&conn, rid, &format!("登记员批量补正提交：{}", req.opinion), "manual", Some(&user.id))?;

        success_count += 1;
        let success_reason = format!("补正提交成功，版本{}→{}，待审核主管审核", cur_ver, new_ver);
        conn.execute("INSERT INTO batch_results VALUES (?1,?2,?3,?4,1,?5)",
            rusqlite::params![new_id(), batch_id, rid, record_no, success_reason])?;
        results.push(serde_json::json!({"record_no": record_no, "success": true, "reason": success_reason}));
    }

    conn.execute("UPDATE batch_operations SET success_count=?1, fail_count=?2 WHERE id=?3",
        rusqlite::params![success_count, fail_count, batch_id])?;

    Ok(raw_ok(serde_json::json!({
        "batch_no": batch_no,
        "total": total,
        "success": success_count,
        "fail": fail_count,
        "results": results,
    })))
}

#[post("/pickup-records/review", format = "application/json", data = "<req>")]
fn review_records(user: CurrentUser, pool: &State<DbPool>, req: Json<ReviewRecordRequest>) -> Result<RawJson<String>, AppError> {
    require_role(&user, &[ROLE_AUDITOR_SUPERVISOR], "审核接送记录")?;
    let conn = pool.get()?;
    let record_ids = req.record_ids.clone().unwrap_or_default();
    let version_map = req.version_map.clone().unwrap_or_default();
    let op_type = if req.pass { "review_pass" } else { "return_correction" };

    let batch_no = generate_record_no("PP");
    let batch_id = new_id();
    let total = record_ids.len().max(1) as i32;
    let mut success_count = 0;
    let mut fail_count = 0;
    let mut results: Vec<serde_json::Value> = vec![];

    conn.execute(
        "INSERT INTO batch_operations (id, batch_no, operation_type, total_count, operator_id, operator_role) VALUES (?1,?2,?3,?4,?5,?6)",
        rusqlite::params![batch_id, batch_no, op_type, total, user.id, user.role],
    )?;

    if record_ids.is_empty() {
        fail_count += 1;
        let reason = format!("[MISSING_PARAMS] 未选择记录：请至少选择一条要{}的记录", if req.pass { "审核通过" } else { "退回补正" });
        conn.execute("INSERT INTO batch_results VALUES (?1,?2,?3,?4,0,?5)",
            rusqlite::params![new_id(), batch_id, "batch-input", "(未选记录)", reason])?;
        results.push(serde_json::json!({"record_no": "(未选记录)", "success": false, "reason": reason}));
        conn.execute("UPDATE batch_operations SET success_count=?1, fail_count=?2 WHERE id=?3",
            rusqlite::params![success_count, fail_count, batch_id])?;
        return Ok(raw_ok(serde_json::json!({
            "batch_no": batch_no,
            "total": total,
            "success": success_count,
            "fail": fail_count,
            "results": results,
        })));
    }

    let action_label = if req.pass { "审核通过" } else { "退回补正" };

    for rid in &record_ids {
        if version_map.is_empty() {
            fail_count += 1;
            let (rno, cur_ver) = conn.query_row::<(String, i32), _, _>(
                "SELECT record_no, version FROM pickup_records WHERE id = ?1",
                [rid], |r| Ok((r.get(0)?, r.get(1)?))
            ).unwrap_or_else(|_| (rid.clone(), -1));
            let reason = if cur_ver == -1 {
                format!("[NOT_FOUND] 记录不存在，且请求 version_map 为空")
            } else {
                format!("[MISSING_VERSION] 请求 version_map 为空：当前版本={}，请刷新页面后携带完整版本号重新提交", cur_ver)
            };
            insert_failed_processing_remark(&conn, rid, action_label, &user, "MISSING_VERSION", &reason);
            conn.execute("INSERT INTO batch_results VALUES (?1,?2,?3,?4,0,?5)",
                rusqlite::params![new_id(), batch_id, rid, rno, reason])?;
            results.push(serde_json::json!({"record_no": rno, "success": false, "reason": reason}));
            continue;
        }

        let (record_no, cur_status, confirm_time, cur_ver): (String, String, Option<String>, i32) = match conn.query_row(
            "SELECT record_no, status, confirm_time, version FROM pickup_records WHERE id = ?1",
            [rid],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
        ) {
            Ok(v) => v,
            Err(_) => {
                fail_count += 1;
                let r = "[NOT_FOUND] 记录不存在".to_string();
                conn.execute(
                    "INSERT INTO batch_results (id, batch_operation_id, pickup_record_id, record_no, success, reason) VALUES (?1,?2,?3,?4,0,?5)",
                    rusqlite::params![new_id(), batch_id, rid, "(未知)", r],
                )?;
                results.push(serde_json::json!({"record_no": "(未知)", "success": false, "reason": r}));
                continue;
            }
        };

        let submitted_ver = match version_map.get(rid).copied().or(req.version) {
            Some(v) => v,
            None => {
                fail_count += 1;
                let r = format!("[MISSING_VERSION] 未提供该记录版本号：当前版本={}，请刷新页面后携带完整版本号重新提交", cur_ver);
                insert_failed_processing_remark(&conn, rid, action_label, &user, "MISSING_VERSION", &r);
                conn.execute(
                    "INSERT INTO batch_results (id, batch_operation_id, pickup_record_id, record_no, success, reason) VALUES (?1,?2,?3,?4,0,?5)",
                    rusqlite::params![new_id(), batch_id, rid, record_no, r],
                )?;
                results.push(serde_json::json!({"record_no": record_no, "success": false, "reason": r}));
                continue;
            }
        };
        if submitted_ver != cur_ver {
            fail_count += 1;
            let reason = format!("[VERSION_CONFLICT] 版本冲突：当前版本={}，提交版本={}，请刷新页面重试", cur_ver, submitted_ver);
            insert_failed_processing_remark(&conn, &rid, action_label, &user, "VERSION_CONFLICT", &reason);
            conn.execute(
                "INSERT INTO batch_results (id, batch_operation_id, pickup_record_id, record_no, success, reason) VALUES (?1,?2,?3,?4,0,?5)",
                rusqlite::params![new_id(), batch_id, rid, record_no, reason],
            )?;
            results.push(serde_json::json!({"record_no": record_no, "success": false, "reason": reason}));
            continue;
        }

        if let Err(e) = check_kindergarten_access(&conn, &rid, &user, action_label) {
            fail_count += 1;
            let reason = format!("[{}] {}", e.code(), e);
            insert_failed_processing_remark(&conn, &rid, action_label, &user, e.code(), &e.to_string());
            conn.execute(
                "INSERT INTO batch_results (id, batch_operation_id, pickup_record_id, record_no, success, reason) VALUES (?1,?2,?3,?4,0,?5)",
                rusqlite::params![new_id(), batch_id, rid, record_no, reason],
            )?;
            results.push(serde_json::json!({"record_no": record_no, "success": false, "reason": reason}));
            continue;
        }

        if let Err(e) = check_handler_matches(&conn, &rid, &user, action_label) {
            fail_count += 1;
            let reason = format!("[{}] {}", e.code(), e);
            insert_failed_processing_remark(&conn, &rid, action_label, &user, e.code(), &e.to_string());
            conn.execute(
                "INSERT INTO batch_results (id, batch_operation_id, pickup_record_id, record_no, success, reason) VALUES (?1,?2,?3,?4,0,?5)",
                rusqlite::params![new_id(), batch_id, rid, record_no, reason],
            )?;
            results.push(serde_json::json!({"record_no": record_no, "success": false, "reason": reason}));
            continue;
        }

        if let Err(e) = check_deadline(&conn, &rid) {
            fail_count += 1;
            let reason = format!("[{}] {}", e.code(), e);
            insert_failed_processing_remark(&conn, &rid, action_label, &user, e.code(), &e.to_string());
            conn.execute(
                "INSERT INTO batch_results (id, batch_operation_id, pickup_record_id, record_no, success, reason) VALUES (?1,?2,?3,?4,0,?5)",
                rusqlite::params![new_id(), batch_id, rid, record_no, reason],
            )?;
            results.push(serde_json::json!({"record_no": record_no, "success": false, "reason": reason}));
            continue;
        }

        let allowed = ["pending_review"];
        if !allowed.contains(&cur_status.as_str()) {
            fail_count += 1;
            let reason = format!("[STATUS_CONFLICT] 状态冲突：当前状态[{}]不允许{}，仅允许[待审核]", status_name(&cur_status), action_label);
            insert_failed_processing_remark(&conn, &rid, action_label, &user, "STATUS_CONFLICT", &reason);
            conn.execute(
                "INSERT INTO batch_results (id, batch_operation_id, pickup_record_id, record_no, success, reason) VALUES (?1,?2,?3,?4,0,?5)",
                rusqlite::params![new_id(), batch_id, rid, record_no, reason],
            )?;
            results.push(serde_json::json!({"record_no": record_no, "success": false, "reason": reason}));
            continue;
        }

        if req.pass {
            let pickup_type: String = match conn.query_row("SELECT pickup_type FROM pickup_records WHERE id = ?1", [&rid], |r| r.get(0)) {
                Ok(v) => v, Err(_) => "".to_string(),
            };
            if pickup_type == "离园" && confirm_time.is_none() {
                fail_count += 1;
                let reason = "[DEPARTURE_CONFIRM_REQUIRED] 异常留痕回写及审核通过前，必须先完成离园确认核对".to_string();
                insert_failed_processing_remark(&conn, &rid, action_label, &user, "DEPARTURE_CONFIRM_REQUIRED", &reason);
                conn.execute(
                    "INSERT INTO batch_results (id, batch_operation_id, pickup_record_id, record_no, success, reason) VALUES (?1,?2,?3,?4,0,?5)",
                    rusqlite::params![new_id(), batch_id, rid, record_no, reason],
                )?;
                results.push(serde_json::json!({"record_no": record_no, "success": false, "reason": reason}));
                continue;
            }

            let new_ver = cur_ver + 1;
            let deadline = calculate_deadline(72);
            conn.execute(
                "UPDATE pickup_records SET status='review_passed', version=?1, current_handler_role=?2, current_handler_id=NULL, deadline=?3, updated_at=datetime('now') WHERE id=?4",
                rusqlite::params![new_ver, ROLE_KINDERGARTEN_PRINCIPAL, deadline, rid],
            )?;
            add_processing_record(&conn, &rid, "review_pass", Some(&cur_status), "review_passed", &user,
                &req.opinion, Some("授权凭证、接送人身份核验"), req.evidence.as_deref(), Some(cur_ver), new_ver)?;
            add_audit_remark(&conn, &rid, &format!("接送审核主管审核通过：{}", req.opinion), "manual", Some(&user.id))?;
        } else {
            let reason = req.return_reason.clone().unwrap_or_else(|| req.opinion.clone());
            if reason.trim().is_empty() {
                fail_count += 1;
                let r = "[VALIDATION_ERROR] 退回补正必须填写退回原因".to_string();
                insert_failed_processing_remark(&conn, &rid, action_label, &user, "VALIDATION_ERROR", &r);
                conn.execute(
                    "INSERT INTO batch_results (id, batch_operation_id, pickup_record_id, record_no, success, reason) VALUES (?1,?2,?3,?4,0,?5)",
                    rusqlite::params![new_id(), batch_id, rid, record_no, r],
                )?;
                results.push(serde_json::json!({"record_no": record_no, "success": false, "reason": r}));
                continue;
            }
            let new_ver = cur_ver + 1;
            let deadline = calculate_deadline(24);
            conn.execute(
                "UPDATE pickup_records SET status='returned_for_correction', version=?1, current_handler_role=?2, current_handler_id=created_by, deadline=?3, updated_at=datetime('now') WHERE id=?4",
                rusqlite::params![new_ver, ROLE_REGISTRAR, deadline, rid],
            )?;
            add_processing_record(&conn, &rid, "return_correction", Some(&cur_status), "returned_for_correction", &user,
                &reason, Some("补正材料要求"), None, Some(cur_ver), new_ver)?;
            add_audit_remark(&conn, &rid, &format!("审核主管退回补正：{}", reason), "manual", Some(&user.id))?;
        }

        success_count += 1;
        let success_reason = if req.pass {
            format!("审核通过，版本{}→{}，待园长复核同步", cur_ver, cur_ver + 1)
        } else {
            format!("退回补正，版本{}→{}，待登记员补正", cur_ver, cur_ver + 1)
        };
        conn.execute(
            "INSERT INTO batch_results (id, batch_operation_id, pickup_record_id, record_no, success, reason) VALUES (?1,?2,?3,?4,1,?5)",
            rusqlite::params![new_id(), batch_id, rid, record_no, success_reason],
        )?;
        results.push(serde_json::json!({"record_no": record_no, "success": true, "reason": success_reason}));
    }

    conn.execute(
        "UPDATE batch_operations SET success_count=?1, fail_count=?2 WHERE id=?3",
        rusqlite::params![success_count, fail_count, batch_id],
    )?;

    Ok(raw_ok(serde_json::json!({
        "batch_no": batch_no,
        "total": total,
        "success": success_count,
        "fail": fail_count,
        "results": results,
    })))
}

#[post("/pickup-records/<id>/confirm-departure", format = "application/json", data = "<req>")]
fn confirm_departure(user: CurrentUser, pool: &State<DbPool>, id: String, req: Json<ConfirmDepartureRequest>) -> Result<RawJson<String>, AppError> {
    require_role(&user, &[ROLE_AUDITOR_SUPERVISOR], "离园确认")?;
    let conn = pool.get()?;
    let tx = conn.unchecked_transaction()?;

    check_kindergarten_access(&tx, &id, &user, "离园确认")?;
    let cur_status = check_status_allowed(&tx, &id, &["pending_review", "review_passed"], "离园确认")?;
    check_deadline(&tx, &id)?;
    let pickup_type: String = tx.query_row("SELECT pickup_type FROM pickup_records WHERE id = ?1", [&id], |r| r.get(0))?;
    if pickup_type != "离园" {
        return Err(AppError::BusinessValidation(format!("接送类型为[{}]，无需离园确认", pickup_type)));
    }
    let cur_ver = check_version(&tx, &id, req.version)?;
    let new_ver = cur_ver + 1;

    tx.execute(
        "UPDATE pickup_records SET confirm_time=?1, version=?2, updated_at=datetime('now') WHERE id=?3",
        rusqlite::params![req.confirm_time, new_ver, id],
    )?;

    add_processing_record(&tx, &id, "confirm_departure", Some(&cur_status), &cur_status, &user,
        &req.opinion, Some("离园确认签字/时间"), req.evidence.as_deref(), Some(cur_ver), new_ver)?;
    add_audit_remark(&tx, &id, &format!("离园确认完成，确认时间：{}，意见：{}", req.confirm_time, req.opinion), "manual", Some(&user.id))?;

    tx.commit()?;
    Ok(raw_msg("离园确认完成"))
}

#[post("/pickup-records/<id>/abnormal-trace", format = "application/json", data = "<req>")]
fn abnormal_trace(user: CurrentUser, pool: &State<DbPool>, id: String, req: Json<AbnormalTraceRequest>) -> Result<RawJson<String>, AppError> {
    require_role(&user, &[ROLE_AUDITOR_SUPERVISOR], "异常留痕")?;
    let conn = pool.get()?;
    let tx = conn.unchecked_transaction()?;

    check_kindergarten_access(&tx, &id, &user, "异常留痕")?;
    let cur_status = check_status_allowed(&tx, &id, &["pending_review", "review_passed"], "异常留痕")?;
    check_deadline(&tx, &id)?;
    let pickup_type: String = tx.query_row("SELECT pickup_type FROM pickup_records WHERE id = ?1", [&id], |r| r.get(0))?;
    if pickup_type == "离园" {
        let confirm_time: Option<String> = tx.query_row("SELECT confirm_time FROM pickup_records WHERE id = ?1", [&id], |r| r.get(0))?;
        if confirm_time.is_none() {
            return Err(AppError::DepartureConfirmRequired);
        }
    }

    if req.abnormal_reasons.is_empty() {
        return Err(AppError::MissingEvidence("异常留痕必须至少填写一条异常原因".to_string()));
    }
    let cur_ver = check_version(&tx, &id, req.version)?;
    let new_ver = cur_ver + 1;

    let deadline = calculate_deadline(48);
    tx.execute(
        "UPDATE pickup_records SET status='abnormal_leave_trace', version=?1, current_handler_role=?2, current_handler_id=NULL, deadline=?3, head_teacher_record=?4, health_teacher_record=?5, updated_at=datetime('now') WHERE id=?6",
        rusqlite::params![new_ver, ROLE_KINDERGARTEN_PRINCIPAL, deadline, req.head_teacher_record, req.health_teacher_record, id],
    )?;

    for ar in &req.abnormal_reasons {
        tx.execute(
            "INSERT INTO abnormal_reasons (id, pickup_record_id, reason_type, description, reported_by, reported_time) VALUES (?1,?2,?3,?4,?5,datetime('now'))",
            rusqlite::params![new_id(), id, ar.reason_type, ar.description, user.id],
        )?;
    }

    add_processing_record(&tx, &id, "abnormal_trace", Some(&cur_status), "abnormal_leave_trace", &user,
        &req.opinion, Some("异常原因列表、班主任/保健老师记录"), None, Some(cur_ver), new_ver)?;
    add_audit_remark(&tx, &id, &format!("异常留痕完成，共登记{}条异常，等待幼儿园复核", req.abnormal_reasons.len()), "manual", Some(&user.id))?;

    tx.commit()?;
    Ok(raw_msg("异常留痕完成"))
}

#[post("/pickup-records/<id>/correct", format = "application/json", data = "<req>")]
fn correct_record(user: CurrentUser, pool: &State<DbPool>, id: String, req: Json<CorrectRecordRequest>) -> Result<RawJson<String>, AppError> {
    require_role(&user, &[ROLE_REGISTRAR], "补正记录")?;
    let conn = pool.get()?;
    let tx = conn.unchecked_transaction()?;

    check_kindergarten_access(&tx, &id, &user, "补正")?;
    check_handler_matches(&tx, &id, &user, "补正")?;
    check_status_allowed(&tx, &id, &["returned_for_correction"], "补正")?;
    let cur_ver = check_version(&tx, &id, req.version)?;
    check_deadline(&tx, &id)?;
    let new_ver = cur_ver + 1;

    tx.execute(
        "UPDATE pickup_records SET actual_pickup_person=?1, actual_pickup_phone=?2, actual_pickup_relationship=?3, authorization_evidence=?4, version=?5, updated_at=datetime('now') WHERE id=?6",
        rusqlite::params![
            req.actual_pickup_person, req.actual_pickup_phone, req.actual_pickup_relationship,
            req.authorization_evidence, new_ver, id,
        ],
    )?;

    if let Some(atts) = &req.attachments {
        for a in atts {
            tx.execute(
                "INSERT INTO attachments (id, pickup_record_id, file_name, file_type, file_url, uploaded_by, category) VALUES (?1,?2,?3,?4,?5,?6,?7)",
                rusqlite::params![new_id(), id, a.file_name, a.file_type, a.file_url, user.id, a.category],
            )?;
        }
    }

    add_processing_record(&tx, &id, "create", Some("returned_for_correction"), "returned_for_correction", &user,
        &req.opinion, None, None, Some(cur_ver), new_ver)?;
    add_audit_remark(&tx, &id, &format!("登记员补正：{}", req.opinion), "manual", Some(&user.id))?;

    tx.commit()?;
    Ok(raw_msg("补正完成，请点击提交重新送审"))
}

#[post("/pickup-records/sync", format = "application/json", data = "<req>")]
fn sync_records(user: CurrentUser, pool: &State<DbPool>, req: Json<SyncRecordsRequest>) -> Result<RawJson<String>, AppError> {
    require_role(&user, &[ROLE_KINDERGARTEN_PRINCIPAL], "同步接送记录")?;
    let conn = pool.get()?;
    let record_ids = req.record_ids.clone().unwrap_or_default();
    let version_map = req.version_map.clone().unwrap_or_default();

    let batch_no = generate_record_no("PB");
    let batch_id = new_id();
    let total = record_ids.len().max(1) as i32;
    let mut success_count = 0;
    let mut fail_count = 0;
    let mut results: Vec<serde_json::Value> = vec![];

    conn.execute(
        "INSERT INTO batch_operations (id, batch_no, operation_type, total_count, operator_id, operator_role) VALUES (?1,?2,'sync',?3,?4,?5)",
        rusqlite::params![batch_id, batch_no, total, user.id, user.role],
    )?;

    if record_ids.is_empty() {
        fail_count += 1;
        let reason = "[MISSING_PARAMS] 未选择记录：请至少选择一条要同步的记录".to_string();
        conn.execute("INSERT INTO batch_results VALUES (?1,?2,?3,?4,0,?5)",
            rusqlite::params![new_id(), batch_id, "batch-input", "(未选记录)", reason])?;
        results.push(serde_json::json!({"record_no": "(未选记录)", "success": false, "reason": reason}));
        conn.execute("UPDATE batch_operations SET success_count=?1, fail_count=?2 WHERE id=?3",
            rusqlite::params![success_count, fail_count, batch_id])?;
        return Ok(raw_ok(serde_json::json!({
            "batch_no": batch_no,
            "total": total,
            "success": success_count,
            "fail": fail_count,
            "results": results,
        })));
    }

    if version_map.is_empty() {
        for rid in &record_ids {
            fail_count += 1;
            let (rno, cur_ver) = conn.query_row::<(String, i32), _, _>(
                "SELECT record_no, version FROM pickup_records WHERE id = ?1",
                [rid], |r| Ok((r.get(0)?, r.get(1)?))
            ).unwrap_or_else(|_| (rid.clone(), -1));
            let reason = if cur_ver == -1 {
                format!("[NOT_FOUND] 记录不存在，且请求 version_map 为空")
            } else {
                format!("[MISSING_VERSION] 请求 version_map 为空：当前版本={}，请刷新页面后携带完整版本号重新提交", cur_ver)
            };
            insert_failed_processing_remark(&conn, rid, "同步", &user, "MISSING_VERSION", &reason);
            conn.execute("INSERT INTO batch_results VALUES (?1,?2,?3,?4,0,?5)",
                rusqlite::params![new_id(), batch_id, rid, rno, reason])?;
            results.push(serde_json::json!({"record_no": rno, "success": false, "reason": reason}));
        }
        conn.execute("UPDATE batch_operations SET success_count=?1, fail_count=?2 WHERE id=?3",
            rusqlite::params![success_count, fail_count, batch_id])?;
        return Ok(raw_ok(serde_json::json!({
            "batch_no": batch_no,
            "total": total,
            "success": success_count,
            "fail": fail_count,
            "results": results,
        })));
    }

    for rid in &record_ids {
        let (record_no, cur_status, cur_ver): (String, String, i32) = match conn.query_row(
            "SELECT record_no, status, version FROM pickup_records WHERE id = ?1",
            [rid],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        ) {
            Ok(v) => v,
            Err(_) => {
                fail_count += 1;
                let reason = "[NOT_FOUND] 记录不存在".to_string();
                conn.execute("INSERT INTO batch_results VALUES (?1,?2,?3,?4,0,?5)",
                    rusqlite::params![new_id(), batch_id, rid, "(未知)", reason])?;
                results.push(serde_json::json!({"record_no": "(未知)", "success": false, "reason": reason}));
                continue;
            }
        };

        let submitted_ver = match version_map.get(rid).copied() {
            Some(v) => v,
            None => {
                fail_count += 1;
                let reason = format!("[MISSING_VERSION] 未提供该记录版本号：当前版本={}，请刷新页面后携带完整版本号重新提交", cur_ver);
                insert_failed_processing_remark(&conn, rid, "同步", &user, "MISSING_VERSION", &reason);
                conn.execute("INSERT INTO batch_results VALUES (?1,?2,?3,?4,0,?5)",
                    rusqlite::params![new_id(), batch_id, rid, record_no, reason])?;
                results.push(serde_json::json!({"record_no": record_no, "success": false, "reason": reason}));
                continue;
            }
        };
        if submitted_ver != cur_ver {
            fail_count += 1;
            let reason = format!("[VERSION_CONFLICT] 版本冲突：当前版本={}，提交版本={}，请刷新页面重试", cur_ver, submitted_ver);
            insert_failed_processing_remark(&conn, &rid, "同步", &user, "VERSION_CONFLICT", &reason);
            conn.execute("INSERT INTO batch_results VALUES (?1,?2,?3,?4,0,?5)",
                rusqlite::params![new_id(), batch_id, rid, record_no, reason])?;
            results.push(serde_json::json!({"record_no": record_no, "success": false, "reason": reason}));
            continue;
        }

        if let Err(e) = check_kindergarten_access(&conn, &rid, &user, "同步") {
            fail_count += 1;
            let reason = format!("[{}] {}", e.code(), e);
            insert_failed_processing_remark(&conn, &rid, "同步", &user, e.code(), &e.to_string());
            conn.execute("INSERT INTO batch_results VALUES (?1,?2,?3,?4,0,?5)",
                rusqlite::params![new_id(), batch_id, rid, record_no, reason])?;
            results.push(serde_json::json!({"record_no": record_no, "success": false, "reason": reason}));
            continue;
        }

        if let Err(e) = check_handler_matches(&conn, &rid, &user, "同步") {
            fail_count += 1;
            let reason = format!("[{}] {}", e.code(), e);
            insert_failed_processing_remark(&conn, &rid, "同步", &user, e.code(), &e.to_string());
            conn.execute("INSERT INTO batch_results VALUES (?1,?2,?3,?4,0,?5)",
                rusqlite::params![new_id(), batch_id, rid, record_no, reason])?;
            results.push(serde_json::json!({"record_no": record_no, "success": false, "reason": reason}));
            continue;
        }

        if let Err(e) = check_deadline(&conn, &rid) {
            fail_count += 1;
            let reason = format!("[{}] {}", e.code(), e);
            insert_failed_processing_remark(&conn, &rid, "同步", &user, e.code(), &e.to_string());
            conn.execute("INSERT INTO batch_results VALUES (?1,?2,?3,?4,0,?5)",
                rusqlite::params![new_id(), batch_id, rid, record_no, reason])?;
            results.push(serde_json::json!({"record_no": record_no, "success": false, "reason": reason}));
            continue;
        }

        let allowed = ["review_passed", "abnormal_leave_trace"];
        if !allowed.contains(&cur_status.as_str()) {
            fail_count += 1;
            let reason = format!("[STATUS_CONFLICT] 状态冲突：当前状态[{}]不允许同步，仅允许[审核通过/异常留痕待复核]", status_name(&cur_status));
            insert_failed_processing_remark(&conn, &rid, "同步", &user, "STATUS_CONFLICT", &reason);
            conn.execute("INSERT INTO batch_results VALUES (?1,?2,?3,?4,0,?5)",
                rusqlite::params![new_id(), batch_id, rid, record_no, reason])?;
            results.push(serde_json::json!({"record_no": record_no, "success": false, "reason": reason}));
            continue;
        }

        if cur_status == "abnormal_leave_trace" {
            let pickup_type: String = conn.query_row("SELECT pickup_type FROM pickup_records WHERE id = ?1", [&rid], |r| r.get(0)).unwrap_or_default();
            if pickup_type == "离园" {
                let confirm_time: Option<String> = conn.query_row("SELECT confirm_time FROM pickup_records WHERE id = ?1", [&rid], |r| r.get(0)).unwrap_or(None);
                if confirm_time.is_none() {
                    fail_count += 1;
                    let reason = "[DEPARTURE_CONFIRM_REQUIRED] 异常留痕回写前必须先完成离园确认核对".to_string();
                    insert_failed_processing_remark(&conn, &rid, "同步", &user, "DEPARTURE_CONFIRM_REQUIRED", &reason);
                    conn.execute("INSERT INTO batch_results VALUES (?1,?2,?3,?4,0,?5)",
                        rusqlite::params![new_id(), batch_id, rid, record_no, reason])?;
                    results.push(serde_json::json!({"record_no": record_no, "success": false, "reason": reason}));
                    continue;
                }
            }
            let unresolved = count_unresolved_abnormal(&conn, &rid);
            if unresolved > 0 {
                fail_count += 1;
                let reason = format!("[UNRESOLVED_ABNORMAL] 存在{}条未解决的异常，需全部处理后才能同步", unresolved);
                insert_failed_processing_remark(&conn, &rid, "同步", &user, "UNRESOLVED_ABNORMAL", &reason);
                conn.execute("INSERT INTO batch_results VALUES (?1,?2,?3,?4,0,?5)",
                    rusqlite::params![new_id(), batch_id, rid, record_no, reason])?;
                results.push(serde_json::json!({"record_no": record_no, "success": false, "reason": reason}));
                continue;
            }
        }

        let new_ver = cur_ver + 1;
        conn.execute(
            "UPDATE pickup_records SET status='synced', version=?1, current_handler_role=?2, current_handler_id=NULL, updated_at=datetime('now') WHERE id=?3",
            rusqlite::params![new_ver, ROLE_KINDERGARTEN_PRINCIPAL, rid],
        )?;
        add_processing_record(&conn, &rid, "sync", Some(&cur_status), "synced", &user,
            &req.opinion, None, None, Some(cur_ver), new_ver)?;
        add_audit_remark(&conn, &rid, &format!("园长复核同步：{}", req.opinion), "manual", Some(&user.id))?;

        success_count += 1;
        let success_reason = format!("同步成功，版本{}→{}，待归档", cur_ver, new_ver);
        conn.execute("INSERT INTO batch_results VALUES (?1,?2,?3,?4,1,?5)",
            rusqlite::params![new_id(), batch_id, rid, record_no, success_reason])?;
        results.push(serde_json::json!({"record_no": record_no, "success": true, "reason": success_reason}));
    }

    conn.execute("UPDATE batch_operations SET success_count=?1, fail_count=?2 WHERE id=?3",
        rusqlite::params![success_count, fail_count, batch_id])?;

    Ok(raw_ok(serde_json::json!({
        "batch_no": batch_no,
        "total": total,
        "success": success_count,
        "fail": fail_count,
        "results": results,
    })))
}

#[post("/pickup-records/archive", format = "application/json", data = "<req>")]
fn archive_records(user: CurrentUser, pool: &State<DbPool>, req: Json<ArchiveRecordsRequest>) -> Result<RawJson<String>, AppError> {
    require_role(&user, &[ROLE_KINDERGARTEN_PRINCIPAL], "归档接送记录")?;
    let conn = pool.get()?;
    let record_ids = req.record_ids.clone().unwrap_or_default();
    let version_map = req.version_map.clone().unwrap_or_default();

    let batch_no = generate_record_no("PA");
    let batch_id = new_id();
    let total = record_ids.len().max(1) as i32;
    let mut success_count = 0;
    let mut fail_count = 0;
    let mut results: Vec<serde_json::Value> = vec![];

    conn.execute(
        "INSERT INTO batch_operations (id, batch_no, operation_type, total_count, operator_id, operator_role) VALUES (?1,?2,'archive',?3,?4,?5)",
        rusqlite::params![batch_id, batch_no, total, user.id, user.role],
    )?;

    if record_ids.is_empty() {
        fail_count += 1;
        let reason = "[MISSING_PARAMS] 未选择记录：请至少选择一条要归档的记录".to_string();
        conn.execute("INSERT INTO batch_results VALUES (?1,?2,?3,?4,0,?5)",
            rusqlite::params![new_id(), batch_id, "batch-input", "(未选记录)", reason])?;
        results.push(serde_json::json!({"record_no": "(未选记录)", "success": false, "reason": reason}));
        conn.execute("UPDATE batch_operations SET success_count=?1, fail_count=?2 WHERE id=?3",
            rusqlite::params![success_count, fail_count, batch_id])?;
        return Ok(raw_ok(serde_json::json!({
            "batch_no": batch_no,
            "total": total,
            "success": success_count,
            "fail": fail_count,
            "results": results,
        })));
    }

    if version_map.is_empty() {
        for rid in &record_ids {
            fail_count += 1;
            let (rno, cur_ver) = conn.query_row::<(String, i32), _, _>(
                "SELECT record_no, version FROM pickup_records WHERE id = ?1",
                [rid], |r| Ok((r.get(0)?, r.get(1)?))
            ).unwrap_or_else(|_| (rid.clone(), -1));
            let reason = if cur_ver == -1 {
                format!("[NOT_FOUND] 记录不存在，且请求 version_map 为空")
            } else {
                format!("[MISSING_VERSION] 请求 version_map 为空：当前版本={}，请刷新页面后携带完整版本号重新提交", cur_ver)
            };
            insert_failed_processing_remark(&conn, rid, "归档", &user, "MISSING_VERSION", &reason);
            conn.execute("INSERT INTO batch_results VALUES (?1,?2,?3,?4,0,?5)",
                rusqlite::params![new_id(), batch_id, rid, rno, reason])?;
            results.push(serde_json::json!({"record_no": rno, "success": false, "reason": reason}));
        }
        conn.execute("UPDATE batch_operations SET success_count=?1, fail_count=?2 WHERE id=?3",
            rusqlite::params![success_count, fail_count, batch_id])?;
        return Ok(raw_ok(serde_json::json!({
            "batch_no": batch_no,
            "total": total,
            "success": success_count,
            "fail": fail_count,
            "results": results,
        })));
    }

    for rid in &record_ids {
        let (record_no, cur_status, cur_ver): (String, String, i32) = match conn.query_row(
            "SELECT record_no, status, version FROM pickup_records WHERE id = ?1",
            [rid],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        ) {
            Ok(v) => v,
            Err(_) => {
                fail_count += 1;
                let reason = "[NOT_FOUND] 记录不存在".to_string();
                conn.execute("INSERT INTO batch_results VALUES (?1,?2,?3,?4,0,?5)",
                    rusqlite::params![new_id(), batch_id, rid, "(未知)", reason])?;
                results.push(serde_json::json!({"record_no": "(未知)", "success": false, "reason": reason}));
                continue;
            }
        };

        let submitted_ver = match version_map.get(rid).copied() {
            Some(v) => v,
            None => {
                fail_count += 1;
                let r = format!("[MISSING_VERSION] 未提供该记录版本号：当前版本={}，请刷新页面后携带完整版本号重新提交", cur_ver);
                insert_failed_processing_remark(&conn, rid, "归档", &user, "MISSING_VERSION", &r);
                conn.execute("INSERT INTO batch_results VALUES (?1,?2,?3,?4,0,?5)",
                    rusqlite::params![new_id(), batch_id, rid, record_no, r])?;
                results.push(serde_json::json!({"record_no": record_no, "success": false, "reason": r}));
                continue;
            }
        };
        if submitted_ver != cur_ver {
            fail_count += 1;
            let reason = format!("[VERSION_CONFLICT] 版本冲突：当前版本={}，提交版本={}，请刷新页面重试", cur_ver, submitted_ver);
            insert_failed_processing_remark(&conn, rid, "归档", &user, "VERSION_CONFLICT", &reason);
            conn.execute("INSERT INTO batch_results VALUES (?1,?2,?3,?4,0,?5)",
                rusqlite::params![new_id(), batch_id, rid, record_no, reason])?;
            results.push(serde_json::json!({"record_no": record_no, "success": false, "reason": reason}));
            continue;
        }

        if let Err(e) = check_kindergarten_access(&conn, &rid, &user, "归档") {
            fail_count += 1;
            let reason = format!("[{}] {}", e.code(), e);
            insert_failed_processing_remark(&conn, &rid, "归档", &user, e.code(), &e.to_string());
            conn.execute("INSERT INTO batch_results VALUES (?1,?2,?3,?4,0,?5)",
                rusqlite::params![new_id(), batch_id, rid, record_no, reason])?;
            results.push(serde_json::json!({"record_no": record_no, "success": false, "reason": reason}));
            continue;
        }

        if cur_status != "synced" {
            fail_count += 1;
            let reason = format!("[STATUS_CONFLICT] 状态冲突：当前状态[{}]不允许归档，需先同步", status_name(&cur_status));
            insert_failed_processing_remark(&conn, &rid, "归档", &user, "STATUS_CONFLICT", &reason);
            conn.execute("INSERT INTO batch_results VALUES (?1,?2,?3,?4,0,?5)",
                rusqlite::params![new_id(), batch_id, rid, record_no, reason])?;
            results.push(serde_json::json!({"record_no": record_no, "success": false, "reason": reason}));
            continue;
        }

        let new_ver = cur_ver + 1;
        conn.execute(
            "UPDATE pickup_records SET status='archived', version=?1, current_handler_role=NULL, current_handler_id=NULL, updated_at=datetime('now') WHERE id=?2",
            rusqlite::params![new_ver, rid],
        )?;
        add_processing_record(&conn, &rid, "archive", Some(&cur_status), "archived", &user,
            &req.opinion, None, None, Some(cur_ver), new_ver)?;
        add_audit_remark(&conn, &rid, &format!("园长归档：{}", req.opinion), "manual", Some(&user.id))?;

        success_count += 1;
        let success_reason = format!("归档成功，版本{}→{}，流程结束", cur_ver, new_ver);
        conn.execute("INSERT INTO batch_results VALUES (?1,?2,?3,?4,1,?5)",
            rusqlite::params![new_id(), batch_id, rid, record_no, success_reason])?;
        results.push(serde_json::json!({"record_no": record_no, "success": true, "reason": success_reason}));
    }

    conn.execute("UPDATE batch_operations SET success_count=?1, fail_count=?2 WHERE id=?3",
        rusqlite::params![success_count, fail_count, batch_id])?;

    Ok(raw_ok(serde_json::json!({
        "batch_no": batch_no,
        "total": total,
        "success": success_count,
        "fail": fail_count,
        "results": results,
    })))
}

#[post("/pickup-records/overdue-push", format = "application/json", data = "<req>")]
fn overdue_push(user: CurrentUser, pool: &State<DbPool>, req: Json<OverduePushRequest>) -> Result<RawJson<String>, AppError> {
    require_role(&user, &[ROLE_AUDITOR_SUPERVISOR, ROLE_KINDERGARTEN_PRINCIPAL], "逾期批量推进")?;
    let conn = pool.get()?;
    let now_str = Utc::now().format("%Y-%m-%d %H:%M:%S").to_string();

    let record_ids = req.record_ids.clone().unwrap_or_default();
    let version_map = req.version_map.clone().unwrap_or_default();

    let batch_no = generate_record_no("PO");
    let batch_id = new_id();
    let total = record_ids.len().max(1) as i32;
    let mut success_count = 0;
    let mut fail_count = 0;
    let mut results: Vec<serde_json::Value> = vec![];

    conn.execute(
        "INSERT INTO batch_operations (id, batch_no, operation_type, total_count, operator_id, operator_role) VALUES (?1,?2,'overdue_push',?3,?4,?5)",
        rusqlite::params![batch_id, batch_no, total, user.id, user.role],
    )?;

    if record_ids.is_empty() {
        fail_count += 1;
        let reason = "[MISSING_PARAMS] 未选择记录：请至少选择一条要推进的逾期记录".to_string();
        conn.execute("INSERT INTO batch_results VALUES (?1,?2,?3,?4,0,?5)",
            rusqlite::params![new_id(), batch_id, "batch-input", "(未选记录)", reason])?;
        results.push(serde_json::json!({"record_no": "(未选记录)", "success": false, "reason": reason}));
        conn.execute("UPDATE batch_operations SET success_count=?1, fail_count=?2 WHERE id=?3",
            rusqlite::params![success_count, fail_count, batch_id])?;
        return Ok(raw_ok(serde_json::json!({
            "batch_no": batch_no,
            "total": total,
            "success": success_count,
            "fail": fail_count,
            "results": results,
        })));
    }

    if version_map.is_empty() {
        for rid in &record_ids {
            fail_count += 1;
            let (rno, cur_ver) = conn.query_row::<(String, i32), _, _>(
                "SELECT record_no, version FROM pickup_records WHERE id = ?1",
                [rid], |r| Ok((r.get(0)?, r.get(1)?))
            ).unwrap_or_else(|_| (rid.clone(), -1));
            let reason = if cur_ver == -1 {
                format!("[NOT_FOUND] 记录不存在，且请求 version_map 为空")
            } else {
                format!("[MISSING_VERSION] 请求 version_map 为空：当前版本={}，请刷新页面后携带完整版本号重新提交", cur_ver)
            };
            insert_failed_processing_remark(&conn, rid, "逾期推进", &user, "MISSING_VERSION", &reason);
            conn.execute("INSERT INTO batch_results VALUES (?1,?2,?3,?4,0,?5)",
                rusqlite::params![new_id(), batch_id, rid, rno, reason])?;
            results.push(serde_json::json!({"record_no": rno, "success": false, "reason": reason}));
        }
        conn.execute("UPDATE batch_operations SET success_count=?1, fail_count=?2 WHERE id=?3",
            rusqlite::params![success_count, fail_count, batch_id])?;
        return Ok(raw_ok(serde_json::json!({
            "batch_no": batch_no,
            "total": total,
            "success": success_count,
            "fail": fail_count,
            "results": results,
        })));
    }

    let placeholders: Vec<String> = record_ids.iter().map(|_| "?".to_string()).collect();
    let sql = format!(
        "SELECT id, record_no, status, current_handler_role, current_handler_id, version FROM pickup_records
         WHERE deadline IS NOT NULL AND deadline <= ?1 AND status NOT IN ('synced','archived','overdue') AND id IN ({})",
        placeholders.join(",")
    );
    let mut stmt = conn.prepare(&sql)?;
    let mut params: Vec<Box<dyn rusqlite::types::ToSql>> = vec![Box::new(now_str.clone())];
    for rid in &record_ids {
        params.push(Box::new(rid.clone()));
    }
    let param_refs: Vec<&dyn rusqlite::types::ToSql> = params.iter().map(|p| p.as_ref()).collect();
    let fetched_rows: Vec<(String, String, String, Option<String>, Option<String>, i32)> =
        stmt.query_map(param_refs.as_slice(), |r| {
            Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?, r.get(5)?))
        })?.filter_map(|r| r.ok()).collect();

    let fetched_ids: std::collections::HashSet<String> = fetched_rows.iter().map(|(id,_,_,_,_,_)| id.clone()).collect();

    for rid in &record_ids {
        if !fetched_ids.contains(rid) {
            fail_count += 1;
            let (rno, cur_ver) = conn.query_row::<(String, i32), _, _>(
                "SELECT record_no, version FROM pickup_records WHERE id = ?1",
                [rid], |r| Ok((r.get(0)?, r.get(1)?))
            ).unwrap_or_else(|_| (rid.clone(), -1));
            let reason = if cur_ver == -1 {
                format!("[NOT_FOUND] 记录不存在")
            } else {
                format!("[STATUS_CONFLICT] 该记录目前不是可逾期推进状态（当前版本={}），可能已处理完毕或尚未到期", cur_ver)
            };
            insert_failed_processing_remark(&conn, rid, "逾期推进", &user, "STATUS_CONFLICT", &reason);
            conn.execute("INSERT INTO batch_results VALUES (?1,?2,?3,?4,0,?5)",
                rusqlite::params![new_id(), batch_id, rid, rno, reason])?;
            results.push(serde_json::json!({"record_no": rno, "success": false, "reason": reason}));
            continue;
        }
    }

    for (rid, rno, cur_status, _cur_role, _cur_handler, ver) in fetched_rows {
        let submitted_ver = match version_map.get(&rid).copied() {
            Some(v) => v,
            None => {
                fail_count += 1;
                let reason = format!("[MISSING_VERSION] 未提供该记录版本号：当前版本={}，请刷新页面后携带完整版本号重新提交", ver);
                insert_failed_processing_remark(&conn, &rid, "逾期推进", &user, "MISSING_VERSION", &reason);
                conn.execute("INSERT INTO batch_results VALUES (?1,?2,?3,?4,0,?5)",
                    rusqlite::params![new_id(), batch_id, rid, rno, reason])?;
                results.push(serde_json::json!({"record_no": rno, "success": false, "reason": reason}));
                continue;
            }
        };

        if submitted_ver != ver {
            fail_count += 1;
            let reason = format!("[VERSION_CONFLICT] 版本冲突：当前版本={}，提交版本={}，请刷新页面重试", ver, submitted_ver);
            insert_failed_processing_remark(&conn, &rid, "逾期推进", &user, "VERSION_CONFLICT", &reason);
            conn.execute("INSERT INTO batch_results VALUES (?1,?2,?3,?4,0,?5)",
                rusqlite::params![new_id(), batch_id, rid, rno, reason])?;
            results.push(serde_json::json!({"record_no": rno, "success": false, "reason": reason}));
            continue;
        }

        if let Err(e) = check_kindergarten_access(&conn, &rid, &user, "逾期推进") {
            fail_count += 1;
            let reason = format!("[{}] {}", e.code(), e);
            insert_failed_processing_remark(&conn, &rid, "逾期推进", &user, e.code(), &e.to_string());
            conn.execute("INSERT INTO batch_results VALUES (?1,?2,?3,?4,0,?5)",
                rusqlite::params![new_id(), batch_id, rid, rno, reason])?;
            results.push(serde_json::json!({"record_no": rno, "success": false, "reason": reason}));
            continue;
        }

        if cur_status == "overdue" {
            fail_count += 1;
            let reason = "[DUPLICATE_SUBMISSION] 记录已处于逾期状态，无需重复推进".to_string();
            insert_failed_processing_remark(&conn, &rid, "逾期推进", &user, "DUPLICATE_SUBMISSION", &reason);
            conn.execute("INSERT INTO batch_results VALUES (?1,?2,?3,?4,0,?5)",
                rusqlite::params![new_id(), batch_id, rid, rno, reason])?;
            results.push(serde_json::json!({"record_no": rno, "success": false, "reason": reason}));
            continue;
        }

        let deadline: Option<String> = conn.query_row("SELECT deadline FROM pickup_records WHERE id=?1", [&rid], |r| r.get(0)).unwrap_or(None);
        let dl = deadline.clone().unwrap_or_default();
        let overdue_hours = match NaiveDateTime::parse_from_str(&dl, "%Y-%m-%d %H:%M:%S") {
            Ok(dt) => ((Utc::now().naive_utc() - dt).num_minutes() as f64 / 60.0).round(),
            Err(_) => 0.0,
        };

        let new_ver = ver + 1;
        conn.execute(
            "UPDATE pickup_records SET status='overdue', version=?1, updated_at=datetime('now') WHERE id=?2",
            rusqlite::params![new_ver, rid],
        )?;
        add_processing_record(&conn, &rid, "overdue_push", Some(&cur_status), "overdue", &user,
            &format!("系统自动标记逾期，截止时间{}，逾期约{}小时；{}", dl, overdue_hours, req.opinion),
            None, None, Some(ver), new_ver)?;
        add_audit_remark(&conn, &rid,
            &format!("系统逾期推进：截止{}已过约{}小时，请相关责任人立即处理", dl, overdue_hours),
            "system", None)?;

        success_count += 1;
        let success_reason = format!("逾期推进成功，版本{}→{}，逾期约{}小时", ver, new_ver, overdue_hours);
        conn.execute("INSERT INTO batch_results VALUES (?1,?2,?3,?4,1,?5)",
            rusqlite::params![new_id(), batch_id, rid, rno, success_reason])?;
        results.push(serde_json::json!({"record_no": rno, "success": true, "reason": success_reason, "overdue_hours": overdue_hours}));
    }

    conn.execute("UPDATE batch_operations SET success_count=?1, fail_count=?2 WHERE id=?3",
        rusqlite::params![success_count, fail_count, batch_id])?;

    Ok(raw_ok(serde_json::json!({
        "batch_no": batch_no,
        "total": total,
        "success": success_count,
        "fail": fail_count,
        "results": results,
    })))
}

#[post("/pickup-records/<id>/audit-remark", format = "application/json", data = "<req>")]
fn add_remark(user: CurrentUser, pool: &State<DbPool>, id: String, req: Json<AddAuditRemarkRequest>) -> Result<RawJson<String>, AppError> {
    if req.remark.trim().is_empty() {
        return Err(AppError::ValidationError("备注内容不能为空".to_string()));
    }
    let conn = pool.get()?;
    let _: String = conn.query_row("SELECT id FROM pickup_records WHERE id = ?1", [&id], |r| r.get(0))?;
    conn.execute(
        "INSERT INTO audit_remarks (id, pickup_record_id, remark, remark_type, created_by, created_at) VALUES (?1,?2,?3,'manual',?4,datetime('now'))",
        rusqlite::params![new_id(), id, req.remark, user.id],
    )?;
    Ok(raw_msg("备注已添加"))
}

#[post("/abnormal-reasons/<id>/resolve", format = "application/json", data = "<req>")]
fn resolve_abnormal_reason(user: CurrentUser, pool: &State<DbPool>, id: String, req: Json<ResolveAbnormalReasonRequest>) -> Result<RawJson<String>, AppError> {
    require_role(&user, &[ROLE_KINDERGARTEN_PRINCIPAL], "解决异常原因")?;
    if req.resolution_note.trim().is_empty() {
        return Err(AppError::ValidationError("解决说明不能为空".to_string()));
    }
    let conn = pool.get()?;
    let tx = conn.unchecked_transaction()?;

    let (record_id, resolved, reason_type, description): (String, i32, String, String) = match tx.query_row(
        "SELECT ar.pickup_record_id, ar.resolved, ar.reason_type, ar.description FROM abnormal_reasons ar WHERE ar.id = ?1",
        [&id],
        |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
    ) {
        Ok(v) => v,
        Err(_) => return Err(AppError::NotFound("异常原因不存在".to_string())),
    };

    check_kindergarten_access(&tx, &record_id, &user, "解决异常原因")?;

    if resolved != 0 {
        return Err(AppError::DuplicateSubmission("该异常已解决，无需重复操作".to_string()));
    }

    tx.execute(
        "UPDATE abnormal_reasons SET resolved=1, resolved_by=?1, resolved_time=datetime('now'), resolution_note=?2 WHERE id=?3",
        rusqlite::params![user.id, req.resolution_note, id],
    )?;

    add_audit_remark(&tx, &record_id,
        &format!("园长解决异常[{}/{}]：{}", abnormal_reason_type_name(&reason_type), description, req.resolution_note),
        "manual", Some(&user.id))?;

    tx.commit()?;
    Ok(raw_msg("异常已标记为解决"))
}

#[get("/pickup-records/statistics/summary")]
fn get_statistics(user: CurrentUser, pool: &State<DbPool>) -> Result<RawJson<String>, AppError> {
    let conn = pool.get()?;
    let kg_id = user.kindergarten_id.clone();

    let count_by_status = |status: &str| -> i64 {
        match &kg_id {
            Some(kid) => conn.query_row(
                "SELECT COUNT(*) FROM pickup_records WHERE status = ?1 AND kindergarten_id = ?2",
                rusqlite::params![status, kid],
                |r| r.get(0),
            ).unwrap_or(0),
            None => conn.query_row(
                "SELECT COUNT(*) FROM pickup_records WHERE status = ?1",
                [status],
                |r| r.get(0),
            ).unwrap_or(0),
        }
    };

    let total: i64 = match &kg_id {
        Some(kid) => conn.query_row(
            "SELECT COUNT(*) FROM pickup_records WHERE kindergarten_id = ?1",
            [kid],
            |r| r.get(0),
        ).unwrap_or(0),
        None => conn.query_row(
            "SELECT COUNT(*) FROM pickup_records",
            [],
            |r| r.get(0),
        ).unwrap_or(0),
    };

    let now_str = Utc::now().format("%Y-%m-%d %H:%M:%S").to_string();
    let approaching_str = (Utc::now() + chrono::Duration::hours(24)).format("%Y-%m-%d %H:%M:%S").to_string();

    let overdue_warning_count: i64 = match &kg_id {
        Some(kid) => conn.query_row(
            "SELECT COUNT(*) FROM pickup_records WHERE deadline IS NOT NULL AND deadline <= ?1 AND kindergarten_id = ?2",
            rusqlite::params![now_str, kid],
            |r| r.get(0),
        ).unwrap_or(0),
        None => conn.query_row(
            "SELECT COUNT(*) FROM pickup_records WHERE deadline IS NOT NULL AND deadline <= ?1",
            [&now_str],
            |r| r.get(0),
        ).unwrap_or(0),
    };

    let approaching_count: i64 = match &kg_id {
        Some(kid) => conn.query_row(
            "SELECT COUNT(*) FROM pickup_records WHERE deadline IS NOT NULL AND deadline > ?1 AND deadline <= ?2 AND kindergarten_id = ?3",
            rusqlite::params![now_str, approaching_str, kid],
            |r| r.get(0),
        ).unwrap_or(0),
        None => conn.query_row(
            "SELECT COUNT(*) FROM pickup_records WHERE deadline IS NOT NULL AND deadline > ?1 AND deadline <= ?2",
            rusqlite::params![&now_str, &approaching_str],
            |r| r.get(0),
        ).unwrap_or(0),
    };

    let normal_count = total - overdue_warning_count - approaching_count;

    Ok(raw_ok(serde_json::json!({
        "total_count": total,
        "pending_count": count_by_status("pending_review"),
        "passed_count": count_by_status("review_passed"),
        "returned_count": count_by_status("returned_for_correction"),
        "abnormal_count": count_by_status("abnormal_leave_trace"),
        "synced_count": count_by_status("synced"),
        "archived_count": count_by_status("archived"),
        "overdue_count": count_by_status("overdue"),
        "normal_count": normal_count.max(0),
        "approaching_count": approaching_count,
        "overdue_warning_count": overdue_warning_count,
    })))
}

pub fn routes() -> Vec<Route> {
    rocket::routes![
        list_records,
        get_record_detail,
        create_record,
        submit_record,
        batch_submit_records,
        review_records,
        confirm_departure,
        abnormal_trace,
        correct_record,
        sync_records,
        archive_records,
        overdue_push,
        add_remark,
        resolve_abnormal_reason,
        get_statistics,
    ]
}

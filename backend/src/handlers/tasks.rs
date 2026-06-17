use crate::database::{get_connection, REQUIRED_EVIDENCE};
use crate::middleware::*;
use crate::models::*;
use chrono::{DateTime, Duration, Utc};
use rocket::http::Status;
use rocket::serde::json::Json;
use rusqlite::params;
use std::collections::HashMap;
use uuid::Uuid;

fn parse_status(status_str: &str) -> TaskStatus {
    match status_str {
        "pending_verification" => TaskStatus::PendingVerification,
        "verification_failed" => TaskStatus::VerificationFailed,
        "verification_completed" => TaskStatus::VerificationCompleted,
        _ => TaskStatus::PendingVerification,
    }
}

fn parse_sub_status(sub_status_str: &str) -> TaskSubStatus {
    match sub_status_str {
        "normal" => TaskSubStatus::Normal,
        "missing_materials" => TaskSubStatus::MissingMaterials,
        "overdue" => TaskSubStatus::Overdue,
        "returned_for_correction" => TaskSubStatus::ReturnedForCorrection,
        "status_conflict" => TaskSubStatus::StatusConflict,
        _ => TaskSubStatus::Normal,
    }
}

fn check_missing_evidence(evidence: &serde_json::Value) -> Vec<String> {
    let mut missing = Vec::new();
    for key in REQUIRED_EVIDENCE.iter() {
        if !evidence
            .get(*key)
            .and_then(|v| v.as_bool())
            .unwrap_or(false)
        {
            missing.push(key.to_string());
        }
    }
    missing
}

fn get_time_group(deadline: chrono::DateTime<Utc>) -> (String, String, bool, bool) {
    let now = Utc::now();
    let diff = deadline - now;

    if diff.num_seconds() < 0 {
        ("overdue".to_string(), "🔴 逾期".to_string(), true, false)
    } else if diff.num_hours() < 24 {
        (
            "urgent".to_string(),
            "🟠 紧急".to_string(),
            false,
            true,
        )
    } else if diff.num_hours() < 48 {
        (
            "approaching".to_string(),
            "🟡 提醒".to_string(),
            false,
            true,
        )
    } else {
        (
            "normal".to_string(),
            "🟢 正常".to_string(),
            false,
            false,
        )
    }
}

fn get_warning_level(deadline: chrono::DateTime<Utc>) -> String {
    let now = Utc::now();
    let diff = deadline - now;

    if diff.num_seconds() < 0 {
        "overdue".to_string()
    } else if diff.num_hours() < 24 {
        "urgent".to_string()
    } else if diff.num_hours() < 48 {
        "approaching".to_string()
    } else {
        "normal".to_string()
    }
}

fn get_attachment_count(conn: &rusqlite::Connection, task_id: Uuid) -> i32 {
    conn.query_row(
        "SELECT COUNT(*) FROM attachments WHERE task_id = ?1",
        params![task_id.to_string()],
        |row| row.get(0),
    )
    .unwrap_or(0)
}

fn insert_processing_log(
    conn: &rusqlite::Connection,
    task_id: Uuid,
    operator: &UserInfo,
    action: &str,
    old_status: Option<TaskStatus>,
    new_status: Option<TaskStatus>,
    old_sub_status: Option<TaskSubStatus>,
    new_sub_status: Option<TaskSubStatus>,
    remark: Option<String>,
    version: Option<i32>,
) -> Result<Uuid, Box<dyn std::error::Error>> {
    let log_id = Uuid::new_v4();
    conn.execute(
        "INSERT INTO processing_logs (
            id, task_id, operator_id, operator_name, operator_role,
            action, old_status, new_status, old_sub_status, new_sub_status, remark, version, created_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)",
        params![
            log_id.to_string(),
            task_id.to_string(),
            operator.id.to_string(),
            operator.real_name.clone(),
            operator.role.to_string(),
            action,
            old_status.map(|s| s.to_string()),
            new_status.map(|s| s.to_string()),
            old_sub_status.map(|s| s.to_string()),
            new_sub_status.map(|s| s.to_string()),
            remark,
            version,
            Utc::now().to_rfc3339(),
        ],
    )?;
    Ok(log_id)
}

fn insert_anomaly_cause(
    conn: &rusqlite::Connection,
    task_id: Uuid,
    cause_type: AnomalyType,
    cause_detail: &str,
    operator: &UserInfo,
    version: Option<i32>,
) -> Result<Uuid, Box<dyn std::error::Error>> {
    let anomaly_id = Uuid::new_v4();
    conn.execute(
        "INSERT INTO anomaly_causes (
            id, task_id, cause_type, cause_detail,
            reported_by, reported_by_name, version, reported_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
        params![
            anomaly_id.to_string(),
            task_id.to_string(),
            cause_type.to_string(),
            cause_detail,
            operator.id.to_string(),
            operator.real_name.clone(),
            version,
            Utc::now().to_rfc3339(),
        ],
    )?;
    Ok(anomaly_id)
}

fn get_task_by_id(
    conn: &rusqlite::Connection,
    id: Uuid,
) -> Result<FollowupTask, Box<dyn std::error::Error>> {
    let mut stmt = conn.prepare(
        "SELECT id, task_no, patient_name, patient_id_card, phone, surgery_type,
                surgery_date, status, sub_status, evidence_json,
                current_handler_id, current_handler_name,
                version, ophthalmologist_processed, ophthalmologist_processed_at,
                deadline_at, created_at, updated_at
         FROM followup_tasks WHERE id = ?1",
    )?;

    let task = stmt.query_row(params![id.to_string()], |row| {
        let status_str: String = row.get(7)?;
        let sub_status_str: String = row.get(8)?;
        let evidence_str: String = row.get(9)?;
        let evidence_json: serde_json::Value = serde_json::from_str(&evidence_str).unwrap_or(serde_json::json!({}));

        Ok(FollowupTask {
            id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
            task_no: row.get(1)?,
            patient_name: row.get(2)?,
            patient_id_card: row.get(3)?,
            phone: row.get(4)?,
            surgery_type: row.get(5)?,
            surgery_date: row.get::<_, Option<String>>(6)?.map(|s| {
                chrono::DateTime::parse_from_rfc3339(&s).unwrap().with_timezone(&Utc)
            }),
            status: parse_status(&status_str),
            sub_status: parse_sub_status(&sub_status_str),
            evidence_json,
            current_handler_id: row.get::<_, Option<String>>(10)?.map(|s| Uuid::parse_str(&s).unwrap()),
            current_handler_name: row.get(11)?,
            version: row.get(12)?,
            ophthalmologist_processed: row.get::<_, i32>(13)? != 0,
            ophthalmologist_processed_at: row.get::<_, Option<String>>(14)?.map(|s| {
                chrono::DateTime::parse_from_rfc3339(&s).unwrap().with_timezone(&Utc)
            }),
            deadline_at: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(15)?)
                .unwrap()
                .with_timezone(&Utc),
            created_at: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(16)?)
                .unwrap()
                .with_timezone(&Utc),
            updated_at: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(17)?)
                .unwrap()
                .with_timezone(&Utc),
        })
    })?;

    Ok(task)
}

#[get("/tasks?<status>&<keyword>")]
pub fn get_tasks(
    auth: AuthGuard,
    status: Option<String>,
    keyword: Option<String>,
) -> Result<(Status, Json<ApiResponse<Vec<TaskListItem>>>), (Status, Json<ApiResponse<()>>)> {
    let conn = get_connection().map_err(|e| bad_request_response(&e.to_string()))?;

    let mut sql = "SELECT id, task_no, patient_name, surgery_type, status, sub_status,
                          current_handler_name, version, ophthalmologist_processed, ophthalmologist_processed_at,
                          deadline_at, evidence_json
                   FROM followup_tasks WHERE 1=1".to_string();
    let mut params_vec: Vec<String> = Vec::new();

    if let Some(s) = status {
        sql.push_str(" AND status = ?");
        params_vec.push(s);
    }

    if let Some(kw) = keyword {
        sql.push_str(" AND (patient_name LIKE ? OR task_no LIKE ? OR phone LIKE ?)");
        let like_kw = format!("%{}%", kw);
        params_vec.push(like_kw.clone());
        params_vec.push(like_kw.clone());
        params_vec.push(like_kw);
    }

    sql.push_str(" ORDER BY deadline_at ASC");

    let mut stmt = conn
        .prepare(&sql)
        .map_err(|e| bad_request_response(&e.to_string()))?;

    let task_iter = stmt
        .query_map(rusqlite::params_from_iter(params_vec.iter()), |row| {
            let status_str: String = row.get(4)?;
            let sub_status_str: String = row.get(5)?;
            let deadline_str: String = row.get(10)?;
            let deadline = chrono::DateTime::parse_from_rfc3339(&deadline_str)
                .unwrap()
                .with_timezone(&Utc);
            let evidence_str: String = row.get(11)?;
            let evidence_json: serde_json::Value =
                serde_json::from_str(&evidence_str).unwrap_or(serde_json::json!({}));

            let (time_group, _, is_overdue, is_approaching) = get_time_group(deadline);
            let missing_evidence = check_missing_evidence(&evidence_json);
            let task_id = Uuid::parse_str(&row.get::<_, String>(0)?).unwrap();
            let attachment_count = get_attachment_count(&conn, task_id);
            let warning_level = get_warning_level(deadline);
            let ophthalmologist_processed: bool = row.get::<_, i32>(8)? != 0;
            let ophthalmologist_processed_at: Option<DateTime<Utc>> =
                row.get::<_, Option<String>>(9)?.map(|s| {
                    chrono::DateTime::parse_from_rfc3339(&s)
                        .unwrap()
                        .with_timezone(&Utc)
                });

            Ok(TaskListItem {
                id: task_id,
                task_no: row.get(1)?,
                patient_name: row.get(2)?,
                surgery_type: row.get(3)?,
                status: parse_status(&status_str),
                sub_status: parse_sub_status(&sub_status_str),
                current_handler_name: row.get(6)?,
                version: row.get(7)?,
                ophthalmologist_processed,
                ophthalmologist_processed_at,
                deadline_at: deadline,
                is_overdue,
                is_approaching,
                time_group,
                missing_evidence,
                attachment_count,
                warning_level,
            })
        })
        .map_err(|e| bad_request_response(&e.to_string()))?;

    let mut tasks = Vec::new();
    for task in task_iter {
        tasks.push(task.map_err(|e| bad_request_response(&e.to_string()))?);
    }

    Ok((Status::Ok, Json(ApiResponse::success(tasks))))
}

#[get("/tasks/queue")]
pub fn get_task_queue(
    auth: AuthGuard,
) -> Result<(Status, Json<ApiResponse<Vec<TaskListItem>>>), (Status, Json<ApiResponse<()>>)> {
    let conn = get_connection().map_err(|e| bad_request_response(&e.to_string()))?;

    let mut stmt = conn
        .prepare(
            "SELECT id, task_no, patient_name, surgery_type, status, sub_status,
                          current_handler_name, version, ophthalmologist_processed, ophthalmologist_processed_at,
                          deadline_at, evidence_json
                   FROM followup_tasks
                   WHERE status IN ('pending_verification', 'verification_failed')
                   ORDER BY deadline_at ASC",
        )
        .map_err(|e| bad_request_response(&e.to_string()))?;

    let task_iter = stmt
        .query_map([], |row| {
            let status_str: String = row.get(4)?;
            let sub_status_str: String = row.get(5)?;
            let deadline_str: String = row.get(10)?;
            let deadline = chrono::DateTime::parse_from_rfc3339(&deadline_str)
                .unwrap()
                .with_timezone(&Utc);
            let evidence_str: String = row.get(11)?;
            let evidence_json: serde_json::Value =
                serde_json::from_str(&evidence_str).unwrap_or(serde_json::json!({}));

            let (time_group, _, is_overdue, is_approaching) = get_time_group(deadline);
            let missing_evidence = check_missing_evidence(&evidence_json);
            let task_id = Uuid::parse_str(&row.get::<_, String>(0)?).unwrap();
            let attachment_count = get_attachment_count(&conn, task_id);
            let warning_level = get_warning_level(deadline);
            let ophthalmologist_processed: bool = row.get::<_, i32>(8)? != 0;
            let ophthalmologist_processed_at: Option<DateTime<Utc>> =
                row.get::<_, Option<String>>(9)?.map(|s| {
                    chrono::DateTime::parse_from_rfc3339(&s)
                        .unwrap()
                        .with_timezone(&Utc)
                });

            Ok(TaskListItem {
                id: task_id,
                task_no: row.get(1)?,
                patient_name: row.get(2)?,
                surgery_type: row.get(3)?,
                status: parse_status(&status_str),
                sub_status: parse_sub_status(&sub_status_str),
                current_handler_name: row.get(6)?,
                version: row.get(7)?,
                ophthalmologist_processed,
                ophthalmologist_processed_at,
                deadline_at: deadline,
                is_overdue,
                is_approaching,
                time_group,
                missing_evidence,
                attachment_count,
                warning_level,
            })
        })
        .map_err(|e| bad_request_response(&e.to_string()))?;

    let mut tasks = Vec::new();
    for task in task_iter {
        tasks.push(task.map_err(|e| bad_request_response(&e.to_string()))?);
    }

    tasks.sort_by(|a, b| {
        let order_map: HashMap<&str, i32> = [
            ("overdue", 0),
            ("urgent", 1),
            ("approaching", 2),
            ("normal", 3),
        ]
        .iter()
        .cloned()
        .collect();
        let a_order = order_map.get(a.warning_level.as_str()).unwrap_or(&99);
        let b_order = order_map.get(b.warning_level.as_str()).unwrap_or(&99);
        a_order.cmp(b_order).then_with(|| a.deadline_at.cmp(&b.deadline_at))
    });

    Ok((Status::Ok, Json(ApiResponse::success(tasks))))
}

#[get("/tasks/<id>")]
pub fn get_task_detail(
    auth: AuthGuard,
    id: &str,
) -> Result<(Status, Json<ApiResponse<TaskDetail>>), (Status, Json<ApiResponse<()>>)> {
    let task_id = parse_uuid(id)?;
    let conn = get_connection().map_err(|e| bad_request_response(&e.to_string()))?;

    let task = get_task_by_id(&conn, task_id).map_err(|_| not_found_response("随访任务不存在"))?;

    let mut stmt_attachments = conn
        .prepare(
            "SELECT id, task_id, file_name, file_type, file_size, uploaded_by, uploaded_at
             FROM attachments WHERE task_id = ?1 ORDER BY uploaded_at DESC",
        )
        .map_err(|e| bad_request_response(&e.to_string()))?;

    let attachments = stmt_attachments
        .query_map(params![task_id.to_string()], |row| {
            Ok(Attachment {
                id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
                task_id: Uuid::parse_str(&row.get::<_, String>(1)?).unwrap(),
                file_name: row.get(2)?,
                file_type: row.get(3)?,
                file_size: row.get(4)?,
                uploaded_by: Uuid::parse_str(&row.get::<_, String>(5)?).unwrap(),
                uploaded_at: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(6)?)
                    .unwrap()
                    .with_timezone(&Utc),
            })
        })
        .map_err(|e| bad_request_response(&e.to_string()))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| bad_request_response(&e.to_string()))?;

    let mut stmt_logs = conn
        .prepare(
            "SELECT id, task_id, operator_id, operator_name, operator_role,
                    action, old_status, new_status, old_sub_status, new_sub_status,
                    remark, version, created_at
             FROM processing_logs WHERE task_id = ?1 ORDER BY created_at DESC",
        )
        .map_err(|e| bad_request_response(&e.to_string()))?;

    let logs = stmt_logs
        .query_map(params![task_id.to_string()], |row| {
            Ok(ProcessingLog {
                id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
                task_id: Uuid::parse_str(&row.get::<_, String>(1)?).unwrap(),
                operator_id: Uuid::parse_str(&row.get::<_, String>(2)?).unwrap(),
                operator_name: row.get(3)?,
                operator_role: row.get(4)?,
                action: row.get(5)?,
                old_status: row.get(6)?,
                new_status: row.get(7)?,
                old_sub_status: row.get(8)?,
                new_sub_status: row.get(9)?,
                remark: row.get(10)?,
                version: row.get(11)?,
                created_at: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(12)?)
                    .unwrap()
                    .with_timezone(&Utc),
            })
        })
        .map_err(|e| bad_request_response(&e.to_string()))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| bad_request_response(&e.to_string()))?;

    let mut stmt_anomaly = conn
        .prepare(
            "SELECT id, task_id, cause_type, cause_detail, reported_by, reported_by_name,
                    processed_by, processed_by_name, resolution, version, reported_at
             FROM anomaly_causes WHERE task_id = ?1 ORDER BY reported_at DESC",
        )
        .map_err(|e| bad_request_response(&e.to_string()))?;

    let anomaly_causes = stmt_anomaly
        .query_map(params![task_id.to_string()], |row| {
            let cause_type_str: String = row.get(2)?;
            let cause_type = match cause_type_str.as_str() {
                "missing_materials" => AnomalyType::MissingMaterials,
                "overdue" => AnomalyType::Overdue,
                "returned_for_correction" => AnomalyType::ReturnedForCorrection,
                "status_conflict" => AnomalyType::StatusConflict,
                _ => AnomalyType::StatusMismatch,
            };

            Ok(AnomalyCause {
                id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
                task_id: Uuid::parse_str(&row.get::<_, String>(1)?).unwrap(),
                cause_type,
                cause_detail: row.get(3)?,
                reported_by: Uuid::parse_str(&row.get::<_, String>(4)?).unwrap(),
                reported_by_name: row.get(5)?,
                processed_by: row.get::<_, Option<String>>(6)?.map(|s| Uuid::parse_str(&s).unwrap()),
                processed_by_name: row.get(7)?,
                resolution: row.get(8)?,
                version: row.get(9)?,
                reported_at: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(10)?)
                    .unwrap()
                    .with_timezone(&Utc),
            })
        })
        .map_err(|e| bad_request_response(&e.to_string()))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| bad_request_response(&e.to_string()))?;

    let missing_evidence = check_missing_evidence(&task.evidence_json);
    let attachment_count = attachments.len() as i32;

    let now = Utc::now();
    let deadline = task.deadline_at;
    let duration = deadline.signed_duration_since(now);

    let is_overdue = duration.num_hours() < 0;
    let is_approaching = duration.num_hours() >= 0 && duration.num_hours() <= 48;

    let warning_level = if is_overdue {
        "overdue".to_string()
    } else if duration.num_hours() <= 24 {
        "urgent".to_string()
    } else if is_approaching {
        "approaching".to_string()
    } else {
        "normal".to_string()
    };

    let detail = TaskDetail {
        task,
        attachments,
        logs,
        anomaly_causes,
        missing_evidence,
        attachment_count,
        is_overdue,
        is_approaching,
        warning_level,
    };

    Ok((Status::Ok, Json(ApiResponse::success(detail))))
}

#[post("/tasks", data = "<req>")]
pub fn create_task(
    auth: AuthGuard,
    req: Json<CreateTaskRequest>,
) -> Result<(Status, Json<ApiResponse<FollowupTask>>), (Status, Json<ApiResponse<()>>)> {
    let role_guard = RoleGuard::new(vec![UserRole::Optometrist, UserRole::OperationsManager]);
    if !role_guard.check(auth.user.role) {
        return Err(forbidden_response("只有验光师或运营主管可以创建随访任务"));
    }

    let conn = get_connection().map_err(|e| bad_request_response(&e.to_string()))?;

    let task_id = Uuid::new_v4();
    let now = Utc::now();

    let today = now.format("%Y%m").to_string();
    let count: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM followup_tasks WHERE task_no LIKE ?1",
            params![format!("SF{}%", today)],
            |row| row.get(0),
        )
        .unwrap_or(0);
    let task_no = format!("SF{}{:03}", today, count + 1);

    let missing = check_missing_evidence(&req.evidence_json);
    let sub_status = if missing.is_empty() {
        TaskSubStatus::Normal
    } else {
        TaskSubStatus::MissingMaterials
    };

    conn.execute(
        "INSERT INTO followup_tasks (
            id, task_no, patient_name, patient_id_card, phone, surgery_type,
            surgery_date, status, sub_status, evidence_json,
            current_handler_id, current_handler_name,
            version, ophthalmologist_processed, ophthalmologist_processed_at,
            deadline_at, created_at, updated_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18)",
        params![
            task_id.to_string(),
            task_no,
            req.patient_name,
            req.patient_id_card,
            req.phone,
            req.surgery_type,
            req.surgery_date.map(|d| d.to_rfc3339()),
            "pending_verification",
            sub_status.to_string(),
            serde_json::to_string(&req.evidence_json).unwrap(),
            auth.user.id.to_string(),
            auth.user.real_name.clone(),
            1,
            0,
            None::<String>,
            req.deadline_at.to_rfc3339(),
            now.to_rfc3339(),
            now.to_rfc3339(),
        ],
    )
    .map_err(|e| bad_request_response(&e.to_string()))?;

    let _ = insert_processing_log(
        &conn,
        task_id,
        &auth.user,
        "创建随访任务",
        None,
        Some(TaskStatus::PendingVerification),
        None,
        Some(sub_status),
        Some("创建随访任务".to_string()),
        Some(1),
    )
    .map_err(|e| bad_request_response(&e.to_string()))?;

    if !missing.is_empty() {
        let _ = insert_anomaly_cause(
            &conn,
            task_id,
            AnomalyType::MissingMaterials,
            &format!("缺少材料：{}", missing.join("、")),
            &auth.user,
            Some(1),
        )
        .map_err(|e| bad_request_response(&e.to_string()))?;
    }

    let task = get_task_by_id(&conn, task_id).map_err(|e| bad_request_response(&e.to_string()))?;

    Ok((Status::Created, Json(ApiResponse::success(task))))
}

#[put("/tasks/<id>/evidence", data = "<req>")]
pub fn update_evidence(
    auth: AuthGuard,
    id: &str,
    req: Json<UpdateEvidenceRequest>,
) -> Result<(Status, Json<ApiResponse<FollowupTask>>), (Status, Json<ApiResponse<()>>)> {
    let role_guard = RoleGuard::new(vec![UserRole::Optometrist]);
    if !role_guard.check(auth.user.role) {
        return Err(forbidden_response("只有验光师可以补正材料"));
    }

    let task_id = parse_uuid(id)?;
    let conn = get_connection().map_err(|e| bad_request_response(&e.to_string()))?;

    let task = get_task_by_id(&conn, task_id).map_err(|_| not_found_response("随访任务不存在"))?;

    if task.version != req.version {
        let _ = insert_anomaly_cause(
            &conn,
            task_id,
            AnomalyType::StatusConflict,
            "数据版本冲突，乐观锁检测到并发修改",
            &auth.user,
            Some(task.version),
        )
        .map_err(|e| bad_request_response(&e.to_string()))?;
        return Err(conflict_response("数据版本冲突，请刷新后重试"));
    }

    let missing = check_missing_evidence(&req.evidence_json);
    let new_sub_status = if missing.is_empty() {
        TaskSubStatus::Normal
    } else {
        TaskSubStatus::MissingMaterials
    };

    let old_sub_status = task.sub_status;

    conn.execute(
        "UPDATE followup_tasks SET evidence_json = ?1, sub_status = ?2,
         current_handler_id = ?3, current_handler_name = ?4,
         ophthalmologist_processed = 0, ophthalmologist_processed_at = NULL,
         version = version + 1, updated_at = ?5 WHERE id = ?6 AND version = ?7",
        params![
            serde_json::to_string(&req.evidence_json).unwrap(),
            new_sub_status.to_string(),
            auth.user.id.to_string(),
            auth.user.real_name.clone(),
            Utc::now().to_rfc3339(),
            task_id.to_string(),
            req.version,
        ],
    )
    .map_err(|e| bad_request_response(&e.to_string()))?;

    let _ = insert_processing_log(
        &conn,
        task_id,
        &auth.user,
        "补正材料",
        Some(task.status),
        Some(task.status),
        Some(old_sub_status),
        Some(new_sub_status),
        Some("补正材料".to_string()),
        Some(task.version),
    )
    .map_err(|e| bad_request_response(&e.to_string()))?;

    let task = get_task_by_id(&conn, task_id).map_err(|e| bad_request_response(&e.to_string()))?;

    Ok((Status::Ok, Json(ApiResponse::success(task))))
}

#[post("/tasks/<id>/process", data = "<req>")]
pub fn process_task(
    auth: AuthGuard,
    id: &str,
    req: Json<ProcessTaskRequest>,
) -> Result<(Status, Json<ApiResponse<FollowupTask>>), (Status, Json<ApiResponse<()>>)> {
    let role_guard = RoleGuard::new(vec![UserRole::Ophthalmologist]);
    if !role_guard.check(auth.user.role) {
        return Err(forbidden_response("只有眼科医生可以办理核验"));
    }

    let task_id = parse_uuid(id)?;
    let conn = get_connection().map_err(|e| bad_request_response(&e.to_string()))?;

    let task = get_task_by_id(&conn, task_id).map_err(|_| not_found_response("随访任务不存在"))?;

    if task.version != req.version {
        let _ = insert_anomaly_cause(
            &conn,
            task_id,
            AnomalyType::StatusConflict,
            "数据版本冲突，乐观锁检测到并发修改",
            &auth.user,
            Some(task.version),
        )
        .map_err(|e| bad_request_response(&e.to_string()))?;
        return Err(conflict_response("数据版本冲突，请刷新后重试"));
    }

    if task.status != TaskStatus::PendingVerification {
        let _ = insert_anomaly_cause(
            &conn,
            task_id,
            AnomalyType::StatusMismatch,
            &format!("当前状态为{}，无法办理核验", task.status),
            &auth.user,
            Some(task.version),
        )
        .map_err(|e| bad_request_response(&e.to_string()))?;
        return Err(bad_request_response(&format!(
            "当前状态为{}，无法办理核验",
            task.status
        )));
    }

    let missing = check_missing_evidence(&task.evidence_json);
    if !missing.is_empty() {
        let _ = insert_anomaly_cause(
            &conn,
            task_id,
            AnomalyType::MissingMaterials,
            &format!("缺少材料：{}", missing.join("、")),
            &auth.user,
            Some(task.version),
        )
        .map_err(|e| bad_request_response(&e.to_string()))?;
        return Err(bad_request_response(&format!(
            "材料不完整，缺少：{}",
            missing.join("、")
        )));
    }

    if task.sub_status == TaskSubStatus::Overdue {
        let _ = insert_anomaly_cause(
            &conn,
            task_id,
            AnomalyType::Overdue,
            "逾期单据不能办理核验，需特殊处理",
            &auth.user,
            Some(task.version),
        )
        .map_err(|e| bad_request_response(&e.to_string()))?;
        return Err(bad_request_response("逾期单据不能办理核验，需特殊处理"));
    }

    if task.sub_status == TaskSubStatus::StatusConflict {
        let _ = insert_anomaly_cause(
            &conn,
            task_id,
            AnomalyType::StatusConflict,
            "数据存在状态冲突，需先刷新确认",
            &auth.user,
            Some(task.version),
        )
        .map_err(|e| bad_request_response(&e.to_string()))?;
        return Err(bad_request_response("数据存在状态冲突，需先刷新确认"));
    }

    let old_status = task.status;
    let old_sub_status = task.sub_status;
    let new_status = TaskStatus::PendingVerification;

    conn.execute(
        "UPDATE followup_tasks SET status = ?1, current_handler_id = ?2,
         current_handler_name = ?3, ophthalmologist_processed = 1,
         ophthalmologist_processed_at = ?4, version = version + 1, updated_at = ?5
         WHERE id = ?6 AND version = ?7",
        params![
            new_status.to_string(),
            auth.user.id.to_string(),
            auth.user.real_name.clone(),
            Some(Utc::now().to_rfc3339()),
            Utc::now().to_rfc3339(),
            task_id.to_string(),
            req.version,
        ],
    )
    .map_err(|e| bad_request_response(&e.to_string()))?;

    let _ = insert_processing_log(
        &conn,
        task_id,
        &auth.user,
        "眼科医生办理核验",
        Some(old_status),
        Some(new_status),
        Some(old_sub_status),
        Some(TaskSubStatus::Normal),
        req.remark.clone(),
        Some(task.version),
    )
    .map_err(|e| bad_request_response(&e.to_string()))?;

    let task = get_task_by_id(&conn, task_id).map_err(|e| bad_request_response(&e.to_string()))?;

    Ok((Status::Ok, Json(ApiResponse::success(task))))
}

#[post("/tasks/<id>/verify", data = "<req>")]
pub fn verify_task(
    auth: AuthGuard,
    id: &str,
    req: Json<ProcessTaskRequest>,
) -> Result<(Status, Json<ApiResponse<FollowupTask>>), (Status, Json<ApiResponse<()>>)> {
    let role_guard = RoleGuard::new(vec![UserRole::OperationsManager]);
    if !role_guard.check(auth.user.role) {
        return Err(forbidden_response("只有运营主管可以复核收口"));
    }

    let task_id = parse_uuid(id)?;
    let conn = get_connection().map_err(|e| bad_request_response(&e.to_string()))?;

    let task = get_task_by_id(&conn, task_id).map_err(|_| not_found_response("随访任务不存在"))?;

    if task.version != req.version {
        let _ = insert_anomaly_cause(
            &conn,
            task_id,
            AnomalyType::StatusConflict,
            "数据版本冲突，乐观锁检测到并发修改",
            &auth.user,
            Some(task.version),
        )
        .map_err(|e| bad_request_response(&e.to_string()))?;
        return Err(conflict_response("数据版本冲突，请刷新后重试"));
    }

    if task.status != TaskStatus::PendingVerification {
        let _ = insert_anomaly_cause(
            &conn,
            task_id,
            AnomalyType::StatusMismatch,
            &format!("当前状态为{}，无法复核收口", task.status),
            &auth.user,
            Some(task.version),
        )
        .map_err(|e| bad_request_response(&e.to_string()))?;
        return Err(bad_request_response(&format!(
            "当前状态为{}，无法复核收口",
            task.status
        )));
    }

    if !task.ophthalmologist_processed {
        return Err(bad_request_response("眼科医生尚未办理，无法复核收口"));
    }

    if task.sub_status == TaskSubStatus::Overdue {
        let _ = insert_anomaly_cause(
            &conn,
            task_id,
            AnomalyType::Overdue,
            "逾期单据不能复核收口，需特殊处理",
            &auth.user,
            Some(task.version),
        )
        .map_err(|e| bad_request_response(&e.to_string()))?;
        return Err(bad_request_response("逾期单据不能复核收口，需特殊处理"));
    }

    let old_status = task.status;
    let old_sub_status = task.sub_status;
    let new_status = TaskStatus::VerificationCompleted;

    conn.execute(
        "UPDATE followup_tasks SET status = ?1, current_handler_id = ?2,
         current_handler_name = ?3, version = version + 1, updated_at = ?4
         WHERE id = ?5 AND version = ?6",
        params![
            new_status.to_string(),
            auth.user.id.to_string(),
            auth.user.real_name.clone(),
            Utc::now().to_rfc3339(),
            task_id.to_string(),
            req.version,
        ],
    )
    .map_err(|e| bad_request_response(&e.to_string()))?;

    let _ = insert_processing_log(
        &conn,
        task_id,
        &auth.user,
        "运营主管复核收口",
        Some(old_status),
        Some(new_status),
        Some(old_sub_status),
        Some(TaskSubStatus::Normal),
        req.remark.clone(),
        Some(task.version),
    )
    .map_err(|e| bad_request_response(&e.to_string()))?;

    let task = get_task_by_id(&conn, task_id).map_err(|e| bad_request_response(&e.to_string()))?;

    Ok((Status::Ok, Json(ApiResponse::success(task))))
}

#[post("/tasks/<id>/reject", data = "<req>")]
pub fn reject_task(
    auth: AuthGuard,
    id: &str,
    req: Json<RejectTaskRequest>,
) -> Result<(Status, Json<ApiResponse<FollowupTask>>), (Status, Json<ApiResponse<()>>)> {
    let role_guard = RoleGuard::new(vec![UserRole::Ophthalmologist]);
    if !role_guard.check(auth.user.role) {
        return Err(forbidden_response("只有眼科医生可以退回补正"));
    }

    let task_id = parse_uuid(id)?;
    let conn = get_connection().map_err(|e| bad_request_response(&e.to_string()))?;

    let task = get_task_by_id(&conn, task_id).map_err(|_| not_found_response("随访任务不存在"))?;

    if task.version != req.version {
        let _ = insert_anomaly_cause(
            &conn,
            task_id,
            AnomalyType::StatusConflict,
            "数据版本冲突，乐观锁检测到并发修改",
            &auth.user,
            Some(task.version),
        )
        .map_err(|e| bad_request_response(&e.to_string()))?;
        return Err(conflict_response("数据版本冲突，请刷新后重试"));
    }

    if task.status != TaskStatus::PendingVerification {
        return Err(bad_request_response(&format!(
            "当前状态为{}，无法退回补正",
            task.status
        )));
    }

    let old_status = task.status;
    let old_sub_status = task.sub_status;
    let new_sub_status = TaskSubStatus::ReturnedForCorrection;

    conn.execute(
        "UPDATE followup_tasks SET sub_status = ?1, ophthalmologist_processed = 0,
         ophthalmologist_processed_at = NULL, version = version + 1, updated_at = ?2
         WHERE id = ?3 AND version = ?4",
        params![
            new_sub_status.to_string(),
            Utc::now().to_rfc3339(),
            task_id.to_string(),
            req.version,
        ],
    )
    .map_err(|e| bad_request_response(&e.to_string()))?;

    let _ = insert_processing_log(
        &conn,
        task_id,
        &auth.user,
        "退回补正",
        Some(old_status),
        Some(old_status),
        Some(old_sub_status),
        Some(new_sub_status),
        Some(req.reason.clone()),
        Some(task.version),
    )
    .map_err(|e| bad_request_response(&e.to_string()))?;

    let _ = insert_anomaly_cause(
        &conn,
        task_id,
        AnomalyType::ReturnedForCorrection,
        &req.reason,
        &auth.user,
        Some(task.version),
    )
    .map_err(|e| bad_request_response(&e.to_string()))?;

    let task = get_task_by_id(&conn, task_id).map_err(|e| bad_request_response(&e.to_string()))?;

    Ok((Status::Ok, Json(ApiResponse::success(task))))
}

#[post("/tasks/batch", data = "<req>")]
pub fn batch_process(
    auth: AuthGuard,
    req: Json<BatchProcessRequest>,
) -> Result<
    (Status, Json<ApiResponse<BatchProcessResponse>>),
    (Status, Json<ApiResponse<()>>),
> {
    let role_guard = RoleGuard::new(vec![UserRole::OperationsManager]);
    if !role_guard.check(auth.user.role) {
        return Err(forbidden_response("只有运营主管可以执行月底批量处理"));
    }

    let conn = get_connection().map_err(|e| bad_request_response(&e.to_string()))?;

    let mut successes: Vec<BatchSuccessItem> = Vec::new();
    let mut failures: Vec<BatchFailureItem> = Vec::new();

    let batch_items: Vec<(Uuid, i32)> = if !req.items.is_empty() {
        req.items.iter().map(|i| (i.id, i.version)).collect()
    } else if !req.task_ids.is_empty() {
        let mut items = Vec::new();
        for task_id in &req.task_ids {
            if let Ok(task) = get_task_by_id(&conn, *task_id) {
                items.push((task.id, task.version));
            } else {
                failures.push(BatchFailureItem {
                    id: *task_id,
                    task_no: "未知".to_string(),
                    patient_name: "未知".to_string(),
                    cause_type: "status_mismatch".to_string(),
                    cause_detail: "随访任务不存在".to_string(),
                    log_id: None,
                    anomaly_id: None,
                });
            }
        }
        items
    } else {
        return Err(bad_request_response("请提供要处理的任务"));
    };

    for (task_id, item_version) in &batch_items {
        let task_result = get_task_by_id(&conn, *task_id);
        if task_result.is_err() {
            failures.push(BatchFailureItem {
                id: *task_id,
                task_no: "未知".to_string(),
                patient_name: "未知".to_string(),
                cause_type: "status_mismatch".to_string(),
                cause_detail: "随访任务不存在".to_string(),
                log_id: None,
                anomaly_id: None,
            });
            continue;
        }

        let task = task_result.unwrap();

        if task.version != *item_version {
            let anomaly_id = insert_anomaly_cause(
                &conn,
                task.id,
                AnomalyType::StatusConflict,
                "数据版本冲突，乐观锁检测到并发修改",
                &auth.user,
                Some(task.version),
            )
            .map_err(|e| bad_request_response(&e.to_string()))?;

            let log_id = insert_processing_log(
                &conn,
                task.id,
                &auth.user,
                "批量处理失败",
                Some(task.status),
                Some(task.status),
                Some(task.sub_status),
                Some(TaskSubStatus::StatusConflict),
                Some("数据版本冲突".to_string()),
                Some(task.version),
            )
            .map_err(|e| bad_request_response(&e.to_string()))?;

            failures.push(BatchFailureItem {
                id: task.id,
                task_no: task.task_no.clone(),
                patient_name: task.patient_name.clone(),
                cause_type: "status_conflict".to_string(),
                cause_detail: "数据版本冲突，请刷新后重试".to_string(),
                log_id: Some(log_id),
                anomaly_id: Some(anomaly_id),
            });
            continue;
        }

        if task.sub_status == TaskSubStatus::Overdue {
            let anomaly_id = insert_anomaly_cause(
                &conn,
                task.id,
                AnomalyType::Overdue,
                "逾期单据不能整批放行，需单独处理",
                &auth.user,
                Some(task.version),
            )
            .map_err(|e| bad_request_response(&e.to_string()))?;

            let log_id = insert_processing_log(
                &conn,
                task.id,
                &auth.user,
                "批量处理失败",
                Some(task.status),
                Some(task.status),
                Some(task.sub_status),
                Some(task.sub_status),
                Some("逾期单据不能整批放行".to_string()),
                Some(task.version),
            )
            .map_err(|e| bad_request_response(&e.to_string()))?;

            failures.push(BatchFailureItem {
                id: task.id,
                task_no: task.task_no.clone(),
                patient_name: task.patient_name.clone(),
                cause_type: "overdue".to_string(),
                cause_detail: "逾期单据不能整批放行，需单独处理".to_string(),
                log_id: Some(log_id),
                anomaly_id: Some(anomaly_id),
            });
            continue;
        }

        if task.sub_status == TaskSubStatus::MissingMaterials {
            let missing = check_missing_evidence(&task.evidence_json);
            let anomaly_id = insert_anomaly_cause(
                &conn,
                task.id,
                AnomalyType::MissingMaterials,
                &format!("材料不完整，缺少：{}", missing.join("、")),
                &auth.user,
                Some(task.version),
            )
            .map_err(|e| bad_request_response(&e.to_string()))?;

            let log_id = insert_processing_log(
                &conn,
                task.id,
                &auth.user,
                "批量处理失败",
                Some(task.status),
                Some(task.status),
                Some(task.sub_status),
                Some(task.sub_status),
                Some("材料不完整".to_string()),
                Some(task.version),
            )
            .map_err(|e| bad_request_response(&e.to_string()))?;

            failures.push(BatchFailureItem {
                id: task.id,
                task_no: task.task_no.clone(),
                patient_name: task.patient_name.clone(),
                cause_type: "missing_materials".to_string(),
                cause_detail: format!("材料不完整，缺少：{}", missing.join("、")),
                log_id: Some(log_id),
                anomaly_id: Some(anomaly_id),
            });
            continue;
        }

        if task.sub_status == TaskSubStatus::StatusConflict {
            let log_id = insert_processing_log(
                &conn,
                task.id,
                &auth.user,
                "批量处理跳过",
                Some(task.status),
                Some(task.status),
                Some(task.sub_status),
                Some(task.sub_status),
                Some("状态冲突，批量自动跳过".to_string()),
                Some(task.version),
            )
            .map_err(|e| bad_request_response(&e.to_string()))?;

            failures.push(BatchFailureItem {
                id: task.id,
                task_no: task.task_no.clone(),
                patient_name: task.patient_name.clone(),
                cause_type: "status_conflict".to_string(),
                cause_detail: "状态冲突，批量自动跳过，请单独处理".to_string(),
                log_id: Some(log_id),
                anomaly_id: None,
            });
            continue;
        }

        if task.status != TaskStatus::PendingVerification {
            let anomaly_id = insert_anomaly_cause(
                &conn,
                task.id,
                AnomalyType::StatusMismatch,
                &format!("当前状态为{}，无法复核收口", task.status),
                &auth.user,
                Some(task.version),
            )
            .map_err(|e| bad_request_response(&e.to_string()))?;

            failures.push(BatchFailureItem {
                id: task.id,
                task_no: task.task_no.clone(),
                patient_name: task.patient_name.clone(),
                cause_type: "status_mismatch".to_string(),
                cause_detail: format!("当前状态为{}，无法复核收口", task.status),
                log_id: None,
                anomaly_id: Some(anomaly_id),
            });
            continue;
        }

        if task.sub_status == TaskSubStatus::ReturnedForCorrection {
            let log_id = insert_processing_log(
                &conn,
                task.id,
                &auth.user,
                "批量处理失败",
                Some(task.status),
                Some(task.status),
                Some(task.sub_status),
                Some(task.sub_status),
                Some("退回补正中，无法批量处理".to_string()),
                Some(task.version),
            )
            .map_err(|e| bad_request_response(&e.to_string()))?;

            failures.push(BatchFailureItem {
                id: task.id,
                task_no: task.task_no.clone(),
                patient_name: task.patient_name.clone(),
                cause_type: "returned_for_correction".to_string(),
                cause_detail: "退回补正中，无法批量处理".to_string(),
                log_id: Some(log_id),
                anomaly_id: None,
            });
            continue;
        }

        if task.current_handler_id.is_none()
            || task.current_handler_name.is_none()
            || task.sub_status != TaskSubStatus::Normal
            || !task.ophthalmologist_processed
        {
            failures.push(BatchFailureItem {
                id: task.id,
                task_no: task.task_no.clone(),
                patient_name: task.patient_name.clone(),
                cause_type: "status_mismatch".to_string(),
                cause_detail: "眼科医生尚未办理，无法复核收口".to_string(),
                log_id: None,
                anomaly_id: None,
            });
            continue;
        }

        let old_status = task.status;
        let old_sub_status = task.sub_status;
        let new_status = TaskStatus::VerificationCompleted;
        let remark = req.remark.clone().unwrap_or_else(|| "月底批量处理".to_string());

        let update_result = conn.execute(
            "UPDATE followup_tasks SET status = ?1, current_handler_id = ?2,
             current_handler_name = ?3, version = version + 1, updated_at = ?4
             WHERE id = ?5 AND version = ?6",
            params![
                new_status.to_string(),
                auth.user.id.to_string(),
                auth.user.real_name.clone(),
                Utc::now().to_rfc3339(),
                task.id.to_string(),
                *item_version,
            ],
        );

        if update_result.is_err() {
            failures.push(BatchFailureItem {
                id: task.id,
                task_no: task.task_no.clone(),
                patient_name: task.patient_name.clone(),
                cause_type: "status_mismatch".to_string(),
                cause_detail: "更新失败，请重试".to_string(),
                log_id: None,
                anomaly_id: None,
            });
            continue;
        }

        let _ = insert_processing_log(
            &conn,
            task.id,
            &auth.user,
            "月底批量复核收口",
            Some(old_status),
            Some(new_status),
            Some(old_sub_status),
            Some(TaskSubStatus::Normal),
            Some(remark.clone()),
            Some(*item_version),
        )
        .map_err(|e| bad_request_response(&e.to_string()))?;

        successes.push(BatchSuccessItem {
            id: task.id,
            task_no: task.task_no.clone(),
            patient_name: task.patient_name.clone(),
            new_status: new_status.to_string(),
        });
    }

    let mut failures_by_type: HashMap<String, Vec<BatchFailureItem>> = HashMap::new();
    for failure in &failures {
        failures_by_type
            .entry(failure.cause_type.clone())
            .or_insert_with(Vec::new)
            .push(failure.clone());
    }

    let response = BatchProcessResponse {
        success_count: successes.len(),
        failure_count: failures.len(),
        successes,
        failures,
        failures_by_type,
    };

    Ok((Status::Ok, Json(ApiResponse::success(response))))
}

#[get("/tasks/<id>/attachments")]
pub fn get_attachments(
    auth: AuthGuard,
    id: &str,
) -> Result<(Status, Json<ApiResponse<Vec<Attachment>>>), (Status, Json<ApiResponse<()>>)> {
    let task_id = parse_uuid(id)?;
    let conn = get_connection().map_err(|e| bad_request_response(&e.to_string()))?;

    let mut stmt = conn
        .prepare(
            "SELECT id, task_id, file_name, file_type, file_size, uploaded_by, uploaded_at
             FROM attachments WHERE task_id = ?1 ORDER BY uploaded_at DESC",
        )
        .map_err(|e| bad_request_response(&e.to_string()))?;

    let attachments = stmt
        .query_map(params![task_id.to_string()], |row| {
            Ok(Attachment {
                id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
                task_id: Uuid::parse_str(&row.get::<_, String>(1)?).unwrap(),
                file_name: row.get(2)?,
                file_type: row.get(3)?,
                file_size: row.get(4)?,
                uploaded_by: Uuid::parse_str(&row.get::<_, String>(5)?).unwrap(),
                uploaded_at: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(6)?)
                    .unwrap()
                    .with_timezone(&Utc),
            })
        })
        .map_err(|e| bad_request_response(&e.to_string()))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| bad_request_response(&e.to_string()))?;

    Ok((Status::Ok, Json(ApiResponse::success(attachments))))
}

#[post("/tasks/<id>/attachments", data = "<req>")]
pub fn add_attachment(
    auth: AuthGuard,
    id: &str,
    req: Json<CreateAttachmentRequest>,
) -> Result<(Status, Json<ApiResponse<Attachment>>), (Status, Json<ApiResponse<()>>)> {
    let task_id = parse_uuid(id)?;
    let conn = get_connection().map_err(|e| bad_request_response(&e.to_string()))?;

    let _task = get_task_by_id(&conn, task_id).map_err(|_| not_found_response("随访任务不存在"))?;

    let attachment_id = Uuid::new_v4();

    conn.execute(
        "INSERT INTO attachments (id, task_id, file_name, file_type, file_size, uploaded_by, uploaded_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![
            attachment_id.to_string(),
            task_id.to_string(),
            req.file_name,
            req.file_type,
            req.file_size,
            auth.user.id.to_string(),
            Utc::now().to_rfc3339(),
        ],
    )
    .map_err(|e| bad_request_response(&e.to_string()))?;

    let attachment = Attachment {
        id: attachment_id,
        task_id,
        file_name: req.file_name.clone(),
        file_type: req.file_type.clone(),
        file_size: req.file_size,
        uploaded_by: auth.user.id,
        uploaded_at: Utc::now(),
    };

    Ok((Status::Created, Json(ApiResponse::success(attachment))))
}

#[get("/tasks/<id>/logs")]
pub fn get_logs(
    auth: AuthGuard,
    id: &str,
) -> Result<(Status, Json<ApiResponse<Vec<ProcessingLog>>>), (Status, Json<ApiResponse<()>>)> {
    let task_id = parse_uuid(id)?;
    let conn = get_connection().map_err(|e| bad_request_response(&e.to_string()))?;

    let mut stmt = conn
        .prepare(
            "SELECT id, task_id, operator_id, operator_name, operator_role,
                    action, old_status, new_status, old_sub_status, new_sub_status,
                    remark, version, created_at
             FROM processing_logs WHERE task_id = ?1 ORDER BY created_at DESC",
        )
        .map_err(|e| bad_request_response(&e.to_string()))?;

    let logs = stmt
        .query_map(params![task_id.to_string()], |row| {
            Ok(ProcessingLog {
                id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
                task_id: Uuid::parse_str(&row.get::<_, String>(1)?).unwrap(),
                operator_id: Uuid::parse_str(&row.get::<_, String>(2)?).unwrap(),
                operator_name: row.get(3)?,
                operator_role: row.get(4)?,
                action: row.get(5)?,
                old_status: row.get(6)?,
                new_status: row.get(7)?,
                old_sub_status: row.get(8)?,
                new_sub_status: row.get(9)?,
                remark: row.get(10)?,
                version: row.get(11)?,
                created_at: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(12)?)
                    .unwrap()
                    .with_timezone(&Utc),
            })
        })
        .map_err(|e| bad_request_response(&e.to_string()))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| bad_request_response(&e.to_string()))?;

    Ok((Status::Ok, Json(ApiResponse::success(logs))))
}

#[get("/tasks/<id>/anomaly-causes")]
pub fn get_anomaly_causes(
    auth: AuthGuard,
    id: &str,
) -> Result<(Status, Json<ApiResponse<Vec<AnomalyCause>>>), (Status, Json<ApiResponse<()>>)> {
    let task_id = parse_uuid(id)?;
    let conn = get_connection().map_err(|e| bad_request_response(&e.to_string()))?;

    let mut stmt = conn
        .prepare(
            "SELECT id, task_id, cause_type, cause_detail, reported_by, reported_by_name,
                    processed_by, processed_by_name, resolution, version, reported_at
             FROM anomaly_causes WHERE task_id = ?1 ORDER BY reported_at DESC",
        )
        .map_err(|e| bad_request_response(&e.to_string()))?;

    let anomaly_causes = stmt
        .query_map(params![task_id.to_string()], |row| {
            let cause_type_str: String = row.get(2)?;
            let cause_type = match cause_type_str.as_str() {
                "missing_materials" => AnomalyType::MissingMaterials,
                "overdue" => AnomalyType::Overdue,
                "returned_for_correction" => AnomalyType::ReturnedForCorrection,
                "status_conflict" => AnomalyType::StatusConflict,
                _ => AnomalyType::StatusMismatch,
            };

            Ok(AnomalyCause {
                id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
                task_id: Uuid::parse_str(&row.get::<_, String>(1)?).unwrap(),
                cause_type,
                cause_detail: row.get(3)?,
                reported_by: Uuid::parse_str(&row.get::<_, String>(4)?).unwrap(),
                reported_by_name: row.get(5)?,
                processed_by: row.get::<_, Option<String>>(6)?.map(|s| Uuid::parse_str(&s).unwrap()),
                processed_by_name: row.get(7)?,
                resolution: row.get(8)?,
                version: row.get(9)?,
                reported_at: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(10)?)
                    .unwrap()
                    .with_timezone(&Utc),
            })
        })
        .map_err(|e| bad_request_response(&e.to_string()))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| bad_request_response(&e.to_string()))?;

    Ok((Status::Ok, Json(ApiResponse::success(anomaly_causes))))
}

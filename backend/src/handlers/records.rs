use crate::{
    db::DbPool,
    middleware::auth::{get_current_user, require_role},
    models::{
        AbnormalReview, AbnormalReviewRequest, CreateRecordRequest, ImmunizationRecord,
        InoculationRegistration, OperationLog, RecordDetailResponse, RecordListResponse,
        ReviewRequest, SubmitRegistrationRequest, UpdateRecordRequest, calculate_warning,
        get_allowed_operations, get_next_owner, get_role_name,
    },
    ApiResponse,
};
use chrono::{Local, NaiveDate};
use poem::{
    Result, Request, handler, http::StatusCode, web::{Data, Json, Path},
};
use sqlx::{query, query_as, SqlitePool};

#[derive(serde::Serialize)]
pub struct RecordListResult {
    pub total: i64,
    pub list: Vec<RecordListResponse>,
}

async fn log_operation(
    pool: &SqlitePool,
    record_id: i64,
    operator_id: i64,
    operation: &str,
    from_status: Option<&str>,
    to_status: Option<&str>,
    remark: Option<&str>,
) -> Result<()> {
    query(
        "INSERT INTO record_operation_logs (
            record_id, operator_id, operation, from_status, to_status, remark
        ) VALUES (?, ?, ?, ?, ?, ?)"
    )
    .bind(record_id)
    .bind(operator_id)
    .bind(operation)
    .bind(from_status)
    .bind(to_status)
    .bind(remark)
    .execute(pool)
    .await
    .map_err(|e| poem::Error::from_string(
        format!("记录操作日志失败: {}", e),
        StatusCode::INTERNAL_SERVER_ERROR,
    ))?;
    Ok(())
}

async fn get_user_name(pool: &SqlitePool, user_id: i64) -> Result<Option<String>> {
    let result = query_as::<_, (Option<String>,)>(
        "SELECT real_name FROM users WHERE id = ?"
    )
    .bind(user_id)
    .fetch_optional(pool)
    .await
    .map_err(|e| poem::Error::from_string(
        format!("查询用户失败: {}", e),
        StatusCode::INTERNAL_SERVER_ERROR,
    ))?;
    Ok(result.and_then(|x| x.0))
}

async fn enrich_record_list(
    pool: &SqlitePool,
    records: Vec<ImmunizationRecord>,
    role: &str,
) -> Result<Vec<RecordListResponse>> {
    let mut result = Vec::new();

    for record in records {
        let (warning_level, warning_days) = calculate_warning(record.due_date);
        let allowed_ops = get_allowed_operations(
            &record.status,
            &record.current_stage,
            role,
            record.is_abnormal,
            record.auditor_id,
        );

        let plan_name = if let Some(plan_id) = record.plan_id {
            query_as::<_, (Option<String>,)>(
                "SELECT plan_name FROM immunization_plans WHERE id = ?"
            )
            .bind(plan_id)
            .fetch_optional(pool)
            .await
            .ok()
            .flatten()
            .and_then(|x| x.0)
        } else {
            None
        };

        let registrar_name = if let Some(id) = record.registrar_id {
            query_as::<_, (Option<String>,)>(
                "SELECT real_name FROM users WHERE id = ?"
            )
            .bind(id)
            .fetch_optional(pool)
            .await
            .ok()
            .flatten()
            .and_then(|x| x.0)
        } else {
            None
        };

        let auditor_name = if let Some(id) = record.auditor_id {
            query_as::<_, (Option<String>,)>(
                "SELECT real_name FROM users WHERE id = ?"
            )
            .bind(id)
            .fetch_optional(pool)
            .await
            .ok()
            .flatten()
            .and_then(|x| x.0)
        } else {
            None
        };

        let reviewer_name = if let Some(id) = record.reviewer_id {
            query_as::<_, (Option<String>,)>(
                "SELECT real_name FROM users WHERE id = ?"
            )
            .bind(id)
            .fetch_optional(pool)
            .await
            .ok()
            .flatten()
            .and_then(|x| x.0)
        } else {
            None
        };

        let (next_owner_role, next_action_label, role_scope) = get_next_owner(
            &record.status,
            record.auditor_id,
            record.is_abnormal,
            &record.current_stage,
        );

        result.push(RecordListResponse {
            record,
            plan_name,
            registrar_name,
            auditor_name,
            reviewer_name,
            allowed_operations: allowed_ops,
            warning_level,
            warning_days,
            next_owner_role,
            next_action_label,
            role_scope,
        });
    }

    Ok(result)
}

#[handler]
pub async fn list_records(
    pool: Data<&DbPool>,
    req: &Request,
) -> Result<Json<ApiResponse<RecordListResult>>> {
    let claims = get_current_user(req)?;

    let status_param: Option<String> = req.uri().query().and_then(|q| {
        q.split('&').find_map(|pair| {
            let mut parts = pair.splitn(2, '=');
            if parts.next() == Some("status") {
                parts.next().map(|s| {
                    s.split(',').map(|x| x.trim().to_string()).collect::<Vec<_>>().join(",")
                })
            } else {
                None
            }
        })
    });

    let status_list: Vec<String> = status_param
        .map(|s| s.split(',').filter(|x| !x.is_empty()).map(|x| x.to_string()).collect())
        .unwrap_or_default();

    let mut conditions: Vec<String> = Vec::new();

    match claims.role.as_str() {
        "registrar" => {
            conditions.push("registrar_id = ?".to_string());
        }
        "auditor" => {
            conditions.push("auditor_id IS NULL".to_string());
        }
        "reviewer" => {}
        _ => {}
    }

    if !status_list.is_empty() {
        let placeholders = status_list.iter().map(|_| "?").collect::<Vec<_>>().join(", ");
        conditions.push(format!("status IN ({})", placeholders));
    }

    let mut sql = "SELECT * FROM immunization_records".to_string();
    if !conditions.is_empty() {
        sql.push_str(" WHERE ");
        sql.push_str(&conditions.join(" AND "));
    }
    sql.push_str(" ORDER BY created_at DESC");

    let mut query_builder = sqlx::query_as::<_, ImmunizationRecord>(&sql);
    if claims.role == "registrar" {
        query_builder = query_builder.bind(claims.sub);
    }
    for s in &status_list {
        query_builder = query_builder.bind(s);
    }

    let records = query_builder
        .fetch_all(pool.0)
        .await
        .map_err(|e| poem::Error::from_string(
            format!("查询失败: {}", e),
            StatusCode::INTERNAL_SERVER_ERROR,
        ))?;

    let total = records.len() as i64;
    let list = enrich_record_list(pool.0, records, &claims.role).await?;

    Ok(Json(ApiResponse::success(RecordListResult { total, list })))
}

#[handler]
pub async fn get_record(
    pool: Data<&DbPool>,
    req: &Request,
    id: Path<i64>,
) -> Result<Json<ApiResponse<RecordDetailResponse>>> {
    let claims = get_current_user(req)?;

    let record = query_as::<_, ImmunizationRecord>(
        "SELECT * FROM immunization_records WHERE id = ?"
    )
    .bind(id.0)
    .fetch_optional(pool.0)
    .await
    .map_err(|e| poem::Error::from_string(
        format!("查询失败: {}", e),
        StatusCode::INTERNAL_SERVER_ERROR,
    ))?;

    let record = match record {
        Some(r) => r,
        None => {
            return Ok(Json(ApiResponse::error(404, "记录不存在")));
        }
    };

    let inoculation = query_as::<_, InoculationRegistration>(
        "SELECT * FROM inoculation_registrations WHERE record_id = ?"
    )
    .bind(id.0)
    .fetch_optional(pool.0)
    .await
    .map_err(|e| poem::Error::from_string(
        format!("查询失败: {}", e),
        StatusCode::INTERNAL_SERVER_ERROR,
    ))?;

    let abnormal_review = query_as::<_, AbnormalReview>(
        "SELECT * FROM abnormal_reviews WHERE record_id = ?"
    )
    .bind(id.0)
    .fetch_optional(pool.0)
    .await
    .map_err(|e| poem::Error::from_string(
        format!("查询失败: {}", e),
        StatusCode::INTERNAL_SERVER_ERROR,
    ))?;

    let operation_logs = query_as::<_, OperationLog>(
        "SELECT l.*, u.real_name as operator_name 
         FROM record_operation_logs l 
         LEFT JOIN users u ON l.operator_id = u.id 
         WHERE l.record_id = ? 
         ORDER BY l.created_at DESC"
    )
    .bind(id.0)
    .fetch_all(pool.0)
    .await
    .map_err(|e| poem::Error::from_string(
        format!("查询失败: {}", e),
        StatusCode::INTERNAL_SERVER_ERROR,
    ))?;

    let (warning_level, warning_days) = calculate_warning(record.due_date);
    let allowed_ops = get_allowed_operations(
        &record.status,
        &record.current_stage,
        &claims.role,
        record.is_abnormal,
        record.auditor_id,
    );

    let registrar_name = if let Some(id) = record.registrar_id {
        get_user_name(pool.0, id).await?
    } else {
        None
    };

    let auditor_name = if let Some(id) = record.auditor_id {
        get_user_name(pool.0, id).await?
    } else {
        None
    };

    let reviewer_name = if let Some(id) = record.reviewer_id {
        get_user_name(pool.0, id).await?
    } else {
        None
    };

    let (next_owner_role, next_action_label, role_scope) = get_next_owner(
        &record.status,
        record.auditor_id,
        record.is_abnormal,
        &record.current_stage,
    );

    Ok(Json(ApiResponse::success(RecordDetailResponse {
        record,
        inoculation,
        abnormal_review,
        operation_logs,
        allowed_operations: allowed_ops,
        registrar_name,
        auditor_name,
        reviewer_name,
        warning_level,
        warning_days,
        next_owner_role,
        next_action_label,
        role_scope,
    })))
}

#[handler]
pub async fn create_record(
    pool: Data<&DbPool>,
    req: &Request,
    body: Json<CreateRecordRequest>,
) -> Result<Json<ApiResponse<ImmunizationRecord>>> {
    let claims = require_role(req, &["registrar"])?;

    let inoculation_date = match NaiveDate::parse_from_str(&body.inoculation_date, "%Y-%m-%d") {
        Ok(d) => d,
        Err(_) => {
            return Ok(Json(ApiResponse::error(400, "接种日期格式错误，应为 YYYY-MM-DD")));
        }
    };

    let due_date = match NaiveDate::parse_from_str(&body.due_date, "%Y-%m-%d") {
        Ok(d) => d,
        Err(_) => {
            return Ok(Json(ApiResponse::error(400, "到期日期格式错误，应为 YYYY-MM-DD")));
        }
    };

    let existing = query_as::<_, ImmunizationRecord>(
        "SELECT * FROM immunization_records WHERE record_no = ?"
    )
    .bind(&body.record_no)
    .fetch_optional(pool.0)
    .await
    .map_err(|e| poem::Error::from_string(
        format!("查询失败: {}", e),
        StatusCode::INTERNAL_SERVER_ERROR,
    ))?;

    if existing.is_some() {
        return Ok(Json(ApiResponse::error(400, "记录编号已存在")));
    }

    let is_abnormal = body.is_abnormal.unwrap_or(false);
    let material_shortage = body.material_shortage.unwrap_or(false);
    let timeout = body.timeout.unwrap_or(false);
    let current_stage = if is_abnormal { "review" } else { "registration" };

    let (warning_level, _) = calculate_warning(due_date);

    query(
        "INSERT INTO immunization_records (
            record_no, plan_id, vaccine_type, vaccine_batch, animal_type,
            animal_count, inoculation_date, operator, status, current_stage,
            warning_level, is_abnormal, abnormal_reason, material_shortage,
            timeout, timeout_reason, registrar_id, registered_at, due_date
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending_correction', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    )
    .bind(&body.record_no)
    .bind(body.plan_id)
    .bind(&body.vaccine_type)
    .bind(&body.vaccine_batch)
    .bind(&body.animal_type)
    .bind(body.animal_count)
    .bind(inoculation_date)
    .bind(&body.operator)
    .bind(current_stage)
    .bind(&warning_level)
    .bind(is_abnormal)
    .bind(body.abnormal_reason.as_deref())
    .bind(material_shortage)
    .bind(timeout)
    .bind(body.timeout_reason.as_deref())
    .bind(claims.sub)
    .bind(Local::now().naive_local())
    .bind(due_date)
    .execute(pool.0)
    .await
    .map_err(|e| poem::Error::from_string(
        format!("创建失败: {}", e),
        StatusCode::INTERNAL_SERVER_ERROR,
    ))?;

    let record = query_as::<_, ImmunizationRecord>(
        "SELECT * FROM immunization_records WHERE record_no = ?"
    )
    .bind(&body.record_no)
    .fetch_one(pool.0)
    .await
    .map_err(|e| poem::Error::from_string(
        format!("查询失败: {}", e),
        StatusCode::INTERNAL_SERVER_ERROR,
    ))?;

    let registrar_name = get_user_name(pool.0, claims.sub).await?.unwrap_or_default();
    let mut create_remark = "创建免疫记录".to_string();
    if timeout {
        let timeout_reason_str = body.timeout_reason.as_deref().unwrap_or("");
        create_remark = format!(
            "创建免疫记录，超时责任人：{}，超时原因：{}",
            registrar_name, timeout_reason_str
        );
    }

    log_operation(
        pool.0,
        record.id,
        claims.sub,
        "create",
        None,
        Some("pending_correction"),
        Some(&create_remark),
    ).await?;

    Ok(Json(ApiResponse::success(record)))
}

#[handler]
pub async fn update_record(
    pool: Data<&DbPool>,
    req: &Request,
    id: Path<i64>,
    body: Json<UpdateRecordRequest>,
) -> Result<Json<ApiResponse<ImmunizationRecord>>> {
    let claims = require_role(req, &["registrar"])?;

    let record = query_as::<_, ImmunizationRecord>(
        "SELECT * FROM immunization_records WHERE id = ?"
    )
    .bind(id.0)
    .fetch_optional(pool.0)
    .await
    .map_err(|e| poem::Error::from_string(
        format!("查询失败: {}", e),
        StatusCode::INTERNAL_SERVER_ERROR,
    ))?;

    let record = match record {
        Some(r) => r,
        None => {
            return Ok(Json(ApiResponse::error(404, "记录不存在")));
        }
    };

    if record.status != "pending_correction" {
        return Ok(Json(ApiResponse::error(403, "只有待补正状态的记录才能编辑")));
    }

    let mut sql_parts = Vec::new();
    let mut has_update = false;

    if body.vaccine_type.is_some() { sql_parts.push("vaccine_type = ?"); has_update = true; }
    if body.vaccine_batch.is_some() { sql_parts.push("vaccine_batch = ?"); has_update = true; }
    if body.animal_type.is_some() { sql_parts.push("animal_type = ?"); has_update = true; }
    if body.animal_count.is_some() { sql_parts.push("animal_count = ?"); has_update = true; }
    if body.inoculation_date.is_some() { sql_parts.push("inoculation_date = ?"); has_update = true; }
    if body.operator.is_some() { sql_parts.push("operator = ?"); has_update = true; }
    if body.due_date.is_some() { 
        sql_parts.push("due_date = ?"); 
        sql_parts.push("warning_level = ?");
        has_update = true; 
    }
    if body.is_abnormal.is_some() { 
        sql_parts.push("is_abnormal = ?"); 
        sql_parts.push("current_stage = ?");
        has_update = true; 
    }
    if body.abnormal_reason.is_some() { sql_parts.push("abnormal_reason = ?"); has_update = true; }
    if body.material_shortage.is_some() { sql_parts.push("material_shortage = ?"); has_update = true; }
    if body.timeout.is_some() { sql_parts.push("timeout = ?"); has_update = true; }
    if body.timeout_reason.is_some() { sql_parts.push("timeout_reason = ?"); has_update = true; }

    if !has_update {
        return Ok(Json(ApiResponse::success_msg("无更新内容")));
    }

    let sql = format!("UPDATE immunization_records SET {} WHERE id = ?", sql_parts.join(", "));
    let mut q = query(&sql);

    if let Some(v) = &body.vaccine_type { q = q.bind(v); }
    if let Some(v) = &body.vaccine_batch { q = q.bind(v); }
    if let Some(v) = &body.animal_type { q = q.bind(v); }
    if let Some(v) = body.animal_count { q = q.bind(v); }
    if let Some(v) = &body.inoculation_date {
        let date = match NaiveDate::parse_from_str(v, "%Y-%m-%d") {
            Ok(d) => d,
            Err(_) => {
                return Ok(Json(ApiResponse::error(400, "接种日期格式错误")));
            }
        };
        q = q.bind(date);
    }
    if let Some(v) = &body.operator { q = q.bind(v); }
    if let Some(v) = &body.due_date {
        let date = match NaiveDate::parse_from_str(v, "%Y-%m-%d") {
            Ok(d) => d,
            Err(_) => {
                return Ok(Json(ApiResponse::error(400, "到期日期格式错误")));
            }
        };
        q = q.bind(date);
        let (warning_level, _) = calculate_warning(date);
        q = q.bind(warning_level);
    }
    if let Some(v) = body.is_abnormal { 
        q = q.bind(v);
        let stage = if v { "review" } else { "registration" };
        q = q.bind(stage);
    }
    if let Some(v) = body.abnormal_reason.as_deref() { q = q.bind(v); }
    if let Some(v) = body.material_shortage { q = q.bind(v); }
    if let Some(v) = body.timeout { q = q.bind(v); }
    if let Some(v) = body.timeout_reason.as_deref() { q = q.bind(v); }
    
    q = q.bind(id.0);
    q.execute(pool.0)
        .await
        .map_err(|e| poem::Error::from_string(
            format!("更新失败: {}", e),
            StatusCode::INTERNAL_SERVER_ERROR,
        ))?;

    let updated = query_as::<_, ImmunizationRecord>(
        "SELECT * FROM immunization_records WHERE id = ?"
    )
    .bind(id.0)
    .fetch_one(pool.0)
    .await
    .map_err(|e| poem::Error::from_string(
        format!("查询失败: {}", e),
        StatusCode::INTERNAL_SERVER_ERROR,
    ))?;

    let registrar_name = get_user_name(pool.0, claims.sub).await?.unwrap_or_default();
    
    let (next_role, _, _) = get_next_owner(&record.status, record.auditor_id, record.is_abnormal, &record.current_stage);
    let next_role_name = next_role.map(|r| get_role_name(&r).to_string()).unwrap_or_else(|| "已办结".to_string());
    
    let (edit_operation, edit_remark) = if let Some(ref correction_reason) = body.correction_reason {
        ("correct", format!("补正人：{}，补正说明：{} →下一责任人：{}", registrar_name, correction_reason, next_role_name))
    } else {
        ("edit", format!("编辑免疫记录 →下一责任人：{}", next_role_name))
    };

    log_operation(
        pool.0,
        id.0,
        claims.sub,
        edit_operation,
        Some(&record.status),
        Some(&updated.status),
        Some(&edit_remark),
    ).await?;

    Ok(Json(ApiResponse::success(updated)))
}

#[handler]
pub async fn delete_record(
    pool: Data<&DbPool>,
    req: &Request,
    id: Path<i64>,
) -> Result<Json<ApiResponse<()>>> {
    let _claims = require_role(req, &["registrar"])?;

    let record = query_as::<_, ImmunizationRecord>(
        "SELECT * FROM immunization_records WHERE id = ?"
    )
    .bind(id.0)
    .fetch_optional(pool.0)
    .await
    .map_err(|e| poem::Error::from_string(
        format!("查询失败: {}", e),
        StatusCode::INTERNAL_SERVER_ERROR,
    ))?;

    if record.is_none() {
        return Ok(Json(ApiResponse::error(404, "记录不存在")));
    }

    let record = record.unwrap();

    if record.status != "pending_correction" {
        return Ok(Json(ApiResponse::error(403, "只有待补正状态的记录才能删除")));
    }

    query("DELETE FROM inoculation_registrations WHERE record_id = ?")
        .bind(id.0)
        .execute(pool.0)
        .await
        .map_err(|e| poem::Error::from_string(
            format!("删除失败: {}", e),
            StatusCode::INTERNAL_SERVER_ERROR,
        ))?;

    query("DELETE FROM abnormal_reviews WHERE record_id = ?")
        .bind(id.0)
        .execute(pool.0)
        .await
        .map_err(|e| poem::Error::from_string(
            format!("删除失败: {}", e),
            StatusCode::INTERNAL_SERVER_ERROR,
        ))?;

    query("DELETE FROM record_operation_logs WHERE record_id = ?")
        .bind(id.0)
        .execute(pool.0)
        .await
        .map_err(|e| poem::Error::from_string(
            format!("删除失败: {}", e),
            StatusCode::INTERNAL_SERVER_ERROR,
        ))?;

    query("DELETE FROM immunization_records WHERE id = ?")
        .bind(id.0)
        .execute(pool.0)
        .await
        .map_err(|e| poem::Error::from_string(
            format!("删除失败: {}", e),
            StatusCode::INTERNAL_SERVER_ERROR,
        ))?;

    Ok(Json(ApiResponse::success_msg("删除成功")))
}

#[handler]
pub async fn submit_record(
    pool: Data<&DbPool>,
    req: &Request,
    id: Path<i64>,
) -> Result<Json<ApiResponse<ImmunizationRecord>>> {
    let claims = require_role(req, &["registrar"])?;

    let record = query_as::<_, ImmunizationRecord>(
        "SELECT * FROM immunization_records WHERE id = ?"
    )
    .bind(id.0)
    .fetch_optional(pool.0)
    .await
    .map_err(|e| poem::Error::from_string(
        format!("查询失败: {}", e),
        StatusCode::INTERNAL_SERVER_ERROR,
    ))?;

    let record = match record {
        Some(r) => r,
        None => {
            return Ok(Json(ApiResponse::error(404, "记录不存在")));
        }
    };

    if record.status != "pending_correction" {
        return Ok(Json(ApiResponse::error(403, "只有待补正状态的记录才能提交")));
    }

    query(
        "UPDATE immunization_records SET 
            status = 'reviewing',
            correction_count = correction_count + 1,
            auditor_id = NULL,
            reviewer_id = NULL,
            audited_at = NULL,
            reviewed_at = NULL
        WHERE id = ?"
    )
    .bind(id.0)
    .execute(pool.0)
    .await
    .map_err(|e| poem::Error::from_string(
        format!("提交失败: {}", e),
        StatusCode::INTERNAL_SERVER_ERROR,
    ))?;

    let registrar_name = get_user_name(pool.0, claims.sub).await?.unwrap_or_default();
    let is_resubmit = record.correction_count > 0;
    
    let (next_role, _, _) = get_next_owner("reviewing", None, record.is_abnormal, &record.current_stage);
    let next_role_name = next_role.map(|r| get_role_name(&r).to_string()).unwrap_or_else(|| "已办结".to_string());
    
    let (submit_operation, submit_remark) = if is_resubmit {
        ("resubmit", format!("重新提交人：{} →下一责任人：{}", registrar_name, next_role_name))
    } else {
        ("submit", format!("提交人：{} →下一责任人：{}", registrar_name, next_role_name))
    };

    log_operation(
        pool.0,
        id.0,
        claims.sub,
        submit_operation,
        Some("pending_correction"),
        Some("reviewing"),
        Some(&submit_remark),
    ).await?;

    let updated = query_as::<_, ImmunizationRecord>(
        "SELECT * FROM immunization_records WHERE id = ?"
    )
    .bind(id.0)
    .fetch_one(pool.0)
    .await
    .map_err(|e| poem::Error::from_string(
        format!("查询失败: {}", e),
        StatusCode::INTERNAL_SERVER_ERROR,
    ))?;

    Ok(Json(ApiResponse::success(updated)))
}

#[handler]
pub async fn submit_inoculation(
    pool: Data<&DbPool>,
    req: &Request,
    id: Path<i64>,
    body: Json<SubmitRegistrationRequest>,
) -> Result<Json<ApiResponse<ImmunizationRecord>>> {
    let claims = require_role(req, &["registrar"])?;

    let record = query_as::<_, ImmunizationRecord>(
        "SELECT * FROM immunization_records WHERE id = ?"
    )
    .bind(id.0)
    .fetch_optional(pool.0)
    .await
    .map_err(|e| poem::Error::from_string(
        format!("查询失败: {}", e),
        StatusCode::INTERNAL_SERVER_ERROR,
    ))?;

    let record = match record {
        Some(r) => r,
        None => {
            return Ok(Json(ApiResponse::error(404, "记录不存在")));
        }
    };

    if record.current_stage != "registration" {
        return Ok(Json(ApiResponse::error(403, "只有在接种登记阶段才能填写接种登记信息")));
    }

    let existing = query_as::<_, (i64,)>(
        "SELECT COUNT(*) FROM inoculation_registrations WHERE record_id = ?"
    )
    .bind(id.0)
    .fetch_one(pool.0)
    .await
    .map_err(|e| poem::Error::from_string(
        format!("查询失败: {}", e),
        StatusCode::INTERNAL_SERVER_ERROR,
    ))?;

    if existing.0 > 0 {
        query(
            "UPDATE inoculation_registrations SET 
                actual_count = ?, vaccination_site = ?, 
                vaccine_manufacturer = ?, operator_signature = ?, remarks = ?
            WHERE record_id = ?"
        )
        .bind(body.actual_count)
        .bind(&body.vaccination_site)
        .bind(&body.vaccine_manufacturer)
        .bind(&body.operator_signature)
        .bind(body.remarks.as_deref())
        .bind(id.0)
        .execute(pool.0)
        .await
        .map_err(|e| poem::Error::from_string(
            format!("更新失败: {}", e),
            StatusCode::INTERNAL_SERVER_ERROR,
        ))?;
    } else {
        query(
            "INSERT INTO inoculation_registrations (
                record_id, actual_count, vaccination_site,
                vaccine_manufacturer, operator_signature, remarks
            ) VALUES (?, ?, ?, ?, ?, ?)"
        )
        .bind(id.0)
        .bind(body.actual_count)
        .bind(&body.vaccination_site)
        .bind(&body.vaccine_manufacturer)
        .bind(&body.operator_signature)
        .bind(body.remarks.as_deref())
        .execute(pool.0)
        .await
        .map_err(|e| poem::Error::from_string(
            format!("创建失败: {}", e),
            StatusCode::INTERNAL_SERVER_ERROR,
        ))?;
    }

    log_operation(
        pool.0,
        id.0,
        claims.sub,
        "inoculate",
        Some(&record.status),
        Some(&record.status),
        Some("填写接种登记信息"),
    ).await?;

    let updated = query_as::<_, ImmunizationRecord>(
        "SELECT * FROM immunization_records WHERE id = ?"
    )
    .bind(id.0)
    .fetch_one(pool.0)
    .await
    .map_err(|e| poem::Error::from_string(
        format!("查询失败: {}", e),
        StatusCode::INTERNAL_SERVER_ERROR,
    ))?;

    Ok(Json(ApiResponse::success(updated)))
}

#[handler]
pub async fn submit_abnormal_review(
    pool: Data<&DbPool>,
    req: &Request,
    id: Path<i64>,
    body: Json<AbnormalReviewRequest>,
) -> Result<Json<ApiResponse<ImmunizationRecord>>> {
    let claims = get_current_user(req)?;

    if !["registrar", "auditor"].contains(&claims.role.as_str()) {
        return Ok(Json(ApiResponse::error(403, "只有登记员和主管可以填写异常复查信息")));
    }

    let record = query_as::<_, ImmunizationRecord>(
        "SELECT * FROM immunization_records WHERE id = ?"
    )
    .bind(id.0)
    .fetch_optional(pool.0)
    .await
    .map_err(|e| poem::Error::from_string(
        format!("查询失败: {}", e),
        StatusCode::INTERNAL_SERVER_ERROR,
    ))?;

    let record = match record {
        Some(r) => r,
        None => {
            return Ok(Json(ApiResponse::error(404, "记录不存在")));
        }
    };

    if !record.is_abnormal {
        return Ok(Json(ApiResponse::error(400, "该记录没有异常情况，无需填写异常复查")));
    }

    let existing = query_as::<_, (i64,)>(
        "SELECT COUNT(*) FROM abnormal_reviews WHERE record_id = ?"
    )
    .bind(id.0)
    .fetch_one(pool.0)
    .await
    .map_err(|e| poem::Error::from_string(
        format!("查询失败: {}", e),
        StatusCode::INTERNAL_SERVER_ERROR,
    ))?;

    if existing.0 > 0 {
        query(
            "UPDATE abnormal_reviews SET 
                abnormal_type = ?, abnormal_count = ?, handling_measures = ?,
                review_result = ?, reviewer_signature = ?
            WHERE record_id = ?"
        )
        .bind(&body.abnormal_type)
        .bind(body.abnormal_count)
        .bind(&body.handling_measures)
        .bind(&body.review_result)
        .bind(&body.reviewer_signature)
        .bind(id.0)
        .execute(pool.0)
        .await
        .map_err(|e| poem::Error::from_string(
            format!("更新失败: {}", e),
            StatusCode::INTERNAL_SERVER_ERROR,
        ))?;
    } else {
        query(
            "INSERT INTO abnormal_reviews (
                record_id, abnormal_type, abnormal_count, handling_measures,
                review_result, reviewer_signature
            ) VALUES (?, ?, ?, ?, ?, ?)"
        )
        .bind(id.0)
        .bind(&body.abnormal_type)
        .bind(body.abnormal_count)
        .bind(&body.handling_measures)
        .bind(&body.review_result)
        .bind(&body.reviewer_signature)
        .execute(pool.0)
        .await
        .map_err(|e| poem::Error::from_string(
            format!("创建失败: {}", e),
            StatusCode::INTERNAL_SERVER_ERROR,
        ))?;
    }

    query(
        "UPDATE immunization_records SET current_stage = 'review' WHERE id = ?"
    )
    .bind(id.0)
    .execute(pool.0)
    .await
    .map_err(|e| poem::Error::from_string(
        format!("更新失败: {}", e),
        StatusCode::INTERNAL_SERVER_ERROR,
    ))?;

    log_operation(
        pool.0,
        id.0,
        claims.sub,
        "abnormal_review",
        Some(&record.status),
        Some(&record.status),
        Some("填写异常复查信息"),
    ).await?;

    let updated = query_as::<_, ImmunizationRecord>(
        "SELECT * FROM immunization_records WHERE id = ?"
    )
    .bind(id.0)
    .fetch_one(pool.0)
    .await
    .map_err(|e| poem::Error::from_string(
        format!("查询失败: {}", e),
        StatusCode::INTERNAL_SERVER_ERROR,
    ))?;

    Ok(Json(ApiResponse::success(updated)))
}

#[handler]
pub async fn audit_record(
    pool: Data<&DbPool>,
    req: &Request,
    id: Path<i64>,
    body: Json<ReviewRequest>,
) -> Result<Json<ApiResponse<ImmunizationRecord>>> {
    let claims = require_role(req, &["auditor"])?;

    let record = query_as::<_, ImmunizationRecord>(
        "SELECT * FROM immunization_records WHERE id = ?"
    )
    .bind(id.0)
    .fetch_optional(pool.0)
    .await
    .map_err(|e| poem::Error::from_string(
        format!("查询失败: {}", e),
        StatusCode::INTERNAL_SERVER_ERROR,
    ))?;

    let record = match record {
        Some(r) => r,
        None => {
            return Ok(Json(ApiResponse::error(404, "记录不存在")));
        }
    };

    if record.status != "reviewing" {
        return Ok(Json(ApiResponse::error(403, "只有复核中状态的记录才能审核")));
    }

    if record.auditor_id.is_some() {
        return Ok(Json(ApiResponse::error(403, "该记录已由主管审核，不能重复审核")));
    }

    let auditor_name = get_user_name(pool.0, claims.sub).await?.unwrap_or_default();

    match body.result.as_str() {
        "pass" => {
            let new_stage = if record.is_abnormal { "review" } else { &record.current_stage };
            query(
                "UPDATE immunization_records SET 
                    auditor_id = ?, audited_at = ?, current_stage = ?
                WHERE id = ?"
            )
            .bind(claims.sub)
            .bind(Local::now().naive_local())
            .bind(new_stage)
            .bind(id.0)
            .execute(pool.0)
            .await
            .map_err(|e| poem::Error::from_string(
                format!("审核失败: {}", e),
                StatusCode::INTERNAL_SERVER_ERROR,
            ))?;

            let (next_role, _, _) = get_next_owner("reviewing", Some(claims.sub), record.is_abnormal, &record.current_stage);
            let next_role_name = next_role.map(|r| get_role_name(&r).to_string()).unwrap_or_else(|| "已办结".to_string());
            let audit_pass_remark = format!("办理人：{} →下一责任人：{}", auditor_name, next_role_name);
            log_operation(
                pool.0,
                id.0,
                claims.sub,
                "audit_pass",
                Some("reviewing"),
                Some("reviewing"),
                Some(&audit_pass_remark),
            ).await?;
        }
        "reject" => {
            let correction_reason_str = body.correction_reason.as_deref().unwrap_or("");
            query(
                "UPDATE immunization_records SET 
                    status = 'pending_correction',
                    correction_reason = ?,
                    auditor_id = NULL,
                    audited_at = NULL
                WHERE id = ?"
            )
            .bind(body.correction_reason.as_deref())
            .bind(id.0)
            .execute(pool.0)
            .await
            .map_err(|e| poem::Error::from_string(
                format!("审核失败: {}", e),
                StatusCode::INTERNAL_SERVER_ERROR,
            ))?;

            let (next_role, _, _) = get_next_owner("pending_correction", None, record.is_abnormal, &record.current_stage);
            let next_role_name = next_role.map(|r| get_role_name(&r).to_string()).unwrap_or_else(|| "已办结".to_string());
            let reject_remark = format!("退回补正原因：{}，办理人：{} →下一责任人：{}", correction_reason_str, auditor_name, next_role_name);
            log_operation(
                pool.0,
                id.0,
                claims.sub,
                "audit_reject",
                Some("reviewing"),
                Some("pending_correction"),
                Some(&reject_remark),
            ).await?;
        }
        _ => {
            return Ok(Json(ApiResponse::error(400, "无效的审核结果，应为 pass 或 reject")));
        }
    }

    let updated = query_as::<_, ImmunizationRecord>(
        "SELECT * FROM immunization_records WHERE id = ?"
    )
    .bind(id.0)
    .fetch_one(pool.0)
    .await
    .map_err(|e| poem::Error::from_string(
        format!("查询失败: {}", e),
        StatusCode::INTERNAL_SERVER_ERROR,
    ))?;

    let msg = if body.result == "pass" { "审核通过成功" } else { "审核退回成功" };
    Ok(Json(ApiResponse {
        code: 200,
        message: msg.to_string(),
        data: Some(updated),
    }))
}

#[handler]
pub async fn review_record(
    pool: Data<&DbPool>,
    req: &Request,
    id: Path<i64>,
    body: Json<ReviewRequest>,
) -> Result<Json<ApiResponse<ImmunizationRecord>>> {
    let claims = require_role(req, &["reviewer"])?;

    let record = query_as::<_, ImmunizationRecord>(
        "SELECT * FROM immunization_records WHERE id = ?"
    )
    .bind(id.0)
    .fetch_optional(pool.0)
    .await
    .map_err(|e| poem::Error::from_string(
        format!("查询失败: {}", e),
        StatusCode::INTERNAL_SERVER_ERROR,
    ))?;

    let record = match record {
        Some(r) => r,
        None => {
            return Ok(Json(ApiResponse::error(404, "记录不存在")));
        }
    };

    if record.status != "reviewing" {
        return Ok(Json(ApiResponse::error(403, "只有复核中状态的记录才能复核")));
    }

    if record.auditor_id.is_none() {
        return Ok(Json(ApiResponse::error(403, "请先由主管审核后再进行场长复核")));
    }

    if record.reviewer_id.is_some() {
        return Ok(Json(ApiResponse::error(403, "该记录已由场长复核，不能重复复核")));
    }

    let reviewer_name = get_user_name(pool.0, claims.sub).await?.unwrap_or_default();

    match body.result.as_str() {
        "pass" => {
            query(
                "UPDATE immunization_records SET 
                    status = 'completed',
                    reviewer_id = ?, reviewed_at = ?
                WHERE id = ?"
            )
            .bind(claims.sub)
            .bind(Local::now().naive_local())
            .bind(id.0)
            .execute(pool.0)
            .await
            .map_err(|e| poem::Error::from_string(
                format!("复核失败: {}", e),
                StatusCode::INTERNAL_SERVER_ERROR,
            ))?;

            if let Some(plan_id) = record.plan_id {
                query(
                    "UPDATE immunization_plans SET status = 'completed' WHERE id = ?"
                )
                .bind(plan_id)
                .execute(pool.0)
                .await
                .map_err(|e| poem::Error::from_string(
                    format!("更新计划状态失败: {}", e),
                    StatusCode::INTERNAL_SERVER_ERROR,
                ))?;
            }

            let (next_role, _, _) = get_next_owner("completed", record.auditor_id, record.is_abnormal, &record.current_stage);
            let next_role_name = next_role.map(|r| get_role_name(&r).to_string()).unwrap_or_else(|| "已办结".to_string());
            let review_pass_remark = format!("复核人：{} →下一责任人：{}", reviewer_name, next_role_name);
            log_operation(
                pool.0,
                id.0,
                claims.sub,
                "review_pass",
                Some("reviewing"),
                Some("completed"),
                Some(&review_pass_remark),
            ).await?;
        }
        "reject" => {
            let correction_reason_str = body.correction_reason.as_deref().unwrap_or("");
            query(
                "UPDATE immunization_records SET 
                    status = 'pending_correction',
                    correction_reason = ?,
                    auditor_id = NULL,
                    audited_at = NULL,
                    reviewer_id = NULL,
                    reviewed_at = NULL
                WHERE id = ?"
            )
            .bind(body.correction_reason.as_deref())
            .bind(id.0)
            .execute(pool.0)
            .await
            .map_err(|e| poem::Error::from_string(
                format!("复核失败: {}", e),
                StatusCode::INTERNAL_SERVER_ERROR,
            ))?;

            let (next_role, _, _) = get_next_owner("pending_correction", None, record.is_abnormal, &record.current_stage);
            let next_role_name = next_role.map(|r| get_role_name(&r).to_string()).unwrap_or_else(|| "已办结".to_string());
            let reject_remark = format!("退回补正原因：{}，复核人：{} →下一责任人：{}", correction_reason_str, reviewer_name, next_role_name);
            log_operation(
                pool.0,
                id.0,
                claims.sub,
                "review_reject",
                Some("reviewing"),
                Some("pending_correction"),
                Some(&reject_remark),
            ).await?;
        }
        _ => {
            return Ok(Json(ApiResponse::error(400, "无效的复核结果，应为 pass 或 reject")));
        }
    }

    let updated = query_as::<_, ImmunizationRecord>(
        "SELECT * FROM immunization_records WHERE id = ?"
    )
    .bind(id.0)
    .fetch_one(pool.0)
    .await
    .map_err(|e| poem::Error::from_string(
        format!("查询失败: {}", e),
        StatusCode::INTERNAL_SERVER_ERROR,
    ))?;

    let msg = if body.result == "pass" { "复核通过成功" } else { "复核退回成功" };
    Ok(Json(ApiResponse {
        code: 200,
        message: msg.to_string(),
        data: Some(updated),
    }))
}

#[handler]
pub async fn get_operation_logs(
    pool: Data<&DbPool>,
    req: &Request,
    id: Path<i64>,
) -> Result<Json<ApiResponse<Vec<OperationLog>>>> {
    let _ = get_current_user(req)?;

    let record = query_as::<_, ImmunizationRecord>(
        "SELECT * FROM immunization_records WHERE id = ?"
    )
    .bind(id.0)
    .fetch_optional(pool.0)
    .await
    .map_err(|e| poem::Error::from_string(
        format!("查询失败: {}", e),
        StatusCode::INTERNAL_SERVER_ERROR,
    ))?;

    if record.is_none() {
        return Ok(Json(ApiResponse::error(404, "记录不存在")));
    }

    let operation_logs = query_as::<_, OperationLog>(
        "SELECT l.*, u.real_name as operator_name 
         FROM record_operation_logs l 
         LEFT JOIN users u ON l.operator_id = u.id 
         WHERE l.record_id = ? 
         ORDER BY l.created_at DESC"
    )
    .bind(id.0)
    .fetch_all(pool.0)
    .await
    .map_err(|e| poem::Error::from_string(
        format!("查询失败: {}", e),
        StatusCode::INTERNAL_SERVER_ERROR,
    ))?;

    Ok(Json(ApiResponse::success(operation_logs)))
}

use actix_web::{web, HttpResponse, Responder, HttpRequest};
use sqlx::{SqlitePool, Row};
use uuid::Uuid;
use crate::models::*;

fn get_current_user(req: &HttpRequest) -> User {
    let user_id = req.headers()
        .get("X-User-Id")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("u1");
    
    let user_role = req.headers()
        .get("X-User-Role")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("data_officer");
    
    let user_name = req.headers()
        .get("X-User-Name")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("用户");

    User {
        id: user_id.to_string(),
        username: String::new(),
        role: user_role.to_string(),
        name: user_name.to_string(),
        created_at: None,
    }
}

fn check_role(user: &User, allowed_roles: &[&str]) -> Result<(), String> {
    if allowed_roles.contains(&user.role.as_str()) {
        Ok(())
    } else {
        Err(format!(
            "权限不足：当前角色 {} 无权执行此操作，允许角色：{}",
            user.role,
            allowed_roles.join(", ")
        ))
    }
}

pub async fn login(req: web::Json<LoginRequest>, pool: web::Data<SqlitePool>) -> impl Responder {
    let result = sqlx::query_as::<_, User>(
        "SELECT id, username, role, name, created_at FROM users WHERE username = ? AND password = ?"
    )
    .bind(&req.username)
    .bind(&req.password)
    .fetch_one(pool.get_ref())
    .await;

    match result {
        Ok(user) => {
            let token = format!("token_{}", user.id);
            HttpResponse::Ok().json(ApiResponse::success(LoginResponse { token, user }))
        }
        Err(_) => HttpResponse::Unauthorized().json(ApiResponse::<()>::error("用户名或密码错误")),
    }
}

pub async fn current_user(req: HttpRequest) -> impl Responder {
    let user = get_current_user(&req);
    HttpResponse::Ok().json(ApiResponse::success(user))
}

pub async fn list_visas(
    query: web::Query<VisaListQuery>,
    pool: web::Data<SqlitePool>,
) -> impl Responder {
    let page = query.page.unwrap_or(1);
    let page_size = query.page_size.unwrap_or(50);
    let offset = (page - 1) * page_size;

    let mut sql = "SELECT * FROM visa_applications WHERE 1=1".to_string();
    let mut count_sql = "SELECT COUNT(*) FROM visa_applications WHERE 1=1".to_string();
    let mut params: Vec<String> = Vec::new();

    if let Some(status) = &query.status {
        sql.push_str(" AND status = ?");
        count_sql.push_str(" AND status = ?");
        params.push(status.clone());
    }

    if let Some(stage) = &query.stage {
        sql.push_str(" AND current_stage = ?");
        count_sql.push_str(" AND current_stage = ?");
        params.push(stage.clone());
    }

    if let Some(project_name) = &query.project_name {
        sql.push_str(" AND project_name LIKE ?");
        count_sql.push_str(" AND project_name LIKE ?");
        params.push(format!("%{}%", project_name));
    }

    if let Some(visa_type) = &query.visa_type {
        sql.push_str(" AND visa_type = ?");
        count_sql.push_str(" AND visa_type = ?");
        params.push(visa_type.clone());
    }

    if let Some(keyword) = &query.keyword {
        sql.push_str(" AND (visa_no LIKE ? OR description LIKE ?)");
        count_sql.push_str(" AND (visa_no LIKE ? OR description LIKE ?)");
        params.push(format!("%{}%", keyword));
        params.push(format!("%{}%", keyword));
    }

    sql.push_str(" ORDER BY created_at DESC LIMIT ? OFFSET ?");

    let total: i64 = {
        let mut q = sqlx::query_scalar(&count_sql);
        for p in &params {
            q = q.bind(p);
        }
        q.fetch_one(pool.get_ref()).await.unwrap_or(0)
    };

    let items: Vec<VisaApplication> = {
        let mut q = sqlx::query_as::<_, VisaApplication>(&sql);
        for p in &params {
            q = q.bind(p);
        }
        q = q.bind(page_size as i32).bind(offset as i32);
        q.fetch_all(pool.get_ref()).await.unwrap_or_default()
    };

    HttpResponse::Ok().json(ApiResponse::success(VisaListResponse {
        total,
        page,
        page_size,
        items,
    }))
}

pub async fn get_visa(
    id: web::Path<String>,
    pool: web::Data<SqlitePool>,
) -> impl Responder {
    let result = sqlx::query_as::<_, VisaApplication>(
        "SELECT * FROM visa_applications WHERE id = ?"
    )
    .bind(id.into_inner())
    .fetch_one(pool.get_ref())
    .await;

    match result {
        Ok(visa) => HttpResponse::Ok().json(ApiResponse::success(visa)),
        Err(_) => HttpResponse::NotFound().json(ApiResponse::<()>::error("签证申请单不存在")),
    }
}

pub async fn create_visa(
    req: HttpRequest,
    body: web::Json<CreateVisaRequest>,
    pool: web::Data<SqlitePool>,
) -> impl Responder {
    let user = get_current_user(&req);
    
    if let Err(e) = check_role(&user, &["data_officer"]) {
        return HttpResponse::Forbidden().json(ApiResponse::<()>::error(&e));
    }

    let id = Uuid::new_v4().to_string();

    let result = sqlx::query(
        r#"INSERT INTO visa_applications 
           (id, visa_no, project_name, visa_type, description, amount, status, created_by, current_stage, evidence_count, correction_count)
           VALUES (?, ?, ?, ?, ?, ?, 'pending_verification', ?, 'engineering_visa', 0, 0)"#
    )
    .bind(&id)
    .bind(&body.visa_no)
    .bind(&body.project_name)
    .bind(&body.visa_type)
    .bind(&body.description)
    .bind(body.amount)
    .bind(&user.id)
    .execute(pool.get_ref())
    .await;

    match result {
        Ok(_) => {
            let log_id = Uuid::new_v4().to_string();
            let _ = sqlx::query(
                "INSERT INTO visa_process_logs (id, visa_id, action, actor, actor_role, from_status, to_status, remark) 
                 VALUES (?, ?, 'create', ?, ?, NULL, 'pending_verification', '创建签证单')"
            )
            .bind(&log_id)
            .bind(&id)
            .bind(&user.id)
            .bind(&user.role)
            .execute(pool.get_ref())
            .await;

            let visa = sqlx::query_as::<_, VisaApplication>(
                "SELECT * FROM visa_applications WHERE id = ?"
            )
            .bind(&id)
            .fetch_one(pool.get_ref())
            .await
            .unwrap();

            HttpResponse::Ok().json(ApiResponse::success(visa))
        }
        Err(e) => HttpResponse::BadRequest().json(ApiResponse::<()>::error(&format!("创建失败: {}", e))),
    }
}

pub async fn update_visa(
    id: web::Path<String>,
    req: HttpRequest,
    body: web::Json<UpdateVisaRequest>,
    pool: web::Data<SqlitePool>,
) -> impl Responder {
    let user = get_current_user(&req);
    
    if let Err(e) = check_role(&user, &["data_officer"]) {
        return HttpResponse::Forbidden().json(ApiResponse::<()>::error(&e));
    }

    let visa_id = id.into_inner();
    
    let result = sqlx::query(
        r#"UPDATE visa_applications 
           SET project_name = COALESCE(?, project_name),
               visa_type = COALESCE(?, visa_type),
               description = COALESCE(?, description),
               amount = COALESCE(?, amount),
               updated_at = CURRENT_TIMESTAMP
           WHERE id = ?"#
    )
    .bind(&body.project_name)
    .bind(&body.visa_type)
    .bind(&body.description)
    .bind(body.amount)
    .bind(&visa_id)
    .execute(pool.get_ref())
    .await;

    match result {
        Ok(_) => {
            let visa = sqlx::query_as::<_, VisaApplication>(
                "SELECT * FROM visa_applications WHERE id = ?"
            )
            .bind(&visa_id)
            .fetch_one(pool.get_ref())
            .await
            .unwrap();

            HttpResponse::Ok().json(ApiResponse::success(visa))
        }
        Err(e) => HttpResponse::BadRequest().json(ApiResponse::<()>::error(&format!("更新失败: {}", e))),
    }
}

pub async fn push_to_site_verification(
    id: web::Path<String>,
    req: HttpRequest,
    pool: web::Data<SqlitePool>,
) -> impl Responder {
    let user = get_current_user(&req);
    
    if let Err(e) = check_role(&user, &["data_officer"]) {
        return HttpResponse::Forbidden().json(ApiResponse::<()>::error(&e));
    }

    let visa_id = id.into_inner();

    let visa = match sqlx::query_as::<_, VisaApplication>(
        "SELECT * FROM visa_applications WHERE id = ?"
    )
    .bind(&visa_id)
    .fetch_one(pool.get_ref())
    .await {
        Ok(v) => v,
        Err(_) => return HttpResponse::NotFound().json(ApiResponse::<()>::error("签证申请单不存在")),
    };

    if visa.current_stage != "engineering_visa" {
        return HttpResponse::BadRequest().json(ApiResponse::<()>::error(
            &format!("当前阶段为 {}, 仅工程签证阶段可提交到现场确认", visa.current_stage)
        ));
    }

    let mut tx = pool.begin().await.unwrap();

    sqlx::query(
        r#"UPDATE visa_applications 
           SET current_stage = 'site_verification',
               status = 'pending_verification',
               updated_at = CURRENT_TIMESTAMP
           WHERE id = ?"#
    )
    .bind(&visa_id)
    .execute(&mut *tx)
    .await
    .unwrap();

    let log_id = Uuid::new_v4().to_string();
    sqlx::query(
        r#"INSERT INTO visa_process_logs (id, visa_id, action, actor, actor_role, from_status, to_status, remark)
           VALUES (?, ?, 'push_to_site', ?, ?, ?, 'pending_verification', '提交到现场确认')"#
    )
    .bind(&log_id)
    .bind(&visa_id)
    .bind(&user.id)
    .bind(&user.role)
    .bind(&visa.status)
    .execute(&mut *tx)
    .await
    .unwrap();

    tx.commit().await.unwrap();

    let updated = sqlx::query_as::<_, VisaApplication>(
        "SELECT * FROM visa_applications WHERE id = ?"
    )
    .bind(&visa_id)
    .fetch_one(pool.get_ref())
    .await
    .unwrap();

    HttpResponse::Ok().json(ApiResponse::success(updated))
}

pub async fn site_verify_visa(
    id: web::Path<String>,
    req: HttpRequest,
    body: web::Json<VerifyVisaRequest>,
    pool: web::Data<SqlitePool>,
) -> impl Responder {
    let user = get_current_user(&req);
    
    if let Err(e) = check_role(&user, &["construction_manager"]) {
        return HttpResponse::Forbidden().json(ApiResponse::<()>::error(&e));
    }

    let visa_id = id.into_inner();

    let visa = match sqlx::query_as::<_, VisaApplication>(
        "SELECT * FROM visa_applications WHERE id = ?"
    )
    .bind(&visa_id)
    .fetch_one(pool.get_ref())
    .await {
        Ok(v) => v,
        Err(_) => return HttpResponse::NotFound().json(ApiResponse::<()>::error("签证申请单不存在")),
    };

    if visa.current_stage != "site_verification" {
        return HttpResponse::BadRequest().json(ApiResponse::<()>::error(
            &format!("当前阶段为 {}, 仅现场确认阶段可核验", visa.current_stage)
        ));
    }

    let (new_status, new_stage, fail_reason) = if body.result == "pass" {
        ("pending_verification".to_string(), "cost_review".to_string(), None)
    } else {
        ("verification_failed".to_string(), "engineering_visa".to_string(), body.remark.clone())
    };

    let mut tx = pool.begin().await.unwrap();

    let correction_count = if body.result == "fail" {
        visa.correction_count.unwrap_or(0) + 1
    } else {
        visa.correction_count.unwrap_or(0)
    };

    sqlx::query(
        r#"UPDATE visa_applications 
           SET status = ?,
               current_stage = ?,
               site_verify_by = ?,
               site_verify_at = CURRENT_TIMESTAMP,
               site_verify_result = ?,
               site_verify_remark = ?,
               fail_reason = ?,
               correction_count = ?,
               last_correction_at = CASE WHEN ? = 'fail' THEN CURRENT_TIMESTAMP ELSE last_correction_at END,
               updated_at = CURRENT_TIMESTAMP
           WHERE id = ?"#
    )
    .bind(&new_status)
    .bind(&new_stage)
    .bind(&user.id)
    .bind(&body.result)
    .bind(&body.remark)
    .bind(&fail_reason)
    .bind(correction_count)
    .bind(&body.result)
    .bind(&visa_id)
    .execute(&mut *tx)
    .await
    .unwrap();

    if body.result == "fail" {
        let correction_id = Uuid::new_v4().to_string();
        let correction_no = format!("CORR{}", chrono::Utc::now().format("%Y%m%d%H%M%S"));
        sqlx::query(
            r#"INSERT INTO visa_corrections 
               (id, visa_id, correction_no, field_name, old_value, new_value, reason, requested_by, status)
               VALUES (?, ?, ?, 'all', ?, ?, ?, ?, 'pending')"#
        )
        .bind(&correction_id)
        .bind(&visa_id)
        .bind(&correction_no)
        .bind(&visa.status)
        .bind(&new_status)
        .bind(&body.remark.clone().unwrap_or_else(|| "核验不通过".to_string()))
        .bind(&user.id)
        .execute(&mut *tx)
        .await
        .unwrap();
    }

    let log_id = Uuid::new_v4().to_string();
    sqlx::query(
        r#"INSERT INTO visa_process_logs (id, visa_id, action, actor, actor_role, from_status, to_status, remark)
           VALUES (?, ?, 'site_verify', ?, ?, ?, ?, ?)"#
    )
    .bind(&log_id)
    .bind(&visa_id)
    .bind(&user.id)
    .bind(&user.role)
    .bind(&visa.status)
    .bind(&new_status)
    .bind(&body.remark)
    .execute(&mut *tx)
    .await
    .unwrap();

    tx.commit().await.unwrap();

    let updated = sqlx::query_as::<_, VisaApplication>(
        "SELECT * FROM visa_applications WHERE id = ?"
    )
    .bind(&visa_id)
    .fetch_one(pool.get_ref())
    .await
    .unwrap();

    HttpResponse::Ok().json(ApiResponse::success(updated))
}

pub async fn cost_review_visa(
    id: web::Path<String>,
    req: HttpRequest,
    body: web::Json<VerifyVisaRequest>,
    pool: web::Data<SqlitePool>,
) -> impl Responder {
    let user = get_current_user(&req);
    
    if let Err(e) = check_role(&user, &["project_manager"]) {
        return HttpResponse::Forbidden().json(ApiResponse::<()>::error(&e));
    }

    let visa_id = id.into_inner();

    let visa = match sqlx::query_as::<_, VisaApplication>(
        "SELECT * FROM visa_applications WHERE id = ?"
    )
    .bind(&visa_id)
    .fetch_one(pool.get_ref())
    .await {
        Ok(v) => v,
        Err(_) => return HttpResponse::NotFound().json(ApiResponse::<()>::error("签证申请单不存在")),
    };

    if visa.current_stage != "cost_review" {
        return HttpResponse::BadRequest().json(ApiResponse::<()>::error(
            &format!("当前阶段为 {}, 仅造价复核阶段可复核", visa.current_stage)
        ));
    }

    let (new_status, fail_reason, new_stage) = if body.result == "pass" {
        ("verification_completed".to_string(), None, "cost_review".to_string())
    } else {
        ("verification_failed".to_string(), body.remark.clone(), "engineering_visa".to_string())
    };

    let mut tx = pool.begin().await.unwrap();

    let correction_count = if body.result == "fail" {
        visa.correction_count.unwrap_or(0) + 1
    } else {
        visa.correction_count.unwrap_or(0)
    };

    sqlx::query(
        r#"UPDATE visa_applications 
           SET status = ?,
               current_stage = ?,
               cost_review_by = ?,
               cost_review_at = CURRENT_TIMESTAMP,
               cost_review_result = ?,
               cost_review_remark = ?,
               fail_reason = ?,
               correction_count = ?,
               last_correction_at = CASE WHEN ? = 'fail' THEN CURRENT_TIMESTAMP ELSE last_correction_at END,
               updated_at = CURRENT_TIMESTAMP
           WHERE id = ?"#
    )
    .bind(&new_status)
    .bind(&new_stage)
    .bind(&user.id)
    .bind(&body.result)
    .bind(&body.remark)
    .bind(&fail_reason)
    .bind(correction_count)
    .bind(&body.result)
    .bind(&visa_id)
    .execute(&mut *tx)
    .await
    .unwrap();

    if body.result == "fail" {
        let correction_id = Uuid::new_v4().to_string();
        let correction_no = format!("CORR{}", chrono::Utc::now().format("%Y%m%d%H%M%S"));
        sqlx::query(
            r#"INSERT INTO visa_corrections 
               (id, visa_id, correction_no, field_name, old_value, new_value, reason, requested_by, status)
               VALUES (?, ?, ?, 'cost', ?, ?, ?, ?, 'pending')"#
        )
        .bind(&correction_id)
        .bind(&visa_id)
        .bind(&correction_no)
        .bind(&visa.amount.map(|a| a.to_string()).unwrap_or_default())
        .bind(&new_status)
        .bind(&body.remark.clone().unwrap_or_else(|| "造价复核不通过".to_string()))
        .bind(&user.id)
        .execute(&mut *tx)
        .await
        .unwrap();
    }

    let log_id = Uuid::new_v4().to_string();
    sqlx::query(
        r#"INSERT INTO visa_process_logs (id, visa_id, action, actor, actor_role, from_status, to_status, remark)
           VALUES (?, ?, 'cost_review', ?, ?, ?, ?, ?)"#
    )
    .bind(&log_id)
    .bind(&visa_id)
    .bind(&user.id)
    .bind(&user.role)
    .bind(&visa.status)
    .bind(&new_status)
    .bind(&body.remark)
    .execute(&mut *tx)
    .await
    .unwrap();

    tx.commit().await.unwrap();

    let updated = sqlx::query_as::<_, VisaApplication>(
        "SELECT * FROM visa_applications WHERE id = ?"
    )
    .bind(&visa_id)
    .fetch_one(pool.get_ref())
    .await
    .unwrap();

    HttpResponse::Ok().json(ApiResponse::success(updated))
}

pub async fn batch_site_verify(
    req: HttpRequest,
    body: web::Json<BatchVerifyRequest>,
    pool: web::Data<SqlitePool>,
) -> impl Responder {
    let user = get_current_user(&req);
    
    if let Err(e) = check_role(&user, &["construction_manager"]) {
        return HttpResponse::Forbidden().json(ApiResponse::<()>::error(&e));
    }

    let audit_id = Uuid::new_v4().to_string();
    let audit_no = format!("AUDIT{}", chrono::Utc::now().format("%Y%m%d%H%M%S"));
    let mut success_count = 0i32;
    let mut fail_count = 0i32;
    let mut items: Vec<BatchVerifyResultItem> = Vec::new();

    let mut tx = pool.begin().await.unwrap();

    for visa_id in &body.visa_ids {
        let row: Result<sqlx::sqlite::SqliteRow, _> = sqlx::query(
            "SELECT * FROM visa_applications WHERE id = ?"
        )
        .bind(visa_id)
        .fetch_one(&mut *tx)
        .await;

        let (visa_no_str, current_stage_str, old_status) = match row {
            Ok(r) => {
                let vno: String = r.try_get("visa_no").unwrap_or_default();
                let stage: String = r.try_get("current_stage").unwrap_or_default();
                let st: String = r.try_get("status").unwrap_or_default();
                (vno, stage, st)
            }
            Err(_) => {
                fail_count += 1;
                items.push(BatchVerifyResultItem {
                    visa_id: visa_id.clone(),
                    visa_no: "未知".to_string(),
                    success: false,
                    fail_reason: Some("签证单不存在".to_string()),
                });
                continue;
            }
        };

        if current_stage_str != "site_verification" {
            fail_count += 1;
            items.push(BatchVerifyResultItem {
                visa_id: visa_id.clone(),
                visa_no: visa_no_str.clone(),
                success: false,
                fail_reason: Some(format!("当前阶段为 {}, 不在现场确认阶段", current_stage_str)),
            });

            let item_id = Uuid::new_v4().to_string();
            let _ = sqlx::query(
                "INSERT INTO batch_audit_items (id, audit_id, visa_id, visa_no, result, fail_reason)
                 VALUES (?, ?, ?, ?, 'failed', ?)"
            )
            .bind(&item_id)
            .bind(&audit_id)
            .bind(visa_id)
            .bind(&visa_no_str)
            .bind(format!("当前阶段为 {}, 不在现场确认阶段", current_stage_str))
            .execute(&mut *tx)
            .await;
            continue;
        }

        let (new_status, new_stage, fail_reason_val) = if body.result == "pass" {
            ("pending_verification".to_string(), "cost_review".to_string(), None as Option<String>)
        } else {
            ("verification_failed".to_string(), "engineering_visa".to_string(), body.remark.clone())
        };

        let update_result = sqlx::query(
            r#"UPDATE visa_applications 
               SET status = ?,
                   current_stage = ?,
                   site_verify_by = ?,
                   site_verify_at = CURRENT_TIMESTAMP,
                   site_verify_result = ?,
                   site_verify_remark = ?,
                   fail_reason = ?,
                   updated_at = CURRENT_TIMESTAMP
               WHERE id = ?"#
        )
        .bind(&new_status)
        .bind(&new_stage)
        .bind(&user.id)
        .bind(&body.result)
        .bind(&body.remark)
        .bind(&fail_reason_val)
        .bind(visa_id)
        .execute(&mut *tx)
        .await;

        if update_result.is_ok() {
            success_count += 1;
            items.push(BatchVerifyResultItem {
                visa_id: visa_id.clone(),
                visa_no: visa_no_str.clone(),
                success: true,
                fail_reason: None,
            });

            let item_id = Uuid::new_v4().to_string();
            let _ = sqlx::query(
                "INSERT INTO batch_audit_items (id, audit_id, visa_id, visa_no, result, fail_reason)
                 VALUES (?, ?, ?, ?, 'success', NULL)"
            )
            .bind(&item_id)
            .bind(&audit_id)
            .bind(visa_id)
            .bind(&visa_no_str)
            .execute(&mut *tx)
            .await;

            let log_id = Uuid::new_v4().to_string();
            let _ = sqlx::query(
                "INSERT INTO visa_process_logs (id, visa_id, action, actor, actor_role, from_status, to_status, remark)
                 VALUES (?, ?, 'site_verify_batch', ?, ?, ?, ?, ?)"
            )
            .bind(&log_id)
            .bind(visa_id)
            .bind(&user.id)
            .bind(&user.role)
            .bind(&old_status)
            .bind(&new_status)
            .bind(&body.remark)
            .execute(&mut *tx)
            .await;
        } else {
            fail_count += 1;
            items.push(BatchVerifyResultItem {
                visa_id: visa_id.clone(),
                visa_no: visa_no_str.clone(),
                success: false,
                fail_reason: Some("数据库更新失败".to_string()),
            });

            let item_id = Uuid::new_v4().to_string();
            let _ = sqlx::query(
                "INSERT INTO batch_audit_items (id, audit_id, visa_id, visa_no, result, fail_reason)
                 VALUES (?, ?, ?, ?, 'failed', '数据库更新失败')"
            )
            .bind(&item_id)
            .bind(&audit_id)
            .bind(visa_id)
            .bind(&visa_no_str)
            .execute(&mut *tx)
            .await;
        }
    }

    let total = body.visa_ids.len() as i32;
    let _ = sqlx::query(
        "INSERT INTO batch_audits 
         (id, audit_no, action, target_stage, total_count, success_count, fail_count, operator, operator_role, remark)
         VALUES (?, ?, 'batch_site_verify', 'site_verification', ?, ?, ?, ?, ?, ?)"
    )
    .bind(&audit_id)
    .bind(&audit_no)
    .bind(total)
    .bind(success_count)
    .bind(fail_count)
    .bind(&user.id)
    .bind(&user.role)
    .bind(&body.remark)
    .execute(&mut *tx)
    .await;

    tx.commit().await.unwrap();

    HttpResponse::Ok().json(ApiResponse::success(BatchVerifyResponse {
        audit_id,
        audit_no,
        total,
        success_count,
        fail_count,
        items,
    }))
}

pub async fn list_process_logs(
    visa_id: web::Path<String>,
    pool: web::Data<SqlitePool>,
) -> impl Responder {
    let logs = sqlx::query_as::<_, ProcessLog>(
        "SELECT * FROM visa_process_logs WHERE visa_id = ? ORDER BY created_at DESC"
    )
    .bind(visa_id.into_inner())
    .fetch_all(pool.get_ref())
    .await
    .unwrap_or_default();

    HttpResponse::Ok().json(ApiResponse::success(logs))
}

pub async fn list_evidences(
    visa_id: web::Path<String>,
    pool: web::Data<SqlitePool>,
) -> impl Responder {
    let evidences = sqlx::query_as::<_, Evidence>(
        "SELECT * FROM visa_evidences WHERE visa_id = ? ORDER BY uploaded_at DESC"
    )
    .bind(visa_id.into_inner())
    .fetch_all(pool.get_ref())
    .await
    .unwrap_or_default();

    HttpResponse::Ok().json(ApiResponse::success(evidences))
}

pub async fn list_corrections(
    visa_id: web::Path<String>,
    pool: web::Data<SqlitePool>,
) -> impl Responder {
    let corrections = sqlx::query_as::<_, VisaCorrection>(
        "SELECT * FROM visa_corrections WHERE visa_id = ? ORDER BY requested_at DESC"
    )
    .bind(visa_id.into_inner())
    .fetch_all(pool.get_ref())
    .await
    .unwrap_or_default();

    HttpResponse::Ok().json(ApiResponse::success(corrections))
}

pub async fn create_correction(
    id: web::Path<String>,
    req: HttpRequest,
    body: web::Json<CreateCorrectionRequest>,
    pool: web::Data<SqlitePool>,
) -> impl Responder {
    let user = get_current_user(&req);
    
    if let Err(e) = check_role(&user, &["construction_manager", "project_manager"]) {
        return HttpResponse::Forbidden().json(ApiResponse::<()>::error(&e));
    }

    let visa_id = id.into_inner();
    let correction_id = Uuid::new_v4().to_string();
    let correction_no = format!("CORR{}", chrono::Utc::now().format("%Y%m%d%H%M%S"));

    let result = sqlx::query(
        r#"INSERT INTO visa_corrections 
           (id, visa_id, correction_no, field_name, old_value, new_value, reason, requested_by, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')"#
    )
    .bind(&correction_id)
    .bind(&visa_id)
    .bind(&correction_no)
    .bind(&body.field_name)
    .bind(&body.old_value)
    .bind(&body.new_value)
    .bind(&body.reason)
    .bind(&user.id)
    .execute(pool.get_ref())
    .await;

    match result {
        Ok(_) => {
            let _ = sqlx::query(
                r#"UPDATE visa_applications 
                   SET correction_count = COALESCE(correction_count, 0) + 1,
                       last_correction_at = CURRENT_TIMESTAMP,
                       updated_at = CURRENT_TIMESTAMP
                   WHERE id = ?"#
            )
            .bind(&visa_id)
            .execute(pool.get_ref())
            .await;

            let log_id = Uuid::new_v4().to_string();
            let _ = sqlx::query(
                "INSERT INTO visa_process_logs (id, visa_id, action, actor, actor_role, remark)
                 VALUES (?, ?, 'correction_request', ?, ?, ?)"
            )
            .bind(&log_id)
            .bind(&visa_id)
            .bind(&user.id)
            .bind(&user.role)
            .bind(&format!("字段: {}, 原因: {}", body.field_name, body.reason))
            .execute(pool.get_ref())
            .await;

            let corr = sqlx::query_as::<_, VisaCorrection>(
                "SELECT * FROM visa_corrections WHERE id = ?"
            )
            .bind(&correction_id)
            .fetch_one(pool.get_ref())
            .await
            .unwrap();

            HttpResponse::Ok().json(ApiResponse::success(corr))
        }
        Err(e) => HttpResponse::BadRequest().json(ApiResponse::<()>::error(&format!("创建失败: {}", e))),
    }
}

pub async fn handle_correction(
    path: web::Path<(String, String)>,
    req: HttpRequest,
    body: web::Json<HandleCorrectionRequest>,
    pool: web::Data<SqlitePool>,
) -> impl Responder {
    let user = get_current_user(&req);
    
    if let Err(e) = check_role(&user, &["data_officer"]) {
        return HttpResponse::Forbidden().json(ApiResponse::<()>::error(&e));
    }

    let (visa_id_from_path, correction_id) = path.into_inner();

    let correction = match sqlx::query_as::<_, VisaCorrection>(
        "SELECT * FROM visa_corrections WHERE id = ?"
    )
    .bind(&correction_id)
    .fetch_one(pool.get_ref())
    .await {
        Ok(c) => c,
        Err(_) => return HttpResponse::NotFound().json(ApiResponse::<()>::error("补正记录不存在")),
    };

    if visa_id_from_path != correction.visa_id {
        return HttpResponse::BadRequest().json(ApiResponse::<()>::error(
            &format!("路径签证单ID({})与补正单所属签证单ID({})不一致", visa_id_from_path, correction.visa_id)
        ));
    }

    if correction.status != "pending" {
        return HttpResponse::BadRequest().json(ApiResponse::<()>::error(
            &format!("当前状态为 {}, 仅 pending 可处理", correction.status)
        ));
    }

    let handle_result = if body.result == "completed" { "completed" } else { "rejected" };

    let req_role: String = sqlx::query_scalar(
        "SELECT role FROM users WHERE id = ?"
    )
    .bind(&correction.requested_by)
    .fetch_optional(pool.get_ref())
    .await
    .unwrap()
    .unwrap_or_else(|| "construction_manager".to_string());

    let visa_id = correction.visa_id.clone();
    let mut tx = pool.begin().await.unwrap();

    sqlx::query(
        "UPDATE visa_corrections SET status = ?, handled_by = ?, handled_at = CURRENT_TIMESTAMP, remark = ? WHERE id = ?"
    )
    .bind(handle_result)
    .bind(&user.id)
    .bind(&body.remark)
    .bind(&correction_id)
    .execute(&mut *tx)
    .await
    .unwrap();

    let (new_status, new_stage, new_fail_reason, action_name): (&str, &str, Option<String>, &str) = if handle_result == "completed" {
        let (stage, act) = match req_role.as_str() {
            "project_manager" => ("cost_review", "correction_completed_to_cost_review"),
            _ => ("site_verification", "correction_completed_to_site_verification"),
        };
        ("pending_verification", stage, None, act)
    } else {
        let reason = body.remark.clone().unwrap_or_else(|| "资料员拒绝补正".to_string());
        ("verification_failed", "engineering_visa", Some(format!("补正被拒绝: {}", reason)), "correction_rejected")
    };

    let old_visa: Option<VisaApplication> = sqlx::query_as::<_, VisaApplication>(
        "SELECT * FROM visa_applications WHERE id = ?"
    )
    .bind(&visa_id)
    .fetch_optional(&mut *tx)
    .await
    .unwrap();

    let old_status = old_visa.clone().map(|v| v.status).unwrap_or_default();
    let old_stage = old_visa.clone().map(|v| v.current_stage).unwrap_or_default();

    let mut field_updates: Vec<String> = Vec::new();
    let mut sql_set_clauses: Vec<String> = vec![
        "status = ?".to_string(),
        "current_stage = ?".to_string(),
        "fail_reason = ?".to_string(),
        "last_correction_at = CURRENT_TIMESTAMP".to_string(),
        "updated_at = CURRENT_TIMESTAMP".to_string(),
    ];

    if handle_result == "completed" {
        if let Some(visa) = old_visa.as_ref() {
            let field = correction.field_name.as_str();
            let new_val = correction.new_value.clone().unwrap_or_default();
            match field {
                "description" => {
                    sql_set_clauses.push("description = ?".to_string());
                    let old_desc = visa.description.clone().unwrap_or_default();
                    field_updates.push(format!("描述: '{}' → '{}'", old_desc.chars().take(20).collect::<String>(), new_val.chars().take(20).collect::<String>()));
                }
                "amount" => {
                    if let Ok(amount) = new_val.parse::<f64>() {
                        sql_set_clauses.push("amount = ?".to_string());
                        field_updates.push(format!("金额: {} → {}", visa.amount.unwrap_or(0.0), amount));
                    }
                }
                "project_name" => {
                    sql_set_clauses.push("project_name = ?".to_string());
                    field_updates.push(format!("项目名称: '{}' → '{}'", visa.project_name, new_val));
                }
                "visa_type" => {
                    sql_set_clauses.push("visa_type = ?".to_string());
                    field_updates.push(format!("签证类型: '{}' → '{}'", visa.visa_type, new_val));
                }
                "evidence_count" => {
                    if let Ok(count) = new_val.parse::<i32>() {
                        sql_set_clauses.push("evidence_count = ?".to_string());
                        field_updates.push(format!("证据数量: {} → {}", visa.evidence_count.unwrap_or(0), count));
                    }
                }
                _ => {}
            }
        }
    }

    let update_sql = format!(
        "UPDATE visa_applications SET {} WHERE id = ?",
        sql_set_clauses.join(", ")
    );

    let mut query = sqlx::query(&update_sql);
    query = query.bind(new_status).bind(new_stage).bind(&new_fail_reason);

    if handle_result == "completed" {
        let field = correction.field_name.as_str();
        let new_val = correction.new_value.clone().unwrap_or_default();
        match field {
            "description" => { query = query.bind(new_val); }
            "amount" => {
                if let Ok(amount) = new_val.parse::<f64>() {
                    query = query.bind(amount);
                }
            }
            "project_name" => { query = query.bind(new_val); }
            "visa_type" => { query = query.bind(new_val); }
            "evidence_count" => {
                if let Ok(count) = new_val.parse::<i32>() {
                    query = query.bind(count);
                }
            }
            _ => {}
        }
    }

    query = query.bind(&visa_id);
    query.execute(&mut *tx).await.unwrap();

    let log_id = Uuid::new_v4().to_string();
    let field_changes = if field_updates.is_empty() { String::new() } else { format!("; 字段同步: {}", field_updates.join(", ")) };
    let log_remark = format!(
        "补正单 {} 处理结果: {}, 备注: {}{}; 阶段: {} -> {}, 状态: {} -> {}",
        correction.correction_no,
        handle_result,
        body.remark.clone().unwrap_or_default(),
        field_changes,
        old_stage, new_stage,
        old_status, new_status
    );
    sqlx::query(
        r#"INSERT INTO visa_process_logs (id, visa_id, action, actor, actor_role, from_status, to_status, remark)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)"#
    )
    .bind(&log_id)
    .bind(&visa_id)
    .bind(action_name)
    .bind(&user.id)
    .bind(&user.role)
    .bind(&old_status)
    .bind(new_status)
    .bind(&log_remark)
    .execute(&mut *tx)
    .await
    .unwrap();

    tx.commit().await.unwrap();

    let updated_visa = sqlx::query_as::<_, VisaApplication>(
        "SELECT * FROM visa_applications WHERE id = ?"
    )
    .bind(&visa_id)
    .fetch_one(pool.get_ref())
    .await
    .unwrap();

    HttpResponse::Ok().json(ApiResponse::success(updated_visa))
}

pub async fn list_batch_audits(
    pool: web::Data<SqlitePool>,
) -> impl Responder {
    let audits = sqlx::query_as::<_, BatchAudit>(
        "SELECT * FROM batch_audits ORDER BY operated_at DESC"
    )
    .fetch_all(pool.get_ref())
    .await
    .unwrap_or_default();

    HttpResponse::Ok().json(ApiResponse::success(audits))
}

pub async fn get_batch_audit_items(
    audit_id: web::Path<String>,
    pool: web::Data<SqlitePool>,
) -> impl Responder {
    let items = sqlx::query_as::<_, BatchAuditItem>(
        "SELECT * FROM batch_audit_items WHERE audit_id = ? ORDER BY result DESC"
    )
    .bind(audit_id.into_inner())
    .fetch_all(pool.get_ref())
    .await
    .unwrap_or_default();

    HttpResponse::Ok().json(ApiResponse::success(items))
}

pub async fn batch_import(
    req: HttpRequest,
    body: web::Json<BatchImportRequest>,
    pool: web::Data<SqlitePool>,
) -> impl Responder {
    let user = get_current_user(&req);
    
    if let Err(e) = check_role(&user, &["data_officer"]) {
        return HttpResponse::Forbidden().json(ApiResponse::<()>::error(&e));
    }

    let batch_id = Uuid::new_v4().to_string();
    let batch_no = format!("BATCH{}", chrono::Utc::now().format("%Y%m%d%H%M%S"));

    let mut success_count = 0i32;
    let mut fail_count = 0i32;
    let mut failed_items: Vec<ImportFailureDetail> = Vec::new();

    let mut tx = pool.begin().await.unwrap();

    sqlx::query(
        r#"INSERT INTO import_batches (id, batch_no, total_count, success_count, fail_count, imported_by, status)
           VALUES (?, ?, ?, 0, 0, ?, 'processing')"#
    )
    .bind(&batch_id)
    .bind(&batch_no)
    .bind(body.items.len() as i32)
    .bind(&user.id)
    .execute(&mut *tx)
    .await
    .unwrap();

    for (index, item) in body.items.iter().enumerate() {
        let row_index = index + 1;

        if item.visa_no.trim().is_empty() {
            fail_count += 1;
            let fail_id = Uuid::new_v4().to_string();
            sqlx::query(
                r#"INSERT INTO import_failures (id, batch_id, row_index, raw_data, fail_reason)
                   VALUES (?, ?, ?, ?, ?)"#
            )
            .bind(&fail_id)
            .bind(&batch_id)
            .bind(row_index as i32)
            .bind(serde_json::to_string(item).unwrap_or_default())
            .bind("签证单号不能为空")
            .execute(&mut *tx)
            .await
            .unwrap();

            failed_items.push(ImportFailureDetail {
                row_index,
                visa_no: item.visa_no.clone(),
                fail_reason: "签证单号不能为空".to_string(),
            });
            continue;
        }

        if item.project_name.trim().is_empty() {
            fail_count += 1;
            let fail_id = Uuid::new_v4().to_string();
            sqlx::query(
                r#"INSERT INTO import_failures (id, batch_id, row_index, raw_data, fail_reason)
                   VALUES (?, ?, ?, ?, ?)"#
            )
            .bind(&fail_id)
            .bind(&batch_id)
            .bind(row_index as i32)
            .bind(serde_json::to_string(item).unwrap_or_default())
            .bind("项目名称不能为空")
            .execute(&mut *tx)
            .await
            .unwrap();

            failed_items.push(ImportFailureDetail {
                row_index,
                visa_no: item.visa_no.clone(),
                fail_reason: "项目名称不能为空".to_string(),
            });
            continue;
        }

        let existing: Result<i64, _> = sqlx::query_scalar(
            "SELECT COUNT(*) FROM visa_applications WHERE visa_no = ?"
        )
        .bind(&item.visa_no)
        .fetch_one(&mut *tx)
        .await;

        if existing.unwrap_or(0) > 0 {
            fail_count += 1;
            let fail_id = Uuid::new_v4().to_string();
            sqlx::query(
                r#"INSERT INTO import_failures (id, batch_id, row_index, raw_data, fail_reason)
                   VALUES (?, ?, ?, ?, ?)"#
            )
            .bind(&fail_id)
            .bind(&batch_id)
            .bind(row_index as i32)
            .bind(serde_json::to_string(item).unwrap_or_default())
            .bind("签证单号已存在")
            .execute(&mut *tx)
            .await
            .unwrap();

            failed_items.push(ImportFailureDetail {
                row_index,
                visa_no: item.visa_no.clone(),
                fail_reason: "签证单号已存在".to_string(),
            });
            continue;
        }

        let visa_id = Uuid::new_v4().to_string();
        let result = sqlx::query(
            r#"INSERT INTO visa_applications 
               (id, visa_no, project_name, visa_type, description, amount, status, batch_id, created_by, current_stage, evidence_count, correction_count)
               VALUES (?, ?, ?, ?, ?, ?, 'pending_verification', ?, ?, 'engineering_visa', 2, 0)"#
        )
        .bind(&visa_id)
        .bind(&item.visa_no)
        .bind(&item.project_name)
        .bind(&item.visa_type)
        .bind(&item.description)
        .bind(item.amount)
        .bind(&batch_id)
        .bind(&user.id)
        .execute(&mut *tx)
        .await;

        if result.is_ok() {
            success_count += 1;

            let log_id = Uuid::new_v4().to_string();
            let _ = sqlx::query(
                "INSERT INTO visa_process_logs (id, visa_id, action, actor, actor_role, to_status, remark)
                 VALUES (?, ?, 'import', ?, ?, 'pending_verification', ?)"
            )
            .bind(&log_id)
            .bind(&visa_id)
            .bind(&user.id)
            .bind(&user.role)
            .bind(&format!("批次: {}", batch_no))
            .execute(&mut *tx)
            .await;
        } else {
            fail_count += 1;
            let fail_id = Uuid::new_v4().to_string();
            let err = result.err().unwrap();
            sqlx::query(
                r#"INSERT INTO import_failures (id, batch_id, row_index, raw_data, fail_reason)
                   VALUES (?, ?, ?, ?, ?)"#
            )
            .bind(&fail_id)
            .bind(&batch_id)
            .bind(row_index as i32)
            .bind(serde_json::to_string(item).unwrap_or_default())
            .bind(err.to_string())
            .execute(&mut *tx)
            .await
            .unwrap();

            failed_items.push(ImportFailureDetail {
                row_index,
                visa_no: item.visa_no.clone(),
                fail_reason: err.to_string(),
            });
        }
    }

    sqlx::query(
        r#"UPDATE import_batches SET success_count = ?, fail_count = ?, status = 'completed' WHERE id = ?"#
    )
    .bind(success_count)
    .bind(fail_count)
    .bind(&batch_id)
    .execute(&mut *tx)
    .await
    .unwrap();

    tx.commit().await.unwrap();

    HttpResponse::Ok().json(ApiResponse::success(BatchImportResponse {
        batch_id,
        batch_no,
        total_count: body.items.len() as i32,
        success_count,
        fail_count,
        failed_items,
    }))
}

pub async fn list_import_batches(
    pool: web::Data<SqlitePool>,
) -> impl Responder {
    let batches = sqlx::query_as::<_, ImportBatch>(
        "SELECT * FROM import_batches ORDER BY imported_at DESC"
    )
    .fetch_all(pool.get_ref())
    .await
    .unwrap_or_default();

    HttpResponse::Ok().json(ApiResponse::success(batches))
}

pub async fn get_import_failures(
    batch_id: web::Path<String>,
    pool: web::Data<SqlitePool>,
) -> impl Responder {
    let failures = sqlx::query_as::<_, crate::models::ImportFailureRecord>(
        "SELECT * FROM import_failures WHERE batch_id = ? ORDER BY row_index ASC"
    )
    .bind(batch_id.into_inner())
    .fetch_all(pool.get_ref())
    .await
    .unwrap_or_default();

    HttpResponse::Ok().json(ApiResponse::success(failures))
}

pub async fn get_visa_stats(
    pool: web::Data<SqlitePool>,
) -> impl Responder {
    let total: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM visa_applications")
        .fetch_one(pool.get_ref())
        .await
        .unwrap_or(0);

    let pending: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM visa_applications WHERE status = 'pending_verification'"
    )
    .fetch_one(pool.get_ref())
    .await
    .unwrap_or(0);

    let failed: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM visa_applications WHERE status = 'verification_failed'"
    )
    .fetch_one(pool.get_ref())
    .await
    .unwrap_or(0);

    let completed: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM visa_applications WHERE status = 'verification_completed'"
    )
    .fetch_one(pool.get_ref())
    .await
    .unwrap_or(0);

    let eng_stage: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM visa_applications WHERE current_stage = 'engineering_visa'"
    )
    .fetch_one(pool.get_ref())
    .await
    .unwrap_or(0);

    let site_stage: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM visa_applications WHERE current_stage = 'site_verification'"
    )
    .fetch_one(pool.get_ref())
    .await
    .unwrap_or(0);

    let cost_stage: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM visa_applications WHERE current_stage = 'cost_review'"
    )
    .fetch_one(pool.get_ref())
    .await
    .unwrap_or(0);

    let pending_corrections: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM visa_corrections WHERE status = 'pending'"
    )
    .fetch_one(pool.get_ref())
    .await
    .unwrap_or(0);

    HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
        "total": total,
        "pending_verification": pending,
        "verification_failed": failed,
        "verification_completed": completed,
        "engineering_visa": eng_stage,
        "site_verification": site_stage,
        "cost_review": cost_stage,
        "pending_corrections": pending_corrections,
    })))
}

pub fn configure_routes(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/api")
            .route("/login", web::post().to(login))
            .route("/current-user", web::get().to(current_user))
            .route("/visa/stats", web::get().to(get_visa_stats))
            .route("/visas", web::get().to(list_visas))
            .route("/visas", web::post().to(create_visa))
            .route("/visas/batch/site-verify", web::post().to(batch_site_verify))
            .route("/visas/{id}", web::get().to(get_visa))
            .route("/visas/{id}", web::put().to(update_visa))
            .route("/visas/{id}/push-site", web::post().to(push_to_site_verification))
            .route("/visas/{id}/site-verify", web::post().to(site_verify_visa))
            .route("/visas/{id}/cost-review", web::post().to(cost_review_visa))
            .route("/visas/{id}/logs", web::get().to(list_process_logs))
            .route("/visas/{id}/evidences", web::get().to(list_evidences))
            .route("/visas/{id}/corrections", web::get().to(list_corrections))
            .route("/visas/{id}/corrections", web::post().to(create_correction))
            .route("/visas/{visa_id}/corrections/{correction_id}/handle", web::post().to(handle_correction))
            .route("/batch-audits", web::get().to(list_batch_audits))
            .route("/batch-audits/{id}/items", web::get().to(get_batch_audit_items))
            .route("/import/batch", web::post().to(batch_import))
            .route("/import/batches", web::get().to(list_import_batches))
            .route("/import/batches/{id}/failures", web::get().to(get_import_failures))
    );
}

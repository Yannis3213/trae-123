use actix_web::{web, HttpResponse, Responder, HttpRequest};
use sqlx::SqlitePool;
use uuid::Uuid;
use chrono::Utc;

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
    let page_size = query.page_size.unwrap_or(20);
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
    let id = Uuid::new_v4().to_string();

    let result = sqlx::query(
        r#"INSERT INTO visa_applications 
           (id, visa_no, project_name, visa_type, description, amount, status, created_by, current_stage, evidence_count)
           VALUES (?, ?, ?, ?, ?, ?, 'pending_verification', ?, 'engineering_visa', 0)"#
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
    body: web::Json<UpdateVisaRequest>,
    pool: web::Data<SqlitePool>,
) -> impl Responder {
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

pub async fn site_verify_visa(
    id: web::Path<String>,
    req: HttpRequest,
    body: web::Json<VerifyVisaRequest>,
    pool: web::Data<SqlitePool>,
) -> impl Responder {
    let user = get_current_user(&req);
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

    if visa.current_stage != "site_verification" && visa.current_stage != "engineering_visa" {
        return HttpResponse::BadRequest().json(ApiResponse::<()>::error("当前阶段不允许现场核验"));
    }

    let (new_status, new_stage, fail_reason) = if body.result == "pass" {
        ("pending_verification".to_string(), "cost_review".to_string(), None)
    } else {
        ("verification_failed".to_string(), "engineering_visa".to_string(), body.remark.clone())
    };

    let mut tx = pool.begin().await.unwrap();

    sqlx::query(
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
    .bind(&fail_reason)
    .bind(&visa_id)
    .execute(&mut *tx)
    .await
    .unwrap();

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
        return HttpResponse::BadRequest().json(ApiResponse::<()>::error("当前阶段不允许造价复核"));
    }

    let (new_status, fail_reason) = if body.result == "pass" {
        ("verification_completed".to_string(), None)
    } else {
        ("verification_failed".to_string(), body.remark.clone())
    };

    let mut tx = pool.begin().await.unwrap();

    sqlx::query(
        r#"UPDATE visa_applications 
           SET status = ?,
               cost_review_by = ?,
               cost_review_at = CURRENT_TIMESTAMP,
               cost_review_result = ?,
               cost_review_remark = ?,
               fail_reason = ?,
               updated_at = CURRENT_TIMESTAMP
           WHERE id = ?"#
    )
    .bind(&new_status)
    .bind(&user.id)
    .bind(&body.result)
    .bind(&body.remark)
    .bind(&fail_reason)
    .bind(&visa_id)
    .execute(&mut *tx)
    .await
    .unwrap();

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
    let mut success_count = 0;
    let mut fail_count = 0;

    for visa_id in &body.visa_ids {
        let visa = match sqlx::query_as::<_, VisaApplication>(
            "SELECT * FROM visa_applications WHERE id = ?"
        )
        .bind(visa_id)
        .fetch_one(pool.get_ref())
        .await {
            Ok(v) => v,
            Err(_) => {
                fail_count += 1;
                continue;
            }
        };

        if visa.current_stage != "site_verification" && visa.current_stage != "engineering_visa" {
            fail_count += 1;
            continue;
        }

        let (new_status, new_stage, fail_reason) = if body.result == "pass" {
            ("pending_verification".to_string(), "cost_review".to_string(), None)
        } else {
            ("verification_failed".to_string(), "engineering_visa".to_string(), body.remark.clone())
        };

        let mut tx = match pool.begin().await {
            Ok(t) => t,
            Err(_) => {
                fail_count += 1;
                continue;
            }
        };

        let _ = sqlx::query(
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
        .bind(&fail_reason)
        .bind(visa_id)
        .execute(&mut *tx)
        .await;

        let log_id = Uuid::new_v4().to_string();
        let _ = sqlx::query(
            r#"INSERT INTO visa_process_logs (id, visa_id, action, actor, actor_role, from_status, to_status, remark)
               VALUES (?, ?, 'site_verify_batch', ?, ?, ?, ?, ?)"#
        )
        .bind(&log_id)
        .bind(visa_id)
        .bind(&user.id)
        .bind(&user.role)
        .bind(&visa.status)
        .bind(&new_status)
        .bind(&body.remark)
        .execute(&mut *tx)
        .await;

        let _ = tx.commit().await;
        success_count += 1;
    }

    HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
        "total": body.visa_ids.len(),
        "success_count": success_count,
        "fail_count": fail_count,
    })))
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

pub async fn batch_import(
    req: HttpRequest,
    body: web::Json<BatchImportRequest>,
    pool: web::Data<SqlitePool>,
) -> impl Responder {
    let user = get_current_user(&req);
    let batch_id = Uuid::new_v4().to_string();
    let batch_no = format!("BATCH{}", Utc::now().format("%Y%m%d%H%M%S"));

    let mut success_count = 0;
    let mut fail_count = 0;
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
               (id, visa_no, project_name, visa_type, description, amount, status, batch_id, created_by, current_stage, evidence_count)
               VALUES (?, ?, ?, ?, ?, ?, 'pending_verification', ?, ?, 'engineering_visa', 0)"#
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

    HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
        "total": total,
        "pending_verification": pending,
        "verification_failed": failed,
        "verification_completed": completed,
        "engineering_visa": eng_stage,
        "site_verification": site_stage,
        "cost_review": cost_stage,
    })))
}

pub async fn push_to_site_verification(
    id: web::Path<String>,
    req: HttpRequest,
    pool: web::Data<SqlitePool>,
) -> impl Responder {
    let user = get_current_user(&req);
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
        return HttpResponse::BadRequest().json(ApiResponse::<()>::error("当前阶段不允许推进"));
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
           VALUES (?, ?, 'push_to_site', ?, ?, ?, ?, '提交到现场确认')"#
    )
    .bind(&log_id)
    .bind(&visa_id)
    .bind(&user.id)
    .bind(&user.role)
    .bind(&visa.status)
    .bind("pending_verification")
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

pub fn configure_routes(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/api")
            .route("/login", web::post().to(login))
            .route("/current-user", web::get().to(current_user))
            .route("/visa/stats", web::get().to(get_visa_stats))
            .route("/visas", web::get().to(list_visas))
            .route("/visas", web::post().to(create_visa))
            .route("/visas/{id}", web::get().to(get_visa))
            .route("/visas/{id}", web::put().to(update_visa))
            .route("/visas/{id}/site-verify", web::post().to(site_verify_visa))
            .route("/visas/{id}/cost-review", web::post().to(cost_review_visa))
            .route("/visas/{id}/push-site", web::post().to(push_to_site_verification))
            .route("/visas/batch/site-verify", web::post().to(batch_site_verify))
            .route("/visas/{id}/logs", web::get().to(list_process_logs))
            .route("/visas/{id}/evidences", web::get().to(list_evidences))
            .route("/import/batch", web::post().to(batch_import))
            .route("/import/batches", web::get().to(list_import_batches))
            .route("/import/batches/{id}/failures", web::get().to(get_import_failures))
    );
}

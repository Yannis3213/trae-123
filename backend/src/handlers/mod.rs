use actix_web::{web, HttpResponse, Responder, HttpRequest};
use sqlx::{SqlitePool, Row};
use bcrypt::verify;
use jsonwebtoken::{encode, decode, Header, Validation, EncodingKey, DecodingKey};
use chrono::{Utc, Duration, DateTime, Datelike};

use crate::db::schema::{User, BudgetAdjustment, AuditTrail, Attachment, new_uuid};
use crate::models::{
    ApiResponse, LoginRequest, LoginResponse, UserDTO, Claims,
    CreateBudgetAdjustmentRequest, UpdateBudgetAdjustmentRequest,
    BudgetAdjustmentDTO, DocumentDetailDTO, DocumentQueryParams, PaginatedResponse,
    AddAttachmentRequest, AdjustRequest, DeptConfirmRequest, RegisterRequest,
    CorrectRequest, BatchProcessRequest, BatchProcessResult, BatchFailedItem,
    StatsResponse,
};
use std::collections::HashMap;

const JWT_SECRET: &[u8] = b"budget-adjustment-secret-key-change-in-production";

pub fn config(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/api")
            .route("/login", web::post().to(login))
            .route("/users", web::get().to(get_users))
            .route("/stats", web::get().to(get_stats))
            .route("/docs", web::get().to(get_documents))
            .route("/docs", web::post().to(create_document))
            .route("/docs/{id}", web::get().to(get_document_detail))
            .route("/docs/{id}", web::put().to(update_document))
            .route("/docs/{id}", web::delete().to(delete_document))
            .route("/docs/{id}/submit", web::post().to(submit_document))
            .route("/docs/{id}/adjust", web::post().to(adjust_document))
            .route("/docs/{id}/dept-confirm", web::post().to(dept_confirm_document))
            .route("/docs/{id}/register", web::post().to(register_document))
            .route("/docs/{id}/approve", web::post().to(approve_document))
            .route("/docs/{id}/correct", web::post().to(correct_document))
            .route("/docs/batch-process", web::post().to(batch_process))
            .route("/docs/{id}/audit-trails", web::get().to(get_audit_trails))
            .route("/docs/{id}/attachments", web::get().to(get_attachments))
            .route("/docs/{id}/attachments", web::post().to(add_attachment))
            .route("/attachments/{id}", web::delete().to(delete_attachment)),
    );
}

fn extract_user_from_header(req: &HttpRequest) -> Result<UserDTO, String> {
    let auth_header = req.headers()
        .get("Authorization")
        .ok_or("Missing Authorization header")?
        .to_str()
        .map_err(|_| "Invalid Authorization header")?;

    let token = auth_header
        .strip_prefix("Bearer ")
        .ok_or("Invalid Bearer token format")?;

    let token_data = decode::<Claims>(
        token,
        &DecodingKey::from_secret(JWT_SECRET),
        &Validation::default(),
    ).map_err(|e| format!("Token validation failed: {}", e))?;

    Ok(UserDTO {
        id: token_data.claims.user_id,
        username: token_data.claims.username,
        role: token_data.claims.role,
        name: String::new(),
        department: String::new(),
    })
}

async fn get_full_user(pool: &SqlitePool, user_id: &str) -> Option<User> {
    sqlx::query_as::<_, User>(
        "SELECT id, username, password_hash, role, name, department, created_at FROM users WHERE id = ?"
    )
    .bind(user_id)
    .fetch_optional(pool)
    .await
    .ok()?
}

async fn create_audit_trail(
    pool: &SqlitePool,
    doc_id: &str,
    action: &str,
    from_status: Option<&str>,
    to_status: Option<&str>,
    operator: &UserDTO,
    remark: Option<&str>,
    evidence_url: Option<&str>,
) -> Result<(), sqlx::Error> {
    let id = new_uuid();
    let now = Utc::now().to_rfc3339();

    sqlx::query(
        r#"
        INSERT INTO audit_trails (
            id, doc_id, action, from_status, to_status,
            operator_id, operator_name, role, remark, evidence_url, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        "#,
    )
    .bind(&id)
    .bind(doc_id)
    .bind(action)
    .bind(from_status)
    .bind(to_status)
    .bind(&operator.id)
    .bind(&operator.name)
    .bind(&operator.role)
    .bind(remark)
    .bind(evidence_url)
    .bind(&now)
    .execute(pool)
    .await?;

    Ok(())
}

fn calculate_warning_status(doc: &BudgetAdjustment) -> String {
    if doc.status == "approved" || doc.status == "rejected" || doc.status == "draft" {
        return "normal".to_string();
    }
    match doc.due_date {
        Some(due) => {
            let now = Utc::now();
            if due < now {
                "overdue".to_string()
            } else if (due - now).num_days() <= 3 {
                "expiring_soon".to_string()
            } else {
                "normal".to_string()
            }
        }
        None => "normal".to_string(),
    }
}

async fn get_user_by_id(pool: &SqlitePool, user_id: &Option<String>) -> Option<UserDTO> {
    match user_id {
        Some(id) => {
            let user = sqlx::query_as::<_, User>(
                "SELECT id, username, password_hash, role, name, department, created_at FROM users WHERE id = ?"
            )
            .bind(id)
            .fetch_optional(pool)
            .await
            .ok()??;
            Some(UserDTO {
                id: user.id,
                username: user.username,
                role: user.role,
                name: user.name,
                department: user.department,
            })
        }
        None => None,
    }
}

fn to_dto(doc: BudgetAdjustment, adjuster: Option<UserDTO>, confirmer: Option<UserDTO>, registrar: Option<UserDTO>) -> BudgetAdjustmentDTO {
    let warning_status = calculate_warning_status(&doc);
    BudgetAdjustmentDTO {
        id: doc.id,
        doc_no: doc.doc_no,
        title: doc.title,
        department: doc.department,
        original_budget: doc.original_budget,
        adjusted_amount: doc.adjusted_amount,
        reason: doc.reason,
        status: doc.status,
        warning_status,
        adjuster_id: doc.adjuster_id.clone(),
        adjuster_name: adjuster.map(|u| u.name),
        confirmer_id: doc.confirmer_id.clone(),
        confirmer_name: confirmer.map(|u| u.name),
        registrar_id: doc.registrar_id.clone(),
        registrar_name: registrar.map(|u| u.name),
        adjust_opinion: doc.adjust_opinion,
        adjust_evidence: doc.adjust_evidence,
        adjust_exception: doc.adjust_exception,
        dept_opinion: doc.dept_opinion,
        dept_evidence: doc.dept_evidence,
        dept_exception: doc.dept_exception,
        register_opinion: doc.register_opinion,
        register_evidence: doc.register_evidence,
        register_exception: doc.register_exception,
        due_date: doc.due_date,
        created_at: doc.created_at,
        updated_at: doc.updated_at,
    }
}

async fn login(
    pool: web::Data<SqlitePool>,
    req: web::Json<LoginRequest>,
) -> impl Responder {
    let user_result = sqlx::query_as::<_, User>(
        "SELECT id, username, password_hash, role, name, department, created_at FROM users WHERE username = ?"
    )
    .bind(&req.username)
    .fetch_one(pool.get_ref())
    .await;

    let user = match user_result {
        Ok(u) => u,
        Err(_) => {
            return HttpResponse::Unauthorized().json(ApiResponse::<LoginResponse>::error("用户名或密码错误"));
        }
    };

    match verify(&req.password, &user.password_hash) {
        Ok(true) => {
            let exp = (Utc::now() + Duration::days(7)).timestamp() as usize;
            let claims = Claims {
                user_id: user.id.clone(),
                username: user.username.clone(),
                role: user.role.clone(),
                exp,
            };

            let token = match encode(
                &Header::default(),
                &claims,
                &EncodingKey::from_secret(JWT_SECRET),
            ) {
                Ok(t) => t,
                Err(_) => {
                    return HttpResponse::InternalServerError().json(ApiResponse::<LoginResponse>::error("生成token失败"));
                }
            };

            let user_dto = UserDTO {
                id: user.id,
                username: user.username,
                role: user.role,
                name: user.name,
                department: user.department,
            };

            HttpResponse::Ok().json(ApiResponse::ok(LoginResponse { token, user: user_dto }))
        }
        _ => {
            HttpResponse::Unauthorized().json(ApiResponse::<LoginResponse>::error("用户名或密码错误"))
        }
    }
}

async fn get_users(
    pool: web::Data<SqlitePool>,
    req: HttpRequest,
) -> impl Responder {
    let _user = match extract_user_from_header(&req) {
        Ok(u) => u,
        Err(e) => return HttpResponse::Unauthorized().json(ApiResponse::<Vec<UserDTO>>::error(&e)),
    };

    let users_result = sqlx::query_as::<_, User>(
        "SELECT id, username, password_hash, role, name, department, created_at FROM users ORDER BY created_at DESC"
    )
    .fetch_all(pool.get_ref())
    .await;

    match users_result {
        Ok(users) => {
            let dtos: Vec<UserDTO> = users.into_iter().map(|u| UserDTO {
                id: u.id,
                username: u.username,
                role: u.role,
                name: u.name,
                department: u.department,
            }).collect();
            HttpResponse::Ok().json(ApiResponse::ok(dtos))
        }
        Err(e) => {
            HttpResponse::InternalServerError().json(ApiResponse::<Vec<UserDTO>>::error(&format!("查询失败: {}", e)))
        }
    }
}

async fn get_documents(
    pool: web::Data<SqlitePool>,
    req: HttpRequest,
    query: web::Query<DocumentQueryParams>,
) -> impl Responder {
    let _user = match extract_user_from_header(&req) {
        Ok(u) => u,
        Err(e) => return HttpResponse::Unauthorized().json(ApiResponse::<PaginatedResponse<BudgetAdjustmentDTO>>::error(&e)),
    };

    let page = query.page.unwrap_or(1);
    let page_size = query.page_size.unwrap_or(10);

    let mut where_clauses: Vec<String> = Vec::new();
    let mut params: Vec<String> = Vec::new();

    if let Some(statuses) = &query.statuses {
        let status_list: Vec<&str> = statuses.split(',').map(|s| s.trim()).filter(|s| !s.is_empty()).collect();
        if !status_list.is_empty() {
            let placeholders: Vec<String> = status_list.iter().map(|_| "?".to_string()).collect();
            where_clauses.push(format!("ba.status IN ({})", placeholders.join(", ")));
            for s in status_list {
                params.push(s.to_string());
            }
        }
    }
    if let Some(department) = &query.department {
        where_clauses.push("ba.department = ?".to_string());
        params.push(department.clone());
    }
    if let Some(keyword) = &query.keyword {
        where_clauses.push("(ba.title LIKE ? OR ba.doc_no LIKE ? OR ba.reason LIKE ?)".to_string());
        let kw = format!("%{}%", keyword);
        params.push(kw.clone());
        params.push(kw.clone());
        params.push(kw);
    }

    let where_sql = if where_clauses.is_empty() {
        String::new()
    } else {
        format!("WHERE {}", where_clauses.join(" AND "))
    };

    if query.warning.is_some() {
        let warning_filter = query.warning.as_ref().unwrap().clone();
        let list_sql = format!(
            r#"
            SELECT ba.id, ba.doc_no, ba.title, ba.department, ba.original_budget, ba.adjusted_amount,
                   ba.reason, ba.status, ba.adjuster_id, ba.confirmer_id, ba.registrar_id,
                   ba.adjust_opinion, ba.adjust_evidence, ba.adjust_exception,
                   ba.dept_opinion, ba.dept_evidence, ba.dept_exception,
                   ba.register_opinion, ba.register_evidence, ba.register_exception,
                   ba.due_date, ba.created_at, ba.updated_at
            FROM budget_adjustments ba
            {}
            ORDER BY ba.created_at DESC
            "#,
            where_sql
        );

        let mut list_query = sqlx::query_as::<_, BudgetAdjustment>(&list_sql);
        for p in &params {
            list_query = list_query.bind(p);
        }

        match list_query.fetch_all(pool.get_ref()).await {
            Ok(docs) => {
                let filtered: Vec<BudgetAdjustment> = docs.into_iter()
                    .filter(|doc| calculate_warning_status(doc) == warning_filter)
                    .collect();

                let total = filtered.len() as i64;
                let offset = (page - 1) * page_size;
                let paged: Vec<BudgetAdjustment> = filtered.into_iter()
                    .skip(offset as usize)
                    .take(page_size as usize)
                    .collect();

                let mut dtos = Vec::new();
                for doc in paged {
                    let adjuster = get_user_by_id(pool.get_ref(), &doc.adjuster_id).await;
                    let confirmer = get_user_by_id(pool.get_ref(), &doc.confirmer_id).await;
                    let registrar = get_user_by_id(pool.get_ref(), &doc.registrar_id).await;
                    dtos.push(to_dto(doc, adjuster, confirmer, registrar));
                }

                HttpResponse::Ok().json(ApiResponse::ok(PaginatedResponse {
                    items: dtos,
                    total,
                    page,
                    page_size,
                }))
            }
            Err(e) => {
                HttpResponse::InternalServerError().json(ApiResponse::<PaginatedResponse<BudgetAdjustmentDTO>>::error(&format!("查询失败: {}", e)))
            }
        }
    } else {
        let count_sql = format!(
            "SELECT COUNT(*) FROM budget_adjustments ba {}",
            where_sql
        );

        let mut count_query = sqlx::query(&count_sql);
        for p in &params {
            count_query = count_query.bind(p);
        }
        let total: i64 = match count_query.fetch_one(pool.get_ref()).await {
            Ok(row) => row.get(0),
            Err(e) => {
                return HttpResponse::InternalServerError().json(ApiResponse::<PaginatedResponse<BudgetAdjustmentDTO>>::error(&format!("查询失败: {}", e)));
            }
        };

        let offset = (page - 1) * page_size;
        let list_sql = format!(
            r#"
            SELECT ba.id, ba.doc_no, ba.title, ba.department, ba.original_budget, ba.adjusted_amount,
                   ba.reason, ba.status, ba.adjuster_id, ba.confirmer_id, ba.registrar_id,
                   ba.adjust_opinion, ba.adjust_evidence, ba.adjust_exception,
                   ba.dept_opinion, ba.dept_evidence, ba.dept_exception,
                   ba.register_opinion, ba.register_evidence, ba.register_exception,
                   ba.due_date, ba.created_at, ba.updated_at
            FROM budget_adjustments ba
            {}
            ORDER BY ba.created_at DESC
            LIMIT ? OFFSET ?
            "#,
            where_sql
        );

        let mut list_query = sqlx::query_as::<_, BudgetAdjustment>(&list_sql);
        for p in &params {
            list_query = list_query.bind(p);
        }
        list_query = list_query.bind(page_size as i64).bind(offset as i64);

        match list_query.fetch_all(pool.get_ref()).await {
            Ok(docs) => {
                let mut dtos = Vec::new();
                for doc in docs {
                    let adjuster = get_user_by_id(pool.get_ref(), &doc.adjuster_id).await;
                    let confirmer = get_user_by_id(pool.get_ref(), &doc.confirmer_id).await;
                    let registrar = get_user_by_id(pool.get_ref(), &doc.registrar_id).await;
                    dtos.push(to_dto(doc, adjuster, confirmer, registrar));
                }
                HttpResponse::Ok().json(ApiResponse::ok(PaginatedResponse {
                    items: dtos,
                    total,
                    page,
                    page_size,
                }))
            }
            Err(e) => {
                HttpResponse::InternalServerError().json(ApiResponse::<PaginatedResponse<BudgetAdjustmentDTO>>::error(&format!("查询失败: {}", e)))
            }
        }
    }
}

async fn get_document_detail(
    pool: web::Data<SqlitePool>,
    req: HttpRequest,
    id: web::Path<String>,
) -> impl Responder {
    let _user = match extract_user_from_header(&req) {
        Ok(u) => u,
        Err(e) => return HttpResponse::Unauthorized().json(ApiResponse::<DocumentDetailDTO>::error(&e)),
    };

    let doc_id = id.into_inner();

    let doc = match sqlx::query_as::<_, BudgetAdjustment>(
        r#"
        SELECT id, doc_no, title, department, original_budget, adjusted_amount,
               reason, status, adjuster_id, confirmer_id, registrar_id,
               adjust_opinion, adjust_evidence, adjust_exception,
               dept_opinion, dept_evidence, dept_exception,
               register_opinion, register_evidence, register_exception,
               due_date, created_at, updated_at
        FROM budget_adjustments WHERE id = ?
        "#,
    )
    .bind(&doc_id)
    .fetch_optional(pool.get_ref())
    .await
    {
        Ok(Some(d)) => d,
        Ok(None) => {
            return HttpResponse::NotFound().json(ApiResponse::<DocumentDetailDTO>::error("单据不存在"));
        }
        Err(e) => {
            return HttpResponse::InternalServerError().json(ApiResponse::<DocumentDetailDTO>::error(&format!("查询失败: {}", e)));
        }
    };

    let adjuster = get_user_by_id(pool.get_ref(), &doc.adjuster_id).await;
    let confirmer = get_user_by_id(pool.get_ref(), &doc.confirmer_id).await;
    let registrar = get_user_by_id(pool.get_ref(), &doc.registrar_id).await;

    let attachments = sqlx::query_as::<_, Attachment>(
        "SELECT id, doc_id, uploaded_by, filename, file_url, file_type, created_at FROM attachments WHERE doc_id = ? ORDER BY created_at DESC"
    )
    .bind(&doc_id)
    .fetch_all(pool.get_ref())
    .await
    .unwrap_or_default();

    let audit_trails = sqlx::query_as::<_, AuditTrail>(
        r#"
        SELECT id, doc_id, action, from_status, to_status, operator_id, operator_name,
               role, remark, evidence_url, created_at
        FROM audit_trails WHERE doc_id = ? ORDER BY created_at DESC
        "#
    )
    .bind(&doc_id)
    .fetch_all(pool.get_ref())
    .await
    .unwrap_or_default();

    let warning_status = calculate_warning_status(&doc);
    let detail = DocumentDetailDTO {
        id: doc.id,
        doc_no: doc.doc_no,
        title: doc.title,
        department: doc.department,
        original_budget: doc.original_budget,
        adjusted_amount: doc.adjusted_amount,
        reason: doc.reason,
        status: doc.status,
        warning_status,
        adjuster_id: doc.adjuster_id.clone(),
        adjuster_name: adjuster.map(|u| u.name),
        confirmer_id: doc.confirmer_id.clone(),
        confirmer_name: confirmer.map(|u| u.name),
        registrar_id: doc.registrar_id.clone(),
        registrar_name: registrar.map(|u| u.name),
        adjust_opinion: doc.adjust_opinion,
        adjust_evidence: doc.adjust_evidence,
        adjust_exception: doc.adjust_exception,
        dept_opinion: doc.dept_opinion,
        dept_evidence: doc.dept_evidence,
        dept_exception: doc.dept_exception,
        register_opinion: doc.register_opinion,
        register_evidence: doc.register_evidence,
        register_exception: doc.register_exception,
        due_date: doc.due_date,
        created_at: doc.created_at,
        updated_at: doc.updated_at,
        attachments,
        audit_trails,
    };

    HttpResponse::Ok().json(ApiResponse::ok(detail))
}

async fn generate_doc_no(pool: &SqlitePool) -> Result<String, sqlx::Error> {
    let year = Utc::now().format("%Y").to_string();
    let prefix = format!("BA{}", year);

    let max_no_row: Option<String> = sqlx::query_scalar(
        "SELECT doc_no FROM budget_adjustments WHERE doc_no LIKE ? ORDER BY doc_no DESC LIMIT 1"
    )
    .bind(format!("{}%", prefix))
    .fetch_optional(pool)
    .await?;

    let seq = match max_no_row {
        Some(no) => {
            let num_str: String = no.chars().skip(6).collect();
            num_str.parse::<u32>().unwrap_or(0) + 1
        }
        None => 1,
    };

    Ok(format!("{}{:04}", prefix, seq))
}

async fn create_document(
    pool: web::Data<SqlitePool>,
    req: HttpRequest,
    body: web::Json<CreateBudgetAdjustmentRequest>,
) -> impl Responder {
    let partial_user = match extract_user_from_header(&req) {
        Ok(u) => u,
        Err(e) => return HttpResponse::Unauthorized().json(ApiResponse::<BudgetAdjustmentDTO>::error(&e)),
    };

    let current_user = match get_full_user(pool.get_ref(), &partial_user.id).await {
        Some(u) => UserDTO {
            id: u.id,
            username: u.username,
            role: u.role,
            name: u.name,
            department: u.department,
        },
        None => return HttpResponse::Unauthorized().json(ApiResponse::<BudgetAdjustmentDTO>::error("用户不存在")),
    };

    let doc_no = match generate_doc_no(pool.get_ref()).await {
        Ok(n) => n,
        Err(e) => {
            return HttpResponse::InternalServerError().json(ApiResponse::<BudgetAdjustmentDTO>::error(&format!("生成单据号失败: {}", e)));
        }
    };

    let doc_id = new_uuid();
    let now = Utc::now();
    let due_date = now + Duration::days(30);

    let insert_result = sqlx::query(
        r#"
        INSERT INTO budget_adjustments (
            id, doc_no, title, department, original_budget, adjusted_amount, reason, status,
            adjuster_id, confirmer_id, registrar_id,
            adjust_opinion, adjust_evidence, adjust_exception,
            dept_opinion, dept_evidence, dept_exception,
            register_opinion, register_evidence, register_exception,
            due_date, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'draft', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, ?, ?, ?)
        "#,
    )
    .bind(&doc_id)
    .bind(&doc_no)
    .bind(&body.title)
    .bind(&body.department)
    .bind(body.original_budget)
    .bind(body.adjusted_amount)
    .bind(&body.reason)
    .bind(due_date.to_rfc3339())
    .bind(now.to_rfc3339())
    .bind(now.to_rfc3339())
    .execute(pool.get_ref())
    .await;

    match insert_result {
        Ok(_) => {
            let _ = create_audit_trail(
                pool.get_ref(),
                &doc_id,
                "create_draft",
                None,
                Some("draft"),
                &current_user,
                Some("创建草稿"),
                None,
            ).await;

            let doc = sqlx::query_as::<_, BudgetAdjustment>(
                r#"
                SELECT id, doc_no, title, department, original_budget, adjusted_amount,
                       reason, status, adjuster_id, confirmer_id, registrar_id,
                       adjust_opinion, adjust_evidence, adjust_exception,
                       dept_opinion, dept_evidence, dept_exception,
                       register_opinion, register_evidence, register_exception,
                       due_date, created_at, updated_at
                FROM budget_adjustments WHERE id = ?
                "#,
            )
            .bind(&doc_id)
            .fetch_one(pool.get_ref())
            .await
            .unwrap();

            let dto = to_dto(doc, None, None, None);
            HttpResponse::Ok().json(ApiResponse::ok(dto))
        }
        Err(e) => {
            HttpResponse::InternalServerError().json(ApiResponse::<BudgetAdjustmentDTO>::error(&format!("创建失败: {}", e)))
        }
    }
}

async fn update_document(
    pool: web::Data<SqlitePool>,
    req: HttpRequest,
    id: web::Path<String>,
    body: web::Json<UpdateBudgetAdjustmentRequest>,
) -> impl Responder {
    let partial_user = match extract_user_from_header(&req) {
        Ok(u) => u,
        Err(e) => return HttpResponse::Unauthorized().json(ApiResponse::<BudgetAdjustmentDTO>::error(&e)),
    };

    let current_user = match get_full_user(pool.get_ref(), &partial_user.id).await {
        Some(u) => UserDTO {
            id: u.id,
            username: u.username,
            role: u.role,
            name: u.name,
            department: u.department,
        },
        None => return HttpResponse::Unauthorized().json(ApiResponse::<BudgetAdjustmentDTO>::error("用户不存在")),
    };

    let doc_id = id.into_inner();

    let existing = match sqlx::query_as::<_, BudgetAdjustment>(
        r#"
        SELECT id, doc_no, title, department, original_budget, adjusted_amount,
               reason, status, adjuster_id, confirmer_id, registrar_id,
               adjust_opinion, adjust_evidence, adjust_exception,
               dept_opinion, dept_evidence, dept_exception,
               register_opinion, register_evidence, register_exception,
               due_date, created_at, updated_at
        FROM budget_adjustments WHERE id = ?
        "#,
    )
    .bind(&doc_id)
    .fetch_optional(pool.get_ref())
    .await
    {
        Ok(Some(d)) => d,
        Ok(None) => return HttpResponse::NotFound().json(ApiResponse::<BudgetAdjustmentDTO>::error("单据不存在")),
        Err(e) => return HttpResponse::InternalServerError().json(ApiResponse::<BudgetAdjustmentDTO>::error(&format!("查询失败: {}", e))),
    };

    if existing.status != "draft" {
        return HttpResponse::BadRequest().json(ApiResponse::<BudgetAdjustmentDTO>::error("只有草稿状态可以修改"));
    }

    let title = body.title.as_ref().unwrap_or(&existing.title);
    let department = body.department.as_ref().unwrap_or(&existing.department);
    let original_budget = body.original_budget.unwrap_or(existing.original_budget);
    let adjusted_amount = body.adjusted_amount.unwrap_or(existing.adjusted_amount);
    let reason = body.reason.as_ref().unwrap_or(&existing.reason);
    let due_date = body.due_date.unwrap_or(existing.due_date.unwrap_or_else(|| Utc::now() + Duration::days(30)));
    let now = Utc::now();

    let update_result = sqlx::query(
        r#"
        UPDATE budget_adjustments SET
            title = ?, department = ?, original_budget = ?, adjusted_amount = ?,
            reason = ?, due_date = ?, updated_at = ?
        WHERE id = ?
        "#,
    )
    .bind(title)
    .bind(department)
    .bind(original_budget)
    .bind(adjusted_amount)
    .bind(reason)
    .bind(due_date.to_rfc3339())
    .bind(now.to_rfc3339())
    .bind(&doc_id)
    .execute(pool.get_ref())
    .await;

    match update_result {
        Ok(_) => {
            let _ = create_audit_trail(
                pool.get_ref(),
                &doc_id,
                "update_draft",
                Some("draft"),
                Some("draft"),
                &current_user,
                Some("修改草稿内容"),
                None,
            ).await;

            let doc = sqlx::query_as::<_, BudgetAdjustment>(
                r#"
                SELECT id, doc_no, title, department, original_budget, adjusted_amount,
                       reason, status, adjuster_id, confirmer_id, registrar_id,
                       adjust_opinion, adjust_evidence, adjust_exception,
                       dept_opinion, dept_evidence, dept_exception,
                       register_opinion, register_evidence, register_exception,
                       due_date, created_at, updated_at
                FROM budget_adjustments WHERE id = ?
                "#,
            )
            .bind(&doc_id)
            .fetch_one(pool.get_ref())
            .await
            .unwrap();

            let adjuster = get_user_by_id(pool.get_ref(), &doc.adjuster_id).await;
            let confirmer = get_user_by_id(pool.get_ref(), &doc.confirmer_id).await;
            let registrar = get_user_by_id(pool.get_ref(), &doc.registrar_id).await;
            let dto = to_dto(doc, adjuster, confirmer, registrar);
            HttpResponse::Ok().json(ApiResponse::ok(dto))
        }
        Err(e) => {
            HttpResponse::InternalServerError().json(ApiResponse::<BudgetAdjustmentDTO>::error(&format!("更新失败: {}", e)))
        }
    }
}

async fn delete_document(
    pool: web::Data<SqlitePool>,
    req: HttpRequest,
    id: web::Path<String>,
) -> impl Responder {
    let partial_user = match extract_user_from_header(&req) {
        Ok(u) => u,
        Err(e) => return HttpResponse::Unauthorized().json(ApiResponse::<()>::error(&e)),
    };

    let current_user = match get_full_user(pool.get_ref(), &partial_user.id).await {
        Some(u) => UserDTO {
            id: u.id,
            username: u.username,
            role: u.role,
            name: u.name,
            department: u.department,
        },
        None => return HttpResponse::Unauthorized().json(ApiResponse::<()>::error("用户不存在")),
    };

    let doc_id = id.into_inner();

    let existing = match sqlx::query_as::<_, BudgetAdjustment>(
        r#"
        SELECT id, doc_no, title, department, original_budget, adjusted_amount,
               reason, status, adjuster_id, confirmer_id, registrar_id,
               adjust_opinion, adjust_evidence, adjust_exception,
               dept_opinion, dept_evidence, dept_exception,
               register_opinion, register_evidence, register_exception,
               due_date, created_at, updated_at
        FROM budget_adjustments WHERE id = ?
        "#,
    )
    .bind(&doc_id)
    .fetch_optional(pool.get_ref())
    .await
    {
        Ok(Some(d)) => d,
        Ok(None) => return HttpResponse::NotFound().json(ApiResponse::<()>::error("单据不存在")),
        Err(e) => return HttpResponse::InternalServerError().json(ApiResponse::<()>::error(&format!("查询失败: {}", e))),
    };

    if existing.status != "draft" {
        return HttpResponse::BadRequest().json(ApiResponse::<()>::error("只有草稿状态可以删除"));
    }

    let _ = create_audit_trail(
        pool.get_ref(),
        &doc_id,
        "delete_draft",
        Some("draft"),
        None,
        &current_user,
        Some("删除草稿"),
        None,
    ).await;

    let _ = sqlx::query("DELETE FROM attachments WHERE doc_id = ?")
        .bind(&doc_id)
        .execute(pool.get_ref())
        .await;

    let delete_result = sqlx::query("DELETE FROM budget_adjustments WHERE id = ?")
        .bind(&doc_id)
        .execute(pool.get_ref())
        .await;

    match delete_result {
        Ok(_) => HttpResponse::Ok().json(ApiResponse::ok(())),
        Err(e) => HttpResponse::InternalServerError().json(ApiResponse::<()>::error(&format!("删除失败: {}", e))),
    }
}

async fn submit_document(
    pool: web::Data<SqlitePool>,
    req: HttpRequest,
    id: web::Path<String>,
) -> impl Responder {
    let partial_user = match extract_user_from_header(&req) {
        Ok(u) => u,
        Err(e) => return HttpResponse::Unauthorized().json(ApiResponse::<BudgetAdjustmentDTO>::error(&e)),
    };

    let current_user = match get_full_user(pool.get_ref(), &partial_user.id).await {
        Some(u) => UserDTO {
            id: u.id,
            username: u.username,
            role: u.role,
            name: u.name,
            department: u.department,
        },
        None => return HttpResponse::Unauthorized().json(ApiResponse::<BudgetAdjustmentDTO>::error("用户不存在")),
    };

    let doc_id = id.into_inner();

    let existing = match sqlx::query_as::<_, BudgetAdjustment>(
        r#"
        SELECT id, doc_no, title, department, original_budget, adjusted_amount,
               reason, status, adjuster_id, confirmer_id, registrar_id,
               adjust_opinion, adjust_evidence, adjust_exception,
               dept_opinion, dept_evidence, dept_exception,
               register_opinion, register_evidence, register_exception,
               due_date, created_at, updated_at
        FROM budget_adjustments WHERE id = ?
        "#,
    )
    .bind(&doc_id)
    .fetch_optional(pool.get_ref())
    .await
    {
        Ok(Some(d)) => d,
        Ok(None) => return HttpResponse::NotFound().json(ApiResponse::<BudgetAdjustmentDTO>::error("单据不存在")),
        Err(e) => return HttpResponse::InternalServerError().json(ApiResponse::<BudgetAdjustmentDTO>::error(&format!("查询失败: {}", e))),
    };

    if existing.status != "draft" {
        return HttpResponse::BadRequest().json(ApiResponse::<BudgetAdjustmentDTO>::error("只有草稿状态可以提交"));
    }

    let now = Utc::now();

    let update_result = sqlx::query(
        "UPDATE budget_adjustments SET status = ?, updated_at = ? WHERE id = ?"
    )
    .bind("submitted_pending_adjust")
    .bind(now.to_rfc3339())
    .bind(&doc_id)
    .execute(pool.get_ref())
    .await;

    match update_result {
        Ok(_) => {
            let _ = create_audit_trail(
                pool.get_ref(),
                &doc_id,
                "submit",
                Some("draft"),
                Some("submitted_pending_adjust"),
                &current_user,
                Some("提交单据，等待预算调整处理"),
                None,
            ).await;

            let doc = sqlx::query_as::<_, BudgetAdjustment>(
                r#"
                SELECT id, doc_no, title, department, original_budget, adjusted_amount,
                       reason, status, adjuster_id, confirmer_id, registrar_id,
                       adjust_opinion, adjust_evidence, adjust_exception,
                       dept_opinion, dept_evidence, dept_exception,
                       register_opinion, register_evidence, register_exception,
                       due_date, created_at, updated_at
                FROM budget_adjustments WHERE id = ?
                "#,
            )
            .bind(&doc_id)
            .fetch_one(pool.get_ref())
            .await
            .unwrap();

            let adjuster = get_user_by_id(pool.get_ref(), &doc.adjuster_id).await;
            let confirmer = get_user_by_id(pool.get_ref(), &doc.confirmer_id).await;
            let registrar = get_user_by_id(pool.get_ref(), &doc.registrar_id).await;
            let dto = to_dto(doc, adjuster, confirmer, registrar);
            HttpResponse::Ok().json(ApiResponse::ok(dto))
        }
        Err(e) => HttpResponse::InternalServerError().json(ApiResponse::<BudgetAdjustmentDTO>::error(&format!("提交失败: {}", e))),
    }
}

async fn adjust_document(
    pool: web::Data<SqlitePool>,
    req: HttpRequest,
    id: web::Path<String>,
    body: web::Json<AdjustRequest>,
) -> impl Responder {
    let partial_user = match extract_user_from_header(&req) {
        Ok(u) => u,
        Err(e) => return HttpResponse::Unauthorized().json(ApiResponse::<BudgetAdjustmentDTO>::error(&e)),
    };

    let current_user = match get_full_user(pool.get_ref(), &partial_user.id).await {
        Some(u) => UserDTO {
            id: u.id,
            username: u.username,
            role: u.role,
            name: u.name,
            department: u.department,
        },
        None => return HttpResponse::Unauthorized().json(ApiResponse::<BudgetAdjustmentDTO>::error("用户不存在")),
    };

    let doc_id = id.into_inner();

    let existing = match sqlx::query_as::<_, BudgetAdjustment>(
        r#"
        SELECT id, doc_no, title, department, original_budget, adjusted_amount,
               reason, status, adjuster_id, confirmer_id, registrar_id,
               adjust_opinion, adjust_evidence, adjust_exception,
               dept_opinion, dept_evidence, dept_exception,
               register_opinion, register_evidence, register_exception,
               due_date, created_at, updated_at
        FROM budget_adjustments WHERE id = ?
        "#,
    )
    .bind(&doc_id)
    .fetch_optional(pool.get_ref())
    .await
    {
        Ok(Some(d)) => d,
        Ok(None) => return HttpResponse::NotFound().json(ApiResponse::<BudgetAdjustmentDTO>::error("单据不存在")),
        Err(e) => return HttpResponse::InternalServerError().json(ApiResponse::<BudgetAdjustmentDTO>::error(&format!("查询失败: {}", e))),
    };

    if current_user.role != "budget_adjuster" && current_user.role != "admin" {
        return HttpResponse::Forbidden().json(ApiResponse::<BudgetAdjustmentDTO>::error("只有budget_adjuster或admin角色可以执行预算调整处理"));
    }

    if !body.approve {
        if body.exception.as_ref().map_or(true, |s| s.trim().is_empty()) {
            return HttpResponse::BadRequest().json(ApiResponse::<BudgetAdjustmentDTO>::error("退回时异常原因必填"));
        }
    }

    if existing.status != "submitted_pending_adjust" {
        return HttpResponse::BadRequest().json(ApiResponse::<BudgetAdjustmentDTO>::error("当前状态不允许预算调整处理"));
    }

    let new_status = if body.approve {
        "adjusted_pending_dept"
    } else {
        "rejected"
    };
    let now = Utc::now();

    let update_result = sqlx::query(
        r#"
        UPDATE budget_adjustments SET
            status = ?, adjuster_id = ?, adjust_opinion = ?, adjust_evidence = ?,
            adjust_exception = ?, updated_at = ?
        WHERE id = ?
        "#,
    )
    .bind(new_status)
    .bind(&current_user.id)
    .bind(&body.opinion)
    .bind(body.evidence.as_deref())
    .bind(body.exception.as_deref())
    .bind(now.to_rfc3339())
    .bind(&doc_id)
    .execute(pool.get_ref())
    .await;

    match update_result {
        Ok(_) => {
            let remark = if body.approve {
                format!("预算调整通过：{}", body.opinion)
            } else {
                format!("预算调整驳回：{}", body.opinion)
            };
            let _ = create_audit_trail(
                pool.get_ref(),
                &doc_id,
                "adjust",
                Some("submitted_pending_adjust"),
                Some(new_status),
                &current_user,
                Some(&remark),
                body.evidence.as_deref(),
            ).await;

            let doc = sqlx::query_as::<_, BudgetAdjustment>(
                r#"
                SELECT id, doc_no, title, department, original_budget, adjusted_amount,
                       reason, status, adjuster_id, confirmer_id, registrar_id,
                       adjust_opinion, adjust_evidence, adjust_exception,
                       dept_opinion, dept_evidence, dept_exception,
                       register_opinion, register_evidence, register_exception,
                       due_date, created_at, updated_at
                FROM budget_adjustments WHERE id = ?
                "#,
            )
            .bind(&doc_id)
            .fetch_one(pool.get_ref())
            .await
            .unwrap();

            let adjuster = get_user_by_id(pool.get_ref(), &doc.adjuster_id).await;
            let confirmer = get_user_by_id(pool.get_ref(), &doc.confirmer_id).await;
            let registrar = get_user_by_id(pool.get_ref(), &doc.registrar_id).await;
            let dto = to_dto(doc, adjuster, confirmer, registrar);
            HttpResponse::Ok().json(ApiResponse::ok(dto))
        }
        Err(e) => HttpResponse::InternalServerError().json(ApiResponse::<BudgetAdjustmentDTO>::error(&format!("处理失败: {}", e))),
    }
}

async fn dept_confirm_document(
    pool: web::Data<SqlitePool>,
    req: HttpRequest,
    id: web::Path<String>,
    body: web::Json<DeptConfirmRequest>,
) -> impl Responder {
    let partial_user = match extract_user_from_header(&req) {
        Ok(u) => u,
        Err(e) => return HttpResponse::Unauthorized().json(ApiResponse::<BudgetAdjustmentDTO>::error(&e)),
    };

    let current_user = match get_full_user(pool.get_ref(), &partial_user.id).await {
        Some(u) => UserDTO {
            id: u.id,
            username: u.username,
            role: u.role,
            name: u.name,
            department: u.department,
        },
        None => return HttpResponse::Unauthorized().json(ApiResponse::<BudgetAdjustmentDTO>::error("用户不存在")),
    };

    let doc_id = id.into_inner();

    let existing = match sqlx::query_as::<_, BudgetAdjustment>(
        r#"
        SELECT id, doc_no, title, department, original_budget, adjusted_amount,
               reason, status, adjuster_id, confirmer_id, registrar_id,
               adjust_opinion, adjust_evidence, adjust_exception,
               dept_opinion, dept_evidence, dept_exception,
               register_opinion, register_evidence, register_exception,
               due_date, created_at, updated_at
        FROM budget_adjustments WHERE id = ?
        "#,
    )
    .bind(&doc_id)
    .fetch_optional(pool.get_ref())
    .await
    {
        Ok(Some(d)) => d,
        Ok(None) => return HttpResponse::NotFound().json(ApiResponse::<BudgetAdjustmentDTO>::error("单据不存在")),
        Err(e) => return HttpResponse::InternalServerError().json(ApiResponse::<BudgetAdjustmentDTO>::error(&format!("查询失败: {}", e))),
    };

    if current_user.role != "dept_confirmer" && current_user.role != "admin" {
        return HttpResponse::Forbidden().json(ApiResponse::<BudgetAdjustmentDTO>::error("只有dept_confirmer或admin角色可以执行部门确认处理"));
    }

    if !body.approve {
        if body.exception.as_ref().map_or(true, |s| s.trim().is_empty()) {
            return HttpResponse::BadRequest().json(ApiResponse::<BudgetAdjustmentDTO>::error("退回时异常原因必填"));
        }
    }

    if existing.status != "adjusted_pending_dept" {
        return HttpResponse::BadRequest().json(ApiResponse::<BudgetAdjustmentDTO>::error("当前状态不允许部门确认处理"));
    }

    let new_status = if body.approve {
        "dept_confirmed_pending_register"
    } else {
        "rejected"
    };
    let now = Utc::now();

    let update_result = sqlx::query(
        r#"
        UPDATE budget_adjustments SET
            status = ?, confirmer_id = ?, dept_opinion = ?, dept_evidence = ?,
            dept_exception = ?, updated_at = ?
        WHERE id = ?
        "#,
    )
    .bind(new_status)
    .bind(&current_user.id)
    .bind(&body.opinion)
    .bind(body.evidence.as_deref())
    .bind(body.exception.as_deref())
    .bind(now.to_rfc3339())
    .bind(&doc_id)
    .execute(pool.get_ref())
    .await;

    match update_result {
        Ok(_) => {
            let remark = if body.approve {
                format!("部门确认通过：{}", body.opinion)
            } else {
                format!("部门确认驳回：{}", body.opinion)
            };
            let _ = create_audit_trail(
                pool.get_ref(),
                &doc_id,
                "dept_confirm",
                Some("adjusted_pending_dept"),
                Some(new_status),
                &current_user,
                Some(&remark),
                body.evidence.as_deref(),
            ).await;

            let doc = sqlx::query_as::<_, BudgetAdjustment>(
                r#"
                SELECT id, doc_no, title, department, original_budget, adjusted_amount,
                       reason, status, adjuster_id, confirmer_id, registrar_id,
                       adjust_opinion, adjust_evidence, adjust_exception,
                       dept_opinion, dept_evidence, dept_exception,
                       register_opinion, register_evidence, register_exception,
                       due_date, created_at, updated_at
                FROM budget_adjustments WHERE id = ?
                "#,
            )
            .bind(&doc_id)
            .fetch_one(pool.get_ref())
            .await
            .unwrap();

            let adjuster = get_user_by_id(pool.get_ref(), &doc.adjuster_id).await;
            let confirmer = get_user_by_id(pool.get_ref(), &doc.confirmer_id).await;
            let registrar = get_user_by_id(pool.get_ref(), &doc.registrar_id).await;
            let dto = to_dto(doc, adjuster, confirmer, registrar);
            HttpResponse::Ok().json(ApiResponse::ok(dto))
        }
        Err(e) => HttpResponse::InternalServerError().json(ApiResponse::<BudgetAdjustmentDTO>::error(&format!("处理失败: {}", e))),
    }
}

async fn register_document(
    pool: web::Data<SqlitePool>,
    req: HttpRequest,
    id: web::Path<String>,
    body: web::Json<RegisterRequest>,
) -> impl Responder {
    let partial_user = match extract_user_from_header(&req) {
        Ok(u) => u,
        Err(e) => return HttpResponse::Unauthorized().json(ApiResponse::<BudgetAdjustmentDTO>::error(&e)),
    };

    let current_user = match get_full_user(pool.get_ref(), &partial_user.id).await {
        Some(u) => UserDTO {
            id: u.id,
            username: u.username,
            role: u.role,
            name: u.name,
            department: u.department,
        },
        None => return HttpResponse::Unauthorized().json(ApiResponse::<BudgetAdjustmentDTO>::error("用户不存在")),
    };

    let doc_id = id.into_inner();

    let existing = match sqlx::query_as::<_, BudgetAdjustment>(
        r#"
        SELECT id, doc_no, title, department, original_budget, adjusted_amount,
               reason, status, adjuster_id, confirmer_id, registrar_id,
               adjust_opinion, adjust_evidence, adjust_exception,
               dept_opinion, dept_evidence, dept_exception,
               register_opinion, register_evidence, register_exception,
               due_date, created_at, updated_at
        FROM budget_adjustments WHERE id = ?
        "#,
    )
    .bind(&doc_id)
    .fetch_optional(pool.get_ref())
    .await
    {
        Ok(Some(d)) => d,
        Ok(None) => return HttpResponse::NotFound().json(ApiResponse::<BudgetAdjustmentDTO>::error("单据不存在")),
        Err(e) => return HttpResponse::InternalServerError().json(ApiResponse::<BudgetAdjustmentDTO>::error(&format!("查询失败: {}", e))),
    };

    if current_user.role != "registrar" && current_user.role != "admin" {
        return HttpResponse::Forbidden().json(ApiResponse::<BudgetAdjustmentDTO>::error("只有registrar或admin角色可以执行登记处理"));
    }

    if !body.approve {
        if body.exception.as_ref().map_or(true, |s| s.trim().is_empty()) {
            return HttpResponse::BadRequest().json(ApiResponse::<BudgetAdjustmentDTO>::error("退回时异常原因必填"));
        }
    }

    if existing.status != "dept_confirmed_pending_register" {
        return HttpResponse::BadRequest().json(ApiResponse::<BudgetAdjustmentDTO>::error("当前状态不允许登记处理"));
    }

    let new_status = if body.approve {
        "registered"
    } else {
        "rejected"
    };
    let now = Utc::now();

    let update_result = sqlx::query(
        r#"
        UPDATE budget_adjustments SET
            status = ?, registrar_id = ?, register_opinion = ?, register_evidence = ?,
            register_exception = ?, updated_at = ?
        WHERE id = ?
        "#,
    )
    .bind(new_status)
    .bind(&current_user.id)
    .bind(&body.opinion)
    .bind(body.evidence.as_deref())
    .bind(body.exception.as_deref())
    .bind(now.to_rfc3339())
    .bind(&doc_id)
    .execute(pool.get_ref())
    .await;

    match update_result {
        Ok(_) => {
            let remark = if body.approve {
                format!("登记通过：{}", body.opinion)
            } else {
                format!("登记驳回：{}", body.opinion)
            };
            let _ = create_audit_trail(
                pool.get_ref(),
                &doc_id,
                "register",
                Some("dept_confirmed_pending_register"),
                Some(new_status),
                &current_user,
                Some(&remark),
                body.evidence.as_deref(),
            ).await;

            let doc = sqlx::query_as::<_, BudgetAdjustment>(
                r#"
                SELECT id, doc_no, title, department, original_budget, adjusted_amount,
                       reason, status, adjuster_id, confirmer_id, registrar_id,
                       adjust_opinion, adjust_evidence, adjust_exception,
                       dept_opinion, dept_evidence, dept_exception,
                       register_opinion, register_evidence, register_exception,
                       due_date, created_at, updated_at
                FROM budget_adjustments WHERE id = ?
                "#,
            )
            .bind(&doc_id)
            .fetch_one(pool.get_ref())
            .await
            .unwrap();

            let adjuster = get_user_by_id(pool.get_ref(), &doc.adjuster_id).await;
            let confirmer = get_user_by_id(pool.get_ref(), &doc.confirmer_id).await;
            let registrar = get_user_by_id(pool.get_ref(), &doc.registrar_id).await;
            let dto = to_dto(doc, adjuster, confirmer, registrar);
            HttpResponse::Ok().json(ApiResponse::ok(dto))
        }
        Err(e) => HttpResponse::InternalServerError().json(ApiResponse::<BudgetAdjustmentDTO>::error(&format!("处理失败: {}", e))),
    }
}

async fn approve_document(
    pool: web::Data<SqlitePool>,
    req: HttpRequest,
    id: web::Path<String>,
) -> impl Responder {
    let partial_user = match extract_user_from_header(&req) {
        Ok(u) => u,
        Err(e) => return HttpResponse::Unauthorized().json(ApiResponse::<BudgetAdjustmentDTO>::error(&e)),
    };

    let current_user = match get_full_user(pool.get_ref(), &partial_user.id).await {
        Some(u) => UserDTO {
            id: u.id,
            username: u.username,
            role: u.role.clone(),
            name: u.name,
            department: u.department,
        },
        None => return HttpResponse::Unauthorized().json(ApiResponse::<BudgetAdjustmentDTO>::error("用户不存在")),
    };

    if current_user.role != "admin" {
        return HttpResponse::Forbidden().json(ApiResponse::<BudgetAdjustmentDTO>::error("只有admin角色可以执行最终审批"));
    }

    let doc_id = id.into_inner();

    let existing = match sqlx::query_as::<_, BudgetAdjustment>(
        r#"
        SELECT id, doc_no, title, department, original_budget, adjusted_amount,
               reason, status, adjuster_id, confirmer_id, registrar_id,
               adjust_opinion, adjust_evidence, adjust_exception,
               dept_opinion, dept_evidence, dept_exception,
               register_opinion, register_evidence, register_exception,
               due_date, created_at, updated_at
        FROM budget_adjustments WHERE id = ?
        "#,
    )
    .bind(&doc_id)
    .fetch_optional(pool.get_ref())
    .await
    {
        Ok(Some(d)) => d,
        Ok(None) => return HttpResponse::NotFound().json(ApiResponse::<BudgetAdjustmentDTO>::error("单据不存在")),
        Err(e) => return HttpResponse::InternalServerError().json(ApiResponse::<BudgetAdjustmentDTO>::error(&format!("查询失败: {}", e))),
    };

    if existing.status != "registered" {
        return HttpResponse::BadRequest().json(ApiResponse::<BudgetAdjustmentDTO>::error("只有已登记状态可以执行最终审批生效"));
    }

    let now = Utc::now();

    let update_result = sqlx::query(
        "UPDATE budget_adjustments SET status = ?, updated_at = ? WHERE id = ?"
    )
    .bind("approved")
    .bind(now.to_rfc3339())
    .bind(&doc_id)
    .execute(pool.get_ref())
    .await;

    match update_result {
        Ok(_) => {
            let _ = create_audit_trail(
                pool.get_ref(),
                &doc_id,
                "approve",
                Some("registered"),
                Some("approved"),
                &current_user,
                Some("最终审批生效"),
                None,
            ).await;

            let doc = sqlx::query_as::<_, BudgetAdjustment>(
                r#"
                SELECT id, doc_no, title, department, original_budget, adjusted_amount,
                       reason, status, adjuster_id, confirmer_id, registrar_id,
                       adjust_opinion, adjust_evidence, adjust_exception,
                       dept_opinion, dept_evidence, dept_exception,
                       register_opinion, register_evidence, register_exception,
                       due_date, created_at, updated_at
                FROM budget_adjustments WHERE id = ?
                "#,
            )
            .bind(&doc_id)
            .fetch_one(pool.get_ref())
            .await
            .unwrap();

            let adjuster = get_user_by_id(pool.get_ref(), &doc.adjuster_id).await;
            let confirmer = get_user_by_id(pool.get_ref(), &doc.confirmer_id).await;
            let registrar = get_user_by_id(pool.get_ref(), &doc.registrar_id).await;
            let dto = to_dto(doc, adjuster, confirmer, registrar);
            HttpResponse::Ok().json(ApiResponse::ok(dto))
        }
        Err(e) => HttpResponse::InternalServerError().json(ApiResponse::<BudgetAdjustmentDTO>::error(&format!("处理失败: {}", e))),
    }
}

async fn correct_document(
    pool: web::Data<SqlitePool>,
    req: HttpRequest,
    id: web::Path<String>,
    body: web::Json<CorrectRequest>,
) -> impl Responder {
    let partial_user = match extract_user_from_header(&req) {
        Ok(u) => u,
        Err(e) => return HttpResponse::Unauthorized().json(ApiResponse::<BudgetAdjustmentDTO>::error(&e)),
    };

    let current_user = match get_full_user(pool.get_ref(), &partial_user.id).await {
        Some(u) => UserDTO {
            id: u.id,
            username: u.username,
            role: u.role,
            name: u.name,
            department: u.department,
        },
        None => return HttpResponse::Unauthorized().json(ApiResponse::<BudgetAdjustmentDTO>::error("用户不存在")),
    };

    let doc_id = id.into_inner();

    let existing = match sqlx::query_as::<_, BudgetAdjustment>(
        r#"
        SELECT id, doc_no, title, department, original_budget, adjusted_amount,
               reason, status, adjuster_id, confirmer_id, registrar_id,
               adjust_opinion, adjust_evidence, adjust_exception,
               dept_opinion, dept_evidence, dept_exception,
               register_opinion, register_evidence, register_exception,
               due_date, created_at, updated_at
        FROM budget_adjustments WHERE id = ?
        "#,
    )
    .bind(&doc_id)
    .fetch_optional(pool.get_ref())
    .await
    {
        Ok(Some(d)) => d,
        Ok(None) => return HttpResponse::NotFound().json(ApiResponse::<BudgetAdjustmentDTO>::error("单据不存在")),
        Err(e) => return HttpResponse::InternalServerError().json(ApiResponse::<BudgetAdjustmentDTO>::error(&format!("查询失败: {}", e))),
    };

    if existing.status != "rejected" {
        return HttpResponse::BadRequest().json(ApiResponse::<BudgetAdjustmentDTO>::error("只有已驳回状态可以补正"));
    }

    let (new_status, clear_fields) = match body.action.as_str() {
        "resubmit" => ("submitted_pending_adjust", "adjust"),
        "adjust" => ("adjusted_pending_dept", "dept"),
        "dept" => ("dept_confirmed_pending_register", "register"),
        "register" => ("registered", "none"),
        _ => return HttpResponse::BadRequest().json(ApiResponse::<BudgetAdjustmentDTO>::error("无效的补正action")),
    };

    let now = Utc::now();

    let result = match clear_fields {
        "adjust" => sqlx::query(
            r#"
            UPDATE budget_adjustments SET
                status = ?, adjust_exception = NULL,
                updated_at = ?
            WHERE id = ?
            "#,
        )
        .bind(new_status)
        .bind(now.to_rfc3339())
        .bind(&doc_id)
        .execute(pool.get_ref())
        .await,
        "dept" => sqlx::query(
            r#"
            UPDATE budget_adjustments SET
                status = ?, dept_exception = NULL,
                updated_at = ?
            WHERE id = ?
            "#,
        )
        .bind(new_status)
        .bind(now.to_rfc3339())
        .bind(&doc_id)
        .execute(pool.get_ref())
        .await,
        "register" => sqlx::query(
            r#"
            UPDATE budget_adjustments SET
                status = ?, register_exception = NULL,
                updated_at = ?
            WHERE id = ?
            "#,
        )
        .bind(new_status)
        .bind(now.to_rfc3339())
        .bind(&doc_id)
        .execute(pool.get_ref())
        .await,
        _ => sqlx::query(
            "UPDATE budget_adjustments SET status = ?, updated_at = ? WHERE id = ?"
        )
        .bind(new_status)
        .bind(now.to_rfc3339())
        .bind(&doc_id)
        .execute(pool.get_ref())
        .await,
    };

    match result {
        Ok(_) => {
            let remark = format!("补正后重新提交到状态: {}", new_status);
            let _ = create_audit_trail(
                pool.get_ref(),
                &doc_id,
                "correct",
                Some("rejected"),
                Some(new_status),
                &current_user,
                Some(&remark),
                None,
            ).await;

            let doc = sqlx::query_as::<_, BudgetAdjustment>(
                r#"
                SELECT id, doc_no, title, department, original_budget, adjusted_amount,
                       reason, status, adjuster_id, confirmer_id, registrar_id,
                       adjust_opinion, adjust_evidence, adjust_exception,
                       dept_opinion, dept_evidence, dept_exception,
                       register_opinion, register_evidence, register_exception,
                       due_date, created_at, updated_at
                FROM budget_adjustments WHERE id = ?
                "#,
            )
            .bind(&doc_id)
            .fetch_one(pool.get_ref())
            .await
            .unwrap();

            let adjuster = get_user_by_id(pool.get_ref(), &doc.adjuster_id).await;
            let confirmer = get_user_by_id(pool.get_ref(), &doc.confirmer_id).await;
            let registrar = get_user_by_id(pool.get_ref(), &doc.registrar_id).await;
            let dto = to_dto(doc, adjuster, confirmer, registrar);
            HttpResponse::Ok().json(ApiResponse::ok(dto))
        }
        Err(e) => HttpResponse::InternalServerError().json(ApiResponse::<BudgetAdjustmentDTO>::error(&format!("处理失败: {}", e))),
    }
}

async fn batch_process(
    pool: web::Data<SqlitePool>,
    req: HttpRequest,
    body: web::Json<BatchProcessRequest>,
) -> impl Responder {
    let partial_user = match extract_user_from_header(&req) {
        Ok(u) => u,
        Err(e) => return HttpResponse::Unauthorized().json(ApiResponse::<BatchProcessResult>::error(&e)),
    };

    let current_user = match get_full_user(pool.get_ref(), &partial_user.id).await {
        Some(u) => UserDTO {
            id: u.id,
            username: u.username,
            role: u.role.clone(),
            name: u.name,
            department: u.department,
        },
        None => return HttpResponse::Unauthorized().json(ApiResponse::<BatchProcessResult>::error("用户不存在")),
    };

    let mut success_count = 0i32;
    let mut failed: Vec<BatchFailedItem> = Vec::new();

    match body.action.as_str() {
        "adjust" => {
            if current_user.role != "budget_adjuster" && current_user.role != "admin" {
                return HttpResponse::Forbidden().json(ApiResponse::<BatchProcessResult>::error("只有budget_adjuster或admin角色可以执行批量预算调整"));
            }
        }
        "dept-confirm" => {
            if current_user.role != "dept_confirmer" && current_user.role != "admin" {
                return HttpResponse::Forbidden().json(ApiResponse::<BatchProcessResult>::error("只有dept_confirmer或admin角色可以执行批量部门确认"));
            }
        }
        "register" => {
            if current_user.role != "registrar" && current_user.role != "admin" {
                return HttpResponse::Forbidden().json(ApiResponse::<BatchProcessResult>::error("只有registrar或admin角色可以执行批量登记"));
            }
        }
        "approve" => {
            if current_user.role != "admin" {
                return HttpResponse::Forbidden().json(ApiResponse::<BatchProcessResult>::error("只有admin角色可以执行批量最终审批"));
            }
        }
        _ => {}
    }

    for doc_id in &body.ids {
        let doc_info: Option<(String, String, String)> = sqlx::query_as(
            "SELECT id, doc_no, status FROM budget_adjustments WHERE id = ?"
        )
        .bind(doc_id)
        .fetch_optional(pool.get_ref())
        .await
        .ok()
        .flatten();

        let (doc_id_str, doc_no, _current_status) = match doc_info {
            Some(info) => info,
            None => {
                failed.push(BatchFailedItem {
                    id: doc_id.clone(),
                    doc_no: String::new(),
                    reason: "单据不存在".to_string(),
                });
                continue;
            }
        };

        let result = match body.action.as_str() {
            "submit" => {
                process_batch_action(
                    pool.get_ref(),
                    &doc_id_str,
                    &doc_no,
                    "draft",
                    "submitted_pending_adjust",
                    "submit",
                    &current_user,
                    None,
                    None,
                    None,
                    None,
                    "提交",
                ).await
            }
            "adjust" => {
                if body.approve.is_none() {
                    failed.push(BatchFailedItem {
                        id: doc_id.clone(),
                        doc_no: doc_no.clone(),
                        reason: "缺少approve参数".to_string(),
                    });
                    continue;
                }
                let new_status = if body.approve.unwrap() {
                    "adjusted_pending_dept"
                } else {
                    "rejected"
                };
                process_batch_action(
                    pool.get_ref(),
                    &doc_id_str,
                    &doc_no,
                    "submitted_pending_adjust",
                    new_status,
                    "adjust",
                    &current_user,
                    body.opinion.as_deref(),
                    body.evidence.as_deref(),
                    body.exception.as_deref(),
                    Some(("adjuster", &current_user.id)),
                    "预算调整",
                ).await
            }
            "dept-confirm" => {
                if body.approve.is_none() {
                    failed.push(BatchFailedItem {
                        id: doc_id.clone(),
                        doc_no: doc_no.clone(),
                        reason: "缺少approve参数".to_string(),
                    });
                    continue;
                }
                let new_status = if body.approve.unwrap() {
                    "dept_confirmed_pending_register"
                } else {
                    "rejected"
                };
                process_batch_action(
                    pool.get_ref(),
                    &doc_id_str,
                    &doc_no,
                    "adjusted_pending_dept",
                    new_status,
                    "dept_confirm",
                    &current_user,
                    body.opinion.as_deref(),
                    body.evidence.as_deref(),
                    body.exception.as_deref(),
                    Some(("confirmer", &current_user.id)),
                    "部门确认",
                ).await
            }
            "register" => {
                if body.approve.is_none() {
                    failed.push(BatchFailedItem {
                        id: doc_id.clone(),
                        doc_no: doc_no.clone(),
                        reason: "缺少approve参数".to_string(),
                    });
                    continue;
                }
                let new_status = if body.approve.unwrap() {
                    "registered"
                } else {
                    "rejected"
                };
                process_batch_action(
                    pool.get_ref(),
                    &doc_id_str,
                    &doc_no,
                    "dept_confirmed_pending_register",
                    new_status,
                    "register",
                    &current_user,
                    body.opinion.as_deref(),
                    body.evidence.as_deref(),
                    body.exception.as_deref(),
                    Some(("registrar", &current_user.id)),
                    "登记",
                ).await
            }
            "approve" => {
                process_batch_action(
                    pool.get_ref(),
                    &doc_id_str,
                    &doc_no,
                    "registered",
                    "approved",
                    "approve",
                    &current_user,
                    None,
                    None,
                    None,
                    None,
                    "最终审批",
                ).await
            }
            _ => {
                failed.push(BatchFailedItem {
                    id: doc_id.clone(),
                    doc_no: doc_no.clone(),
                    reason: "无效的action".to_string(),
                });
                continue;
            }
        };

        match result {
            Ok(_) => success_count += 1,
            Err(e) => {
                let _ = create_audit_trail(
                    pool.get_ref(),
                    &doc_id_str,
                    &format!("batch_{}_failed", body.action),
                    None,
                    None,
                    &current_user,
                    Some(&format!("批量处理失败: {}", e)),
                    None,
                ).await;
                failed.push(BatchFailedItem {
                    id: doc_id.clone(),
                    doc_no,
                    reason: e,
                });
            }
        }
    }

    HttpResponse::Ok().json(ApiResponse::ok(BatchProcessResult {
        success_count,
        failed,
    }))
}

async fn process_batch_action(
    pool: &SqlitePool,
    doc_id: &str,
    _doc_no: &str,
    expected_status: &str,
    new_status: &str,
    action: &str,
    current_user: &UserDTO,
    opinion: Option<&str>,
    evidence: Option<&str>,
    exception: Option<&str>,
    processor_field: Option<(&str, &str)>,
    action_name: &str,
) -> Result<(), String> {
    let current_status: Option<String> = sqlx::query_scalar(
        "SELECT status FROM budget_adjustments WHERE id = ?"
    )
    .bind(doc_id)
    .fetch_optional(pool)
    .await
    .map_err(|e| format!("查询失败: {}", e))?;

    match current_status {
        Some(s) if s == expected_status => (),
        Some(s) => return Err(format!("当前状态为{}，不允许{}", s, action_name)),
        None => return Err("单据不存在".to_string()),
    }

    let now = Utc::now().to_rfc3339();
    let default_opinion = if new_status != "rejected" {
        format!("批量{}通过", action_name)
    } else {
        format!("批量{}驳回", action_name)
    };
    let opinion_str = opinion.unwrap_or(&default_opinion);

    let result = match processor_field {
        Some((field_type, user_id)) => {
            let prefix = match field_type {
                "adjuster" => "adjust",
                "confirmer" => "dept",
                "registrar" => "register",
                _ => return Err("无效的处理人字段".to_string()),
            };
            let id_field = format!("{}_id", prefix);
            let opinion_field = format!("{}_opinion", prefix);
            let evidence_field = format!("{}_evidence", prefix);
            let exception_field = format!("{}_exception", prefix);

            let sql = format!(
                r#"
                UPDATE budget_adjustments SET
                    status = ?, {} = ?, {} = ?, {} = ?, {} = ?,
                    updated_at = ?
                WHERE id = ?
                "#,
                id_field, opinion_field, evidence_field, exception_field
            );
            sqlx::query(&sql)
                .bind(new_status)
                .bind(user_id)
                .bind(opinion_str)
                .bind(evidence)
                .bind(exception)
                .bind(&now)
                .bind(doc_id)
                .execute(pool)
                .await
        }
        None => {
            sqlx::query(
                "UPDATE budget_adjustments SET status = ?, updated_at = ? WHERE id = ?"
            )
            .bind(new_status)
            .bind(&now)
            .bind(doc_id)
            .execute(pool)
            .await
        }
    };

    match result {
        Ok(_) => {
            let _ = create_audit_trail(
                pool,
                doc_id,
                &format!("batch_{}", action),
                Some(expected_status),
                Some(new_status),
                current_user,
                Some(opinion_str),
                evidence,
            ).await;
            Ok(())
        }
        Err(e) => Err(format!("更新失败: {}", e)),
    }
}

async fn get_audit_trails(
    pool: web::Data<SqlitePool>,
    req: HttpRequest,
    id: web::Path<String>,
) -> impl Responder {
    let _user = match extract_user_from_header(&req) {
        Ok(u) => u,
        Err(e) => return HttpResponse::Unauthorized().json(ApiResponse::<Vec<AuditTrail>>::error(&e)),
    };

    let doc_id = id.into_inner();

    match sqlx::query_as::<_, AuditTrail>(
        r#"
        SELECT id, doc_id, action, from_status, to_status, operator_id, operator_name,
               role, remark, evidence_url, created_at
        FROM audit_trails WHERE doc_id = ? ORDER BY created_at DESC
        "#,
    )
    .bind(&doc_id)
    .fetch_all(pool.get_ref())
    .await
    {
        Ok(trails) => HttpResponse::Ok().json(ApiResponse::ok(trails)),
        Err(e) => HttpResponse::InternalServerError().json(ApiResponse::<Vec<AuditTrail>>::error(&format!("查询失败: {}", e))),
    }
}

async fn get_attachments(
    pool: web::Data<SqlitePool>,
    req: HttpRequest,
    id: web::Path<String>,
) -> impl Responder {
    let _user = match extract_user_from_header(&req) {
        Ok(u) => u,
        Err(e) => return HttpResponse::Unauthorized().json(ApiResponse::<Vec<Attachment>>::error(&e)),
    };

    let doc_id = id.into_inner();

    match sqlx::query_as::<_, Attachment>(
        "SELECT id, doc_id, uploaded_by, filename, file_url, file_type, created_at FROM attachments WHERE doc_id = ? ORDER BY created_at DESC"
    )
    .bind(&doc_id)
    .fetch_all(pool.get_ref())
    .await
    {
        Ok(attachments) => HttpResponse::Ok().json(ApiResponse::ok(attachments)),
        Err(e) => HttpResponse::InternalServerError().json(ApiResponse::<Vec<Attachment>>::error(&format!("查询失败: {}", e))),
    }
}

async fn add_attachment(
    pool: web::Data<SqlitePool>,
    req: HttpRequest,
    id: web::Path<String>,
    body: web::Json<AddAttachmentRequest>,
) -> impl Responder {
    let partial_user = match extract_user_from_header(&req) {
        Ok(u) => u,
        Err(e) => return HttpResponse::Unauthorized().json(ApiResponse::<Attachment>::error(&e)),
    };

    let current_user = match get_full_user(pool.get_ref(), &partial_user.id).await {
        Some(u) => UserDTO {
            id: u.id,
            username: u.username,
            role: u.role,
            name: u.name,
            department: u.department,
        },
        None => return HttpResponse::Unauthorized().json(ApiResponse::<Attachment>::error("用户不存在")),
    };

    let doc_id = id.into_inner();

    let _existing = match sqlx::query_as::<_, BudgetAdjustment>(
        r#"
        SELECT id, doc_no, title, department, original_budget, adjusted_amount,
               reason, status, adjuster_id, confirmer_id, registrar_id,
               adjust_opinion, adjust_evidence, adjust_exception,
               dept_opinion, dept_evidence, dept_exception,
               register_opinion, register_evidence, register_exception,
               due_date, created_at, updated_at
        FROM budget_adjustments WHERE id = ?
        "#,
    )
    .bind(&doc_id)
    .fetch_optional(pool.get_ref())
    .await
    {
        Ok(Some(_)) => (),
        Ok(None) => return HttpResponse::NotFound().json(ApiResponse::<Attachment>::error("单据不存在")),
        Err(e) => return HttpResponse::InternalServerError().json(ApiResponse::<Attachment>::error(&format!("查询失败: {}", e))),
    };

    let att_id = new_uuid();
    let now = Utc::now();
    let now_str = now.to_rfc3339();

    match sqlx::query(
        r#"
        INSERT INTO attachments (id, doc_id, uploaded_by, filename, file_url, file_type, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        "#,
    )
    .bind(&att_id)
    .bind(&doc_id)
    .bind(&current_user.id)
    .bind(&body.filename)
    .bind(&body.file_url)
    .bind(&body.file_type)
    .bind(&now_str)
    .execute(pool.get_ref())
    .await
    {
        Ok(_) => {
            let _ = create_audit_trail(
                pool.get_ref(),
                &doc_id,
                "add_attachment",
                None,
                None,
                &current_user,
                Some(&format!("添加附件: {}", body.filename)),
                Some(&body.file_url),
            ).await;

            let att = Attachment {
                id: att_id,
                doc_id,
                uploaded_by: current_user.id,
                filename: body.filename.clone(),
                file_url: body.file_url.clone(),
                file_type: body.file_type.clone(),
                created_at: now,
            };
            HttpResponse::Ok().json(ApiResponse::ok(att))
        }
        Err(e) => HttpResponse::InternalServerError().json(ApiResponse::<Attachment>::error(&format!("添加失败: {}", e))),
    }
}

async fn delete_attachment(
    pool: web::Data<SqlitePool>,
    req: HttpRequest,
    id: web::Path<String>,
) -> impl Responder {
    let partial_user = match extract_user_from_header(&req) {
        Ok(u) => u,
        Err(e) => return HttpResponse::Unauthorized().json(ApiResponse::<()>::error(&e)),
    };

    let current_user = match get_full_user(pool.get_ref(), &partial_user.id).await {
        Some(u) => UserDTO {
            id: u.id,
            username: u.username,
            role: u.role,
            name: u.name,
            department: u.department,
        },
        None => return HttpResponse::Unauthorized().json(ApiResponse::<()>::error("用户不存在")),
    };

    let att_id = id.into_inner();

    let existing = match sqlx::query_as::<_, Attachment>(
        "SELECT id, doc_id, uploaded_by, filename, file_url, file_type, created_at FROM attachments WHERE id = ?"
    )
    .bind(&att_id)
    .fetch_optional(pool.get_ref())
    .await
    {
        Ok(Some(a)) => a,
        Ok(None) => return HttpResponse::NotFound().json(ApiResponse::<()>::error("附件不存在")),
        Err(e) => return HttpResponse::InternalServerError().json(ApiResponse::<()>::error(&format!("查询失败: {}", e))),
    };

    let doc_id = existing.doc_id.clone();
    let filename = existing.filename.clone();

    match sqlx::query("DELETE FROM attachments WHERE id = ?")
        .bind(&att_id)
        .execute(pool.get_ref())
        .await
    {
        Ok(_) => {
            let _ = create_audit_trail(
                pool.get_ref(),
                &doc_id,
                "delete_attachment",
                None,
                None,
                &current_user,
                Some(&format!("删除附件: {}", filename)),
                None,
            ).await;
            HttpResponse::Ok().json(ApiResponse::ok(()))
        }
        Err(e) => HttpResponse::InternalServerError().json(ApiResponse::<()>::error(&format!("删除失败: {}", e))),
    }
}

async fn get_stats(
    pool: web::Data<SqlitePool>,
    req: HttpRequest,
) -> impl Responder {
    let _user = match extract_user_from_header(&req) {
        Ok(u) => u,
        Err(e) => return HttpResponse::Unauthorized().json(ApiResponse::<StatsResponse>::error(&e)),
    };

    let mut by_status: HashMap<String, i64> = HashMap::new();
    let status_rows: Vec<(String, i64)> = sqlx::query_as(
        "SELECT status, COUNT(*) FROM budget_adjustments GROUP BY status"
    )
    .fetch_all(pool.get_ref())
    .await
    .unwrap_or_default();
    for (status, count) in status_rows {
        by_status.insert(status, count);
    }

    let all_docs: Vec<BudgetAdjustment> = sqlx::query_as::<_, BudgetAdjustment>(
        r#"
        SELECT id, doc_no, title, department, original_budget, adjusted_amount,
               reason, status, adjuster_id, confirmer_id, registrar_id,
               adjust_opinion, adjust_evidence, adjust_exception,
               dept_opinion, dept_evidence, dept_exception,
               register_opinion, register_evidence, register_exception,
               due_date, created_at, updated_at
        FROM budget_adjustments
        "#,
    )
    .fetch_all(pool.get_ref())
    .await
    .unwrap_or_default();

    let mut by_warning: HashMap<String, i64> = HashMap::new();
    by_warning.insert("normal".to_string(), 0);
    by_warning.insert("expiring_soon".to_string(), 0);
    by_warning.insert("overdue".to_string(), 0);
    for doc in &all_docs {
        let ws = calculate_warning_status(doc);
        *by_warning.entry(ws).or_insert(0) += 1;
    }

    let mut by_department: HashMap<String, i64> = HashMap::new();
    let dept_rows: Vec<(String, i64)> = sqlx::query_as(
        "SELECT department, COUNT(*) FROM budget_adjustments GROUP BY department"
    )
    .fetch_all(pool.get_ref())
    .await
    .unwrap_or_default();
    for (dept, count) in dept_rows {
        by_department.insert(dept, count);
    }

    let now = Utc::now();
    let month_start = now.with_day(1).unwrap().date_naive().and_hms_opt(0, 0, 0).unwrap();
    let month_start_utc: DateTime<Utc> = DateTime::from_naive_utc_and_offset(month_start, Utc);
    let month_start_str = month_start_utc.to_rfc3339();

    let monthly_processed: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM audit_trails WHERE to_status IS NOT NULL AND created_at >= ?"
    )
    .bind(&month_start_str)
    .fetch_one(pool.get_ref())
    .await
    .unwrap_or(0);

    HttpResponse::Ok().json(ApiResponse::ok(StatsResponse {
        by_status,
        by_warning,
        by_department,
        monthly_processed,
    }))
}

use sqlx::SqlitePool;
use crate::error::{AppError, AppResult};
use crate::db::{
    User, UserDto, LoginRequest, LoginResponse,
    TherapyServiceOrder, TherapyServiceOrderItem, TherapyServiceOrderDetail,
    AuditTrail, CreateOrderRequest, UpdateOrderRequest, ProcessOrderRequest,
    ImportBatch, ImportRecord, ImportResult,
    StatisticsResponse, PageQuery, PageResult, Notification, ConsultationRecord,
    OrderStatus, UserRole,
};
use crate::auth::{verify_password, generate_token, new_uuid, generate_order_no, generate_batch_no};
use chrono::{Utc, Duration};
use std::collections::HashMap;

pub struct UserService;

impl UserService {
    pub async fn login(pool: &SqlitePool, req: LoginRequest) -> AppResult<LoginResponse> {
        let user: User = sqlx::query_as::<_, User>(
            "SELECT * FROM users WHERE username = ?"
        )
        .bind(&req.username)
        .fetch_one(pool)
        .await
        .map_err(|_| AppError::Unauthorized("用户名或密码错误".to_string()))?;

        if !verify_password(&req.password, &user.password_hash) {
            return Err(AppError::Unauthorized("用户名或密码错误".to_string()));
        }

        let token = generate_token(&user)
            .map_err(|_| AppError::Internal("生成Token失败".to_string()))?;

        Ok(LoginResponse {
            token,
            user: user.into(),
        }.into())
    }

    pub async fn get_user_by_id(pool: &SqlitePool, user_id: &str) -> Result<User, AppError> {
        let user: User = sqlx::query_as::<_, User>(
            "SELECT * FROM users WHERE id = ?"
        )
        .bind(user_id)
        .fetch_one(pool)
        .await?;
        Ok(user)
    }

    pub async fn list_users(pool: &SqlitePool) -> AppResult<Vec<UserDto>> {
        let users: Vec<User> = sqlx::query_as::<_, User>(
            "SELECT * FROM users ORDER BY created_at"
        )
        .fetch_all(pool)
        .await?;

        Ok(users.into_iter().map(UserDto::from).collect::<Vec<_>>().into())
    }
}

pub struct OrderService;

impl OrderService {
    pub async fn list_orders(
        pool: &SqlitePool,
        query: PageQuery,
        user_role: &str,
        user_id: &str,
    ) -> AppResult<PageResult<TherapyServiceOrderItem>> {
        let page = query.page.unwrap_or(1).max(1);
        let page_size = query.page_size.unwrap_or(20).min(100);
        let offset = (page - 1) * page_size;

        let role = user_role.parse::<UserRole>().unwrap_or(UserRole::Registrar);
        let allowed_statuses = role.allowed_statuses();

        let (effective_status, requested_invalid_status) = if let Some(ref req_status) = query.status {
            if let Ok(req_order_status) = req_status.parse::<OrderStatus>() {
                if allowed_statuses.contains(&req_order_status) {
                    (Some(req_order_status), false)
                } else {
                    (None, true)
                }
            } else {
                (None, true)
            }
        } else {
            (allowed_statuses.first().copied(), false)
        };

        let mut where_clauses: Vec<String> = vec![];
        let mut params: Vec<String> = vec![];

        if requested_invalid_status {
            where_clauses.push("1 = 0".to_string());
        } else if let Some(status) = effective_status {
            where_clauses.push("status = ?".to_string());
            params.push(status.as_str().to_string());
        } else if !allowed_statuses.is_empty() {
            let placeholders: Vec<&str> = allowed_statuses.iter().map(|_| "?").collect();
            where_clauses.push(format!("status IN ({})", placeholders.join(", ")));
            for s in &allowed_statuses {
                params.push(s.as_str().to_string());
            }
        }

        if let Some(ref keyword) = query.keyword {
            where_clauses.push("(patient_name LIKE ? OR order_no LIKE ? OR diagnosis LIKE ?)".to_string());
            params.push(format!("%{}%", keyword));
            params.push(format!("%{}%", keyword));
            params.push(format!("%{}%", keyword));
        }

        let where_sql = if where_clauses.is_empty() {
            String::new()
        } else {
            format!("WHERE {}", where_clauses.join(" AND "))
        };

        let count_sql = format!(
            "SELECT COUNT(*) FROM therapy_service_orders {}",
            where_sql
        );

        let query_sql = format!(
            "SELECT * FROM therapy_service_orders {} ORDER BY created_at DESC LIMIT ? OFFSET ?",
            where_sql
        );

        let total: i64 = {
            let mut q = sqlx::query_scalar(&count_sql);
            for p in &params {
                q = q.bind(p);
            }
            q.fetch_one(pool).await?
        };

        let items: Vec<TherapyServiceOrder> = {
            let mut q = sqlx::query_as::<_, TherapyServiceOrder>(&query_sql);
            for p in &params {
                q = q.bind(p);
            }
            q = q.bind(page_size as i64);
            q = q.bind(offset as i64);
            q.fetch_all(pool).await?
        };

        let mut list_items = Vec::new();
        for order in items {
            let registrar_name = if let Some(ref id) = order.registrar_id {
                sqlx::query_scalar::<_, String>("SELECT real_name FROM users WHERE id = ?")
                    .bind(id)
                    .fetch_optional(pool)
                    .await?
            } else {
                None
            };

            let supervisor_name = if let Some(ref id) = order.supervisor_id {
                sqlx::query_scalar::<_, String>("SELECT real_name FROM users WHERE id = ?")
                    .bind(id)
                    .fetch_optional(pool)
                    .await?
            } else {
                None
            };

            let reviewer_name = if let Some(ref id) = order.reviewer_id {
                sqlx::query_scalar::<_, String>("SELECT real_name FROM users WHERE id = ?")
                    .bind(id)
                    .fetch_optional(pool)
                    .await?
            } else {
                None
            };

            let current_role = match order.status.as_str() {
                "pending_assignment" => Some("registrar".to_string()),
                "transferred" => Some("supervisor".to_string()),
                "visited" => Some("reviewer".to_string()),
                "archived" => None,
                _ => None,
            };

            let current_handler = match order.status.as_str() {
                "pending_assignment" => registrar_name.clone(),
                "transferred" => supervisor_name.clone(),
                "visited" => reviewer_name.clone(),
                "archived" => None,
                _ => None,
            };

            list_items.push(TherapyServiceOrderItem {
                order,
                registrar_name,
                supervisor_name,
                reviewer_name,
                current_role,
                current_handler,
            });
        }

        Ok(PageResult {
            items: list_items,
            total,
            page,
            page_size,
        }.into())
    }

    pub async fn get_order_detail(
        pool: &SqlitePool,
        order_id: &str,
        user_role: &str,
    ) -> AppResult<TherapyServiceOrderDetail> {
        let order: TherapyServiceOrder = sqlx::query_as::<_, TherapyServiceOrder>(
            "SELECT * FROM therapy_service_orders WHERE id = ?"
        )
        .bind(order_id)
        .fetch_one(pool)
        .await?;

        let audit_trails: Vec<AuditTrail> = sqlx::query_as::<_, AuditTrail>(
            "SELECT * FROM audit_trails WHERE order_id = ? ORDER BY created_at"
        )
        .bind(order_id)
        .fetch_all(pool)
        .await?;

        let can_see_consultation = matches!(user_role, "supervisor" | "reviewer" | "pharmacy");

        let consultation_records: Vec<ConsultationRecord> = if can_see_consultation {
            sqlx::query_as::<_, ConsultationRecord>(
                "SELECT * FROM consultation_records WHERE order_id = ? ORDER BY created_at"
            )
            .bind(order_id)
            .fetch_all(pool)
            .await?
        } else {
            Vec::new()
        };

        let registrar_name = if let Some(ref id) = order.registrar_id {
            sqlx::query_scalar::<_, String>("SELECT real_name FROM users WHERE id = ?")
                .bind(id)
                .fetch_optional(pool)
                .await?
        } else {
            None
        };

        let supervisor_name = if let Some(ref id) = order.supervisor_id {
            sqlx::query_scalar::<_, String>("SELECT real_name FROM users WHERE id = ?")
                .bind(id)
                .fetch_optional(pool)
                .await?
        } else {
            None
        };

        let reviewer_name = if let Some(ref id) = order.reviewer_id {
            sqlx::query_scalar::<_, String>("SELECT real_name FROM users WHERE id = ?")
                .bind(id)
                .fetch_optional(pool)
                .await?
        } else {
            None
        };

        let current_role = match order.status.as_str() {
            "pending_assignment" => Some("registrar".to_string()),
            "transferred" => Some("supervisor".to_string()),
            "visited" => Some("reviewer".to_string()),
            "archived" => None,
            _ => None,
        };

        let current_handler = match order.status.as_str() {
            "pending_assignment" => registrar_name.clone(),
            "transferred" => supervisor_name.clone(),
            "visited" => reviewer_name.clone(),
            "archived" => None,
            _ => None,
        };

        let all_actions: Vec<String> = match order.status.as_str() {
            "pending_assignment" => vec!["transfer".to_string()],
            "transferred" => vec!["visit".to_string(), "reject".to_string()],
            "visited" => vec!["archive".to_string()],
            _ => vec![],
        };

        let available_actions: Vec<String> = all_actions
            .into_iter()
            .filter(|action| {
                match (user_role, action.as_str()) {
                    ("registrar", "transfer") => true,
                    ("supervisor", "visit") => true,
                    ("supervisor", "reject") => true,
                    ("reviewer", "archive") => true,
                    _ => false,
                }
            })
            .collect();

        Ok(TherapyServiceOrderDetail {
            order,
            registrar_name,
            supervisor_name,
            reviewer_name,
            audit_trails,
            consultation_records,
            current_role,
            current_handler,
            available_actions,
        }.into())
    }

    pub async fn create_order(
        pool: &SqlitePool,
        req: CreateOrderRequest,
        user_id: &str,
        user_name: &str,
        user_role: &str,
    ) -> AppResult<TherapyServiceOrder> {
        let id = new_uuid();
        let order_no = generate_order_no();
        let now = Utc::now();

        let mut tx = pool.begin().await?;

        sqlx::query(
            r#"
            INSERT INTO therapy_service_orders
            (id, order_no, patient_name, patient_gender, patient_age, diagnosis,
             therapy_items, schedule_date, schedule_time, registrar_id, status, remark, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_assignment', ?, ?, ?)
            "#
        )
        .bind(&id)
        .bind(&order_no)
        .bind(&req.patient_name)
        .bind(&req.patient_gender)
        .bind(req.patient_age)
        .bind(&req.diagnosis)
        .bind(&req.therapy_items)
        .bind(&req.schedule_date)
        .bind(&req.schedule_time)
        .bind(user_id)
        .bind(&req.remark)
        .bind(now)
        .bind(now)
        .execute(&mut *tx)
        .await?;

        let audit_id = new_uuid();
        sqlx::query(
            r#"
            INSERT INTO audit_trails (id, order_id, action, operator_id, operator_name, operator_role, remark, created_at)
            VALUES (?, ?, 'create', ?, ?, ?, ?, ?)
            "#
        )
        .bind(&audit_id)
        .bind(&id)
        .bind(user_id)
        .bind(user_name)
        .bind(user_role)
        .bind(&req.remark)
        .bind(now)
        .execute(&mut *tx)
        .await?;

        let supervisor_ids: Vec<(String,)> = sqlx::query_as(
            "SELECT id FROM users WHERE role = 'supervisor'"
        )
        .fetch_all(&mut *tx)
        .await?;

        for (sid,) in supervisor_ids {
            let nid = new_uuid();
            sqlx::query(
                "INSERT INTO notifications (id, user_id, title, content, order_id, is_read, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)"
            )
            .bind(&nid)
            .bind(&sid)
            .bind("新理疗服务单待办理")
            .bind(format!("患者 {} 的理疗服务单待办理", req.patient_name))
            .bind(&id)
            .bind(now)
            .execute(&mut *tx)
            .await?;
        }

        tx.commit().await?;

        let order: TherapyServiceOrder = sqlx::query_as::<_, TherapyServiceOrder>(
            "SELECT * FROM therapy_service_orders WHERE id = ?"
        )
        .bind(&id)
        .fetch_one(pool)
        .await?;

        Ok(order.into())
    }

    pub async fn update_order(
        pool: &SqlitePool,
        order_id: &str,
        req: UpdateOrderRequest,
        user_id: &str,
        user_name: &str,
        user_role: &str,
    ) -> AppResult<TherapyServiceOrder> {
        let order: TherapyServiceOrder = sqlx::query_as::<_, TherapyServiceOrder>(
            "SELECT * FROM therapy_service_orders WHERE id = ?"
        )
        .bind(order_id)
        .fetch_one(pool)
        .await?;

        if order.status != "pending_assignment" && user_role == "registrar" {
            return Err(AppError::Forbidden("只能编辑待分派状态的服务单".to_string()));
        }

        let now = Utc::now();

        if let Some(patient_name) = req.patient_name {
            sqlx::query("UPDATE therapy_service_orders SET patient_name = ?, updated_at = ? WHERE id = ?")
                .bind(patient_name)
                .bind(now)
                .bind(order_id)
                .execute(pool)
                .await?;
        }

        if let Some(patient_gender) = req.patient_gender {
            sqlx::query("UPDATE therapy_service_orders SET patient_gender = ?, updated_at = ? WHERE id = ?")
                .bind(patient_gender)
                .bind(now)
                .bind(order_id)
                .execute(pool)
                .await?;
        }

        if let Some(patient_age) = req.patient_age {
            sqlx::query("UPDATE therapy_service_orders SET patient_age = ?, updated_at = ? WHERE id = ?")
                .bind(patient_age)
                .bind(now)
                .bind(order_id)
                .execute(pool)
                .await?;
        }

        if let Some(diagnosis) = req.diagnosis {
            sqlx::query("UPDATE therapy_service_orders SET diagnosis = ?, updated_at = ? WHERE id = ?")
                .bind(diagnosis)
                .bind(now)
                .bind(order_id)
                .execute(pool)
                .await?;
        }

        if let Some(therapy_items) = req.therapy_items {
            sqlx::query("UPDATE therapy_service_orders SET therapy_items = ?, updated_at = ? WHERE id = ?")
                .bind(therapy_items)
                .bind(now)
                .bind(order_id)
                .execute(pool)
                .await?;
        }

        if let Some(schedule_date) = req.schedule_date {
            sqlx::query("UPDATE therapy_service_orders SET schedule_date = ?, updated_at = ? WHERE id = ?")
                .bind(schedule_date)
                .bind(now)
                .bind(order_id)
                .execute(pool)
                .await?;
        }

        if let Some(schedule_time) = req.schedule_time {
            sqlx::query("UPDATE therapy_service_orders SET schedule_time = ?, updated_at = ? WHERE id = ?")
                .bind(schedule_time)
                .bind(now)
                .bind(order_id)
                .execute(pool)
                .await?;
        }

        if let Some(remark) = &req.remark {
            sqlx::query("UPDATE therapy_service_orders SET remark = ?, updated_at = ? WHERE id = ?")
                .bind(remark)
                .bind(now)
                .bind(order_id)
                .execute(pool)
                .await?;
        }

        let audit_id = new_uuid();
        sqlx::query(
            "INSERT INTO audit_trails (id, order_id, action, operator_id, operator_name, operator_role, remark, created_at) VALUES (?, ?, 'update', ?, ?, ?, ?, ?)"
        )
        .bind(&audit_id)
        .bind(order_id)
        .bind(user_id)
        .bind(user_name)
        .bind(user_role)
        .bind(&req.remark)
        .bind(now)
        .execute(pool)
        .await?;

        let updated_order: TherapyServiceOrder = sqlx::query_as::<_, TherapyServiceOrder>(
            "SELECT * FROM therapy_service_orders WHERE id = ?"
        )
        .bind(order_id)
        .fetch_one(pool)
        .await?;

        Ok(updated_order.into())
    }

    pub async fn process_order(
        pool: &SqlitePool,
        order_id: &str,
        req: ProcessOrderRequest,
        user_id: &str,
        user_name: &str,
        user_role: &str,
    ) -> AppResult<TherapyServiceOrder> {
        let order: TherapyServiceOrder = sqlx::query_as::<_, TherapyServiceOrder>(
            "SELECT * FROM therapy_service_orders WHERE id = ?"
        )
        .bind(order_id)
        .fetch_one(pool)
        .await?;

        let now = Utc::now();
        let mut tx = pool.begin().await?;

        match req.action.as_str() {
            "transfer" => {
                if user_role != "registrar" {
                    return Err(AppError::Forbidden("只有登记员可以转办服务单".to_string()));
                }
                if order.status != "pending_assignment" {
                    return Err(AppError::BadRequest("只有待分派状态可以转办".to_string()));
                }
                sqlx::query(
                    "UPDATE therapy_service_orders SET status = 'transferred', supervisor_id = ?, updated_at = ? WHERE id = ?"
                )
                .bind(user_id)
                .bind(now)
                .bind(order_id)
                .execute(&mut *tx)
                .await?;
            }
            "visit" => {
                if user_role != "supervisor" {
                    return Err(AppError::Forbidden("只有审核主管可以回访".to_string()));
                }
                if order.status != "transferred" {
                    return Err(AppError::BadRequest("只有已转办状态可以回访".to_string()));
                }
                sqlx::query(
                    "UPDATE therapy_service_orders SET status = 'visited', reviewer_id = ?, updated_at = ? WHERE id = ?"
                )
                .bind(user_id)
                .bind(now)
                .bind(order_id)
                .execute(&mut *tx)
                .await?;
            }
            "archive" => {
                if user_role != "reviewer" {
                    return Err(AppError::Forbidden("只有复核负责人可以归档".to_string()));
                }
                if order.status != "visited" {
                    return Err(AppError::BadRequest("只有已回访状态可以归档".to_string()));
                }
                sqlx::query(
                    "UPDATE therapy_service_orders SET status = 'archived', updated_at = ? WHERE id = ?"
                )
                .bind(now)
                .bind(order_id)
                .execute(&mut *tx)
                .await?;
            }
            "reject" => {
                if order.status == "pending_assignment" && user_role == "supervisor" {
                    return Err(AppError::Forbidden("审核主管不能驳回待分派状态".to_string()));
                }
                let new_status = match order.status.as_str() {
                    "transferred" => "pending_assignment",
                    "visited" => "transferred",
                    _ => return Err(AppError::BadRequest("当前状态不可驳回".to_string())),
                };
                sqlx::query(
                    "UPDATE therapy_service_orders SET status = ?, updated_at = ? WHERE id = ?"
                )
                .bind(new_status)
                .bind(now)
                .bind(order_id)
                .execute(&mut *tx)
                .await?;
            }
            _ => return Err(AppError::BadRequest("无效的操作类型".to_string())),
        }

        let audit_id = new_uuid();
        sqlx::query(
            "INSERT INTO audit_trails (id, order_id, action, operator_id, operator_name, operator_role, remark, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
        )
        .bind(&audit_id)
        .bind(order_id)
        .bind(&req.action)
        .bind(user_id)
        .bind(user_name)
        .bind(user_role)
        .bind(&req.remark)
        .bind(now)
        .execute(&mut *tx)
        .await?;

        let notification_title = match req.action.as_str() {
            "transfer" => "理疗服务单已转办",
            "visit" => "理疗服务单已回访",
            "archive" => "理疗服务单已归档",
            "reject" => "理疗服务单被驳回",
            _ => "理疗服务单状态变更",
        };

        let notify_roles = match req.action.as_str() {
            "transfer" => vec!["supervisor"],
            "visit" => vec!["reviewer"],
            "archive" => vec!["registrar", "supervisor"],
            "reject" => {
                if order.status == "transferred" {
                    vec!["registrar"]
                } else {
                    vec!["supervisor"]
                }
            }
            _ => vec![],
        };

        for role in &notify_roles {
            let user_ids: Vec<(String,)> = sqlx::query_as(
                "SELECT id FROM users WHERE role = ?"
            )
            .bind(role)
            .fetch_all(&mut *tx)
            .await?;

            for (uid,) in user_ids {
                let nid = new_uuid();
                sqlx::query(
                    "INSERT INTO notifications (id, user_id, title, content, order_id, is_read, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)"
                )
                .bind(&nid)
                .bind(&uid)
                .bind(notification_title)
                .bind(format!("患者 {} 的理疗服务单状态已变更", order.patient_name))
                .bind(order_id)
                .bind(now)
                .execute(&mut *tx)
                .await?;
            }
        }

        tx.commit().await?;

        let updated_order: TherapyServiceOrder = sqlx::query_as::<_, TherapyServiceOrder>(
            "SELECT * FROM therapy_service_orders WHERE id = ?"
        )
        .bind(order_id)
        .fetch_one(pool)
        .await?;

        Ok(updated_order.into())
    }

    pub async fn get_statistics(pool: &SqlitePool, user_role: &str, user_id: &str) -> AppResult<StatisticsResponse> {
        let role = user_role.parse::<UserRole>().unwrap_or(UserRole::Registrar);
        let allowed_statuses = role.allowed_statuses();
        let status_strs: Vec<&str> = allowed_statuses.iter().map(|s| s.as_str()).collect();

        let total: i64 = if !status_strs.is_empty() {
            let placeholders: Vec<&str> = status_strs.iter().map(|_| "?").collect();
            let sql = format!("SELECT COUNT(*) FROM therapy_service_orders WHERE status IN ({})", placeholders.join(", "));
            let mut q = sqlx::query_scalar(&sql);
            for s in &status_strs {
                q = q.bind(*s);
            }
            q.fetch_one(pool).await?
        } else {
            0
        };

        let pending_assignment: i64 = if status_strs.contains(&"pending_assignment") {
            sqlx::query_scalar("SELECT COUNT(*) FROM therapy_service_orders WHERE status = 'pending_assignment'")
                .fetch_one(pool)
                .await?
        } else {
            0
        };

        let transferred: i64 = if status_strs.contains(&"transferred") {
            sqlx::query_scalar("SELECT COUNT(*) FROM therapy_service_orders WHERE status = 'transferred'")
                .fetch_one(pool)
                .await?
        } else {
            0
        };

        let visited: i64 = if status_strs.contains(&"visited") {
            sqlx::query_scalar("SELECT COUNT(*) FROM therapy_service_orders WHERE status = 'visited'")
                .fetch_one(pool)
                .await?
        } else {
            0
        };

        let today = Utc::now().format("%Y-%m-%d").to_string();
        let today_orders: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM therapy_service_orders WHERE DATE(created_at) = ?"
        )
        .bind(&today)
        .fetch_one(pool)
        .await?;

        let week_ago = (Utc::now() - Duration::days(7)).format("%Y-%m-%d").to_string();
        let this_week_orders: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM therapy_service_orders WHERE DATE(created_at) >= ?"
        )
        .bind(&week_ago)
        .fetch_one(pool)
        .await?;

        let month_ago = (Utc::now() - Duration::days(30)).format("%Y-%m-%d").to_string();
        let this_month_orders: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM therapy_service_orders WHERE DATE(created_at) >= ?"
        )
        .bind(&month_ago)
        .fetch_one(pool)
        .await?;

        Ok(StatisticsResponse {
            total_orders: total,
            pending_assignment,
            transferred,
            visited,
            today_orders,
            this_week_orders,
            this_month_orders,
        }.into())
    }
}

pub struct ImportService;

impl ImportService {
    pub async fn import_orders(
        pool: &SqlitePool,
        records: Vec<CreateOrderRequest>,
        user_id: &str,
        user_name: &str,
        user_role: &str,
    ) -> AppResult<ImportResult> {
        if user_role != "registrar" && user_role != "supervisor" {
            return Err(AppError::Forbidden("无权限批量导入".to_string()));
        }

        let batch_id = new_uuid();
        let batch_no = generate_batch_no();
        let now = Utc::now();
        let total = records.len() as i32;

        let mut tx = pool.begin().await?;

        sqlx::query(
            r#"
            INSERT INTO import_batches
            (id, batch_no, total_count, success_count, failed_count, conflict_count,
             overwrite_count, new_count, operator_id, operator_name, status, created_at)
            VALUES (?, ?, ?, 0, 0, 0, 0, 0, ?, ?, 'processing', ?)
            "#
        )
        .bind(&batch_id)
        .bind(&batch_no)
        .bind(total)
        .bind(user_id)
        .bind(user_name)
        .bind(now)
        .execute(&mut *tx)
        .await?;

        let mut success_count = 0;
        let mut failed_count = 0;
        let mut conflict_count = 0;
        let mut overwrite_count = 0;
        let mut new_count = 0;
        let mut import_records: Vec<ImportRecord> = Vec::new();

        for (idx, record) in records.iter().enumerate() {
            let row_index = (idx + 1) as i32;
            let order_no = format!("TSO-IMP-{}-{}", batch_no.chars().skip(4).collect::<String>(), row_index);

            let raw_data = serde_json::to_string(record).ok();

            let existing: Option<TherapyServiceOrder> = sqlx::query_as::<_, TherapyServiceOrder>(
                "SELECT * FROM therapy_service_orders WHERE patient_name = ? AND schedule_date = ? AND schedule_time = ?"
            )
            .bind(&record.patient_name)
            .bind(&record.schedule_date)
            .bind(&record.schedule_time)
            .fetch_optional(&mut *tx)
            .await?;

            let record_id = new_uuid();

            if let Some(existing_order) = existing {
                conflict_count += 1;
                let record_status = "conflict";

                sqlx::query(
                    r#"
                    INSERT INTO import_records
                    (id, batch_id, row_index, order_no, status, error_message, conflict_order_id, retry_count, raw_data, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
                    "#
                )
                .bind(&record_id)
                .bind(&batch_id)
                .bind(row_index)
                .bind(&order_no)
                .bind(record_status)
                .bind("存在相同排班的服务单")
                .bind(&existing_order.id)
                .bind(&raw_data)
                .bind(now)
                .bind(now)
                .execute(&mut *tx)
                .await?;

                let import_record: ImportRecord = sqlx::query_as::<_, ImportRecord>(
                    "SELECT * FROM import_records WHERE id = ?"
                )
                .bind(&record_id)
                .fetch_one(&mut *tx)
                .await?;
                import_records.push(import_record);
            } else {
                let order_id = new_uuid();
                let result = sqlx::query(
                    r#"
                    INSERT INTO therapy_service_orders
                    (id, order_no, patient_name, patient_gender, patient_age, diagnosis,
                     therapy_items, schedule_date, schedule_time, registrar_id, status, remark, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_assignment', ?, ?, ?)
                    "#
                )
                .bind(&order_id)
                .bind(&order_no)
                .bind(&record.patient_name)
                .bind(&record.patient_gender)
                .bind(record.patient_age)
                .bind(&record.diagnosis)
                .bind(&record.therapy_items)
                .bind(&record.schedule_date)
                .bind(&record.schedule_time)
                .bind(user_id)
                .bind(&record.remark)
                .bind(now)
                .bind(now)
                .execute(&mut *tx)
                .await;

                match result {
                    Ok(_) => {
                        success_count += 1;
                        new_count += 1;

                        let audit_id = new_uuid();
                        sqlx::query(
                            "INSERT INTO audit_trails (id, order_id, action, operator_id, operator_name, operator_role, remark, created_at) VALUES (?, ?, 'import', ?, ?, ?, ?, ?)"
                        )
                        .bind(&audit_id)
                        .bind(&order_id)
                        .bind(user_id)
                        .bind(user_name)
                        .bind(user_role)
                        .bind(format!("批量导入创建，批次号：{}", batch_no))
                        .bind(now)
                        .execute(&mut *tx)
                        .await?;

                        sqlx::query(
                            r#"
                            INSERT INTO import_records
                            (id, batch_id, row_index, order_no, status, error_message, conflict_order_id, retry_count, raw_data, created_at, updated_at)
                            VALUES (?, ?, ?, ?, 'success', NULL, NULL, 0, ?, ?, ?)
                            "#
                        )
                        .bind(&record_id)
                        .bind(&batch_id)
                        .bind(row_index)
                        .bind(&order_no)
                        .bind(&raw_data)
                        .bind(now)
                        .bind(now)
                        .execute(&mut *tx)
                        .await?;
                    }
                    Err(e) => {
                        failed_count += 1;
                        sqlx::query(
                            r#"
                            INSERT INTO import_records
                            (id, batch_id, row_index, order_no, status, error_message, conflict_order_id, retry_count, raw_data, created_at, updated_at)
                            VALUES (?, ?, ?, ?, 'failed', ?, NULL, 0, ?, ?, ?)
                            "#
                        )
                        .bind(&record_id)
                        .bind(&batch_id)
                        .bind(row_index)
                        .bind(&order_no)
                        .bind(e.to_string())
                        .bind(&raw_data)
                        .bind(now)
                        .bind(now)
                        .execute(&mut *tx)
                        .await?;
                    }
                }

                let import_record: ImportRecord = sqlx::query_as::<_, ImportRecord>(
                    "SELECT * FROM import_records WHERE id = ?"
                )
                .bind(&record_id)
                .fetch_one(&mut *tx)
                .await?;
                import_records.push(import_record);
            }
        }

        sqlx::query(
            r#"
            UPDATE import_batches
            SET success_count = ?, failed_count = ?, conflict_count = ?,
                overwrite_count = ?, new_count = ?, status = 'completed'
            WHERE id = ?
            "#
        )
        .bind(success_count)
        .bind(failed_count)
        .bind(conflict_count)
        .bind(overwrite_count)
        .bind(new_count)
        .bind(&batch_id)
        .execute(&mut *tx)
        .await?;

        tx.commit().await?;

        Ok(ImportResult {
            batch_id,
            batch_no,
            total,
            success: success_count,
            failed: failed_count,
            new_count,
            overwrite_count,
            conflict_count,
            records: import_records,
        }.into())
    }

    pub async fn retry_import(
        pool: &SqlitePool,
        record_id: &str,
        user_id: &str,
        user_name: &str,
        user_role: &str,
        overwrite: bool,
    ) -> AppResult<ImportRecord> {
        let record: ImportRecord = sqlx::query_as::<_, ImportRecord>(
            "SELECT * FROM import_records WHERE id = ?"
        )
        .bind(record_id)
        .fetch_one(pool)
        .await?;

        let now = Utc::now();
        let mut tx = pool.begin().await?;

        let new_retry_count = record.retry_count + 1;

        let raw_record: Option<CreateOrderRequest> = record
            .raw_data
            .as_ref()
            .and_then(|s| serde_json::from_str(s).ok());

        if record.status == "conflict" {
            if overwrite {
                if let Some(conflict_order_id) = &record.conflict_order_id {
                    if let Some(r) = &raw_record {
                        sqlx::query(
                            r#"
                            UPDATE therapy_service_orders
                            SET patient_name = ?, patient_gender = ?, patient_age = ?,
                                diagnosis = ?, therapy_items = ?, schedule_date = ?,
                                schedule_time = ?, remark = ?, updated_at = ?
                            WHERE id = ?
                            "#
                        )
                        .bind(&r.patient_name)
                        .bind(&r.patient_gender)
                        .bind(r.patient_age)
                        .bind(&r.diagnosis)
                        .bind(&r.therapy_items)
                        .bind(&r.schedule_date)
                        .bind(&r.schedule_time)
                        .bind(&r.remark)
                        .bind(now)
                        .bind(conflict_order_id)
                        .execute(&mut *tx)
                        .await?;

                        let audit_id = new_uuid();
                        sqlx::query(
                            "INSERT INTO audit_trails (id, order_id, action, operator_id, operator_name, operator_role, remark, created_at) VALUES (?, ?, 'overwrite', ?, ?, ?, ?, ?)"
                        )
                        .bind(&audit_id)
                        .bind(conflict_order_id)
                        .bind(user_id)
                        .bind(user_name)
                        .bind(user_role)
                        .bind(format!("导入覆盖，导入记录行号：{}", record.row_index))
                        .bind(now)
                        .execute(&mut *tx)
                        .await?;

                        sqlx::query(
                            "UPDATE import_records SET status = 'success', error_message = NULL, retry_count = ?, updated_at = ? WHERE id = ?"
                        )
                        .bind(new_retry_count)
                        .bind(now)
                        .bind(record_id)
                        .execute(&mut *tx)
                        .await?;

                        sqlx::query(
                            "UPDATE import_batches SET success_count = success_count + 1, conflict_count = conflict_count - 1, overwrite_count = overwrite_count + 1 WHERE id = ?"
                        )
                        .bind(&record.batch_id)
                        .execute(&mut *tx)
                        .await?;
                    }
                }
            }
        } else if record.status == "failed" {
            if let Some(r) = raw_record {
                let order_id = new_uuid();
                let order_no = record.order_no.clone();
                let result = sqlx::query(
                    r#"
                    INSERT INTO therapy_service_orders
                    (id, order_no, patient_name, patient_gender, patient_age, diagnosis,
                     therapy_items, schedule_date, schedule_time, registrar_id, status, remark, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_assignment', ?, ?, ?)
                    "#
                )
                .bind(&order_id)
                .bind(&order_no)
                .bind(&r.patient_name)
                .bind(&r.patient_gender)
                .bind(r.patient_age)
                .bind(&r.diagnosis)
                .bind(&r.therapy_items)
                .bind(&r.schedule_date)
                .bind(&r.schedule_time)
                .bind(user_id)
                .bind(&r.remark)
                .bind(now)
                .bind(now)
                .execute(&mut *tx)
                .await;

                match result {
                    Ok(_) => {
                        let audit_id = new_uuid();
                        sqlx::query(
                            "INSERT INTO audit_trails (id, order_id, action, operator_id, operator_name, operator_role, remark, created_at) VALUES (?, ?, 'import_retry', ?, ?, ?, ?, ?)"
                        )
                        .bind(&audit_id)
                        .bind(&order_id)
                        .bind(user_id)
                        .bind(user_name)
                        .bind(user_role)
                        .bind(format!("重试导入成功，重试次数：{}", new_retry_count))
                        .bind(now)
                        .execute(&mut *tx)
                        .await?;

                        sqlx::query(
                            "UPDATE import_records SET status = 'success', error_message = NULL, retry_count = ?, updated_at = ? WHERE id = ?"
                        )
                        .bind(new_retry_count)
                        .bind(now)
                        .bind(record_id)
                        .execute(&mut *tx)
                        .await?;

                        sqlx::query(
                            "UPDATE import_batches SET success_count = success_count + 1, failed_count = failed_count - 1 WHERE id = ?"
                        )
                        .bind(&record.batch_id)
                        .execute(&mut *tx)
                        .await?;
                    }
                    Err(e) => {
                        sqlx::query(
                            "UPDATE import_records SET error_message = ?, retry_count = ?, updated_at = ? WHERE id = ?"
                        )
                        .bind(e.to_string())
                        .bind(new_retry_count)
                        .bind(now)
                        .bind(record_id)
                        .execute(&mut *tx)
                        .await?;
                    }
                }
            } else {
                sqlx::query(
                    "UPDATE import_records SET error_message = '原始数据丢失，无法重试', retry_count = ?, updated_at = ? WHERE id = ?"
                )
                .bind(new_retry_count)
                .bind(now)
                .bind(record_id)
                .execute(&mut *tx)
                .await?;
            }
        }

        tx.commit().await?;

        let updated_record: ImportRecord = sqlx::query_as::<_, ImportRecord>(
            "SELECT * FROM import_records WHERE id = ?"
        )
        .bind(record_id)
        .fetch_one(pool)
        .await?;

        Ok(updated_record.into())
    }

    pub async fn list_batches(
        pool: &SqlitePool,
        page: u32,
        page_size: u32,
    ) -> AppResult<PageResult<ImportBatch>> {
        let offset = (page - 1) * page_size;

        let total: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM import_batches")
            .fetch_one(pool)
            .await?;

        let items: Vec<ImportBatch> = sqlx::query_as::<_, ImportBatch>(
            "SELECT * FROM import_batches ORDER BY created_at DESC LIMIT ? OFFSET ?"
        )
        .bind(page_size as i64)
        .bind(offset as i64)
        .fetch_all(pool)
        .await?;

        Ok(PageResult {
            items,
            total,
            page,
            page_size,
        }.into())
    }

    pub async fn get_batch_records(
        pool: &SqlitePool,
        batch_id: &str,
    ) -> AppResult<Vec<ImportRecord>> {
        let records: Vec<ImportRecord> = sqlx::query_as::<_, ImportRecord>(
            "SELECT * FROM import_records WHERE batch_id = ? ORDER BY row_index"
        )
        .bind(batch_id)
        .fetch_all(pool)
        .await?;

        Ok(records.into())
    }
}

pub struct NotificationService;

impl NotificationService {
    pub async fn list_notifications(
        pool: &SqlitePool,
        user_id: &str,
        only_unread: Option<bool>,
    ) -> AppResult<Vec<Notification>> {
        let notifications = if only_unread.unwrap_or(false) {
            sqlx::query_as::<_, Notification>(
                "SELECT * FROM notifications WHERE user_id = ? AND is_read = 0 ORDER BY created_at DESC"
            )
            .bind(user_id)
            .fetch_all(pool)
            .await?
        } else {
            sqlx::query_as::<_, Notification>(
                "SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50"
            )
            .bind(user_id)
            .fetch_all(pool)
            .await?
        };

        Ok(notifications.into())
    }

    pub async fn mark_read(pool: &SqlitePool, user_id: &str, notification_id: &str) -> AppResult<()> {
        sqlx::query(
            "UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?"
        )
        .bind(notification_id)
        .bind(user_id)
        .execute(pool)
        .await?;

        Ok(().into())
    }

    pub async fn mark_all_read(pool: &SqlitePool, user_id: &str) -> AppResult<()> {
        sqlx::query(
            "UPDATE notifications SET is_read = 1 WHERE user_id = ?"
        )
        .bind(user_id)
        .execute(pool)
        .await?;

        Ok(().into())
    }

    pub async fn unread_count(pool: &SqlitePool, user_id: &str) -> AppResult<HashMap<String, i64>> {
        let count: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM notifications WHERE user_id = ? AND is_read = 0"
        )
        .bind(user_id)
        .fetch_one(pool)
        .await?;

        let mut map = HashMap::new();
        map.insert("count".to_string(), count);
        Ok(map.into())
    }
}

use crate::auth::{AuthState, BearerAuth};
use crate::db::calculate_overdue;
use crate::errors::AppError;
use crate::models::*;
use crate::services::{batch_process_orders, create_order, process_order};
use poem::Result as PoemResult;
use poem_openapi::{
    param::Query, payload::Json, OpenApi, Tags,
};
use sqlx::SqlitePool;
use std::sync::Arc;

trait MapToPoemError<T> {
    fn map_poem_err(self) -> PoemResult<T>;
}

impl<T, E: Into<AppError>> MapToPoemError<T> for std::result::Result<T, E> {
    fn map_poem_err(self) -> PoemResult<T> {
        self.map_err(|e| poem::Error::from(e.into()))
    }
}

#[derive(Tags)]
enum ApiTags {
    Auth,
    InspectionOrders,
    Statistics,
}

pub struct ApiHandler {
    pub pool: Arc<SqlitePool>,
    pub auth_state: Arc<AuthState>,
}

#[OpenApi]
impl ApiHandler {
    #[oai(path = "/auth/login", method = "post", tag = "ApiTags::Auth")]
    async fn login(&self, req: Json<LoginRequest>) -> PoemResult<Json<LoginResponse>> {
        let user = sqlx::query_as_unchecked!(
            User,
            "SELECT * FROM users WHERE username = ?",
            req.0.username
        )
        .fetch_optional(&*self.pool)
        .await
        .map_poem_err()?
        .ok_or_else(|| AppError::AuthError("用户名或密码错误".to_string()))?;

        let is_valid = bcrypt::verify(&req.0.password, &user.password_hash)
            .unwrap_or(false);

        if !is_valid {
            return Err(poem::Error::from(AppError::AuthError("用户名或密码错误".to_string())));
        }

        let user_info = UserInfo {
            id: user.id,
            username: user.username.clone(),
            role: user.role.clone(),
            name: user.name.clone(),
        };

        let token = self.auth_state.generate_token(&user_info)?;

        Ok(Json(LoginResponse { token, user: user_info }))
    }

    #[oai(path = "/auth/me", method = "get", tag = "ApiTags::Auth")]
    async fn get_me(&self, auth: BearerAuth) -> PoemResult<Json<UserInfo>> {
        let claims = &auth.0;
        Ok(Json(UserInfo {
            id: claims.user_id,
            username: claims.username.clone(),
            role: claims.role.clone(),
            name: claims.name.clone(),
        }))
    }

    #[oai(path = "/orders", method = "get", tag = "ApiTags::InspectionOrders")]
    async fn list_orders(
        &self,
        auth: BearerAuth,
        page: Query<Option<i32>>,
        page_size: Query<Option<i32>>,
        status: Query<Option<String>>,
        priority: Query<Option<String>>,
        work_type: Query<Option<String>>,
        keyword: Query<Option<String>>,
        overdue_status: Query<Option<String>>,
    ) -> PoemResult<Json<OrderListResponse>> {
        let _claims = &auth.0;
        let page = page.0.unwrap_or(1).max(1);
        let page_size = page_size.0.unwrap_or(20).min(100);
        let offset = (page - 1) * page_size;

        let mut sql = "SELECT * FROM inspection_orders WHERE 1=1".to_string();
        let mut count_sql = "SELECT COUNT(*) as total FROM inspection_orders WHERE 1=1".to_string();
        let mut conditions = Vec::new();

        if let Some(s) = &status.0 {
            conditions.push(format!("status = '{}'", s));
        }
        if let Some(p) = &priority.0 {
            conditions.push(format!("priority = '{}'", p));
        }
        if let Some(w) = &work_type.0 {
            conditions.push(format!("work_type = '{}'", w));
        }
        if let Some(k) = &keyword.0 {
            conditions.push(format!("(title LIKE '%{}%' OR order_no LIKE '%{}%' OR equipment_name LIKE '%{}%')", k, k, k));
        }

        if !conditions.is_empty() {
            let cond = conditions.join(" AND ");
            sql.push_str(" AND ");
            sql.push_str(&cond);
            count_sql.push_str(" AND ");
            count_sql.push_str(&cond);
        }

        sql.push_str(" ORDER BY created_at DESC LIMIT ? OFFSET ?");

        let total: i64 = sqlx::query_scalar(&count_sql)
            .fetch_one(&*self.pool)
            .await
        .map_poem_err()?;

        let orders: Vec<InspectionOrder> = sqlx::query_as(&sql)
            .bind(page_size)
            .bind(offset)
            .fetch_all(&*self.pool)
            .await
        .map_poem_err()?;

        let mut items = Vec::new();
        for order in orders {
            let (os, od) = calculate_overdue(order.deadline);
            if let Some(ov) = &overdue_status.0 {
                if ov != &os {
                    continue;
                }
            }
            let tags: Vec<String> = serde_json::from_str(&order.abnormal_tags).unwrap_or_default();
            items.push(OrderListItem {
                base: order,
                overdue_status: os,
                overdue_days: od,
                abnormal_tag_list: tags,
            });
        }

        let filtered_total = if overdue_status.0.is_some() {
            items.len() as i64
        } else {
            total
        };

        Ok(Json(OrderListResponse {
            total: filtered_total,
            page,
            page_size,
            items,
        }))
    }

    #[oai(path = "/orders/:id", method = "get", tag = "ApiTags::InspectionOrders")]
    async fn get_order_detail(
        &self,
        auth: BearerAuth,
        id: poem_openapi::param::Path<i64>,
    ) -> PoemResult<Json<InspectionOrderDetail>> {
        let _claims = &auth.0;
        let order = sqlx::query_as_unchecked!(
            InspectionOrder,
            "SELECT * FROM inspection_orders WHERE id = ?",
            id.0
        )
        .fetch_optional(&*self.pool)
        .await
        .map_poem_err()?
        .ok_or_else(|| AppError::NotFound("单据不存在".to_string()))?;

        let (os, od) = calculate_overdue(order.deadline);

        let attachments = sqlx::query_as_unchecked!(
            Attachment,
            "SELECT * FROM attachments WHERE order_id = ? ORDER BY uploaded_at DESC",
            id.0
        )
        .fetch_all(&*self.pool)
        .await
        .map_poem_err()?;

        let processing_records = sqlx::query_as_unchecked!(
            ProcessingRecord,
            "SELECT * FROM processing_records WHERE order_id = ? ORDER BY created_at ASC",
            id.0
        )
        .fetch_all(&*self.pool)
        .await
        .map_poem_err()?;

        let abnormal_logs = sqlx::query_as_unchecked!(
            AbnormalLog,
            "SELECT * FROM abnormal_logs WHERE order_id = ? ORDER BY detected_at DESC",
            id.0
        )
        .fetch_all(&*self.pool)
        .await
        .map_poem_err()?;

        Ok(Json(InspectionOrderDetail {
            base: order,
            overdue_status: os,
            overdue_days: od,
            attachments,
            processing_records,
            abnormal_logs,
        }))
    }

    #[oai(path = "/orders", method = "post", tag = "ApiTags::InspectionOrders")]
    async fn create_order(
        &self,
        auth: BearerAuth,
        req: Json<CreateOrderRequest>,
    ) -> PoemResult<Json<i64>> {
        let claims = &auth.0;
        let order_id = create_order(&*self.pool, claims, &req.0).await
        .map_poem_err()?;
        Ok(Json(order_id))
    }

    #[oai(path = "/orders/process", method = "post", tag = "ApiTags::InspectionOrders")]
    async fn process_order(
        &self,
        auth: BearerAuth,
        req: Json<ProcessOrderRequest>,
    ) -> PoemResult<Json<serde_json::Value>> {
        let claims = &auth.0;
        process_order(&*self.pool, claims, &req.0).await
        .map_poem_err()?;
        Ok(Json(serde_json::json!({"success": true, "message": "处理成功"})))
    }

    #[oai(path = "/orders/batch-process", method = "post", tag = "ApiTags::InspectionOrders")]
    async fn batch_process(
        &self,
        auth: BearerAuth,
        req: Json<BatchProcessRequest>,
    ) -> PoemResult<Json<BatchProcessResponse>> {
        let claims = &auth.0;
        let result = batch_process_orders(&*self.pool, claims, &req.0).await
        .map_poem_err()?;
        Ok(Json(result))
    }

    #[oai(path = "/statistics/summary", method = "get", tag = "ApiTags::Statistics")]
    async fn get_statistics(
        &self,
        auth: BearerAuth,
    ) -> PoemResult<Json<serde_json::Value>> {
        let _claims = &auth.0;

        let pending_count: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM inspection_orders WHERE status = 'pending_dispatch'"
        )
        .fetch_one(&*self.pool)
        .await
        .map_poem_err()?;

        let processing_count: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM inspection_orders WHERE status = 'processing'"
        )
        .fetch_one(&*self.pool)
        .await
        .map_poem_err()?;

        let closed_count: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM inspection_orders WHERE status = 'closed'"
        )
        .fetch_one(&*self.pool)
        .await
        .map_poem_err()?;

        let orders: Vec<InspectionOrder> = sqlx::query_as(
            "SELECT * FROM inspection_orders"
        )
        .fetch_all(&*self.pool)
        .await
        .map_poem_err()?;

        let mut overdue_count = 0;
        let mut urgent_count = 0;
        for order in orders {
            let (status, _) = calculate_overdue(order.deadline);
            if status == "overdue" {
                overdue_count += 1;
            } else if status == "urgent" {
                urgent_count += 1;
            }
        }

        Ok(Json(serde_json::json!({
            "pending_dispatch": pending_count,
            "processing": processing_count,
            "closed": closed_count,
            "overdue": overdue_count,
            "urgent": urgent_count,
            "total": pending_count + processing_count + closed_count
        })))
    }
}

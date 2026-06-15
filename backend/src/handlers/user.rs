use actix_web::{web, HttpResponse};
use sqlx::SqlitePool;
use crate::models::ErrorResponse;
use crate::db;

pub async fn list_users(
    pool: web::Data<SqlitePool>,
    query: web::Query<std::collections::HashMap<String, String>>,
) -> HttpResponse {
    let role = query.get("role").map(|s| s.as_str());

    match db::list_users(&pool, role).await {
        Ok(users) => HttpResponse::Ok().json(users),
        Err(e) => HttpResponse::InternalServerError().json(ErrorResponse {
            error: format!("查询用户列表失败: {}", e),
            error_code: "db_error".to_string(),
            details: None,
        }),
    }
}

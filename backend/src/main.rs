mod db;
mod models;
mod middleware;
mod handlers;

use db::init_db;
use middleware::auth::AuthMiddleware;
use middleware::cors::CorsMiddleware;
use poem::{
    EndpointExt, Route, Server, get, handler,
    http::StatusCode,
    Response, listener::TcpListener,
};
use serde::Serialize;
use std::env;

#[derive(Serialize)]
pub struct ApiResponse<T: Serialize> {
    pub code: i32,
    pub message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub data: Option<T>,
}

impl<T: Serialize> ApiResponse<T> {
    pub fn success(data: T) -> Self {
        Self {
            code: 200,
            message: "success".to_string(),
            data: Some(data),
        }
    }

    pub fn success_msg(message: &str) -> Self {
        Self {
            code: 200,
            message: message.to_string(),
            data: None,
        }
    }

    pub fn error(code: i32, message: &str) -> Self {
        Self {
            code,
            message: message.to_string(),
            data: None,
        }
    }
}

#[handler]
async fn health_check() -> &'static str {
    "OK"
}

#[handler]
async fn options_handler() -> Response {
    Response::builder()
        .status(StatusCode::OK)
        .header("Access-Control-Allow-Origin", "http://localhost:3005")
        .header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
        .header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        .header("Access-Control-Max-Age", "86400")
        .body(())
}

#[tokio::main]
async fn main() -> Result<(), std::io::Error> {
    dotenv::dotenv().ok();

    let pool = init_db().await.expect("数据库初始化失败");
    let pool_clone = pool.clone();

    let auth_routes = Route::new()
        .at("/login", poem::post(handlers::auth::login))
        .at("/userinfo", get(handlers::auth::get_userinfo));

    let plan_routes = Route::new()
        .at("", get(handlers::plans::list_plans).post(handlers::plans::create_plan))
        .at("/:id", get(handlers::plans::get_plan).put(handlers::plans::update_plan).delete(handlers::plans::delete_plan));

    let record_routes = Route::new()
        .at("", get(handlers::records::list_records).post(handlers::records::create_record))
        .at("/:id", get(handlers::records::get_record).put(handlers::records::update_record).delete(handlers::records::delete_record))
        .at("/:id/submit", poem::post(handlers::records::submit_record))
        .at("/:id/inoculate", poem::post(handlers::records::submit_inoculation))
        .at("/:id/abnormal-review", poem::post(handlers::records::submit_abnormal_review))
        .at("/:id/audit", poem::post(handlers::records::audit_record))
        .at("/:id/review", poem::post(handlers::records::review_record))
        .at("/:id/logs", get(handlers::records::get_operation_logs));

    let protected_routes = Route::new()
        .nest("/plans", plan_routes)
        .nest("/records", record_routes)
        .with(AuthMiddleware);

    let app = Route::new()
        .at("/", get(health_check))
        .at("/health", get(health_check))
        .nest("/api/auth", auth_routes)
        .nest("/api", protected_routes)
        .at("/api/*", options_handler)
        .with(CorsMiddleware)
        .data(pool_clone);

    let port = env::var("PORT").unwrap_or_else(|_| "8005".to_string());
    let addr = format!("0.0.0.0:{}", port);

    println!("服务器启动在 {}", addr);
    println!("健康检查: http://localhost:{}/health", port);

    Server::new(TcpListener::bind(addr)).run(app).await
}

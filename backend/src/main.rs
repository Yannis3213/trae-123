mod auth;
mod db;
mod errors;
mod handlers;
mod models;
mod service;

use std::net::SocketAddr;
use std::sync::Arc;

use axum::http::Method;
use tower_http::cors::{Any, CorsLayer};

use crate::db::Database;
use crate::handlers::{AppState, create_router};
use crate::service::VisitService;

const BACKEND_PORT: u16 = 8009;
const FRONTEND_PORT: u16 = 3009;

#[tokio::main]
async fn main() {
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "visit_record_backend=info,tower_http=info,axum=info".into()),
        )
        .init();

    let db = Arc::new(Database::new("visit_records.db").expect("Failed to initialize database"));
    let visit_service = VisitService::new(db.clone());
    let app_state = Arc::new(AppState {
        db: db.clone(),
        visit_service,
    });

    let cors = CorsLayer::new()
        .allow_origin([
            format!("http://localhost:{}", FRONTEND_PORT).parse().unwrap(),
            format!("http://127.0.0.1:{}", FRONTEND_PORT).parse().unwrap(),
        ])
        .allow_methods([Method::GET, Method::POST, Method::PUT, Method::DELETE, Method::OPTIONS])
        .allow_headers(Any)
        .allow_credentials(true);

    let app = create_router(app_state).layer(cors);

    let addr = SocketAddr::from(([127, 0, 0, 1], BACKEND_PORT));
    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .expect("Failed to bind TCP listener");
    tracing::info!("走访记录后端服务启动于 http://{}", addr);
    tracing::info!("前端地址: http://localhost:{}", FRONTEND_PORT);

    axum::serve(listener, app)
        .await
        .expect("Failed to start server");
}

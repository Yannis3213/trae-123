mod auth;
mod config;
mod db;
mod error;
mod handlers;
mod models;

use auth::AppState;
use axum::http::Method;
use axum::routing::{get, post, put};
use axum::Router;
use config::PortConfig;
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use tower_http::cors::{Any, CorsLayer};
use axum::http::HeaderValue;

#[tokio::main]
async fn main() {
    let ports = PortConfig::load();

    println!("=== 端口配置 (来源: ports-config.json v{}) ===", ports.version);
    println!("前端: {}", ports.frontend_url());
    println!("后端: {} (监听 {})", ports.backend_url(), ports.bind_addr());
    println!("CORS 白名单: {}", ports.cors_origin);
    if ports.original_requested_port > 65535 {
        println!("端口映射: {} -> {} ({})", ports.original_requested_port, ports.backend_port, ports.port_mapping_note);
    }

    let conn = db::init_db("./data/spare_parts.db", &ports);

    let state = AppState {
        tokens: Arc::new(Mutex::new(HashMap::new())),
        db: Arc::new(Mutex::new(conn)),
    };

    let cors = CorsLayer::new()
        .allow_origin(ports.cors_origin.parse::<HeaderValue>().unwrap())
        .allow_methods([
            Method::GET,
            Method::POST,
            Method::PUT,
            Method::DELETE,
            Method::OPTIONS,
        ])
        .allow_headers(Any);

    let app = Router::new()
        .route("/api/auth/login", post(handlers::auth::login))
        .route("/api/auth/switch-role", post(handlers::auth::switch_role))
        .route("/api/auth/me", get(handlers::auth::me))
        .route("/api/orders", post(handlers::orders::create_order).get(handlers::orders::list_orders))
        .route("/api/orders/export", get(handlers::orders::export_orders))
        .route("/api/orders/overdue-alerts", get(handlers::orders::overdue_alerts))
        .route("/api/orders/batch", post(handlers::orders::batch_process))
        .route("/api/orders/:id", get(handlers::orders::get_order))
        .route("/api/orders/:id/dispatch", put(handlers::orders::dispatch_order))
        .route("/api/orders/:id/process", put(handlers::orders::process_order))
        .route("/api/orders/:id/confirm", put(handlers::orders::confirm_order))
        .route("/api/orders/:id/return", put(handlers::orders::return_order))
        .route("/api/orders/:id/audit-trail", get(handlers::orders::get_audit_trail))
        .route("/api/orders/:id/attachments", post(handlers::attachments::upload_attachment).get(handlers::attachments::list_attachments))
        .route("/api/attachments/:id/download", get(handlers::attachments::download_attachment))
        .route("/api/stats/overview", get(handlers::stats::overview))
        .layer(cors)
        .with_state(state);

    let listener = tokio::net::TcpListener::bind(&ports.bind_addr())
        .await
        .unwrap_or_else(|_| panic!("Failed to bind to {}", ports.bind_addr()));

    println!("\nServer running on {} (配置版本: v{})", ports.backend_url(), ports.version);

    axum::serve(listener, app).await.expect("Server error");
}

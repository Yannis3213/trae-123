mod auth;
mod db;
mod error;
mod handlers;
mod models;

use auth::AppState;
use axum::http::Method;
use axum::routing::{get, post, put};
use axum::Router;
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use tower_http::cors::{Any, CorsLayer};
use axum::http::HeaderValue;

const BACKEND_PORT: u16 = 8101;
const FRONTEND_PORT: u16 = 31010;
const FRONTEND_ORIGIN: &str = "http://localhost:31010";

#[tokio::main]
async fn main() {
    let conn = db::init_db("./data/spare_parts.db");
    let state = AppState {
        tokens: Arc::new(Mutex::new(HashMap::new())),
        db: Arc::new(Mutex::new(conn)),
    };

    let cors = CorsLayer::new()
        .allow_origin(FRONTEND_ORIGIN.parse::<HeaderValue>().unwrap())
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

    let addr = format!("0.0.0.0:{}", BACKEND_PORT);
    let listener = tokio::net::TcpListener::bind(&addr)
        .await
        .unwrap_or_else(|_| panic!("Failed to bind to port {}", BACKEND_PORT));

    println!("Server running on http://{} (frontend at {}, CORS whitelist: {})", addr, FRONTEND_PORT, FRONTEND_ORIGIN);

    axum::serve(listener, app).await.expect("Server error");
}

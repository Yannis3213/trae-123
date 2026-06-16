pub mod db;
pub mod models;
pub mod handlers;
pub mod auth;

use axum::{
    routing::{get, post, put},
    Router,
    http::Method,
};
use tower_http::cors::{CorsLayer, Any};
use std::sync::Arc;
use tokio::sync::Mutex;
use std::net::SocketAddr;

use db::AppState;

#[tokio::main]
async fn main() {
    dotenvy::dotenv().ok();
    env_logger::init();

    let database_url = std::env::var("DATABASE_URL")
        .unwrap_or_else(|_| "b2b_inquiry.db".to_string());

    let conn = db::init_db(&database_url).expect("Failed to initialize database");
    let state = Arc::new(Mutex::new(AppState { conn }));

    let cors = CorsLayer::new()
        .allow_origin(Any)
        .allow_methods([Method::GET, Method::POST, Method::PUT, Method::DELETE, Method::OPTIONS])
        .allow_headers(Any);

    let app = Router::new()
        .route("/api/auth/login", post(handlers::login))
        .route("/api/auth/me", get(handlers::get_current_user))
        .route("/api/inquiry-orders", get(handlers::list_inquiry_orders))
        .route("/api/inquiry-orders/:id", get(handlers::get_inquiry_order))
        .route("/api/inquiry-orders", post(handlers::create_inquiry_order))
        .route("/api/inquiry-orders/:id/correction", put(handlers::correct_inquiry_order))
        .route("/api/inquiry-orders/:id/handle", put(handlers::handle_inquiry_order))
        .route("/api/inquiry-orders/:id/review", put(handlers::review_inquiry_order))
        .route("/api/inquiry-orders/:id/return", put(handlers::return_inquiry_order))
        .route("/api/inquiry-orders/batch-handle", post(handlers::batch_handle))
        .route("/api/inquiry-orders/:id/history", get(handlers::get_order_history))
        .route("/api/inquiry-orders/:id/exceptions", get(handlers::get_order_exceptions))
        .route("/api/audit-trails", get(handlers::list_audit_trails))
        .route("/api/dashboard/stats", get(handlers::get_dashboard_stats))
        .layer(cors)
        .with_state(state);

    let addr = SocketAddr::from(([127, 0, 0, 1], 8009));
    println!("Server running on http://127.0.0.1:8009");

    axum::serve(tokio::net::TcpListener::bind(addr).await.unwrap(), app)
        .await
        .unwrap();
}

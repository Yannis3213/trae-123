mod db;
mod models;
mod handlers;
mod seed;

use std::sync::Arc;
use tokio::sync::Mutex;
use tower_http::cors::{CorsLayer, AllowOrigin, AllowMethods, AllowHeaders};
use axum::{
    routing::{get, post},
    Router,
    http::HeaderValue,
};

use db::Database;
use handlers::AppState;

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    tracing_subscriber::fmt::init();

    let db_path = std::env::var("DATABASE_PATH")
        .unwrap_or_else(|_| "data/special_service.db".to_string());

    std::fs::create_dir_all("data").ok();

    let db = Database::new(&db_path)?;

    let should_seed = std::env::var("SEED_DATABASE")
        .map(|v| v == "true" || v == "1")
        .unwrap_or(true);

    if should_seed {
        let count = db.count_orders(&models::OrderListQuery {
            status: None,
            service_type: None,
            priority: None,
            keyword: None,
            page: None,
            page_size: None,
        }).unwrap_or(0);

        if count == 0 {
            tracing::info!("Seeding database with demo data...");
            seed::seed_database(&db)?;
            tracing::info!("Database seeded successfully.");
        }
    }

    let state: AppState = Arc::new(Mutex::new(db));

    let allowed_origin: HeaderValue = "http://localhost:3006".parse().unwrap();
    let cors = CorsLayer::new()
        .allow_origin(AllowOrigin::exact(allowed_origin.clone()))
        .allow_methods(AllowMethods::any())
        .allow_headers(AllowHeaders::any());

    let app = Router::new()
        .route("/api/health", get(|| async { "OK" }))
        .route("/api/login", post(handlers::login))
        .route("/api/users", get(handlers::get_users))
        .route("/api/simulate-user", post(handlers::simulate_user))
        .route("/api/orders", get(handlers::list_orders))
        .route("/api/orders/:id", get(handlers::get_order_detail))
        .route("/api/orders/:id/action", post(handlers::execute_action))
        .route("/api/orders/batch/action", post(handlers::batch_execute_action))
        .route("/api/orders/:id/audit-logs", get(handlers::list_audit_logs))
        .route("/api/orders/:id/attachments", get(handlers::list_attachments))
        .route("/api/orders/:id/diff-snapshot", get(handlers::get_order_diff_snapshot))
        .route("/api/batch-operations", get(handlers::list_batch_operations))
        .route("/api/batch-operations/:id", get(handlers::get_batch_operation))
        .route("/api/statistics", get(handlers::get_statistics))
        .with_state(state)
        .layer(cors);

    let port = std::env::var("PORT")
        .map(|v| v.parse::<u16>().unwrap_or(8006))
        .unwrap_or(8006);

    let listener = tokio::net::TcpListener::bind(format!("0.0.0.0:{}", port)).await?;
    tracing::info!("Server listening on port {}", port);

    axum::serve(listener, app).await?;

    Ok(())
}

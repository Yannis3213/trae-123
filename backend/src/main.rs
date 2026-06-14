pub mod db;
pub mod models;
pub mod handlers;
pub mod middleware;
pub mod error;

use std::sync::Arc;
use tokio::sync::Mutex;
use tower_http::cors::{Any, CorsLayer};
use tower_http::trace::TraceLayer;
use axum::{
    routing::{get, post, put, delete},
    Router,
};
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt};

pub use db::DbPool;
pub use models::*;

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    tracing_subscriber::registry()
        .with(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "media_plan_backend=debug,tower_http=debug,axum=info".into()),
        )
        .with(tracing_subscriber::fmt::layer())
        .init();

    let db_pool = Arc::new(Mutex::new(db::init_db()?));
    tracing::info!("Database initialized successfully");

    let cors = CorsLayer::new()
        .allow_origin(axum::http::HeaderValue::from_static("http://localhost:3010"))
        .allow_methods(Any)
        .allow_headers(Any)
        .allow_credentials(true);

    let app = Router::new()
        .route("/api/health", get(handlers::health_check))
        .route("/api/media-plans", get(handlers::list_media_plans).post(handlers::create_media_plan))
        .route("/api/media-plans/:id", get(handlers::get_media_plan).put(handlers::update_media_plan))
        .route("/api/media-plans/:id/process", post(handlers::process_media_plan))
        .route("/api/media-plans/:id/audit", get(handlers::get_audit_trail))
        .route("/api/media-plans/batch/import", post(handlers::batch_import))
        .route("/api/media-plans/batch/process", post(handlers::batch_process))
        .route("/api/media-plans/batch/:batch_id", get(handlers::get_batch_result))
        .route("/api/attachments/:id", get(handlers::get_attachment))
        .with_state(db_pool)
        .layer(cors)
        .layer(TraceLayer::new_for_http());

    let listener = tokio::net::TcpListener::bind("0.0.0.0:8010").await?;
    tracing::info!("Server listening on http://0.0.0.0:8010");
    axum::serve(listener, app).await?;

    Ok(())
}

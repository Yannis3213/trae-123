mod auth;
mod db;
mod error;
mod handlers;
mod models;

use axum::{
    http::Method,
    routing::{get, post},
    Router,
};
use std::time::Duration;
use tower_http::cors::{Any, CorsLayer};
use tracing::info;
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt};

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    dotenvy::dotenv().ok();

    tracing_subscriber::registry()
        .with(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "backend=debug,tower_http=info,sqlx=warn".into()),
        )
        .with(tracing_subscriber::fmt::layer())
        .init();

    let pool = db::init_db().await?;
    info!("数据库初始化完成");

    let cors = CorsLayer::new()
        .allow_origin([
            "http://localhost:3005".parse().unwrap(),
            "http://127.0.0.1:3005".parse().unwrap(),
        ])
        .allow_methods([
            Method::GET,
            Method::POST,
            Method::PUT,
            Method::DELETE,
            Method::PATCH,
            Method::OPTIONS,
        ])
        .allow_headers(Any)
        .max_age(Duration::from_secs(3600));

    let app = Router::new()
        .route("/api/auth/login", post(handlers::login))
        .route("/api/auth/me", get(handlers::me))
        .route("/api/orders", get(handlers::list_orders).post(handlers::create_order))
        .route("/api/orders/summary", get(handlers::get_summary))
        .route("/api/orders/batch-import", post(handlers::batch_import))
        .route("/api/orders/:id", get(handlers::get_order))
        .route("/api/orders/:id/signoff", post(handlers::signoff_order))
        .route("/api/orders/:id/return", post(handlers::return_order))
        .route("/api/orders/:id/correct", post(handlers::correct_order))
        .route("/api/orders/:id/review", post(handlers::review_order))
        .route("/api/orders/:id/traces", get(handlers::get_order_traces))
        .route("/api/orders/:id/failures", get(handlers::get_order_failures))
        .route("/api/batches/:id/items", get(handlers::get_batch_items))
        .with_state(pool)
        .layer(cors);

    let listener = tokio::net::TcpListener::bind("0.0.0.0:8005").await?;
    info!("服务器启动，监听 0.0.0.0:8005");
    info!("允许的CORS源: http://localhost:3005");

    axum::serve(listener, app).await?;

    Ok(())
}

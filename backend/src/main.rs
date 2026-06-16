mod auth;
mod db;
mod error;
mod middleware;
mod routes;
mod services;
mod seed;

use std::net::SocketAddr;
use tower_http::cors::{CorsLayer, Any};
use axum::http::Method;
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt};

use db::init_db;
use middleware::AppState;
use routes::create_router;

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    tracing_subscriber::registry()
        .with(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "tcm_therapy_backend=debug,tower_http=debug,axum=info".into()),
        )
        .with(tracing_subscriber::fmt::layer())
        .init();

    let database_url = std::env::var("DATABASE_URL")
        .unwrap_or_else(|_| "sqlite://./tcm_therapy.db?mode=rwc".to_string());

    let pool = init_db(&database_url).await?;
    tracing::info!("Database initialized");

    seed::seed_database(&pool).await?;
    tracing::info!("Database seeded");

    let state = AppState { pool };

    let cors = CorsLayer::new()
        .allow_origin(Any)
        .allow_methods([Method::GET, Method::POST, Method::PUT, Method::DELETE, Method::OPTIONS])
        .allow_headers(Any);

    let app = create_router(state).layer(cors);

    let addr = SocketAddr::from(([0, 0, 0, 0], 8009));
    tracing::info!("Server listening on {}", addr);

    let listener = tokio::net::TcpListener::bind(addr).await?;
    axum::serve(listener, app).await?;

    Ok(())
}

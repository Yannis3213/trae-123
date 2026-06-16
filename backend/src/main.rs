mod auth;
mod db;
mod error;
mod middleware;
mod routes;
mod services;
mod seed;

use std::net::SocketAddr;
use tower_http::cors::{CorsLayer};
use axum::http::{Method, HeaderValue};
use axum::http::header::{ORIGIN, CONTENT_TYPE, AUTHORIZATION};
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

    let allowed_origins = [
        "http://localhost:3009".parse::<HeaderValue>().unwrap(),
        "http://127.0.0.1:3009".parse::<HeaderValue>().unwrap(),
        "http://localhost:8009".parse::<HeaderValue>().unwrap(),
        "http://127.0.0.1:8009".parse::<HeaderValue>().unwrap(),
    ];

    let cors = CorsLayer::new()
        .allow_origin(allowed_origins)
        .allow_methods([Method::GET, Method::POST, Method::PUT, Method::DELETE, Method::OPTIONS])
        .allow_headers([ORIGIN, CONTENT_TYPE, AUTHORIZATION])
        .allow_credentials(true);

    let app = create_router(state).layer(cors);

    let addr = SocketAddr::from(([0, 0, 0, 0], 8009));
    tracing::info!("Server listening on {}", addr);

    let listener = tokio::net::TcpListener::bind(addr).await?;
    axum::serve(listener, app).await?;

    Ok(())
}

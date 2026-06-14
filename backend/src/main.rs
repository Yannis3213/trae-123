mod api;
mod auth;
mod config;
mod db;
mod error;
mod models;
mod seed;
mod services;

use crate::api::api_routes;
use crate::config::Config;
use crate::db::{init_db, run_migrations};
use poem::listener::TcpListener;
use poem::middleware::Cors;
use poem::{EndpointExt, Route, Server};
use std::sync::Arc;
use tracing::info;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| tracing_subscriber::EnvFilter::new("info")),
        )
        .init();

    dotenvy::dotenv().ok();
    let config = Config::from_env();

    info!("连接数据库: {}", config.database_url);
    let pool = init_db(&config.database_url).await?;
    run_migrations(&pool).await?;
    info!("数据库迁移完成");

    seed::seed_demo_data(&pool).await?;
    info!("演示数据初始化完成");

    let pool = Arc::new(pool);

    let app = Route::new()
        .nest("/api", api_routes())
        .data(pool.clone())
        .with(
            Cors::new()
                .allow_origin(config.cors_origin.as_str())
                .allow_methods(vec!["GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"])
                .allow_headers(vec!["Content-Type", "Authorization"]),
        );

    info!("服务启动在 http://localhost:{}", config.port);
    info!("API 前缀: /api");

    Server::new(TcpListener::bind(format!("0.0.0.0:{}", config.port)))
        .run(app)
        .await?;

    Ok(())
}

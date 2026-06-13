pub mod models;
pub mod handlers;
pub mod db;
pub mod auth;
pub mod state_machine;

use actix_cors::Cors;
use actix_web::{web, App, HttpServer, middleware};
use sqlx::SqlitePool;
use std::sync::Arc;

pub struct AppState {
    pub pool: SqlitePool,
}

#[actix_web::main]
async fn main() -> anyhow::Result<()> {
    env_logger::Builder::from_env(env_logger::Env::default().default_filter_or("info")).init();

    let database_url = "sqlite:followup.db?mode=rwc";
    let pool = SqlitePool::connect(database_url).await?;

    sqlx::query(
        r#"
        PRAGMA journal_mode = WAL;
        PRAGMA foreign_keys = ON;
        "#
    ).execute(&pool).await?;

    db::init_schema(&pool).await?;

    let app_state = web::Data::new(AppState { pool: pool.clone() });

    let host = "0.0.0.0";
    let port: u16 = 8105;
    log::info!("Backend starting on http://{}:{}", host, port);

    HttpServer::new(move || {
        let cors = Cors::default()
            .allowed_origin("http://localhost:3105")
            .allowed_origin("http://127.0.0.1:3105")
            .allowed_methods(vec!["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"])
            .allowed_headers(vec!["Content-Type", "Authorization", "X-Role", "X-User-Id"])
            .max_age(3600);

        App::new()
            .app_data(app_state.clone())
            .wrap(cors)
            .wrap(middleware::Logger::default())
            .configure(handlers::configure_routes)
    })
    .workers(2)
    .bind((host, port))?
    .run()
    .await?;

    Ok(())
}

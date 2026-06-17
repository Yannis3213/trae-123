mod db;
mod models;
mod handlers;

use actix_web::{web, App, HttpServer, middleware};
use actix_cors::Cors;
use dotenvy::dotenv;
use std::env;

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    dotenv().ok();
    env_logger::init_from_env(env_logger::Env::new().default_filter_or("info"));

    let cwd = std::env::current_dir().unwrap();
    let db_path = cwd.join("data").join("visa.db");
    let default_url = format!("sqlite://{}?mode=rwc", db_path.display());
    let database_url = env::var("DATABASE_URL")
        .unwrap_or_else(|_| default_url.clone());
    
    let port = env::var("PORT").unwrap_or_else(|_| "8006".to_string());
    let frontend_url = env::var("FRONTEND_URL").unwrap_or_else(|_| "http://localhost:3006".to_string());

    std::fs::create_dir_all(cwd.join("data")).ok();
    println!("Using database: {}", database_url);

    let pool = db::init_db(&database_url).await
        .expect("Failed to initialize database");

    db::seed_initial_data(&pool).await
        .expect("Failed to seed initial data");

    log::info!("Database initialized successfully");

    let addr = format!("0.0.0.0:{}", port);
    log::info!("Starting server at {}", addr);

    HttpServer::new(move || {
        let cors = Cors::default()
            .allowed_origin(&frontend_url)
            .allowed_origin("http://localhost:3006")
            .allowed_origin("http://127.0.0.1:3006")
            .allowed_methods(vec!["GET", "POST", "PUT", "DELETE", "OPTIONS"])
            .allowed_headers(vec!["Content-Type", "Authorization", "X-User-Id", "X-User-Role", "X-User-Name"])
            .expose_headers(vec!["Content-Type"])
            .max_age(3600);

        App::new()
            .wrap(middleware::Logger::default())
            .wrap(cors)
            .app_data(web::Data::new(pool.clone()))
            .configure(handlers::configure_routes)
            .route("/health", web::get().to(|| async { "OK" }))
    })
    .bind(&addr)?
    .run()
    .await
}

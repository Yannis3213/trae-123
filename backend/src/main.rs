mod models;
mod handlers;
mod middleware;
mod db;
mod services;

use actix_web::{web, App, HttpServer, middleware as actix_middleware};
use actix_cors::Cors;
use std::env;

fn ensure_directories() -> std::io::Result<()> {
    std::fs::create_dir_all("data")?;
    std::fs::create_dir_all("uploads")?;
    Ok(())
}

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    env_logger::init_from_env(env_logger::Env::new().default_filter_or("info"));

    if let Err(e) = ensure_directories() {
        eprintln!("Warning: Failed to create directories: {}", e);
    }

    let database_url = env::var("DATABASE_URL").unwrap_or_else(|_| "sqlite:data/complaint.db".to_string());
    let pool = db::init_pool(&database_url).await.expect("Failed to create database pool");

    db::run_migrations(&pool).await.expect("Failed to run migrations");
    db::seed_data(&pool).await.expect("Failed to seed data");

    let port: u16 = env::var("PORT").unwrap_or_else(|_| "8010".to_string()).parse().unwrap_or(8010);
    let frontend_url = env::var("FRONTEND_URL").unwrap_or_else(|_| "http://localhost:3010".to_string());

    log::info!("Server starting on port {}", port);
    log::info!("Frontend URL: {}", frontend_url);

    HttpServer::new(move || {
        let cors = Cors::default()
            .allowed_origin(&frontend_url)
            .allowed_origin("http://localhost:3010")
            .allowed_origin("http://127.0.0.1:3010")
            .allowed_methods(vec!["GET", "POST", "PUT", "DELETE", "OPTIONS"])
            .allowed_headers(vec!["Content-Type", "Authorization", "X-Requested-With"])
            .expose_headers(vec!["Content-Disposition"])
            .max_age(3600)
            .supports_credentials();

        App::new()
            .app_data(web::Data::new(pool.clone()))
            .wrap(cors)
            .wrap(actix_middleware::Logger::default())
            .service(
                web::scope("/api")
                    .route("/auth/login", web::post().to(handlers::auth::login))
                    .service(
                        web::scope("")
                            .wrap(middleware::auth::AuthMiddleware)
                            .route("/auth/me", web::get().to(handlers::auth::me))
                            .route("/tickets", web::get().to(handlers::ticket::list_tickets))
                            .route("/tickets", web::post().to(handlers::ticket::create_ticket))
                            .route("/tickets/stats", web::get().to(handlers::ticket::get_stats))
                            .route("/tickets/{id}", web::get().to(handlers::ticket::get_ticket))
                            .route("/tickets/{id}", web::put().to(handlers::ticket::update_ticket))
                            .route("/tickets/{id}/assign", web::post().to(handlers::ticket::assign_ticket))
                            .route("/tickets/{id}/process", web::post().to(handlers::ticket::process_ticket))
                            .route("/tickets/{id}/close", web::post().to(handlers::ticket::close_ticket))
                            .route("/tickets/{id}/return", web::post().to(handlers::ticket::return_ticket))
                            .route("/tickets/{id}/reopen", web::post().to(handlers::ticket::reopen_ticket))
                            .route("/tickets/{id}/attachments", web::get().to(handlers::attachment::list_attachments))
                            .route("/tickets/{id}/attachments", web::post().to(handlers::attachment::upload_attachment))
                            .route("/tickets/{id}/audit-log", web::get().to(handlers::ticket::get_audit_log))
                            .route("/tickets/{id}/notes", web::get().to(handlers::ticket::get_notes))
                            .route("/tickets/{id}/notes", web::post().to(handlers::ticket::add_note))
                            .route("/batch/import", web::post().to(handlers::batch::batch_import))
                            .route("/batch/process", web::post().to(handlers::batch::batch_process))
                            .route("/batches", web::get().to(handlers::batch::list_import_batches))
                            .route("/batches/{id}", web::get().to(handlers::batch::get_import_batch_detail))
                            .route("/attachments/{id}", web::get().to(handlers::attachment::download_attachment))
                            .route("/users", web::get().to(handlers::user::list_users))
                    )
            )
    })
    .bind(("0.0.0.0", port))?
    .run()
    .await
}

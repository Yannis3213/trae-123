mod db;
mod handlers;
mod models;

use actix_cors::Cors;
use actix_web::{middleware::Logger, web, App, HttpServer};

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    let pool = web::Data::new(db::init_db().expect("Failed to initialize database"));

    println!("🚀 转正申请系统后端服务启动中...");
    println!("📡 服务地址: http://0.0.0.0:8008");
    println!("📊 API 前缀: /api");

    HttpServer::new(move || {
        let cors = Cors::default()
            .allowed_origin("http://localhost:3008")
            .allowed_methods(vec!["GET", "POST", "PUT", "DELETE"])
            .allowed_headers(vec![
                actix_web::http::header::CONTENT_TYPE,
                actix_web::http::header::AUTHORIZATION,
            ])
            .max_age(3600);

        App::new()
            .wrap(cors)
            .wrap(Logger::default())
            .app_data(pool.clone())
            .service(
                web::scope("/api")
                    .route("/applications", web::get().to(handlers::list_applications))
                    .route("/applications", web::post().to(handlers::create_application))
                    .route("/applications/warning-queue", web::get().to(handlers::warning_queue))
                    .route("/applications/batch-process", web::post().to(handlers::batch_process))
                    .route("/applications/{id}", web::get().to(handlers::get_application))
                    .route("/applications/{id}", web::put().to(handlers::update_application))
                    .route("/applications/{id}/process", web::post().to(handlers::process_application))
                    .route("/stats", web::get().to(handlers::get_stats))
                    .route("/attachments", web::post().to(handlers::add_attachment))
                    .route("/attachments/{id}", web::delete().to(handlers::delete_attachment))
                    .route("/audit-notes", web::post().to(handlers::add_audit_note))
                    .route("/exception-reasons", web::post().to(handlers::add_exception_reason))
                    .route("/roles", web::get().to(handlers::get_roles)),
            )
    })
    .bind("0.0.0.0:8008")?
    .run()
    .await
}

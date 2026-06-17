mod models;
mod db;
mod handlers;

use actix_web::{web, App, HttpServer, middleware};
use actix_cors::Cors;
use dotenv::dotenv;
use std::env;
use handlers::auth::AppState;
use handlers::auth::login;
use handlers::orders::*;
use handlers::*;

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    dotenv().ok();
    env_logger::init();

    let database_url = env::var("DATABASE_URL").unwrap_or_else(|_| "./data/pharmacy.db".to_string());
    let port = env::var("PORT").unwrap_or_else(|_| "8010".to_string());
    let frontend_url = env::var("FRONTEND_URL").unwrap_or_else(|_| "http://localhost:3010".to_string());
    let jwt_secret = env::var("JWT_SECRET").unwrap_or_else(|_| "pharmacy-medication-system-secret-key".to_string());

    let conn = db::init_db(&database_url).expect("Failed to initialize database");

    let app_state = web::Data::new(AppState {
        db: std::sync::Mutex::new(conn),
        jwt_secret,
    });

    println!("🚀 连锁药房-月底集中处理会员用药单系统");
    println!("📡 后端服务启动在 http://localhost:{}", port);
    println!("🌐 前端地址: {}", frontend_url);
    println!("💾 数据库: {}", database_url);

    HttpServer::new(move || {
        let cors = Cors::default()
            .allowed_origin(&frontend_url)
            .allowed_methods(vec!["GET", "POST", "PUT", "DELETE", "OPTIONS"])
            .allowed_headers(vec!["Authorization", "Content-Type"])
            .max_age(3600);

        App::new()
            .app_data(app_state.clone())
            .wrap(cors)
            .wrap(middleware::Logger::default())
            .service(
                web::scope("/api")
                    .route("/auth/login", web::post().to(login))
                    .route("/orders", web::get().to(get_order_list))
                    .route("/orders", web::post().to(create_order))
                    .route("/orders/my-queue", web::get().to(get_my_queue))
                    .route("/orders/warning-stats", web::get().to(get_warning_stats))
                    .route("/orders/batch", web::post().to(batch_operation))
                    .route("/orders/{id}", web::get().to(get_order_detail))
                    .route("/orders/{id}", web::put().to(update_order))
                    .route("/orders/{id}/submit", web::post().to(submit_order))
                    .route("/orders/{id}/start-purchase", web::post().to(start_purchase))
                    .route("/orders/{id}/complete-purchase", web::post().to(complete_purchase))
                    .route("/orders/{id}/start-reminder", web::post().to(start_reminder))
                    .route("/orders/{id}/complete-reminder", web::post().to(complete_reminder))
                    .route("/orders/{id}/start-followup", web::post().to(start_followup))
                    .route("/orders/{id}/complete-followup", web::post().to(complete_followup))
                    .route("/orders/{id}/return", web::post().to(return_order))
                    .route("/orders/{id}/review", web::post().to(review_order))
                    .route("/orders/{id}/archive", web::post().to(archive_order))
                    .route("/orders/{id}/audit-remarks", web::get().to(get_audit_remarks))
                    .route("/orders/{id}/remarks", web::post().to(add_remark))
                    .route("/orders/{id}/processing-records", web::get().to(get_processing_records))
                    .route("/orders/{id}/attachments", web::get().to(get_attachments))
                    .route("/orders/{id}/exceptions", web::get().to(get_exceptions))
            )
    })
    .bind(format!("0.0.0.0:{}", port))?
    .run()
    .await
}

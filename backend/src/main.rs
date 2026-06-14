mod models;
mod db;
mod errors;
mod auth;
mod handlers;

use actix_web::{middleware, web, App, HttpServer};
use actix_cors::Cors;
use std::path::Path;

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    env_logger::init_from_env(env_logger::Env::new().default_filter_or("info"));

    let db_path = "data/returns.db";
    if let Some(parent) = Path::new(db_path).parent() {
        std::fs::create_dir_all(parent).ok();
    }

    let conn = db::init_database(db_path).expect("数据库初始化失败");
    let app_state = web::Data::new(db::AppState::new(conn));

    println!("========================================");
    println!("跨境电商-月底集中处理退货处理单系统");
    println!("========================================");
    println!("服务地址: http://localhost:8109");
    println!("API 前缀: /api");
    println!("演示账号:");
    println!("  - 运营专员: ops / 123456");
    println!("  - 仓配主管: wh / 123456");
    println!("  - 店铺负责人: shop / 123456");
    println!("========================================");

    HttpServer::new(move || {
        let cors = Cors::default()
            .allowed_origin("http://localhost:3109")
            .allowed_methods(vec!["GET", "POST", "PUT", "DELETE", "OPTIONS"])
            .allowed_headers(vec!["Authorization", "Content-Type", "Accept"])
            .supports_credentials()
            .max_age(3600);

        App::new()
            .app_data(app_state.clone())
            .wrap(middleware::Logger::default())
            .wrap(cors)
            .service(
                web::scope("/api")
                    .route("/auth/login", web::post().to(handlers::auth::login))
                    .route("/auth/me", web::get().to(handlers::auth::me))
                    .route("/orders", web::get().to(handlers::orders::list_orders))
                    .route("/orders", web::post().to(handlers::orders::create_order))
                    .route("/orders/batch", web::post().to(handlers::orders::batch_operations))
                    .route("/orders/{id}", web::get().to(handlers::orders::get_order_detail))
                    .route("/orders/{id}/status", web::put().to(handlers::orders::update_order_status))
                    .route("/orders/{id}/evidence", web::put().to(handlers::orders::update_evidence))
                    .route("/orders/{id}/audit", web::post().to(handlers::orders::audit_order))
                    .route("/orders/{id}/attachments", web::post().to(handlers::orders::upload_attachment))
                    .route("/orders/{id}/notes", web::post().to(handlers::orders::add_note))
                    .route("/orders/{id}/exceptions", web::post().to(handlers::orders::add_exception))
                    .route("/statistics", web::get().to(handlers::statistics::get_statistics))
            )
    })
    .bind("0.0.0.0:8109")?
    .run()
    .await
}

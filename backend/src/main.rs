mod models;
mod db;
mod middleware;
mod utils;
mod services;
mod handlers;

use actix_cors::Cors;
use actix_web::{web, App, HttpServer, middleware as actix_middleware};
use dotenvy::dotenv;
use std::env;

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    dotenv().ok();
    env_logger::init();

    let port: u16 = env::var("BACKEND_PORT")
        .unwrap_or_else(|_| "8101".to_string())
        .parse()
        .expect("Invalid BACKEND_PORT");

    let frontend_url = env::var("FRONTEND_URL")
        .unwrap_or_else(|_| "http://localhost:3101".to_string());

    let pool = db::pool::create_pool().await
        .expect("Failed to create database pool");

    db::pool::run_migrations(&pool).await
        .expect("Failed to run migrations");

    let repo = db::repository::Repository::new(pool.clone());
    db::seed::seed_demo_data(&repo).await
        .expect("Failed to seed demo data");

    let repo_data = web::Data::new(repo);

    println!("==========================================");
    println!("  银行网点 - 资料年检单系统 后端服务");
    println!("  监听地址: http://localhost:{}", port);
    println!("  前端地址: {}", frontend_url);
    println!("  数据库: SQLite (data.db)");
    println!("==========================================");
    println!();
    println!("演示账号:");
    println!("  客户经理: kehujingli / 123456");
    println!("  运营主管: yunyingzhuguan / 123456");
    println!("  支行行长: zhihanghangzhang / 123456");
    println!();

    HttpServer::new(move || {
        let cors = Cors::default()
            .allowed_origin(&frontend_url)
            .allowed_origin("http://localhost:3101")
            .allowed_methods(vec!["GET", "POST", "PUT", "DELETE", "OPTIONS"])
            .allowed_headers(vec!["Content-Type", "Authorization"])
            .supports_credentials()
            .max_age(3600);

        App::new()
            .app_data(repo_data.clone())
            .wrap(cors)
            .wrap(actix_middleware::Logger::default())
            .wrap(middleware::auth::AuthMiddleware)
            .service(
                web::scope("/api")
                    .configure(handlers::auth_handlers::routes)
                    .configure(handlers::document_handlers::routes)
            )
    })
    .bind(("0.0.0.0", port))?
    .run()
    .await
}

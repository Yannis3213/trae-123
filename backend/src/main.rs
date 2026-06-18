mod db;
mod models;
mod auth;
mod handlers;
mod middleware;

use actix_web::{web, App, HttpServer, middleware::Logger};
use actix_cors::Cors;
use dotenv::dotenv;
use std::env;
use db::{AppState, init_database, seed_demo_data};

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    dotenv().ok();
    env_logger::init();

    let database_url = env::var("DATABASE_URL").unwrap_or_else(|_| "./gas_service.db".to_string());
    let jwt_secret = env::var("JWT_SECRET").unwrap_or_else(|_| "default-secret".to_string());
    let server_port: u16 = env::var("SERVER_PORT")
        .unwrap_or_else(|_| "8005".to_string())
        .parse()
        .unwrap_or(8005);
    let cors_origin = env::var("CORS_ORIGIN").unwrap_or_else(|_| "http://localhost:3005".to_string());

    let conn = init_database(&database_url).expect("Failed to initialize database");
    seed_demo_data(&conn).expect("Failed to seed demo data");

    let app_state = web::Data::new(AppState {
        db: std::sync::Mutex::new(conn),
        jwt_secret,
    });

    println!("🚀 燃气服务公司-月底集中处理换表申请系统后端启动");
    println!("📡 服务器地址: http://localhost:{}", server_port);
    println!("💾 数据库文件: {}", database_url);
    println!("🌐 CORS 白名单: {}", cors_origin);

    HttpServer::new(move || {
        let cors = Cors::default()
            .allowed_origin(&cors_origin)
            .allowed_methods(vec!["GET", "POST", "PUT", "DELETE", "OPTIONS"])
            .allowed_headers(vec!["Content-Type", "Authorization"])
            .max_age(3600);

        App::new()
            .app_data(app_state.clone())
            .wrap(Logger::default())
            .wrap(cors)
            .service(
                web::scope("/api")
                    .service(handlers::auth_handlers::login)
                    .service(handlers::auth_handlers::get_users)
                    .service(handlers::application_handlers::get_applications)
                    .service(handlers::application_handlers::get_application_detail)
                    .service(handlers::application_handlers::get_application_logs)
                    .service(handlers::application_handlers::accept_application)
                    .service(handlers::application_handlers::dispatch_construction)
                    .service(handlers::application_handlers::start_construction)
                    .service(handlers::application_handlers::finish_construction)
                    .service(handlers::application_handlers::inspect_application)
                    .service(handlers::application_handlers::request_correction)
                    .service(handlers::application_handlers::record_exception)
                    .service(handlers::batch_handlers::batch_accept)
                    .service(handlers::batch_handlers::batch_dispatch)
                    .service(handlers::batch_handlers::batch_complete_construction)
                    .service(handlers::stats_handlers::get_statistics)
                    .service(handlers::stats_handlers::get_notifications)
                    .service(handlers::stats_handlers::export_applications)
            )
    })
    .bind(("0.0.0.0", server_port))?
    .run()
    .await
}

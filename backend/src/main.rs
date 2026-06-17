mod db;
mod models;
mod handlers;
mod auth;

use actix_web::{web, App, HttpServer, middleware};
use actix_cors::Cors;
use std::sync::Mutex;
use db::AppState;

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    env_logger::init_from_env(env_logger::Env::new().default_filter_or("info"));
    log::info!("Starting Parts Approval Backend on port 8009...");

    let conn = db::init_db().expect("Failed to initialize database");
    let app_state = web::Data::new(AppState {
        db: Mutex::new(conn),
    });

    HttpServer::new(move || {
        let cors = Cors::default()
            .allowed_origin("http://localhost:3009")
            .allowed_origin("http://127.0.0.1:3009")
            .allowed_methods(vec!["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"])
            .allowed_headers(vec!["Content-Type", "Authorization", "X-User-Role", "X-User-Id"])
            .expose_headers(vec!["Content-Length"])
            .max_age(3600);

        App::new()
            .app_data(app_state.clone())
            .wrap(cors)
            .wrap(middleware::Logger::default())
            .service(
                web::scope("/api")
                    .route("/auth/login", web::post().to(handlers::login))
                    .route("/auth/users", web::get().to(handlers::list_users))
                    .route("/parts-orders", web::get().to(handlers::list_parts_orders))
                    .route("/parts-orders", web::post().to(handlers::create_parts_order))
                    .route("/parts-orders/{id}", web::get().to(handlers::get_parts_order))
                    .route("/parts-orders/{id}", web::put().to(handlers::update_parts_order))
                    .route("/parts-orders/{id}/status", web::patch().to(handlers::update_status))
                    .route("/parts-orders/batch", web::post().to(handlers::batch_process))
                    .route("/parts-orders/{id}/audit", web::get().to(handlers::get_audit_trail))
                    .route("/parts-orders/{id}/evidence", web::get().to(handlers::get_evidence))
                    .route("/parts-orders/{id}/outcomes", web::get().to(handlers::get_operation_outcomes))
                    .route("/parts-orders/outcomes-summary", web::post().to(handlers::get_outcomes_summary))
                    .route("/dashboard/queue", web::get().to(handlers::get_month_end_queue))
                    .route("/evidence", web::post().to(handlers::create_evidence))
            )
    })
    .bind("127.0.0.1:8009")?
    .run()
    .await
}

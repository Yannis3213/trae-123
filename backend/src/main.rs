#[macro_use] extern crate rocket;

mod models;
mod db;
mod services;
mod middleware;
mod routes;

use std::sync::Arc;
use tokio::sync::Mutex;
use dotenvy::dotenv;

use services::auth::AuthService;
use middleware::CORS;

#[launch]
async fn rocket() -> _ {
    dotenv().ok();

    let database_url = std::env::var("DATABASE_URL")
        .unwrap_or_else(|_| "sqlite:renewal.db?mode=rwc".to_string());

    let pool = db::init_pool(&database_url)
        .await
        .expect("Failed to initialize database pool");

    db::run_migrations(&pool)
        .await
        .expect("Failed to run database migrations");

    services::seed::seed_sample_data(&pool)
        .await
        .expect("Failed to seed sample data");

    let auth_service = Arc::new(Mutex::new(AuthService::new()));

    rocket::build()
        .attach(CORS)
        .manage(pool)
        .manage(auth_service)
        .mount("/", routes![
            routes::auth_routes::list_users,
            routes::auth_routes::switch_role,
            routes::task_routes::list_tasks,
            routes::task_routes::get_stats,
            routes::task_routes::get_task_detail,
            routes::task_routes::transition_task,
            routes::task_routes::options_catch_all,
            routes::material_routes::add_risk,
            routes::material_routes::add_followup,
            routes::material_routes::save_confirmation,
            routes::material_routes::add_audit_note,
            routes::batch_routes::batch_process,
        ])
}

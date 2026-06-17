#[macro_use]
extern crate rocket;

mod db;
mod models;
mod routes;
mod services;

use db::init_db;
use rocket_cors::{AllowedOrigins, CorsOptions};

#[launch]
async fn rocket() -> _ {
    let database_url = "sqlite:data/maintenance.db?mode=rwc";
    
    let pool = init_db(database_url).await.expect("Failed to initialize database");

    let cors = CorsOptions {
        allowed_origins: AllowedOrigins::some_exact(&[
            "http://localhost:3006",
            "http://127.0.0.1:3006",
        ]),
        allow_credentials: true,
        ..Default::default()
    }
    .to_cors()
    .expect("Failed to create CORS middleware");

    rocket::build()
        .manage(pool)
        .attach(cors)
        .mount("/", routes![
            routes::auth::login,
            routes::auth::logout,
            routes::orders::get_orders,
            routes::orders::get_order_detail,
            routes::orders::create_order,
            routes::orders::update_order,
            routes::orders::submit_order,
            routes::orders::verify_pass,
            routes::orders::verify_reject,
            routes::orders::approve_pass,
            routes::orders::approve_reject,
            routes::orders::correct_order,
            routes::orders::batch_action,
            routes::orders::get_records,
            routes::orders::get_audit_notes,
            routes::orders::add_audit_note,
            routes::orders::get_attachments,
            routes::orders::upload_attachment,
            routes::orders::delete_attachment,
            routes::ledger::get_ledger,
            routes::ledger::get_batch_detail,
            routes::ledger::batch_import,
        ])
}

#[macro_use]
extern crate rocket;

mod auth;
mod db;
mod errors;
mod models;
mod permission;
mod routes;
mod services;

use rocket_cors::{AllowedOrigins, CorsOptions};

use db::Database;

#[launch]
fn rocket() -> _ {
    let db_path = "data/litigation.db";
    let database = Database::new(db_path).expect("Failed to initialize database");
    database
        .init_schema()
        .expect("Failed to initialize database schema");

    let cors = CorsOptions::default()
        .allowed_origins(AllowedOrigins::some_exact(&["http://localhost:3104"]))
        .allowed_methods(
            vec!["GET", "POST", "PUT", "DELETE", "OPTIONS"]
                .into_iter()
                .map(|s| s.parse().unwrap())
                .collect(),
        )
        .allow_credentials(true)
        .to_cors()
        .expect("Failed to create CORS fairing");

    rocket::build()
        .attach(cors)
        .manage(database)
        .mount(
            "/",
            routes![
                auth::login,
                routes::user::get_me,
                routes::user::get_statistics,
                routes::material::list_materials,
                routes::material::get_material,
                routes::material::create_material,
                routes::material::batch_import,
                routes::material::batch_process,
                routes::material::assign_material,
                routes::material::transfer_material,
                routes::material::return_material,
                routes::material::review_material,
                routes::material::supplement_material,
                routes::material::update_evidence,
                routes::material::upload_attachment,
                routes::material::get_processing_records,
                routes::material::list_batch_audit_logs,
                routes::material::list_failed_attempts,
                routes::material::retry_failed_attempt,
            ],
        )
}

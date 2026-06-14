#[macro_use]
extern crate rocket;

mod auth;
mod db;
mod error;
mod models;
mod routes;
mod schema;
mod utils;

use rocket_cors::{AllowedOrigins, CorsOptions};
use std::env;

#[launch]
fn rocket() -> _ {
    dotenv::dotenv().ok();

    let cors = CorsOptions::default()
        .allowed_origins(AllowedOrigins::some_exact(&[
            "http://localhost:3006",
        ]))
        .to_cors()
        .expect("CORS configuration failed");

    db::init_db().expect("Failed to initialize database");

    rocket::build()
        .configure(rocket::Config::figment().merge(("port", 8006)))
        .attach(cors)
        .mount("/api/auth", routes![
            routes::auth::login,
            routes::auth::current_user,
        ])
        .mount("/api/seed-records", routes![
            routes::seed_records::list,
            routes::seed_records::get,
            routes::seed_records::create,
            routes::seed_records::update,
            routes::seed_records::submit,
            routes::seed_records::approve,
            routes::seed_records::reject,
            routes::seed_records::review,
            routes::seed_records::archive,
            routes::seed_records::batch_import,
            routes::seed_records::batch_process,
            routes::seed_records::batch_retry,
            routes::seed_records::import_batches,
        ])
        .mount("/api/attachments", routes![
            routes::attachments::upload,
            routes::attachments::get,
            routes::attachments::list,
        ])
        .mount("/api/audit", routes![
            routes::audit::logs,
        ])
        .mount("/api/stats", routes![
            routes::stats::summary,
        ])
}

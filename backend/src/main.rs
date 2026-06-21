#[macro_use] extern crate rocket;

pub mod models;
pub mod db;
pub mod auth;
pub mod routes;

use rocket_cors::{AllowedOrigins, CorsOptions};
use std::time::Duration;

#[launch]
fn rocket() -> _ {
    let cors = CorsOptions::default()
        .allowed_origins(AllowedOrigins::all())
        .allowed_methods(
            vec!["GET", "POST", "PUT", "DELETE", "OPTIONS"]
                .into_iter()
                .map(|s| s.parse().unwrap())
                .collect(),
        )
        .allow_credentials(true)
        .allowed_headers(vec!["Authorization", "Content-Type"]
            .into_iter()
            .map(|s| s.parse().unwrap())
            .collect())
        .max_age(Some(Duration::from_secs(3600)))
        .to_cors()
        .unwrap();

    db::init_db().expect("Failed to initialize database");

    rocket::build()
        .attach(cors)
        .attach(db::DbConn::fairing())
        .manage(db::init_pool())
        .mount("/api", routes::api_routes())
}

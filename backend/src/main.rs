#[macro_use] extern crate rocket;

pub mod models;
pub mod db;
pub mod auth;
pub mod routes;

use rocket_cors::CorsOptions;

#[launch]
fn rocket() -> _ {
    let cors = CorsOptions::default()
        .to_cors()
        .expect("CORS init failed");

    db::init_db().expect("Failed to initialize database");

    rocket::build()
        .attach(cors)
        .manage(db::init_pool())
        .mount("/api", routes::api_routes())
}

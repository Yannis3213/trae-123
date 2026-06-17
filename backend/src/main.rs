#[macro_use]
extern crate rocket;

use rocket::fairing::AdHoc;
use rocket_cors::{AllowedHeaders, AllowedOrigins, CorsOptions};

mod db;
mod models;
mod routes;
mod seed;

use db::init_db;

fn make_cors() -> rocket_cors::Cors {
    let allowed_origins = AllowedOrigins::some_exact(&["http://localhost:3007"]);

    let cors = CorsOptions::default()
        .allowed_origins(allowed_origins)
        .allowed_methods(
            ["GET", "POST", "PUT", "DELETE", "OPTIONS"]
                .iter()
                .map(|s| s.parse().unwrap())
                .collect(),
        )
        .allowed_headers(AllowedHeaders::some(&[
            "Authorization",
            "Accept",
            "Content-Type",
        ]))
        .allow_credentials(true);

    cors.to_cors().unwrap()
}

#[launch]
fn rocket() -> _ {
    let db = init_db().expect("Failed to initialize database");

    {
        let conn = db.try_lock().expect("Failed to lock db");
        if let Err(e) = seed::seed_data(&conn) {
            eprintln!("Failed to seed data: {}", e);
        }
    }

    rocket::build()
        .attach(make_cors())
        .manage(db.clone())
        .mount("/", routes::get_routes())
        .attach(AdHoc::on_ignite("Startup Log", |rocket| async {
            println!("Rocket server starting on port 8007...");
            rocket
        }))
}

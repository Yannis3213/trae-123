#[macro_use]
extern crate rocket;

mod models;
mod db;
mod routes;
mod services;

use rocket::fairing::AdHoc;
use rocket::State;
use rocket_cors::{AllowedOrigins, AllowedHeaders, AllowedMethods};
use std::str::FromStr;

use db::DbConn;

#[launch]
fn rocket() -> _ {
    let allowed_origins = AllowedOrigins::some_exact(&[
        "http://localhost:3007",
        "http://127.0.0.1:3007",
    ]);

    let allowed_methods: AllowedMethods = ["Get", "Post", "Put", "Delete", "Options"]
        .iter()
        .map(|s| FromStr::from_str(s).unwrap())
        .collect();

    let cors = rocket_cors::CorsOptions {
        allowed_origins,
        allowed_methods,
        allowed_headers: AllowedHeaders::some(&[
            "Authorization",
            "Content-Type",
            "Accept",
            "X-Requested-With",
        ]),
        allow_credentials: true,
        max_age: Some(3600),
        ..Default::default()
    }
    .to_cors()
    .expect("CORS configuration failed");

    rocket::build()
        .attach(cors)
        .attach(AdHoc::try_on_ignite("Database Setup", |rocket| Box::pin(async {
            let manifest_dir = env!("CARGO_MANIFEST_DIR");
            let db_url = format!("sqlite://{}/scf.db?mode=rwc", manifest_dir);
            match db::init_pool(&db_url).await {
                Ok(pool) => {
                    match db::init_db(pool.as_ref()).await {
                        Ok(_) => {
                            match db::seed_data(pool.as_ref()).await {
                                Ok(_) => println!("Seed data loaded successfully"),
                                Err(e) => eprintln!("Warning: seed data error: {}", e),
                            }
                            Ok(rocket.manage(pool))
                        }
                        Err(e) => {
                            eprintln!("Database init failed: {}", e);
                            Err(rocket)
                        }
                    }
                }
                Err(e) => {
                    eprintln!("Database connection failed: {}", e);
                    Err(rocket)
                }
            }
        })))
        .mount("/api/auth", routes![
            routes::auth::login,
            routes::auth::get_current_user,
        ])
        .mount("/api/receivables", routes![
            routes::receivables::list_receivables,
            routes::receivables::get_receivable,
            routes::receivables::create_receivable,
            routes::receivables::update_status,
            routes::receivables::batch_update_status,
            routes::receivables::get_permissions,
            routes::receivables::statistics,
        ])
        .mount("/api/batch", routes![
            routes::batch::batch_import,
            routes::batch::batch_results,
            routes::batch::batch_detail,
        ])
        .mount("/api/audit", routes![
            routes::audit::get_audit_trail,
        ])
}

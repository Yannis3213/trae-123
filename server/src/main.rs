#[macro_use]
extern crate rocket;

mod db;
mod models;
mod routes;

use rocket::fs::FileServer;
use rocket::http::Method;
use rocket_cors::{AllowedHeaders, AllowedOrigins, CorsOptions};

#[launch]
fn rocket() -> _ {
    let db_conn = db::init_db();

    let allowed_origins = AllowedOrigins::some_exact(&["http://localhost:3001"]);
    let cors = CorsOptions {
        allowed_origins,
        allowed_methods: vec![
            Method::Get,
            Method::Post,
            Method::Put,
            Method::Delete,
            Method::Options,
        ]
        .into_iter()
        .map(From::from)
        .collect(),
        allowed_headers: AllowedHeaders::some(&["Authorization", "Content-Type"]),
        allow_credentials: true,
        ..Default::default()
    }
    .to_cors()
    .expect("CORS config error");

    rocket::build()
        .manage(db_conn)
        .mount("/api", routes::routes())
        .mount("/", FileServer::from(concat!(env!("CARGO_MANIFEST_DIR"), "/static")))
        .attach(cors)
        .configure(rocket::Config::figment().merge(("port", 8001)))
}

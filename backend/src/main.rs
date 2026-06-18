use rocket::http::Method;
use rocket::{routes, Build, Rocket};
use rocket_cors::{AllowedHeaders, AllowedOrigins, CorsOptions};
use std::sync::Mutex;

mod auth;
mod db;
mod models;
mod routes;

use routes::auth as auth_routes;
use routes::complaints;
use routes::workflow;
use routes::tri_check;
use routes::attachments;
use routes::audit;
use routes::import_r;
use routes::statistics;

fn cors_options() -> CorsOptions {
    let allowed_origins = AllowedOrigins::some_exact(&["http://localhost:3004"]);

    CorsOptions {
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
        allowed_headers: AllowedHeaders::all(),
        allow_credentials: true,
        ..Default::default()
    }
}

fn rocket() -> Rocket<Build> {
    let conn = db::init_db();

    let cors = cors_options().to_cors().expect("CORS config error");

    rocket::build()
        .manage(Mutex::new(conn))
        .attach(cors)
        .mount(
            "/api/auth",
            routes![auth_routes::login, auth_routes::me],
        )
        .mount(
            "/api/complaints",
            routes![
                complaints::list,
                complaints::create,
                complaints::get,
                complaints::update,
                complaints::update_handling,
                complaints::update_compensation,
                complaints::update_return_visit,
            ],
        )
        .mount(
            "/api/complaints",
            routes![
                workflow::submit,
                workflow::process,
                workflow::approve,
                workflow::reject,
                workflow::review,
                workflow::archive,
            ],
        )
        .mount(
            "/api/complaints",
            routes![tri_check::tri_check],
        )
        .mount(
            "/api/complaints",
            routes![attachments::upload, attachments::delete],
        )
        .mount(
            "/api/complaints",
            routes![audit::get_audit_trail],
        )
        .mount(
            "/api/import",
            routes![import_r::upload, import_r::confirm],
        )
        .mount(
            "/api",
            routes![statistics::statistics],
        )
}

#[rocket::main]
async fn main() {
    let _rocket = rocket().launch().await.expect("Server failed to start");
}

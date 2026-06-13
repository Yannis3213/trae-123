#[macro_use] extern crate rocket;

pub mod auth;
pub mod db;
pub mod errors;
pub mod models;
pub mod routes;

use rocket::{Build, Rocket};

#[launch]
fn rocket() -> Rocket<Build> {
    rocket::build()
        .attach(db::stage())
        .attach(auth::stage())
        .attach(routes::stage())
}

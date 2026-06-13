pub mod auth_routes;
pub mod pickup_routes;

use rocket::fairing::AdHoc;

pub fn stage() -> AdHoc {
    AdHoc::on_ignite("Routes Setup", |rocket| async {
        rocket
            .mount("/api", auth_routes::routes())
            .mount("/api", pickup_routes::routes())
            .mount("/", rocket::routes![options_handler])
    })
}

#[rocket::options("/<_..>")]
fn options_handler() -> &'static str {
    ""
}

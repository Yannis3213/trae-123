use actix_web::web;
use crate::services::auth;

pub fn routes(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/auth")
            .route("/login", web::post().to(auth::login))
            .route("/me", web::get().to(auth::get_current_user))
            .route("/users", web::get().to(auth::list_users)),
    );
}

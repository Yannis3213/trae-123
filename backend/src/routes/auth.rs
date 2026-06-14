use crate::auth::{self, AuthenticatedUser};
use crate::error::AppError;
use crate::models::{LoginRequest, LoginResponse};
use rocket::response::status;
use rocket::serde::json::Json;

#[post("/login", format = "json", data = "<req>")]
pub fn login(req: Json<LoginRequest>) -> Result<Json<LoginResponse>, status::Custom<Json<crate::error::ErrorResponse>>> {
    match auth::login(req.into_inner()) {
        Ok(resp) => Ok(Json(resp)),
        Err(e) => Err(e.into()),
    }
}

#[get("/me")]
pub fn current_user(user: AuthenticatedUser) -> Result<Json<crate::models::User>, status::Custom<Json<crate::error::ErrorResponse>>> {
    Ok(Json(user.user))
}

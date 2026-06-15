use rocket::serde::json::Json;
use rocket::{State, http::Status};
use bcrypt::verify;

use crate::db::DbConn;
use crate::models::*;
use crate::services;
use crate::services::auth_guard::AuthUser;

#[post("/login", data = "<body>")]
pub async fn login(
    db: &State<DbConn>,
    body: Json<LoginRequest>,
) -> Result<Json<LoginResponse>, Status> {
    let user = crate::db::get_user_by_username(db.inner().as_ref(), &body.username).await
        .ok_or(Status::Unauthorized)?;

    let valid = verify(&body.password, &user.password_hash)
        .map_err(|_| Status::InternalServerError)?;

    if !valid {
        return Err(Status::Unauthorized);
    }

    let token = services::generate_token(&user)
        .map_err(|_| Status::InternalServerError)?;

    let role_display = UserRole::from_str(&user.role)
        .map(|r| r.display_name().to_string())
        .unwrap_or_else(|| user.role.clone());

    Ok(Json(LoginResponse {
        token,
        user: UserInfo {
            id: user.id,
            username: user.username,
            name: user.name,
            role: user.role,
            role_display,
        },
    }))
}

#[get("/me")]
pub async fn get_current_user(
    _db: &State<DbConn>,
    user: AuthUser,
) -> Result<Json<UserInfo>, Status> {
    let role_display = user.role.display_name().to_string();

    Ok(Json(UserInfo {
        id: user.id,
        username: user.username,
        name: user.name,
        role: user.role.as_str().to_string(),
        role_display,
    }))
}

use rocket::serde::json::Json;
use rocket::{get, post, State};
use std::sync::Mutex;

use crate::auth;
use crate::db;
use crate::models;

#[post("/login", data = "<req>")]
pub fn login(
    req: Json<models::AuthRequest>,
    conn: &State<Mutex<rusqlite::Connection>>,
) -> Result<Json<models::AuthResponse>, (rocket::http::Status, String)> {
    let lock = conn.lock().expect("DB lock failed");
    let user = db::query_user_by_username(&lock, &req.username);
    let password = req.password.as_deref().unwrap_or("pass123");

    match user {
        Some(u) if u.password_hash == password => {
            let token = auth::generate_token(&u.username, &u.password_hash, &u.role);
            Ok(Json(models::AuthResponse {
                token,
                user: models::UserInfo {
                    id: u.id,
                    username: u.username,
                    role: u.role,
                    display_name: u.display_name,
                },
            }))
        }
        _ => Err((
            rocket::http::Status::Unauthorized,
            "Invalid username or password".to_string(),
        )),
    }
}

#[get("/me")]
pub fn me(user: auth::AuthUser) -> Json<models::UserInfo> {
    Json(user.0)
}

use rocket::serde::json::Json;
use rocket::State;
use crate::db::DbPool;
use crate::models::*;
use crate::services::auth_service;
use rocket::http::Status;

#[post("/api/auth/login", format = "json", data = "<req>")]
pub async fn login(pool: &State<DbPool>, req: Json<LoginRequest>) -> Result<Json<LoginResponse>, (Status, String)> {
    match auth_service::login(pool.inner(), &req.username, &req.password, &req.role).await {
        Ok(resp) => Ok(Json(resp)),
        Err(e) => Err((Status::Unauthorized, e.to_string())),
    }
}

#[post("/api/auth/logout")]
pub async fn logout() -> Json<serde_json::Value> {
    Json(serde_json::json!({ "success": true }))
}

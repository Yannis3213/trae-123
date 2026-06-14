use rocket::serde::json::Json;
use rocket::State;

use crate::models::Claims;
use crate::db::Database;
use crate::errors::ApiError;
use crate::models::{UserInfo, Statistics};

#[get("/api/users/me")]
pub fn get_me(
    claims: Claims,
    db: &State<Database>,
) -> Result<Json<UserInfo>, ApiError> {
    let user = db
        .get_user_by_id(claims.user_id)?
        .ok_or_else(|| ApiError::unauthorized("用户不存在"))?;
    Ok(Json(user.into()))
}

#[get("/api/statistics")]
pub fn get_statistics(
    _claims: Claims,
    db: &State<Database>,
) -> Result<Json<Statistics>, ApiError> {
    let stats = crate::services::MaterialService::get_statistics(db)?;
    Ok(Json(stats))
}

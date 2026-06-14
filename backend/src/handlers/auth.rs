use actix_web::{web, HttpResponse};
use crate::db::AppState;
use crate::errors::AppError;
use crate::models::*;

pub async fn login(
    state: web::Data<AppState>,
    req: web::Json<LoginRequest>,
) -> Result<HttpResponse, AppError> {
    let conn = state.db.lock().unwrap();
    let user = crate::db::get_user_by_username(&conn, &req.username)?
        .ok_or_else(|| AppError::Unauthorized("用户名或密码错误".to_string()))?;

    if user.password != req.password {
        return Err(AppError::Unauthorized("用户名或密码错误".to_string()));
    }

    let token = user.username.clone();
    let user_resp = UserResponse::from(user);

    Ok(HttpResponse::Ok().json(ApiResponse::success(LoginResponse {
        token,
        user: user_resp,
    })))
}

pub async fn me(
    auth_user: crate::auth::AuthUser,
) -> Result<HttpResponse, AppError> {
    let user_resp = UserResponse::from(auth_user.0);
    Ok(HttpResponse::Ok().json(ApiResponse::success(user_resp)))
}

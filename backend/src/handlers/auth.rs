use actix_web::{web, HttpResponse, HttpRequest, HttpMessage};
use validator::Validate;
use crate::models::*;
use crate::services::AuthService;
use crate::utils::{AppResult, Claims, DbPool};

pub async fn login(
    pool: web::Data<DbPool>,
    req: web::Json<LoginRequest>,
) -> AppResult<HttpResponse> {
    req.validate()?;
    let result = AuthService::login(pool.get_ref(), req.into_inner()).await?;
    Ok(HttpResponse::Ok().json(ApiResponse::success(result)))
}

pub async fn logout(
    _req: HttpRequest,
) -> AppResult<HttpResponse> {
    Ok(HttpResponse::Ok().json(ApiResponse::success(true)))
}

pub async fn get_current_user(
    req: HttpRequest,
) -> AppResult<HttpResponse> {
    if let Some(claims) = req.extensions().get::<Claims>() {
        let user_info = UserInfo {
            id: claims.user_id,
            username: claims.username.clone(),
            role: claims.role.clone(),
            real_name: claims.real_name.clone(),
        };
        Ok(HttpResponse::Ok().json(ApiResponse::success(user_info)))
    } else {
        Ok(HttpResponse::Ok().json(ApiResponse::<()>::error(4010, "未登录".to_string())))
    }
}

pub fn auth_routes(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/auth")
            .route("/login", web::post().to(login))
            .route("/logout", web::post().to(logout))
            .route("/me", web::get().to(get_current_user))
    );
}

use actix_web::HttpMessage;
use crate::db::repository::Repository;
use crate::models::auth::{LoginRequest, LoginResponse};
use crate::models::response::ApiResponse;
use crate::models::user::UserInfo;
use crate::utils::jwt;
use anyhow::Result;
use actix_web::{web, HttpResponse, Responder};

pub async fn login(
    repo: web::Data<Repository>,
    req: web::Json<LoginRequest>,
) -> impl Responder {
    let user = match repo.get_user_by_username(&req.username).await {
        Ok(Some(u)) => u,
        Ok(None) => return HttpResponse::Unauthorized().json(ApiResponse::<()>::error(401, "用户名或密码错误")),
        Err(e) => return HttpResponse::InternalServerError().json(ApiResponse::<()>::error(500, &e.to_string())),
    };

    match Repository::verify_password(&req.password, &user.password_hash).await {
        Ok(true) => {
            match jwt::create_token(&user.id, &user.username, &user.role) {
                Ok(token) => HttpResponse::Ok().json(ApiResponse::success(LoginResponse {
                    token,
                    user_id: user.id,
                    username: user.username,
                    real_name: user.real_name,
                    role: user.role,
                })),
                Err(e) => HttpResponse::InternalServerError().json(ApiResponse::<()>::error(500, &e.to_string())),
            }
        }
        _ => HttpResponse::Unauthorized().json(ApiResponse::<()>::error(401, "用户名或密码错误")),
    }
}

pub async fn list_users(repo: web::Data<Repository>) -> impl Responder {
    match repo.list_users().await {
        Ok(users) => HttpResponse::Ok().json(ApiResponse::success(users)),
        Err(e) => HttpResponse::InternalServerError().json(ApiResponse::<()>::error(500, &e.to_string())),
    }
}

pub fn get_user_id_from_extensions(req: &actix_web::HttpRequest) -> Result<(String, String, String)> {
    let ext = req.extensions();
    let claims = ext.get::<crate::utils::jwt::Claims>()
        .ok_or_else(|| anyhow::anyhow!("未认证"))?;
    Ok((claims.user_id.clone(), claims.username.clone(), claims.role.clone()))
}

pub async fn get_current_user(req: actix_web::HttpRequest, repo: web::Data<Repository>) -> impl Responder {
    match get_user_id_from_extensions(&req) {
        Ok((user_id, _, _)) => {
            match repo.get_user_by_id(&user_id).await {
                Ok(Some(u)) => HttpResponse::Ok().json(ApiResponse::success(u)),
                Ok(None) => HttpResponse::NotFound().json(ApiResponse::<()>::error(404, "用户不存在")),
                Err(e) => HttpResponse::InternalServerError().json(ApiResponse::<()>::error(500, &e.to_string())),
            }
        }
        Err(e) => HttpResponse::Unauthorized().json(ApiResponse::<()>::error(401, &e.to_string())),
    }
}

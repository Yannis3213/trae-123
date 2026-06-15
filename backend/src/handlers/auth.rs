use actix_web::{web, HttpResponse};
use sqlx::SqlitePool;
use crate::models::{LoginRequest, LoginResponse, ErrorResponse};
use crate::middleware::auth::generate_token;
use crate::db;

pub async fn login(
    pool: web::Data<SqlitePool>,
    req: web::Json<LoginRequest>,
) -> HttpResponse {
    let user_with_pass = match db::get_user_by_username(&pool, &req.username).await {
        Ok(Some(u)) => u,
        Ok(None) => {
            return HttpResponse::Unauthorized().json(ErrorResponse {
                error: "用户名或密码错误".to_string(),
                error_code: "invalid_credentials".to_string(),
                details: None,
            });
        }
        Err(e) => {
            return HttpResponse::InternalServerError().json(ErrorResponse {
                error: format!("数据库错误: {}", e),
                error_code: "db_error".to_string(),
                details: None,
            });
        }
    };

    let valid = bcrypt::verify(&req.password, &user_with_pass.password_hash)
        .unwrap_or(false);

    if !valid {
        return HttpResponse::Unauthorized().json(ErrorResponse {
            error: "用户名或密码错误".to_string(),
            error_code: "invalid_credentials".to_string(),
            details: None,
        });
    }

    let token = match generate_token(
        &user_with_pass.user.id.to_string(),
        &user_with_pass.user.username,
        &user_with_pass.user.role,
    ) {
        Ok(t) => t,
        Err(e) => {
            return HttpResponse::InternalServerError().json(ErrorResponse {
                error: format!("生成令牌失败: {}", e),
                error_code: "token_error".to_string(),
                details: None,
            });
        }
    };

    HttpResponse::Ok().json(LoginResponse {
        token,
        user: user_with_pass.user,
    })
}

pub async fn me(
    pool: web::Data<SqlitePool>,
    req: web::HttpRequest,
) -> HttpResponse {
    let user_id = crate::middleware::auth::get_user_id(&req);

    match user_id {
        Some(uid) => {
            match db::get_user_by_id(&pool, &uid).await {
                Ok(Some(user)) => HttpResponse::Ok().json(user),
                Ok(None) => HttpResponse::Unauthorized().json(ErrorResponse {
                    error: "用户不存在".to_string(),
                    error_code: "user_not_found".to_string(),
                    details: None,
                }),
                Err(e) => HttpResponse::InternalServerError().json(ErrorResponse {
                    error: format!("数据库错误: {}", e),
                    error_code: "db_error".to_string(),
                    details: None,
                }),
            }
        }
        None => HttpResponse::Unauthorized().json(ErrorResponse {
            error: "未授权".to_string(),
            error_code: "unauthorized".to_string(),
            details: None,
        }),
    }
}

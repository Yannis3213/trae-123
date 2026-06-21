use crate::{
    db::DbPool,
    models::{Claims, LoginRequest, LoginResponse, User, UserInfo, get_role_name},
};
use crate::ApiResponse;
use jsonwebtoken::{encode, EncodingKey, Header, Algorithm, decode, DecodingKey, Validation};
use poem::{
    Result, handler, http::StatusCode, web::{Data, Json, Query},
};
use sqlx::query_as;
use std::env;

#[handler]
pub async fn login(
    pool: Data<&DbPool>,
    body: Json<LoginRequest>,
) -> Result<Json<ApiResponse<LoginResponse>>> {
    let user = query_as::<_, User>(
        "SELECT * FROM users WHERE username = ?"
    )
    .bind(&body.username)
    .fetch_optional(pool.0)
    .await
    .map_err(|e| poem::Error::from_string(
        format!("数据库查询失败: {}", e),
        StatusCode::INTERNAL_SERVER_ERROR,
    ))?;

    let user = match user {
        Some(u) => u,
        None => {
            return Ok(Json(ApiResponse::error(401, "用户名或密码错误")));
        }
    };

    if user.password != body.password {
        return Ok(Json(ApiResponse::error(401, "用户名或密码错误")));
    }

    let claims = Claims::new(user.id, user.username.clone(), user.role.clone());
    
    let secret = env::var("JWT_SECRET")
        .unwrap_or_else(|_| "your-secret-key-change-in-production".to_string());
    
    let token = encode(
        &Header::new(Algorithm::HS256),
        &claims,
        &EncodingKey::from_secret(secret.as_bytes()),
    ).map_err(|e| poem::Error::from_string(
        format!("生成令牌失败: {}", e),
        StatusCode::INTERNAL_SERVER_ERROR,
    ))?;

    let user_info = UserInfo {
        id: user.id,
        username: user.username,
        real_name: user.real_name,
        role: user.role.clone(),
        role_name: get_role_name(&user.role).to_string(),
    };

    Ok(Json(ApiResponse::success(LoginResponse {
        token,
        user: user_info,
    })))
}

#[handler]
pub async fn get_userinfo(
    pool: Data<&DbPool>,
    token: Query<String>,
) -> Result<Json<ApiResponse<LoginResponse>>> {
    let secret = env::var("JWT_SECRET")
        .unwrap_or_else(|_| "your-secret-key-change-in-production".to_string());
    
    let claims = match decode::<Claims>(
        &token.0,
        &DecodingKey::from_secret(secret.as_bytes()),
        &Validation::new(Algorithm::HS256),
    ) {
        Ok(token_data) => token_data.claims,
        Err(_) => {
            return Ok(Json(ApiResponse::error(401, "令牌无效或已过期")));
        }
    };

    let user = query_as::<_, User>(
        "SELECT * FROM users WHERE id = ?"
    )
    .bind(claims.sub)
    .fetch_optional(pool.0)
    .await
    .map_err(|e| poem::Error::from_string(
        format!("数据库查询失败: {}", e),
        StatusCode::INTERNAL_SERVER_ERROR,
    ))?;

    let user = match user {
        Some(u) => u,
        None => {
            return Ok(Json(ApiResponse::error(401, "用户不存在")));
        }
    };

    let user_info = UserInfo {
        id: user.id,
        username: user.username,
        real_name: user.real_name,
        role: user.role.clone(),
        role_name: get_role_name(&user.role).to_string(),
    };

    Ok(Json(ApiResponse::success(LoginResponse {
        token: token.0.clone(),
        user: user_info,
    })))
}

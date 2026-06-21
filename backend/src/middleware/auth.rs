use crate::models::Claims;
use jsonwebtoken::{decode, DecodingKey, Validation, Algorithm};
use poem::{
    async_trait, Endpoint, Middleware, Request, Result,
    http::{StatusCode, header::AUTHORIZATION},
};
use std::env;

pub struct AuthMiddleware;

impl<E: Endpoint> Middleware<E> for AuthMiddleware {
    type Output = AuthEndpoint<E>;

    fn transform(&self, ep: E) -> Self::Output {
        AuthEndpoint { ep }
    }
}

pub struct AuthEndpoint<E> {
    ep: E,
}

#[async_trait]
impl<E: Endpoint> Endpoint for AuthEndpoint<E> {
    type Output = E::Output;

    async fn call(&self, mut req: Request) -> Result<Self::Output> {
        let auth_header = req.headers().get(AUTHORIZATION).and_then(|h| h.to_str().ok());
        
        let token = match auth_header {
            Some(header) if header.starts_with("Bearer ") => &header[7..],
            _ => {
                return Err(poem::Error::from_string(
                    "未提供认证令牌",
                    StatusCode::UNAUTHORIZED,
                ));
            }
        };

        let secret = env::var("JWT_SECRET").unwrap_or_else(|_| "your-secret-key-change-in-production".to_string());
        
        let claims = match decode::<Claims>(
            token,
            &DecodingKey::from_secret(secret.as_bytes()),
            &Validation::new(Algorithm::HS256),
        ) {
            Ok(token_data) => token_data.claims,
            Err(_) => {
                return Err(poem::Error::from_string(
                    "认证令牌无效或已过期",
                    StatusCode::UNAUTHORIZED,
                ));
            }
        };

        req.extensions_mut().insert(claims);
        self.ep.call(req).await
    }
}

pub fn get_current_user(req: &Request) -> Result<Claims> {
    req.extensions()
        .get::<Claims>()
        .cloned()
        .ok_or_else(|| poem::Error::from_string(
            "无法获取当前用户信息",
            StatusCode::UNAUTHORIZED,
        ))
}

pub fn require_role(req: &Request, allowed_roles: &[&str]) -> Result<Claims> {
    let claims = get_current_user(req)?;
    if !allowed_roles.contains(&claims.role.as_str()) {
        return Err(poem::Error::from_string(
            "权限不足，无法执行此操作",
            StatusCode::FORBIDDEN,
        ));
    }
    Ok(claims)
}

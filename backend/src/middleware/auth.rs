use actix_web::{
    dev::{forward_ready, Service, ServiceRequest, ServiceResponse, Transform},
    Error, web, HttpMessage,
};
use futures_util::future::LocalBoxFuture;
use jsonwebtoken::{decode, DecodingKey, Validation, Algorithm};
use std::future::{ready, Ready};
use crate::models::Claims;

const JWT_SECRET: &str = "complaint-service-secret-key-2025";

pub struct AuthMiddleware;

impl<S, B> Transform<S, ServiceRequest> for AuthMiddleware
where
    S: Service<ServiceRequest, Response = ServiceResponse<B>, Error = Error>,
    S::Future: 'static,
    B: 'static,
{
    type Response = ServiceResponse<B>;
    type Error = Error;
    type Transform = AuthMiddlewareService<S>;
    type InitError = ();
    type Future = Ready<Result<Self::Transform, Self::InitError>>;

    fn new_transform(&self, service: S) -> Self::Future {
        ready(Ok(AuthMiddlewareService { service }))
    }
}

pub struct AuthMiddlewareService<S> {
    service: S,
}

impl<S, B> Service<ServiceRequest> for AuthMiddlewareService<S>
where
    S: Service<ServiceRequest, Response = ServiceResponse<B>, Error = Error>,
    S::Future: 'static,
    B: 'static,
{
    type Response = ServiceResponse<B>;
    type Error = Error;
    type Future = LocalBoxFuture<'static, Result<Self::Response, Self::Error>>;

    forward_ready!(service);

    fn call(&self, req: ServiceRequest) -> Self::Future {
        let auth_header = req.headers().get("Authorization")
            .and_then(|h| h.to_str().ok())
            .unwrap_or("")
            .to_string();

        let token = auth_header.strip_prefix("Bearer ")
            .unwrap_or(&auth_header)
            .to_string();

        let claims = decode::<Claims>(
            &token,
            &DecodingKey::from_secret(JWT_SECRET.as_bytes()),
            &Validation::new(Algorithm::HS256),
        );

        match claims {
            Ok(token_data) => {
                req.extensions_mut().insert(token_data.claims);
                let fut = self.service.call(req);
                Box::pin(async move {
                    let res = fut.await?;
                    Ok(res)
                })
            }
            Err(_) => {
                Box::pin(async move {
                    let res = actix_web::HttpResponse::Unauthorized().json(
                        serde_json::json!({
                            "error": "Unauthorized",
                            "error_code": "auth_required"
                        })
                    );
                    Err(actix_web::error::InternalError::from_response(
                        "Unauthorized",
                        res,
                    ).into())
                })
            }
        }
    }
}

pub fn generate_token(user_id: &str, username: &str, role: &str) -> Result<String, jsonwebtoken::errors::Error> {
    let exp = chrono::Utc::now() + chrono::Duration::hours(24);
    let claims = Claims {
        sub: user_id.to_string(),
        user_id: user_id.to_string(),
        username: username.to_string(),
        role: role.to_string(),
        exp: exp.timestamp() as usize,
    };

    jsonwebtoken::encode(
        &jsonwebtoken::Header::new(Algorithm::HS256),
        &claims,
        &jsonwebtoken::EncodingKey::from_secret(JWT_SECRET.as_bytes()),
    )
}

pub fn get_user_id(req: &web::HttpRequest) -> Option<uuid::Uuid> {
    req.extensions().get::<Claims>()
        .and_then(|c| uuid::Uuid::parse_str(&c.user_id).ok())
}

pub fn get_user_role(req: &web::HttpRequest) -> Option<String> {
    req.extensions().get::<Claims>()
        .map(|c| c.role.clone())
}

pub fn get_username(req: &web::HttpRequest) -> Option<String> {
    req.extensions().get::<Claims>()
        .map(|c| c.username.clone())
}

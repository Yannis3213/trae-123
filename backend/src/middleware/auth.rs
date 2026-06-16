use std::future::{ready, Ready, Future};
use std::pin::Pin;
use std::rc::Rc;

use actix_web::{
    dev::{forward_ready, Service, ServiceRequest, ServiceResponse, Transform},
    Error,
    HttpMessage,
};

use crate::models::UserRole;
use crate::utils::{AppError, verify_token, Claims};

#[derive(Clone)]
pub struct AuthMiddleware {
    required_roles: Option<Vec<UserRole>>,
}

impl AuthMiddleware {
    pub fn new() -> Self {
        AuthMiddleware {
            required_roles: None,
        }
    }

    pub fn with_roles(roles: Vec<UserRole>) -> Self {
        AuthMiddleware {
            required_roles: Some(roles),
        }
    }
}

impl<S, B> Transform<S, ServiceRequest> for AuthMiddleware
where
    S: Service<ServiceRequest, Response = ServiceResponse<B>, Error = Error> + 'static,
    S::Future: 'static,
    B: 'static,
{
    type Response = ServiceResponse<B>;
    type Error = Error;
    type Transform = AuthMiddlewareService<S>;
    type InitError = ();
    type Future = Ready<Result<Self::Transform, Self::InitError>>;

    fn new_transform(&self, service: S) -> Self::Future {
        ready(Ok(AuthMiddlewareService {
            service: Rc::new(service),
            required_roles: self.required_roles.clone(),
        }))
    }
}

pub struct AuthMiddlewareService<S> {
    service: Rc<S>,
    required_roles: Option<Vec<UserRole>>,
}

impl<S, B> Service<ServiceRequest> for AuthMiddlewareService<S>
where
    S: Service<ServiceRequest, Response = ServiceResponse<B>, Error = Error> + 'static,
    S::Future: 'static,
    B: 'static,
{
    type Response = ServiceResponse<B>;
    type Error = Error;
    type Future = Pin<Box<dyn Future<Output = Result<Self::Response, Self::Error>>>>;

    forward_ready!(service);

    fn call(&self, req: ServiceRequest) -> Self::Future {
        let service = self.service.clone();
        let required_roles = self.required_roles.clone();

        Box::pin(async move {
            let auth_header = req.headers().get("Authorization").cloned();

            let claims = match auth_header {
                Some(auth) => {
                    let auth_str = auth.to_str()
                        .map_err(|_| AppError::AuthenticationError("无效的认证头".to_string()))?;
                    if !auth_str.starts_with("Bearer ") {
                        return Err(AppError::AuthenticationError("认证格式错误，请使用 Bearer token".to_string()).into());
                    }
                    let token = &auth_str[7..];
                    verify_token(token)
                        .map_err(|e| AppError::AuthenticationError(format!("Token 验证失败: {}", e)))?
                }
                None => {
                    return Err(AppError::AuthenticationError("未提供认证 token".to_string()).into());
                }
            };

            if let Some(roles) = &required_roles {
                if !roles.contains(&claims.role) {
                    return Err(AppError::AuthorizationError(
                        format!("角色权限不足")
                    ).into());
                }
            }

            req.extensions_mut().insert(claims);

            let res = service.call(req).await?;

            Ok(res)
        })
    }
}

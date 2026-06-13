use actix_web::{dev::{forward_ready, Service, ServiceRequest, ServiceResponse, Transform}, Error, HttpMessage};
use actix_web::error::ErrorUnauthorized;
use futures::future::{ready, LocalBoxFuture, Ready};
use std::rc::Rc;
use crate::utils::jwt;

pub struct AuthMiddleware;

impl<S, B> Transform<S, ServiceRequest> for AuthMiddleware
where
    S: Service<ServiceRequest, Response = ServiceResponse<B>, Error = Error> + 'static,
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
        }))
    }
}

pub struct AuthMiddlewareService<S> {
    service: Rc<S>,
}

impl<S, B> Service<ServiceRequest> for AuthMiddlewareService<S>
where
    S: Service<ServiceRequest, Response = ServiceResponse<B>, Error = Error> + 'static,
    B: 'static,
{
    type Response = ServiceResponse<B>;
    type Error = Error;
    type Future = LocalBoxFuture<'static, Result<Self::Response, Self::Error>>;

    forward_ready!(service);

    fn call(&self, req: ServiceRequest) -> Self::Future {
        let service = Rc::clone(&self.service);

        Box::pin(async move {
            if req.path() == "/api/auth/login" || req.method() == actix_web::http::Method::OPTIONS {
                return service.call(req).await;
            }

            let auth_header = req.headers().get("Authorization").and_then(|v| v.to_str().ok());
            let token = auth_header.and_then(|h| {
                if h.starts_with("Bearer ") {
                    Some(h[7..].to_string())
                } else {
                    None
                }
            });

            match token {
                Some(t) => match jwt::decode_token(&t) {
                    Ok(claims) => {
                        req.extensions_mut().insert(claims);
                        service.call(req).await
                    }
                    Err(_) => Err(ErrorUnauthorized("无效的 token")),
                },
                None => Err(ErrorUnauthorized("缺少 Authorization header")),
            }
        })
    }
}

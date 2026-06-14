use actix_web::{dev::Payload, error, Error, FromRequest, HttpRequest};
use std::future::{ready, Ready};

#[derive(Debug, Clone)]
pub struct UserContext {
    pub user_id: String,
}

impl FromRequest for UserContext {
    type Error = Error;
    type Future = Ready<Result<Self, Self::Error>>;

    fn from_request(req: &HttpRequest, _: &mut Payload) -> Self::Future {
        let user_id = req
            .headers()
            .get("X-User-Id")
            .and_then(|h| h.to_str().ok())
            .unwrap_or("")
            .to_string();

        if user_id.is_empty() {
            return ready(Err(error::ErrorUnauthorized("缺少 X-User-Id 头")));
        }

        ready(Ok(UserContext { user_id }))
    }
}

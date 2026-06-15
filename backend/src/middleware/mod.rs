use rocket::fairing::{Fairing, Info, Kind};
use rocket::{Request, Response};
use rocket::http::Header;
use rocket::request::{self, FromRequest, Outcome};
use crate::models::Role;

pub struct CORS;

#[rocket::async_trait]
impl Fairing for CORS {
    fn info(&self) -> Info {
        Info {
            name: "CORS Fairing",
            kind: Kind::Response,
        }
    }

    async fn on_response<'r>(&self, _req: &'r Request<'_>, res: &mut Response<'r>) {
        res.set_header(Header::new("Access-Control-Allow-Origin", "http://localhost:3006"));
        res.set_header(Header::new("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS"));
        res.set_header(Header::new("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Current-User, X-Current-Role"));
        res.set_header(Header::new("Access-Control-Allow-Credentials", "true"));
        res.set_header(Header::new("Access-Control-Max-Age", "86400"));
    }
}

#[derive(Debug, Clone)]
pub struct CurrentUser {
    pub username: Option<String>,
    pub role: Option<Role>,
    pub role_str: Option<String>,
}

#[rocket::async_trait]
impl<'r> FromRequest<'r> for CurrentUser {
    type Error = std::convert::Infallible;

    async fn from_request(req: &'r Request<'_>) -> request::Outcome<Self, Self::Error> {
        let username = req.headers().get_one("X-Current-User").map(|s| s.to_string());
        let role_str = req.headers().get_one("X-Current-Role").map(|s| s.to_string());
        let role = role_str.as_ref().and_then(|s| Role::from_str(s));
        Outcome::Success(CurrentUser { username, role, role_str })
    }
}

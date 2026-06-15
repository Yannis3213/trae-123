use rocket::request::{self, Request, FromRequest, Outcome};
use rocket::http::Status;
use serde::{Deserialize, Serialize};

use crate::models::UserRole;
use crate::services;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuthUser {
    pub id: String,
    pub username: String,
    pub name: String,
    pub role: UserRole,
}

#[rocket::async_trait]
impl<'r> FromRequest<'r> for AuthUser {
    type Error = String;

    async fn from_request(req: &'r Request<'_>) -> request::Outcome<Self, Self::Error> {
        let auth_header = req.headers().get_one("Authorization");

        let token = match auth_header {
            Some(header) => {
                if header.starts_with("Bearer ") {
                    &header[7..]
                } else {
                    return Outcome::Error((Status::Unauthorized, "Invalid authorization format".to_string()));
                }
            }
            None => {
                return Outcome::Error((Status::Unauthorized, "Missing authorization header".to_string()));
            }
        };

        match services::verify_token(token) {
            Ok(claims) => {
                let role = match UserRole::from_str(&claims.role) {
                    Some(role) => role,
                    None => return Outcome::Error((Status::Unauthorized, "Invalid role".to_string())),
                };
                Outcome::Success(AuthUser {
                    id: claims.sub,
                    username: claims.username,
                    name: claims.name,
                    role,
                })
            }
            Err(e) => Outcome::Error((Status::Unauthorized, e)),
        }
    }
}

use base64::{engine::general_purpose::STANDARD as BASE64, Engine};
use rocket::http::Status;
use rocket::request::{FromRequest, Outcome};
use rocket::request::Request;

use crate::db::{self, DbConn};
use crate::models;

pub fn generate_token(username: &str, password: &str, role: &str) -> String {
    let payload = format!("{}:{}:{}", username, password, role);
    BASE64.encode(payload.as_bytes())
}

pub fn decode_token(token: &str) -> Option<(String, String, String)> {
    let bytes = BASE64.decode(token).ok()?;
    let payload = String::from_utf8(bytes).ok()?;
    let parts: Vec<&str> = payload.splitn(3, ':').collect();
    if parts.len() != 3 {
        return None;
    }
    Some((parts[0].to_string(), parts[1].to_string(), parts[2].to_string()))
}

pub fn verify_token(token: &str, conn: &rusqlite::Connection) -> Option<models::UserInfo> {
    let (username, password, role) = decode_token(token)?;
    let user = db::query_user_by_username(conn, &username)?;
    if user.password_hash != password || user.role != role {
        return None;
    }
    Some(models::UserInfo {
        id: user.id,
        username: user.username,
        role: user.role,
        display_name: user.display_name,
    })
}

pub struct AuthUser(pub models::UserInfo);

#[rocket::async_trait]
impl<'r> FromRequest<'r> for AuthUser {
    type Error = &'static str;

    async fn from_request(request: &'r Request<'_>) -> Outcome<Self, Self::Error> {
        let auth_header = request.headers().get_one("Authorization");

        let token = match auth_header {
            Some(h) if h.starts_with("Bearer ") => &h[7..],
            _ => {
                return Outcome::Error((Status::Unauthorized, "Missing or invalid Authorization header"));
            }
        };

        let conn = request
            .guard::<&rocket::State<std::sync::Mutex<rusqlite::Connection>>>()
            .await
            .expect("DB state not found");

        let lock = conn.lock().expect("DB lock failed");

        match verify_token(token, &lock) {
            Some(user_info) => Outcome::Success(AuthUser(user_info)),
            None => Outcome::Error((Status::Unauthorized, "Invalid token")),
        }
    }
}

pub struct RegistrarUser(pub models::UserInfo);

#[rocket::async_trait]
impl<'r> FromRequest<'r> for RegistrarUser {
    type Error = &'static str;

    async fn from_request(request: &'r Request<'_>) -> Outcome<Self, Self::Error> {
        let auth = request.guard::<AuthUser>().await;
        match auth {
            Outcome::Success(AuthUser(user)) if user.role == "registrar" => {
                Outcome::Success(RegistrarUser(user))
            }
            Outcome::Success(AuthUser(user)) => {
                Outcome::Error((Status::Forbidden, "Registrar role required"))
            }
            Outcome::Error((status, msg)) => Outcome::Error((status, msg)),
            _ => Outcome::Error((Status::Unauthorized, "Authentication required")),
        }
    }
}

pub struct ReviewerUser(pub models::UserInfo);

#[rocket::async_trait]
impl<'r> FromRequest<'r> for ReviewerUser {
    type Error = &'static str;

    async fn from_request(request: &'r Request<'_>) -> Outcome<Self, Self::Error> {
        let auth = request.guard::<AuthUser>().await;
        match auth {
            Outcome::Success(AuthUser(user)) if user.role == "reviewer" => {
                Outcome::Success(ReviewerUser(user))
            }
            Outcome::Success(AuthUser(user)) => {
                Outcome::Error((Status::Forbidden, "Reviewer role required"))
            }
            Outcome::Error((status, msg)) => Outcome::Error((status, msg)),
            _ => Outcome::Error((Status::Unauthorized, "Authentication required")),
        }
    }
}

pub struct ArchiverUser(pub models::UserInfo);

#[rocket::async_trait]
impl<'r> FromRequest<'r> for ArchiverUser {
    type Error = &'static str;

    async fn from_request(request: &'r Request<'_>) -> Outcome<Self, Self::Error> {
        let auth = request.guard::<AuthUser>().await;
        match auth {
            Outcome::Success(AuthUser(user)) if user.role == "archiver" => {
                Outcome::Success(ArchiverUser(user))
            }
            Outcome::Success(AuthUser(user)) => {
                Outcome::Error((Status::Forbidden, "Archiver role required"))
            }
            Outcome::Error((status, msg)) => Outcome::Error((status, msg)),
            _ => Outcome::Error((Status::Unauthorized, "Authentication required")),
        }
    }
}

pub struct ReviewerOrArchiverUser(pub models::UserInfo);

#[rocket::async_trait]
impl<'r> FromRequest<'r> for ReviewerOrArchiverUser {
    type Error = &'static str;

    async fn from_request(request: &'r Request<'_>) -> Outcome<Self, Self::Error> {
        let auth = request.guard::<AuthUser>().await;
        match auth {
            Outcome::Success(AuthUser(user)) if user.role == "reviewer" || user.role == "archiver" => {
                Outcome::Success(ReviewerOrArchiverUser(user))
            }
            Outcome::Success(AuthUser(_)) => {
                Outcome::Error((Status::Forbidden, "Reviewer or Archiver role required"))
            }
            Outcome::Error((status, msg)) => Outcome::Error((status, msg)),
            _ => Outcome::Error((Status::Unauthorized, "Authentication required")),
        }
    }
}

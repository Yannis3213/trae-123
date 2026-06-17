use crate::models::*;
use jsonwebtoken::{decode, encode, DecodingKey, EncodingKey, Header as JwtHeader, Validation};
use rocket::fairing::{Fairing, Info, Kind};
use rocket::http::Header as RocketHeader;
use rocket::http::Status;
use rocket::request::{FromRequest, Outcome, Request};
use rocket::{serde::json::Json, Response};
use uuid::Uuid;

pub const JWT_SECRET: &str = "eye-clinic-followup-jwt-secret-key-2026";

pub fn create_jwt(user: &UserInfo) -> Result<String, jsonwebtoken::errors::Error> {
    let expiration = chrono::Utc::now()
        .checked_add_signed(chrono::Duration::hours(24))
        .expect("valid timestamp")
        .timestamp();

    let claims = Claims {
        sub: user.id,
        username: user.username.clone(),
        role: user.role,
        exp: expiration as usize,
    };

    encode(
        &JwtHeader::default(),
        &claims,
        &EncodingKey::from_secret(JWT_SECRET.as_ref()),
    )
}

pub struct AuthGuard {
    pub user: UserInfo,
}

#[rocket::async_trait]
impl<'r> FromRequest<'r> for AuthGuard {
    type Error = ();

    async fn from_request(req: &'r Request<'_>) -> Outcome<Self, Self::Error> {
        let auth_header = req.headers().get_one("Authorization");

        let token = match auth_header {
            Some(header) if header.starts_with("Bearer ") => &header[7..],
            _ => {
                return Outcome::Error((Status::Unauthorized, ()));
            }
        };

        match decode::<Claims>(
            token,
            &DecodingKey::from_secret(JWT_SECRET.as_ref()),
            &Validation::default(),
        ) {
            Ok(token_data) => {
                let user_info = UserInfo {
                    id: token_data.claims.sub,
                    username: token_data.claims.username,
                    real_name: "".to_string(),
                    role: token_data.claims.role,
                };
                Outcome::Success(AuthGuard { user: user_info })
            }
            Err(_) => Outcome::Error((Status::Unauthorized, ())),
        }
    }
}

pub struct RoleGuard {
    pub allowed_roles: Vec<UserRole>,
}

impl RoleGuard {
    pub fn new(roles: Vec<UserRole>) -> Self {
        RoleGuard { allowed_roles: roles }
    }

    pub fn check(&self, user_role: UserRole) -> bool {
        self.allowed_roles.contains(&user_role)
    }
}

pub fn forbidden_response(message: &str) -> (Status, Json<ApiResponse<()>>) {
    (
        Status::Forbidden,
        Json(ApiResponse::error(403, message)),
    )
}

pub fn unauthorized_response() -> (Status, Json<ApiResponse<()>>) {
    (
        Status::Unauthorized,
        Json(ApiResponse::error(401, "未授权，请先登录")),
    )
}

pub fn not_found_response(message: &str) -> (Status, Json<ApiResponse<()>>) {
    (
        Status::NotFound,
        Json(ApiResponse::error(404, message)),
    )
}

pub fn conflict_response(message: &str) -> (Status, Json<ApiResponse<()>>) {
    (
        Status::Conflict,
        Json(ApiResponse::error(409, message)),
    )
}

pub fn bad_request_response(message: &str) -> (Status, Json<ApiResponse<()>>) {
    (
        Status::BadRequest,
        Json(ApiResponse::error(400, message)),
    )
}

pub struct CORS;

#[rocket::async_trait]
impl Fairing for CORS {
    fn info(&self) -> Info {
        Info {
            name: "Add CORS headers to responses",
            kind: Kind::Response,
        }
    }

    async fn on_response<'r>(&self, _request: &'r Request<'_>, response: &mut Response<'r>) {
        response.set_header(RocketHeader::new("Access-Control-Allow-Origin", "http://localhost:3007"));
        response.set_header(RocketHeader::new(
            "Access-Control-Allow-Methods",
            "POST, GET, PUT, DELETE, OPTIONS",
        ));
        response.set_header(RocketHeader::new(
            "Access-Control-Allow-Headers",
            "Content-Type, Authorization",
        ));
        response.set_header(RocketHeader::new("Access-Control-Allow-Credentials", "true"));
    }
}

#[options("/<_path..>")]
pub fn options(_path: std::path::PathBuf) -> Status {
    Status::NoContent
}

pub fn parse_uuid(id_str: &str) -> Result<Uuid, (Status, Json<ApiResponse<()>>)> {
    Uuid::parse_str(id_str).map_err(|_| bad_request_response("无效的ID格式"))
}

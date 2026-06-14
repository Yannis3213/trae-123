use jsonwebtoken::{decode, encode, DecodingKey, EncodingKey, Header, Validation};
use rocket::http::Status;
use rocket::request::{FromRequest, Outcome, Request};
use rocket::serde::json::Json;

use crate::db::Database;
use crate::errors::{ApiError, ERR_UNAUTHORIZED};
use crate::models::{Claims, LoginRequest, LoginResponse, User, UserInfo};

pub const JWT_SECRET: &str = "litigation-backend-secret-key-2024-very-long-secret";

pub fn generate_token(user: &User) -> Result<String, ApiError> {
    let expiration = chrono::Utc::now()
        .checked_add_signed(chrono::Duration::hours(24))
        .expect("valid timestamp")
        .timestamp() as usize;

    let claims = Claims {
        sub: user.username.clone(),
        user_id: user.id,
        username: user.username.clone(),
        role: user.role.clone(),
        real_name: user.real_name.clone(),
        exp: expiration,
    };

    let token = encode(
        &Header::default(),
        &claims,
        &EncodingKey::from_secret(JWT_SECRET.as_bytes()),
    )?;
    Ok(token)
}

pub fn verify_token(token: &str) -> Result<Claims, ApiError> {
    let token_data = decode::<Claims>(
        token,
        &DecodingKey::from_secret(JWT_SECRET.as_bytes()),
        &Validation::default(),
    )?;
    Ok(token_data.claims)
}

#[rocket::async_trait]
impl<'r> FromRequest<'r> for Claims {
    type Error = ApiError;

    async fn from_request(req: &'r Request<'_>) -> Outcome<Self, Self::Error> {
        let auth_header = req.headers().get_one("Authorization");
        let token = match auth_header {
            Some(h) if h.starts_with("Bearer ") => &h[7..],
            _ => {
                return Outcome::Error((
                    Status::Unauthorized,
                    ApiError::new(ERR_UNAUTHORIZED, "缺少有效的认证Token"),
                ));
            }
        };

        match verify_token(token) {
            Ok(claims) => Outcome::Success(claims),
            Err(e) => Outcome::Error((Status::Unauthorized, e)),
        }
    }
}

#[post("/api/auth/login", format = "json", data = "<req>")]
pub fn login(db: &rocket::State<Database>, req: Json<LoginRequest>) -> Result<Json<LoginResponse>, ApiError> {
    let user = db
        .get_user_by_username(&req.username)?
        .ok_or_else(|| ApiError::unauthorized("用户名或密码错误"))?;

    if !bcrypt::verify(&req.password, &user.password)? {
        return Err(ApiError::unauthorized("用户名或密码错误"));
    }

    let token = generate_token(&user)?;
    let user_info: UserInfo = user.into();

    Ok(Json(LoginResponse {
        token,
        user: user_info,
    }))
}

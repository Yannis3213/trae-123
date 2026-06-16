use jsonwebtoken::{encode, decode, Header, Validation, EncodingKey, DecodingKey};
use serde::{Deserialize, Serialize};
use chrono::{Utc, Duration};

const SECRET: &str = "b2b-inquiry-platform-secret-key-2024";

#[derive(Debug, Serialize, Deserialize)]
pub struct Claims {
    pub sub: String,
    pub user_id: i64,
    pub username: String,
    pub role: String,
    pub name: String,
    pub exp: usize,
}

pub fn create_token(user_id: i64, username: &str, role: &str, name: &str) -> Result<String, String> {
    let expiration = Utc::now()
        .checked_add_signed(Duration::hours(24))
        .expect("valid timestamp")
        .timestamp() as usize;

    let claims = Claims {
        sub: username.to_string(),
        user_id,
        username: username.to_string(),
        role: role.to_string(),
        name: name.to_string(),
        exp: expiration,
    };

    encode(&Header::default(), &claims, &EncodingKey::from_secret(SECRET.as_ref()))
        .map_err(|e| e.to_string())
}

pub fn verify_token(token: &str) -> Result<Claims, String> {
    let validation = Validation::default();
    decode::<Claims>(token, &DecodingKey::from_secret(SECRET.as_ref()), &validation)
        .map(|data| data.claims)
        .map_err(|e| e.to_string())
}

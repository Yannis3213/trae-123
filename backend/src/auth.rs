use crate::config::Config;
use crate::errors::AppError;
use crate::models::{Claims, UserInfo};
use jsonwebtoken::{decode, encode, DecodingKey, EncodingKey, Header, Validation};
use poem::Request;
use poem_openapi::auth::ApiKey;
use poem_openapi::{SecurityScheme, SecurityChecker};
use std::sync::Arc;
use chrono::{Utc, Duration};

#[derive(SecurityScheme)]
#[oai(
    type = "api_key",
    key_name = "Authorization",
    in = "header",
    checker = "Self::check"
)]
pub struct BearerAuth(Claims);

pub struct AuthState {
    pub encoding_key: EncodingKey,
    pub decoding_key: DecodingKey,
}

impl AuthState {
    pub fn new(config: &Config) -> Self {
        Self {
            encoding_key: EncodingKey::from_secret(config.jwt_secret.as_bytes()),
            decoding_key: DecodingKey::from_secret(config.jwt_secret.as_bytes()),
        }
    }

    pub fn generate_token(&self, user: &UserInfo) -> Result<String, AppError> {
        let exp = (Utc::now() + Duration::hours(24)).timestamp() as usize;
        let claims = Claims {
            sub: user.username.clone(),
            user_id: user.id,
            username: user.username.clone(),
            role: user.role.clone(),
            name: user.name.clone(),
            exp,
        };
        encode(&Header::default(), &claims, &self.encoding_key)
            .map_err(|e| AppError::AuthError(format!("生成Token失败: {}", e)))
    }
}

impl BearerAuth {
    async fn check(req: &Request, api_key: ApiKey) -> Option<Claims> {
        let auth_state = req.data::<Arc<AuthState>>()?;
        let token = api_key.key.strip_prefix("Bearer ").unwrap_or(&api_key.key);
        
        let mut validation = Validation::default();
        validation.validate_exp = true;
        
        match decode::<Claims>(token, &auth_state.decoding_key, &validation) {
            Ok(data) => Some(data.claims),
            Err(_) => None,
        }
    }
}

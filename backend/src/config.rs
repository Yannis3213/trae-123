use std::env;

#[derive(Clone, Debug)]
pub struct Config {
    pub port: u16,
    pub database_url: String,
    pub jwt_secret: String,
    pub cors_origins: Vec<String>,
}

impl Config {
    pub fn from_env() -> Self {
        dotenvy::dotenv().ok();
        Self {
            port: env::var("PORT")
                .unwrap_or_else(|_| "8007".to_string())
                .parse()
                .expect("PORT must be a number"),
            database_url: env::var("DATABASE_URL")
                .unwrap_or_else(|_| "sqlite:equipment_inspection.db".to_string()),
            jwt_secret: env::var("JWT_SECRET")
                .unwrap_or_else(|_| "equipment-inspection-super-secret-key-2026".to_string()),
            cors_origins: vec![
                "http://localhost:3007".to_string(),
                "http://127.0.0.1:3007".to_string(),
            ],
        }
    }
}

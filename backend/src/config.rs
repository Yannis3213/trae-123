use serde::Deserialize;
use std::env;

#[derive(Debug, Deserialize, Clone)]
pub struct Config {
    pub port: u16,
    pub database_url: String,
    pub jwt_secret: String,
    pub cors_origin: String,
    pub front_port: u16,
}

impl Config {
    pub fn from_env() -> Self {
        let port: u16 = env::var("PORT")
            .unwrap_or_else(|_| "8105".to_string())
            .parse()
            .expect("PORT must be a number");

        let front_port: u16 = env::var("FRONT_PORT")
            .unwrap_or_else(|_| "3105".to_string())
            .parse()
            .expect("FRONT_PORT must be a number");

        let database_url =
            env::var("DATABASE_URL").unwrap_or_else(|_| "sqlite://./hotel_room_tasks.db".to_string());

        let jwt_secret = env::var("JWT_SECRET").unwrap_or_else(|_| "hotel-room-task-secret-key".to_string());

        let cors_origin =
            env::var("CORS_ORIGIN").unwrap_or_else(|_| format!("http://localhost:{}", front_port));

        Config {
            port,
            database_url,
            jwt_secret,
            cors_origin,
            front_port,
        }
    }
}

use std::env;

#[derive(Clone)]
pub struct Config {
    pub database_url: String,
    pub jwt_secret: String,
    pub port: u16,
}

impl Config {
    pub fn load() -> Self {
        let base_dir = std::env::current_dir().unwrap_or_else(|_| std::path::PathBuf::from("."));
        let data_dir = base_dir.join("data");
        let _ = std::fs::create_dir_all(&data_dir);
        let db_path = data_dir.join("resign.db");
        let default_url = format!("sqlite://{}?mode=rwc", db_path.to_string_lossy());

        let database_url = env::var("DATABASE_URL").unwrap_or(default_url);

        let jwt_secret = env::var("JWT_SECRET")
            .unwrap_or_else(|_| "resign-center-secret-key-2026".to_string());
        let port = env::var("PORT")
            .unwrap_or_else(|_| "8010".to_string())
            .parse()
            .unwrap_or(8010);

        Config {
            database_url,
            jwt_secret,
            port,
        }
    }
}

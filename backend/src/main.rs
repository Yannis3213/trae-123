mod auth;
mod config;
mod db;
mod errors;
mod handlers;
mod models;
mod services;

use auth::AuthState;
use config::Config;
use poem::{
    listener::TcpListener,
    middleware::Cors,
    EndpointExt, Route, Server,
};
use poem::http::Method;
use poem_openapi::OpenApiService;
use sqlx::SqlitePool;
use std::sync::Arc;
use tracing_subscriber::{fmt, EnvFilter};

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    tracing_subscriber::registry()
        .with(EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info")))
        .with(fmt::layer())
        .init();

    let config = Config::from_env();
    
    let pool = db::init_db(&config).await?;
    let pool = Arc::new(pool);
    
    let auth_state = Arc::new(AuthState::new(&config));
    
    let api_handler = handlers::ApiHandler {
        pool: pool.clone(),
        auth_state: auth_state.clone(),
    };

    let api_service = OpenApiService::new(api_handler, "Equipment Inspection API", "1.0")
        .server(format!("http://localhost:{}/api", config.port));

    let ui = api_service.swagger_ui();
    let spec = api_service.spec_endpoint();

    let cors = Cors::new()
        .allow_origins(config.cors_origins.iter().cloned())
        .allow_methods(vec![Method::GET, Method::POST, Method::PUT, Method::DELETE, Method::OPTIONS])
        .allow_headers(vec!["Authorization", "Content-Type", "X-Requested-With"])
        .allow_credentials(true)
        .max_age(3600);

    let app = Route::new()
        .nest("/api", api_service)
        .nest("/swagger", ui)
        .nest("/openapi.json", spec)
        .with(cors)
        .data(auth_state);

    tracing::info!("Server starting on port {}", config.port);
    tracing::info!("API Docs: http://localhost:{}/swagger", config.port);
    
    Server::new(TcpListener::bind(format!("0.0.0.0:{}", config.port)))
        .run(app)
        .await?;

    Ok(())
}

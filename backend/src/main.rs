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
    Endpoint, EndpointExt, Request, Response, Result, Route, Server,
};
use poem::http::{HeaderMap, HeaderValue, Method, StatusCode};
use poem::middleware::Middleware;
use poem_openapi::OpenApiService;
use std::sync::Arc;
use tracing_subscriber::{fmt, EnvFilter};
use tracing_subscriber::layer::SubscriberExt;
use tracing_subscriber::util::SubscriberInitExt;

pub struct CorsMiddleware {
    origins: Vec<String>,
}

impl CorsMiddleware {
    pub fn new(origins: Vec<String>) -> Self {
        Self { origins }
    }
}

impl<E: Endpoint> Middleware<E> for CorsMiddleware {
    type Output = CorsEndpoint<E>;

    fn transform(&self, ep: E) -> Self::Output {
        CorsEndpoint {
            inner: ep,
            origins: self.origins.clone(),
        }
    }
}

pub struct CorsEndpoint<E> {
    inner: E,
    origins: Vec<String>,
}

impl<E: Endpoint> Endpoint for CorsEndpoint<E> {
    type Output = Response;

    async fn call(&self, req: Request) -> Result<Self::Output> {
        let origin = req.headers().get("Origin").and_then(|v| v.to_str().ok()).map(|s| s.to_string());
        
        if req.method() == Method::OPTIONS {
            let mut resp = Response::builder().status(StatusCode::NO_CONTENT).body(());
            self.add_cors_headers(origin.as_deref(), resp.headers_mut());
            return Ok(resp);
        }

        let output = self.inner.call(req).await?;
        let mut resp = poem::IntoResponse::into_response(output);
        self.add_cors_headers(origin.as_deref(), resp.headers_mut());
        Ok(resp)
    }
}

impl<E> CorsEndpoint<E> {
    fn add_cors_headers(&self, origin: Option<&str>, headers: &mut HeaderMap) {
        if let Some(origin) = origin {
            if self.origins.iter().any(|o| o == origin) {
                if let Ok(val) = HeaderValue::from_str(origin) {
                    headers.insert("Access-Control-Allow-Origin", val);
                }
            }
        }

        headers.insert(
            "Access-Control-Allow-Methods",
            HeaderValue::from_static("GET, POST, PUT, DELETE, OPTIONS"),
        );
        headers.insert(
            "Access-Control-Allow-Headers",
            HeaderValue::from_static("Authorization, Content-Type, X-Requested-With"),
        );
        headers.insert(
            "Access-Control-Allow-Credentials",
            HeaderValue::from_static("true"),
        );
        headers.insert(
            "Access-Control-Max-Age",
            HeaderValue::from_static("3600"),
        );
    }
}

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

    let cors = CorsMiddleware::new(config.cors_origins.clone());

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

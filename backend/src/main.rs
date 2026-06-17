mod db;
mod api;
mod models;

use std::sync::Arc;
use tokio::sync::Mutex;
use poem::{listener::TcpListener, Route, Server, EndpointExt, middleware::Cors};
use poem::http::Method;
use tracing_subscriber;

#[tokio::main]
async fn main() -> Result<(), std::io::Error> {
    tracing_subscriber::fmt().with_env_filter("info").init();

    let db = db::Database::init("./process_change.db")
        .map_err(|e| std::io::Error::new(std::io::ErrorKind::Other, e.to_string()))?;

    db.run_migrations().map_err(|e| std::io::Error::new(std::io::ErrorKind::Other, e.to_string()))?;
    db.seed_data().map_err(|e| std::io::Error::new(std::io::ErrorKind::Other, e.to_string()))?;

    let db = Arc::new(Mutex::new(db));

    let app = Route::new()
        .nest("/api", api::routes(db.clone()))
        .with(Cors::new()
            .allow_origin("http://localhost:3007")
            .allow_methods(vec![Method::GET, Method::POST, Method::PUT, Method::DELETE, Method::OPTIONS])
            .allow_headers(vec!["Content-Type", "Authorization"]));

    tracing::info!("Server starting on port 8007");
    Server::new(TcpListener::bind("127.0.0.1:8007"))
        .run(app)
        .await
}

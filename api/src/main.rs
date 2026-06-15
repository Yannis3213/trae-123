mod db;
mod handlers;
mod models;
mod seed;

use axum::http::{HeaderValue, Method};
use tower_http::cors::CorsLayer;

#[tokio::main]
async fn main() {
    tracing_subscriber::fmt::init();

    let db_path = "data/water_meter.db";
    if let Some(parent) = std::path::Path::new(db_path).parent() {
        std::fs::create_dir_all(parent).ok();
    }

    let db = db::init_db(db_path).expect("Failed to initialize database");
    {
        let conn = db.lock().expect("Failed to lock database");
        seed::seed_data(&conn).expect("Failed to seed data");
    }

    let cors = CorsLayer::new()
        .allow_origin("http://localhost:3006".parse::<HeaderValue>().unwrap())
        .allow_methods([Method::GET, Method::POST, Method::PUT, Method::DELETE, Method::OPTIONS])
        .allow_headers(tower_http::cors::Any);

    let app = handlers::build_router(db).layer(cors);

    let addr = std::net::SocketAddr::from(([127, 0, 0, 1], 8006));
    tracing::info!("Water meter API server running on http://localhost:8006");
    let listener = tokio::net::TcpListener::bind(addr).await.unwrap();
    axum::serve(listener, app).await.unwrap();
}

mod database;
mod handlers;
mod models;

use std::sync::Arc;
use tower_http::cors::{Any, CorsLayer};
use tower_http::trace::TraceLayer;
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt};

use crate::database::Database;
use crate::handlers::{create_router, AppState};

#[tokio::main]
async fn main() {
    tracing_subscriber::registry()
        .with(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "pet_foster_backend=debug,tower_http=debug,axum=info".into()),
        )
        .with(tracing_subscriber::fmt::layer())
        .init();

    let db_path = "data/pet_foster.db";
    let database = Database::new(db_path).expect("Failed to initialize database");
    let state: AppState = Arc::new(database);

    let cors = CorsLayer::new()
        .allow_origin(tower_http::cors::AllowOrigin::list([
            "http://localhost:3005".parse().unwrap(),
            "http://127.0.0.1:3005".parse().unwrap(),
        ]))
        .allow_methods(Any)
        .allow_headers(Any)
        .allow_credentials(true);

    let app = create_router(state)
        .layer(cors)
        .layer(TraceLayer::new_for_http());

    let addr = std::net::SocketAddr::from(([127, 0, 0, 1], 8005));
    tracing::info!("宠物医院寄养申请校验后端服务启动: http://{}", addr);
    tracing::info!("CORS 白名单: http://localhost:3005, http://127.0.0.1:3005");
    tracing::info!("数据库: SQLite -> data/pet_foster.db");

    let listener = tokio::net::TcpListener::bind(addr).await.expect("Failed to bind");
    axum::serve(listener, app)
        .await
        .expect("Failed to start server");
}

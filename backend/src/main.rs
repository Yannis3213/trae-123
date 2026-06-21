mod auth;
mod db;
mod error;
mod handlers;
mod models;

use axum::{
    middleware,
    routing::{get, post, put},
    Router,
};
use tower_http::cors::{AllowHeaders, AllowMethods, AllowOrigin, CorsLayer};

#[tokio::main]
async fn main() {
    let pool = db::init_pool("charging_inspection.db");
    db::init_schema(&pool);

    let cors = CorsLayer::new()
        .allow_origin(AllowOrigin::exact("http://localhost:3004".parse().unwrap()))
        .allow_methods(AllowMethods::any())
        .allow_headers(AllowHeaders::any());

    let auth_routes = Router::new()
        .route("/login", post(auth::login_handler))
        .route("/me", get(auth::me_handler))
        .with_state(pool.clone());

    let protected_routes = Router::new()
        .route("/inspections", get(handlers::list_inspections).post(handlers::create_inspection))
        .route("/inspections/batch", post(handlers::batch_action))
        .route("/inspections/:id", get(handlers::get_inspection))
        .route("/inspections/:id/action", post(handlers::action_inspection))
        .route("/inspections/:id/history", get(handlers::get_inspection_history))
        .route("/inspections/:id/supplements", get(handlers::get_supplements))
        .route("/inspections/:id/supplement", post(handlers::add_supplement))
        .route("/notifications", get(handlers::list_notifications))
        .route("/notifications/:id/read", put(handlers::mark_notification_read))
        .route("/statistics", get(handlers::get_statistics))
        .route("/export", get(handlers::export_inspections))
        .layer(middleware::from_fn(auth::auth_middleware))
        .with_state(pool.clone());

    let app = Router::new()
        .nest("/api/auth", auth_routes)
        .nest("/api", protected_routes)
        .layer(cors);

    let listener = tokio::net::TcpListener::bind("0.0.0.0:8004").await.unwrap();
    println!("Server running on http://0.0.0.0:8004");
    axum::serve(listener, app).await.unwrap();
}

mod db;
mod models;
mod handlers;
mod utils;
mod middleware;

use axum::{routing::{get, post, put, delete}, Router};
use std::net::SocketAddr;
use tower_http::cors::{CorsLayer, AllowOrigin, AllowMethods, AllowHeaders};
use axum::http::HeaderValue;

use handlers::auth;
use handlers::appointments;
use handlers::plans;
use handlers::records;
use handlers::attachments;
use handlers::logs;

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    let pool = db::init::init_database().await?;

    let cors = CorsLayer::new()
        .allow_origin(AllowOrigin::exact(HeaderValue::from_static("http://localhost:3007")))
        .allow_methods(AllowMethods::any())
        .allow_headers(AllowHeaders::any());

    let api_router = Router::new()
        .route("/auth/login", post(auth::login))
        .route("/auth/users", get(auth::list_users))

        .route("/appointments", get(appointments::list_appointments))
        .route("/appointments", post(appointments::create_appointment))
        .route("/appointments/batch", post(appointments::batch_process))
        .route("/appointments/:id", get(appointments::get_appointment))
        .route("/appointments/:id", put(appointments::update_appointment))
        .route("/appointments/:id/approve", post(appointments::approve_appointment))
        .route("/appointments/:id/sync", post(appointments::sync_appointment))
        .route("/appointments/:id/reject", post(appointments::reject_appointment))
        .route("/appointments/:id/audit-note", post(appointments::add_audit_note))
        .route("/appointments/:id/anomaly-cause", post(appointments::add_anomaly_cause))
        .route("/appointments/:id/evidence", put(appointments::update_evidence))

        .route("/plans", get(plans::list_plans))
        .route("/plans", post(plans::create_plan))
        .route("/plans/batch", post(plans::batch_process))
        .route("/plans/:id", get(plans::get_plan))
        .route("/plans/:id", put(plans::update_plan))
        .route("/plans/:id/approve", post(plans::approve_plan))
        .route("/plans/:id/sync", post(plans::sync_plan))
        .route("/plans/:id/reject", post(plans::reject_plan))
        .route("/plans/:id/audit-note", post(plans::add_audit_note))
        .route("/plans/:id/anomaly-cause", post(plans::add_anomaly_cause))
        .route("/plans/:id/evidence", put(plans::update_evidence))

        .route("/records", get(records::list_records))
        .route("/records", post(records::create_record))
        .route("/records/batch", post(records::batch_process))
        .route("/records/:id", get(records::get_record))
        .route("/records/:id", put(records::update_record))
        .route("/records/:id/approve", post(records::approve_record))
        .route("/records/:id/sync", post(records::sync_record))
        .route("/records/:id/reject", post(records::reject_record))
        .route("/records/:id/audit-note", post(records::add_audit_note))
        .route("/records/:id/anomaly-cause", post(records::add_anomaly_cause))
        .route("/records/:id/evidence", put(records::update_evidence))

        .route("/attachments/:business_type/:business_id", get(attachments::list_attachments))
        .route("/attachments", post(attachments::create_attachment))
        .route("/attachments/:id", delete(attachments::delete_attachment))

        .route("/logs/:business_type/:business_id", get(logs::get_logs));

    let app = Router::new()
        .route("/", get(root))
        .nest("/api", api_router)
        .with_state(pool)
        .layer(cors);

    let addr = SocketAddr::from(([127, 0, 0, 1], 8007));
    println!("Server running on http://{}", addr);

    let listener = tokio::net::TcpListener::bind(addr).await?;
    axum::serve(listener, app).await?;

    Ok(())
}

async fn root() -> &'static str {
    "消防演练管理系统 API Server v1.0"
}

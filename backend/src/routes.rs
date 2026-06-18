use crate::db::DbPool;
use crate::handlers::*;
use axum::routing::{get, post};
use axum::Router;

pub fn api_routes() -> Router<DbPool> {
    Router::new()
        .route("/auth/login", post(login))
        .route("/auth/me", get(me))
        .route("/inspections", get(list_inspections).post(create_inspection))
        .route(
            "/inspections/:id",
            get(get_inspection).put(update_inspection),
        )
        .route(
            "/inspections/:id/transition",
            post(transition_status),
        )
        .route(
            "/inspections/:id/audit-logs",
            get(list_audit_logs),
        )
        .route("/statistics", get(get_statistics))
}

use crate::auth::{AppState, AuthUser};
use crate::error::AppError;
use crate::models::StatsOverview;
use axum::extract::State;
use axum::Json;
use chrono::Utc;

pub async fn overview(
    State(state): State<AppState>,
    auth: AuthUser,
) -> Result<Json<StatsOverview>, AppError> {
    let conn = state.db.lock().unwrap();

    let total_orders: i32 = conn
        .query_row("SELECT COUNT(*) FROM spare_part_orders", [], |row| row.get(0))
        .unwrap_or(0);

    let pending_count: i32 = conn
        .query_row("SELECT COUNT(*) FROM spare_part_orders WHERE status = '待派发'", [], |row| row.get(0))
        .unwrap_or(0);

    let processing_count: i32 = conn
        .query_row("SELECT COUNT(*) FROM spare_part_orders WHERE status = '处理中'", [], |row| row.get(0))
        .unwrap_or(0);

    let closed_count: i32 = conn
        .query_row("SELECT COUNT(*) FROM spare_part_orders WHERE status = '已关闭'", [], |row| row.get(0))
        .unwrap_or(0);

    let normal_type_count: i32 = conn
        .query_row("SELECT COUNT(*) FROM spare_part_orders WHERE order_type = '正常'", [], |row| row.get(0))
        .unwrap_or(0);

    let shortage_type_count: i32 = conn
        .query_row("SELECT COUNT(*) FROM spare_part_orders WHERE order_type = '缺料'", [], |row| row.get(0))
        .unwrap_or(0);

    let overdue_type_count: i32 = conn
        .query_row("SELECT COUNT(*) FROM spare_part_orders WHERE order_type = '逾期'", [], |row| row.get(0))
        .unwrap_or(0);

    let return_type_count: i32 = conn
        .query_row("SELECT COUNT(*) FROM spare_part_orders WHERE order_type = '退回'", [], |row| row.get(0))
        .unwrap_or(0);

    let now_str = Utc::now().naive_utc().to_string();
    let overdue_count: i32 = conn
        .query_row(
            "SELECT COUNT(*) FROM spare_part_orders WHERE deadline < ?1 AND status != '已关闭'",
            [&now_str],
            |row| row.get(0),
        )
        .unwrap_or(0);

    let my_pending: i32 = conn
        .query_row(
            "SELECT COUNT(*) FROM spare_part_orders WHERE current_handler_id = ?1 AND status = '待派发'",
            [auth.user_id],
            |row| row.get(0),
        )
        .unwrap_or(0);

    let my_processing: i32 = conn
        .query_row(
            "SELECT COUNT(*) FROM spare_part_orders WHERE current_handler_id = ?1 AND status = '处理中'",
            [auth.user_id],
            |row| row.get(0),
        )
        .unwrap_or(0);

    Ok(Json(StatsOverview {
        total_orders,
        pending_count,
        processing_count,
        closed_count,
        normal_type_count,
        shortage_type_count,
        overdue_type_count,
        return_type_count,
        overdue_count,
        my_pending,
        my_processing,
    }))
}

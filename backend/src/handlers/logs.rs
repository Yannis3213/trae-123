use axum::{
    extract::{Path, State},
    Json,
};
use crate::db::DbPool;
use crate::models::{ProcessingLog, BusinessType};
use crate::utils::ApiResponse;

pub async fn get_logs(
    Path((business_type, business_id)): Path<(String, String)>,
    State(pool): State<DbPool>,
) -> Json<ApiResponse<Vec<ProcessingLog>>> {
    let conn = pool.lock().await;

    let valid_type = BusinessType::from_str(&business_type);
    if valid_type.is_none() {
        return Json(ApiResponse::error(400, "无效的业务类型"));
    }

    let mut stmt = match conn.prepare(
        "SELECT id, business_type, business_id, action, operator_id, old_status, new_status, remark, created_at FROM processing_logs WHERE business_type = ?1 AND business_id = ?2 ORDER BY created_at DESC"
    ) {
        Ok(s) => s,
        Err(e) => return Json(ApiResponse::error(500, &format!("数据库错误: {}", e))),
    };

    let rows = match stmt.query_map([&business_type, &business_id], |row| {
        Ok(ProcessingLog {
            id: row.get(0)?,
            business_type: row.get(1)?,
            business_id: row.get(2)?,
            action: row.get(3)?,
            operator_id: row.get(4)?,
            old_status: row.get(5)?,
            new_status: row.get(6)?,
            remark: row.get(7)?,
            created_at: row.get(8)?,
        })
    }) {
        Ok(r) => r,
        Err(e) => return Json(ApiResponse::error(500, &format!("数据库错误: {}", e))),
    };

    let mut logs = Vec::new();
    for row in rows {
        match row {
            Ok(l) => logs.push(l),
            Err(e) => return Json(ApiResponse::error(500, &format!("数据库错误: {}", e))),
        }
    }

    Json(ApiResponse::success(logs))
}

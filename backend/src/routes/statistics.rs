use rocket::serde::json::Json;
use rocket::{get, State};
use std::collections::HashMap;
use std::sync::Mutex;

use crate::auth;
use crate::models;

#[get("/statistics")]
pub fn statistics(
    _user: auth::AuthUser,
    conn: &State<Mutex<rusqlite::Connection>>,
) -> Result<Json<models::StatisticsResponse>, (rocket::http::Status, String)> {
    let lock = conn.lock().expect("DB lock failed");

    let total: i64 = lock
        .query_row("SELECT COUNT(*) FROM complaints", [], |row| row.get(0))
        .unwrap_or(0);

    let mut by_status: HashMap<String, i64> = HashMap::new();
    let statuses = [
        "draft",
        "submitted",
        "under_review",
        "reviewed",
        "under_archive",
        "archived",
        "returned",
    ];
    for s in &statuses {
        let count: i64 = lock
            .query_row(
                "SELECT COUNT(*) FROM complaints WHERE status = ?1",
                [s],
                |row| row.get(0),
            )
            .unwrap_or(0);
        by_status.insert(s.to_string(), count);
    }

    let overdue_count: i64 = lock
        .query_row(
            "SELECT COUNT(*) FROM complaints WHERE deadline IS NOT NULL AND deadline < date('now') AND status NOT IN ('archived')",
            [],
            |row| row.get(0),
        )
        .unwrap_or(0);

    let archived_count: i64 = lock
        .query_row(
            "SELECT COUNT(*) FROM complaints WHERE status = 'archived'",
            [],
            |row| row.get(0),
        )
        .unwrap_or(0);

    let return_rate = if total > 0 {
        let returned_count: i64 = lock
            .query_row(
                "SELECT COUNT(*) FROM complaints WHERE status = 'returned'",
                [],
                |row| row.get(0),
            )
            .unwrap_or(0);
        (returned_count as f64) / (total as f64) * 100.0
    } else {
        0.0
    };

    let mut failure_reasons: Vec<models::FailureReasonItem> = Vec::new();
    {
        let mut stmt = lock
            .prepare(
                "SELECT opinion, COUNT(*) as cnt FROM audit_trail WHERE action = 'reject' AND opinion IS NOT NULL AND opinion != '' GROUP BY opinion ORDER BY cnt DESC",
            )
            .map_err(|e| (rocket::http::Status::InternalServerError, e.to_string()))?;
        let rows = stmt
            .query_map([], |row| {
                Ok(models::FailureReasonItem {
                    reason: row.get(0)?,
                    count: row.get(1)?,
                })
            })
            .map_err(|e| (rocket::http::Status::InternalServerError, e.to_string()))?;
        for r in rows {
            if let Ok(item) = r {
                failure_reasons.push(item);
            }
        }
    }

    let mut blocked_counts: HashMap<String, i64> = HashMap::new();
    {
        let mut stmt = lock
            .prepare(
                "SELECT action, COUNT(*) as cnt FROM audit_trail WHERE action LIKE '%_blocked' OR action = 'overdue_blocked' GROUP BY action ORDER BY cnt DESC",
            )
            .map_err(|e| (rocket::http::Status::InternalServerError, e.to_string()))?;
        let rows = stmt
            .query_map([], |row| {
                Ok((row.get::<_, String>(0)?, row.get::<_, i64>(1)?))
            })
            .map_err(|e| (rocket::http::Status::InternalServerError, e.to_string()))?;
        for r in rows {
            if let Ok((action, cnt)) = r {
                blocked_counts.insert(action, cnt);
            }
        }
    }

    let attachment_total: i64 = lock
        .query_row("SELECT COUNT(*) FROM attachments", [], |row| row.get(0))
        .unwrap_or(0);

    let attachment_total_size: i64 = lock
        .query_row(
            "SELECT COALESCE(SUM(file_size), 0) FROM attachments",
            [],
            |row| row.get(0),
        )
        .unwrap_or(0);

    let mut attachment_by_category: HashMap<String, i64> = HashMap::new();
    let categories = ["handling", "compensation", "visit"];
    for cat in &categories {
        let count: i64 = lock
            .query_row(
                "SELECT COUNT(*) FROM attachments WHERE category = ?1",
                [cat],
                |row| row.get(0),
            )
            .unwrap_or(0);
        attachment_by_category.insert(cat.to_string(), count);
    }

    Ok(Json(models::StatisticsResponse {
        total,
        by_status,
        overdue_count,
        return_rate,
        failure_reasons,
        blocked_counts,
        attachment_stats: models::AttachmentStats {
            total: attachment_total,
            total_size: attachment_total_size,
            by_category: attachment_by_category,
        },
    }))
}

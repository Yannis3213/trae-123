use crate::models::{DashboardStatistics, UserRole};
use crate::utils::{AppError, AppResult, Claims};
use chrono::{Duration, Utc};
use sqlx::SqlitePool;

pub struct StatisticsService;

impl StatisticsService {
    pub async fn get_dashboard_stats(
        pool: &SqlitePool,
        claims: &Claims,
    ) -> AppResult<DashboardStatistics> {
        let mut base_sql = "SELECT COUNT(*) FROM replenishment_orders".to_string();
        let mut conditions: Vec<String> = Vec::new();

        match claims.role {
            UserRole::Clerk => {
                conditions.push(format!("created_by = {}", claims.user_id));
            }
            _ => {}
        }

        let where_clause = if conditions.is_empty() {
            String::new()
        } else {
            format!(" WHERE {}", conditions.join(" AND "))
        };

        let total_orders: i64 = sqlx::query_scalar(&format!("{} {}", base_sql, where_clause))
            .fetch_one(pool)
            .await?;

        let status_conditions = |status: &str| -> String {
            let mut conds = conditions.clone();
            conds.push(format!("status = '{}'", status));
            if conds.is_empty() {
                String::new()
            } else {
                format!(" WHERE {}", conds.join(" AND "))
            }
        };

        let draft_count: i64 = sqlx::query_scalar(&format!("{} {}", base_sql, status_conditions("draft")))
            .fetch_one(pool)
            .await?;

        let submitted_count: i64 = sqlx::query_scalar(&format!("{} {}", base_sql, status_conditions("submitted")))
            .fetch_one(pool)
            .await?;

        let approved_count: i64 = sqlx::query_scalar(&format!("{} {}", base_sql, status_conditions("approved")))
            .fetch_one(pool)
            .await?;

        let archived_count: i64 = sqlx::query_scalar(&format!("{} {}", base_sql, status_conditions("archived")))
            .fetch_one(pool)
            .await?;

        let returned_count: i64 = sqlx::query_scalar(&format!("{} {}", base_sql, status_conditions("returned")))
            .fetch_one(pool)
            .await?;

        let pending_review_count: i64 = sqlx::query_scalar(
            &format!("{} WHERE status IN ('approved')", base_sql)
        )
        .fetch_one(pool)
        .await?;

        let today = Utc::now().date_naive();
        let today_str = today.format("%Y-%m-%d").to_string();
        let mut today_conds = conditions.clone();
        today_conds.push(format!("DATE(created_at) = '{}'", today_str));
        let today_where = if today_conds.is_empty() {
            "".to_string()
        } else {
            format!(" WHERE {}", today_conds.join(" AND "))
        };

        let today_import_count: i64 = sqlx::query_scalar(&format!("{} {}", base_sql, today_where))
            .fetch_one(pool)
            .await?;

        Ok(DashboardStatistics {
            total_orders,
            draft_count,
            submitted_count,
            approved_count,
            archived_count,
            returned_count,
            pending_review_count,
            today_import_count,
        })
    }
}

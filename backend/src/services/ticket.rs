use sqlx::SqlitePool;
use uuid::Uuid;

use crate::models::*;
use crate::db;

pub async fn validate_status_transition(
    pool: &SqlitePool,
    ticket_id: &Uuid,
    target_status: &str,
    user_id: &Uuid,
    user_role: &str,
) -> Result<(), String> {
    let ticket = match db::get_ticket_by_id(pool, ticket_id).await {
        Ok(Some(t)) => t,
        Ok(None) => return Err("工单不存在".to_string()),
        Err(e) => return Err(format!("数据库错误: {}", e)),
    };

    match (ticket.status.as_str(), target_status) {
        (STATUS_PENDING_DISPATCH, STATUS_PROCESSING) => {
            if user_role != ROLE_DISPATCH && user_role != ROLE_SUPERVISOR && user_role != ROLE_REGISTRAR {
                return Err("无权限派单，仅派单客服、审核主管和投诉登记员可派单".to_string());
            }
        }
        (STATUS_RETURNED, STATUS_PROCESSING) => {
            if user_role != ROLE_DISPATCH && user_role != ROLE_SUPERVISOR {
                return Err("无权限重新派单".to_string());
            }
        }
        (STATUS_PROCESSING, STATUS_CLOSED) => {
            if user_role != ROLE_CITY_MANAGER && user_role != ROLE_REVIEWER && user_role != ROLE_SUPERVISOR {
                return Err("无权限关闭工单".to_string());
            }
        }
        (STATUS_PROCESSING, STATUS_RETURNED) => {
            if user_role != ROLE_INSPECTOR && user_role != ROLE_SUPERVISOR && user_role != ROLE_REVIEWER && user_role != ROLE_CITY_MANAGER {
                return Err("无权限退回工单".to_string());
            }
        }
        (STATUS_CLOSED, STATUS_PROCESSING) => {
            if user_role != ROLE_REVIEWER && user_role != ROLE_SUPERVISOR && user_role != ROLE_CITY_MANAGER {
                return Err("无权限重开工单".to_string());
            }
        }
        _ => {
            return Err(format!(
                "不支持从「{}」流转到「{}」",
                status_name(&ticket.status),
                status_name(target_status)
            ));
        }
    }

    Ok(())
}

pub async fn check_required_evidence(
    pool: &SqlitePool,
    ticket_id: &Uuid,
    action: &str,
) -> Result<Vec<String>, String> {
    let mut missing: Vec<String> = Vec::new();

    match action {
        "inspect" => {
            let has = db::has_evidence_type(pool, ticket_id, EVIDENCE_TYPE_COMPLAINT).await
                .map_err(|e| format!("数据库错误: {}", e))?;
            if !has {
                missing.push(EVIDENCE_TYPE_COMPLAINT.to_string());
            }
        }
        "close" => {
            let has = db::has_evidence_type(pool, ticket_id, EVIDENCE_TYPE_RESOLUTION).await
                .map_err(|e| format!("数据库错误: {}", e))?;
            if !has {
                missing.push(EVIDENCE_TYPE_RESOLUTION.to_string());
            }
        }
        _ => {}
    }

    Ok(missing)
}

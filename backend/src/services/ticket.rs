use sqlx::SqlitePool;
use uuid::Uuid;

use crate::models::*;
use crate::db;

pub async fn validate_dispatch(
    pool: &SqlitePool,
    ticket_id: &Uuid,
    handler_id: &Uuid,
    user_id: &Uuid,
    user_role: &str,
    version: i32,
) -> Result<(), String> {
    let ticket = match db::get_ticket_by_id(pool, ticket_id).await {
        Ok(Some(t)) => t,
        Ok(None) => return Err("工单不存在".to_string()),
        Err(e) => return Err(format!("数据库错误: {}", e)),
    };

    if ticket.version != version {
        return Err(format!(
            "版本冲突：当前版本为 v{}，您提交的是 v{}，请刷新后重试",
            ticket.version, version
        ));
    }

    if ticket.status != STATUS_PENDING_DISPATCH && ticket.status != STATUS_RETURNED {
        return Err(format!(
            "工单状态「{}」不允许派单，仅「待派发」或「退回补正」状态可派单",
            ticket.status_name
        ));
    }

    if user_role != ROLE_DISPATCH && user_role != ROLE_SUPERVISOR {
        return Err("无权限派单，仅派单客服和投诉审核主管可派单".to_string());
    }

    let handler = match db::get_user_by_id(pool, handler_id).await {
        Ok(Some(u)) => u,
        Ok(None) => return Err("处理人不存在".to_string()),
        Err(e) => return Err(format!("数据库错误: {}", e)),
    };

    if handler.role != ROLE_INSPECTOR {
        return Err("派单处理人必须是服务督导".to_string());
    }

    Ok(())
}

pub async fn validate_inspector_process(
    pool: &SqlitePool,
    ticket_id: &Uuid,
    user_id: &Uuid,
    user_role: &str,
    version: i32,
) -> Result<(), String> {
    let ticket = match db::get_ticket_by_id(pool, ticket_id).await {
        Ok(Some(t)) => t,
        Ok(None) => return Err("工单不存在".to_string()),
        Err(e) => return Err(format!("数据库错误: {}", e)),
    };

    if ticket.version != version {
        return Err(format!(
            "版本冲突：当前版本为 v{}，您提交的是 v{}，请刷新后重试",
            ticket.version, version
        ));
    }

    if ticket.status != STATUS_PROCESSING {
        return Err(format!(
            "工单状态「{}」不允许处理，仅「处理中」状态可操作",
            ticket.status_name
        ));
    }

    if user_role != ROLE_INSPECTOR {
        return Err("无权限处理，仅服务督导可核查处理".to_string());
    }

    if ticket.current_handler.map(|h| h.to_string()) != Some(user_id.to_string()) {
        return Err("您不是当前处理人，无权处理此工单".to_string());
    }

    Ok(())
}

pub async fn validate_return(
    pool: &SqlitePool,
    ticket_id: &Uuid,
    user_id: &Uuid,
    user_role: &str,
    version: i32,
) -> Result<(String, String), String> {
    let ticket = match db::get_ticket_by_id(pool, ticket_id).await {
        Ok(Some(t)) => t,
        Ok(None) => return Err("工单不存在".to_string()),
        Err(e) => return Err(format!("数据库错误: {}", e)),
    };

    if ticket.version != version {
        return Err(format!(
            "版本冲突：当前版本为 v{}，您提交的是 v{}，请刷新后重试",
            ticket.version, version
        ));
    }

    if ticket.status != STATUS_PROCESSING {
        return Err(format!(
            "工单状态「{}」不允许退回，仅「处理中」状态可退回补正",
            ticket.status_name
        ));
    }

    let (return_to_role, return_to_role_name) = if user_role == ROLE_INSPECTOR {
        if ticket.current_handler.map(|h| h.to_string()) != Some(user_id.to_string()) {
            return Err("您不是当前处理人，无权退回此工单".to_string());
        }
        (ROLE_REGISTRAR.to_string(), "投诉登记员".to_string())
    } else if user_role == ROLE_CITY_MANAGER {
        (ROLE_INSPECTOR.to_string(), "服务督导".to_string())
    } else if user_role == ROLE_REVIEWER {
        (ROLE_CITY_MANAGER.to_string(), "城市经理".to_string())
    } else if user_role == ROLE_SUPERVISOR {
        match ticket.processing_stage.as_deref() {
            Some(STAGE_INSPECTION) => (ROLE_INSPECTOR.to_string(), "服务督导".to_string()),
            Some(STAGE_CITY_MANAGER_CONFIRM) => (ROLE_CITY_MANAGER.to_string(), "城市经理".to_string()),
            _ => (ROLE_REGISTRAR.to_string(), "投诉登记员".to_string()),
        }
    } else {
        return Err("无权限退回工单".to_string());
    };

    Ok((return_to_role, return_to_role_name))
}

pub async fn validate_city_manager_confirm(
    pool: &SqlitePool,
    ticket_id: &Uuid,
    user_id: &Uuid,
    user_role: &str,
    version: i32,
) -> Result<(), String> {
    let ticket = match db::get_ticket_by_id(pool, ticket_id).await {
        Ok(Some(t)) => t,
        Ok(None) => return Err("工单不存在".to_string()),
        Err(e) => return Err(format!("数据库错误: {}", e)),
    };

    if ticket.version != version {
        return Err(format!(
            "版本冲突：当前版本为 v{}，您提交的是 v{}，请刷新后重试",
            ticket.version, version
        ));
    }

    if ticket.processing_stage.as_deref() != Some(STAGE_CITY_MANAGER_CONFIRM) {
        return Err(format!(
            "工单当前不在「城市经理确认」阶段，当前阶段：{:?}",
            ticket.processing_stage_name
        ));
    }

    if user_role != ROLE_CITY_MANAGER {
        return Err("无权限确认，仅城市经理可确认关闭".to_string());
    }

    let has_resolution = db::has_evidence_type(pool, ticket_id, EVIDENCE_TYPE_RESOLUTION).await
        .map_err(|e| format!("数据库错误: {}", e))?;
    if !has_resolution {
        return Err("缺少办结证明证据，无法确认关闭".to_string());
    }

    let has_processing = db::has_evidence_type(pool, ticket_id, EVIDENCE_TYPE_PROCESSING).await
        .map_err(|e| format!("数据库错误: {}", e))?;
    if !has_processing {
        return Err("缺少处理凭证证据，无法确认关闭".to_string());
    }

    Ok(())
}

pub async fn validate_review(
    pool: &SqlitePool,
    ticket_id: &Uuid,
    user_id: &Uuid,
    user_role: &str,
    version: i32,
    action: &str,
) -> Result<(), String> {
    let ticket = match db::get_ticket_by_id(pool, ticket_id).await {
        Ok(Some(t)) => t,
        Ok(None) => return Err("工单不存在".to_string()),
        Err(e) => return Err(format!("数据库错误: {}", e)),
    };

    if ticket.version != version {
        return Err(format!(
            "版本冲突：当前版本为 v{}，您提交的是 v{}，请刷新后重试",
            ticket.version, version
        ));
    }

    if ticket.status != STATUS_REVIEW {
        return Err(format!(
            "工单状态「{}」不允许复核，仅「复核中」状态可操作",
            ticket.status_name
        ));
    }

    if user_role != ROLE_REVIEWER {
        return Err("无权限复核，仅平台复核负责人可复核归档".to_string());
    }

    if action == "archive" {
        let has_all = check_all_evidence_types(pool, ticket_id).await
            .map_err(|e| format!("数据库错误: {}", e))?;
        if !has_all {
            return Err("证据不完整，无法归档。需包含：投诉材料、核查报告、处理凭证、办结证明".to_string());
        }
    }

    Ok(())
}

pub async fn check_all_evidence_types(
    pool: &SqlitePool,
    ticket_id: &Uuid,
) -> Result<bool, String> {
    let types = vec![
        EVIDENCE_TYPE_COMPLAINT,
        EVIDENCE_TYPE_INSPECTION,
        EVIDENCE_TYPE_PROCESSING,
        EVIDENCE_TYPE_RESOLUTION,
    ];
    for t in types {
        let has = db::has_evidence_type(pool, ticket_id, t).await
            .map_err(|e| e.to_string())?;
        if !has {
            return Ok(false);
        }
    }
    Ok(true)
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
        "submit_to_city_manager" => {
            let has = db::has_evidence_type(pool, ticket_id, EVIDENCE_TYPE_INSPECTION).await
                .map_err(|e| format!("数据库错误: {}", e))?;
            if !has {
                missing.push(EVIDENCE_TYPE_INSPECTION.to_string());
            }
            let has2 = db::has_evidence_type(pool, ticket_id, EVIDENCE_TYPE_PROCESSING).await
                .map_err(|e| format!("数据库错误: {}", e))?;
            if !has2 {
                missing.push(EVIDENCE_TYPE_PROCESSING.to_string());
            }
        }
        "city_manager_confirm" | "close" => {
            let has = db::has_evidence_type(pool, ticket_id, EVIDENCE_TYPE_RESOLUTION).await
                .map_err(|e| format!("数据库错误: {}", e))?;
            if !has {
                missing.push(EVIDENCE_TYPE_RESOLUTION.to_string());
            }
            let has2 = db::has_evidence_type(pool, ticket_id, EVIDENCE_TYPE_PROCESSING).await
                .map_err(|e| format!("数据库错误: {}", e))?;
            if !has2 {
                missing.push(EVIDENCE_TYPE_PROCESSING.to_string());
            }
        }
        "review_archive" => {
            let types = vec![
                EVIDENCE_TYPE_COMPLAINT,
                EVIDENCE_TYPE_INSPECTION,
                EVIDENCE_TYPE_PROCESSING,
                EVIDENCE_TYPE_RESOLUTION,
            ];
            for t in types {
                let has = db::has_evidence_type(pool, ticket_id, t).await
                    .map_err(|e| format!("数据库错误: {}", e))?;
                if !has {
                    missing.push(t.to_string());
                }
            }
        }
        _ => {}
    }

    Ok(missing)
}

pub fn next_stage_after_inspection() -> (&'static str, &'static str) {
    (STAGE_CITY_MANAGER_CONFIRM, "城市经理确认")
}

pub fn stage_after_dispatch() -> (&'static str, &'static str) {
    (STAGE_INSPECTION, "督导核查")
}

pub fn stage_after_city_manager_confirm() -> (&'static str, &'static str) {
    (STAGE_REVIEW, "复核归档")
}

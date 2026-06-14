use crate::errors::ApiError;
use crate::models::{
    ROLE_CLERK, ROLE_REVIEWER, ROLE_SUPERVISOR, STATUS_OVERDUE, STATUS_PENDING, STATUS_RETURNED,
    STATUS_TRANSFERRED, STATUS_VISITED,
};

pub fn can_create_material(role: &str) -> Result<(), ApiError> {
    if role != ROLE_CLERK {
        return Err(ApiError::unauthorized("只有诉讼材料登记员可以创建材料单"));
    }
    Ok(())
}

pub fn can_view_list(_role: &str) -> Result<(), ApiError> {
    Ok(())
}

pub fn can_view_detail(_role: &str) -> Result<(), ApiError> {
    Ok(())
}

pub fn can_assign(role: &str) -> Result<(), ApiError> {
    if role != ROLE_CLERK {
        return Err(ApiError::unauthorized("只有诉讼材料登记员可以分派材料单"));
    }
    Ok(())
}

pub fn can_transfer(role: &str) -> Result<(), ApiError> {
    if role != ROLE_SUPERVISOR {
        return Err(ApiError::unauthorized("只有诉讼材料审核主管可以办理转办"));
    }
    Ok(())
}

pub fn can_return(role: &str) -> Result<(), ApiError> {
    if role != ROLE_SUPERVISOR && role != ROLE_REVIEWER {
        return Err(ApiError::unauthorized("只有审核主管或复核负责人可以退回补正"));
    }
    Ok(())
}

pub fn can_review(role: &str) -> Result<(), ApiError> {
    if role != ROLE_REVIEWER {
        return Err(ApiError::unauthorized("只有法务服务中心复核负责人可以复核归档"));
    }
    Ok(())
}

pub fn can_supplement(role: &str) -> Result<(), ApiError> {
    if role != ROLE_CLERK {
        return Err(ApiError::unauthorized("只有诉讼材料登记员可以补正材料单"));
    }
    Ok(())
}

pub fn can_update_evidence(role: &str) -> Result<(), ApiError> {
    if role != ROLE_SUPERVISOR && role != ROLE_CLERK {
        return Err(ApiError::unauthorized("只有登记员或审核主管可以更新证据清单"));
    }
    Ok(())
}

pub fn can_upload_attachment(role: &str) -> Result<(), ApiError> {
    if role != ROLE_CLERK && role != ROLE_SUPERVISOR {
        return Err(ApiError::unauthorized("只有登记员或审核主管可以上传附件"));
    }
    Ok(())
}

pub fn can_batch_import(role: &str) -> Result<(), ApiError> {
    if role != ROLE_CLERK {
        return Err(ApiError::unauthorized("只有诉讼材料登记员可以批量导入"));
    }
    Ok(())
}

pub fn can_batch_process(role: &str, action: &str) -> Result<(), ApiError> {
    match role {
        ROLE_CLERK => {
            if action != "assign" && action != "supplement" {
                return Err(ApiError::unauthorized(format!(
                    "诉讼材料登记员只能批量分派(assign)或补正(supplement)，不支持: {}",
                    action
                )));
            }
        }
        ROLE_SUPERVISOR => {
            if action != "transfer" && action != "return" {
                return Err(ApiError::unauthorized(format!(
                    "诉讼材料审核主管只能批量转办(transfer)或退回(return)，不支持: {}",
                    action
                )));
            }
        }
        ROLE_REVIEWER => {
            if action != "review" && action != "return" {
                return Err(ApiError::unauthorized(format!(
                    "法务服务中心复核负责人只能批量复核(review)或退回(return)，不支持: {}",
                    action
                )));
            }
        }
        _ => {
            return Err(ApiError::unauthorized("没有批量处理权限"));
        }
    }
    Ok(())
}

pub fn check_status_transition(from: &str, to: &str) -> Result<(), ApiError> {
    let valid = match (from, to) {
        (STATUS_PENDING, STATUS_TRANSFERRED) => true,
        (STATUS_PENDING, STATUS_RETURNED) => true,
        (STATUS_PENDING, STATUS_OVERDUE) => true,
        (STATUS_TRANSFERRED, STATUS_VISITED) => true,
        (STATUS_TRANSFERRED, STATUS_RETURNED) => true,
        (STATUS_TRANSFERRED, STATUS_OVERDUE) => true,
        (STATUS_RETURNED, STATUS_PENDING) => true,
        (STATUS_RETURNED, STATUS_OVERDUE) => true,
        _ => false,
    };
    if !valid {
        return Err(ApiError::status_conflict(format!(
            "状态流转不合法: {} -> {}",
            from, to
        )));
    }
    Ok(())
}

pub fn validate_version(current: i32, request_version: i32) -> Result<(), ApiError> {
    if current != request_version {
        return Err(ApiError::version_expired(format!(
            "版本冲突: 当前版本={}, 请求版本={}, 请刷新后重试",
            current, request_version
        )));
    }
    Ok(())
}

pub fn validate_handler(
    current_handler: Option<i64>,
    user_id: i64,
    role: &str,
) -> Result<(), ApiError> {
    if role == ROLE_CLERK || role == ROLE_REVIEWER {
        return Ok(());
    }
    if role == ROLE_SUPERVISOR {
        if let Some(h) = current_handler {
            if h != user_id {
                return Err(ApiError::handler_mismatch(
                    "您不是当前处理人，无法执行此操作",
                ));
            }
        }
    }
    Ok(())
}

use crate::models::{Role, TaskStatus};

#[derive(Debug, Clone, Copy)]
pub struct StateTransition {
    pub from: TaskStatus,
    pub to: TaskStatus,
    pub action: &'static str,
    pub allowed_roles: &'static [Role],
    pub requires_complete_material: bool,
}

pub static ALLOWED_TRANSITIONS: &[StateTransition] = &[
    StateTransition {
        from: TaskStatus::Draft,
        to: TaskStatus::PendingVerification,
        action: "提交核验",
        allowed_roles: &[Role::RenewalRegistrar],
        requires_complete_material: false,
    },
    StateTransition {
        from: TaskStatus::PendingVerification,
        to: TaskStatus::Verified,
        action: "核验通过",
        allowed_roles: &[Role::RenewalAuditor],
        requires_complete_material: true,
    },
    StateTransition {
        from: TaskStatus::PendingVerification,
        to: TaskStatus::VerificationFailed,
        action: "核验失败",
        allowed_roles: &[Role::RenewalAuditor],
        requires_complete_material: false,
    },
    StateTransition {
        from: TaskStatus::VerificationFailed,
        to: TaskStatus::PendingVerification,
        action: "补正后重提",
        allowed_roles: &[Role::RenewalRegistrar],
        requires_complete_material: false,
    },
    StateTransition {
        from: TaskStatus::Verified,
        to: TaskStatus::PendingReview,
        action: "提交复核",
        allowed_roles: &[Role::RenewalAuditor],
        requires_complete_material: true,
    },
    StateTransition {
        from: TaskStatus::PendingReview,
        to: TaskStatus::Archived,
        action: "复核归档",
        allowed_roles: &[Role::CsReviewLead],
        requires_complete_material: true,
    },
    StateTransition {
        from: TaskStatus::PendingReview,
        to: TaskStatus::ReviewFailed,
        action: "复核退回",
        allowed_roles: &[Role::CsReviewLead],
        requires_complete_material: false,
    },
    StateTransition {
        from: TaskStatus::ReviewFailed,
        to: TaskStatus::PendingReview,
        action: "补正后重提复核",
        allowed_roles: &[Role::RenewalAuditor],
        requires_complete_material: true,
    },
];

pub fn allowed_transitions() -> &'static [StateTransition] {
    ALLOWED_TRANSITIONS
}

pub fn find_transition(
    from: &TaskStatus,
    action: &str,
    role: &Role,
) -> Option<&'static StateTransition> {
    ALLOWED_TRANSITIONS.iter().find(|t| {
        &t.from == from
            && t.action == action
            && t.allowed_roles.contains(role)
    })
}

pub fn can_perform_action(
    current_status: &TaskStatus,
    action: &str,
    role: &Role,
    material_complete: bool,
) -> Result<(), String> {
    let transition = find_transition(current_status, action, role)
        .ok_or_else(|| format!("当前角色无权对状态为「{}」的任务执行「{}」操作", current_status.display_name(), action))?;

    if transition.requires_complete_material && !material_complete {
        return Err("材料不完整：请确保已填写续费风险、跟进记录和商务确认信息".to_string());
    }

    Ok(())
}

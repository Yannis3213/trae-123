use crate::models::*;
use std::collections::HashMap;

pub struct PermissionCheck {
    pub allowed: bool,
    pub message: String,
}

pub fn role_can_view_queue(role: &str) -> Vec<String> {
    match role {
        ROLE_REGISTRAR => vec![ROLE_REGISTRAR.to_string()],
        ROLE_SUPERVISOR => vec![ROLE_SUPERVISOR.to_string()],
        ROLE_REVIEWER => vec![ROLE_REVIEWER.to_string()],
        ROLE_RECEPTION | ROLE_PHYSICIAN | ROLE_PHARMACY => {
            vec![ROLE_REGISTRAR.to_string(), ROLE_SUPERVISOR.to_string(), ROLE_REVIEWER.to_string()]
        }
        _ => vec![],
    }
}

pub fn role_viewable_statuses(role: &str) -> Vec<String> {
    match role {
        ROLE_REGISTRAR => vec![
            STATUS_DRAFT.into(), STATUS_RETURNED.into(), STATUS_RESUBMITTED.into(),
            STATUS_PENDING_REVIEW.into(), STATUS_PENDING_APPROVAL.into(),
            STATUS_ARCHIVED.into(), STATUS_OVERDUE.into(),
        ],
        ROLE_SUPERVISOR => vec![
            STATUS_PENDING_REVIEW.into(), STATUS_RESUBMITTED.into(),
            STATUS_PENDING_APPROVAL.into(), STATUS_RETURNED.into(),
            STATUS_ARCHIVED.into(), STATUS_OVERDUE.into(),
        ],
        ROLE_REVIEWER => vec![
            STATUS_PENDING_APPROVAL.into(), STATUS_ARCHIVED.into(),
            STATUS_OVERDUE.into(), STATUS_RETURNED.into(), STATUS_RESUBMITTED.into(),
        ],
        ROLE_RECEPTION => vec![STATUS_PENDING_REVIEW.into(), STATUS_RESUBMITTED.into()],
        ROLE_PHYSICIAN => vec![STATUS_PENDING_APPROVAL.into()],
        ROLE_PHARMACY => vec![STATUS_PENDING_REVIEW.into(), STATUS_RESUBMITTED.into(), STATUS_PENDING_APPROVAL.into()],
        _ => vec![],
    }
}

pub fn user_role(user_id: &str) -> Option<String> {
    all_users().into_iter().find(|u| u.id == user_id).map(|u| u.role)
}

pub fn user_name(user_id: &str) -> String {
    all_users().into_iter().find(|u| u.id == user_id).map(|u| u.name).unwrap_or_else(|| "未知".into())
}

pub fn can_act_on(action: &str, user_role_val: &str, rec_status: &str, rec_resp_role: Option<&str>, rec_handler: Option<&str>, user_id: &str) -> PermissionCheck {
    if user_role_val.is_empty() {
        return PermissionCheck { allowed: false, message: "未指定角色".into() };
    }

    let cross_check = |need_role: &str, rec_status: &str| -> PermissionCheck {
        if user_role_val != need_role {
            return PermissionCheck { allowed: false, message: format!("跨角色拦截：{}需由{}操作", action_label(action), role_name(need_role)) };
        }
        if let Some(hr) = rec_resp_role {
            if hr != need_role {
                return PermissionCheck { allowed: false, message: format!("状态冲突：当前{}不属于{}负责", status_name(rec_status), role_name(need_role)) };
            }
        }
        if let Some(h) = rec_handler {
            if h != user_id {
                return PermissionCheck { allowed: false, message: format!("当前处理人不是你，该记录由{}负责", user_name(h)) };
            }
        }
        PermissionCheck { allowed: true, message: "".into() }
    };

    match action {
        "SUBMIT" => {
            if user_role_val != ROLE_REGISTRAR {
                return PermissionCheck { allowed: false, message: "跨角色拦截：提交需由复诊登记员操作".into() };
            }
            if !matches!(rec_status, STATUS_DRAFT | STATUS_RETURNED) {
                return PermissionCheck { allowed: false, message: format!("状态冲突：{}记录不能提交，仅草稿/已退回可提交", status_name(rec_status)) };
            }
            PermissionCheck { allowed: true, message: "".into() }
        }
        "REVIEW_PASS" => {
            if !matches!(rec_status, STATUS_PENDING_REVIEW | STATUS_RESUBMITTED) {
                return PermissionCheck { allowed: false, message: format!("状态冲突：{}不能执行审核通过", status_name(rec_status)) };
            }
            cross_check(ROLE_SUPERVISOR, rec_status)
        }
        "REVIEW_RETURN" => {
            if !matches!(rec_status, STATUS_PENDING_REVIEW | STATUS_RESUBMITTED) {
                return PermissionCheck { allowed: false, message: format!("状态冲突：{}不能退回", status_name(rec_status)) };
            }
            cross_check(ROLE_SUPERVISOR, rec_status)
        }
        "APPROVE_PASS" | "ARCHIVE" => {
            if rec_status != STATUS_PENDING_APPROVAL {
                return PermissionCheck { allowed: false, message: format!("状态冲突：{}不能复核通过", status_name(rec_status)) };
            }
            cross_check(ROLE_REVIEWER, rec_status)
        }
        "APPROVE_RETURN" => {
            if rec_status != STATUS_PENDING_APPROVAL {
                return PermissionCheck { allowed: false, message: format!("状态冲突：{}不能退回补正", status_name(rec_status)) };
            }
            cross_check(ROLE_REVIEWER, rec_status)
        }
        "RESUBMIT" => {
            if user_role_val != ROLE_REGISTRAR {
                return PermissionCheck { allowed: false, message: "跨角色拦截：重新提交需由复诊登记员操作".into() };
            }
            if rec_status != STATUS_RETURNED {
                return PermissionCheck { allowed: false, message: format!("状态冲突：只有已退回记录可重新提交",) };
            }
            PermissionCheck { allowed: true, message: "".into() }
        }
        "MARK_OVERDUE" => {
            if !matches!(user_role_val, ROLE_SUPERVISOR | ROLE_REVIEWER) {
                return PermissionCheck { allowed: false, message: "标记逾期需审核/复核角色".into() };
            }
            PermissionCheck { allowed: true, message: "".into() }
        }
        "BATCH_OVERDUE_PUSH" => {
            if user_role_val != ROLE_REVIEWER {
                return PermissionCheck { allowed: false, message: "跨角色拦截：批量逾期推进需由中医馆复核负责人（院区主任）操作".into() };
            }
            PermissionCheck { allowed: true, message: "".into() }
        }
        _ => PermissionCheck { allowed: false, message: "未知操作".into() },
    }
}

pub fn action_label(a: &str) -> &str {
    match a {
        "SUBMIT" => "提交",
        "REVIEW_PASS" => "审核通过",
        "REVIEW_RETURN" => "审核退回",
        "APPROVE_PASS" => "复核通过",
        "APPROVE_RETURN" => "复核退回",
        "RESUBMIT" => "重新提交",
        "ARCHIVE" => "归档",
        "MARK_OVERDUE" => "标记逾期",
        "BATCH_OVERDUE_PUSH" => "批量逾期推进",
        "CREATE" => "新建",
        "OVERDUE_PUSH" => "逾期推进",
        _ => a,
    }
}

pub fn status_name(s: &str) -> &str {
    match s {
        STATUS_DRAFT => "待提交",
        STATUS_PENDING_REVIEW => "待审核",
        STATUS_RESUBMITTED => "重新提交",
        STATUS_PENDING_APPROVAL => "待复核",
        STATUS_RETURNED => "已退回",
        STATUS_ARCHIVED => "已归档",
        STATUS_OVERDUE => "已逾期",
        _ => s,
    }
}

pub fn role_name(r: &str) -> String {
    all_roles().into_iter().find(|x| x.key == r).map(|x| x.name).unwrap_or_else(|| r.to_string())
}

pub fn attachment_category_name(c: &str) -> &str {
    match c {
        ATCH_APPOINTMENT => "复诊预约",
        ATCH_COURSE => "疗程记录",
        ATCH_FOLLOWUP_EFFECT => "效果回访",
        ATCH_PRESCRIPTION => "处方笺",
        ATCH_MEDICAL => "病历摘要",
        _ => c,
    }
}

pub fn queue_for_role(role: &str) -> &str {
    match role {
        ROLE_RECEPTION => "复诊预约队列",
        ROLE_PHYSICIAN => "疗程记录队列",
        ROLE_PHARMACY => "药房处方队列",
        _ => "我的待办队列",
    }
}

pub fn required_evidence_for_action(action: &str) -> Vec<&'static str> {
    match action {
        "SUBMIT" | "RESUBMIT" => vec![ATCH_APPOINTMENT, ATCH_COURSE],
        "REVIEW_PASS" => vec![ATCH_APPOINTMENT, ATCH_COURSE, ATCH_PRESCRIPTION],
        "APPROVE_PASS" | "ARCHIVE" => vec![ATCH_APPOINTMENT, ATCH_COURSE, ATCH_PRESCRIPTION, ATCH_FOLLOWUP_EFFECT],
        _ => vec![],
    }
}

pub fn compute_evidence(cats: &[String]) -> EvidenceSummary {
    let has = |c: &str| cats.iter().any(|x| x == c);
    EvidenceSummary {
        has_appointment: has(ATCH_APPOINTMENT),
        appointment_note: if has(ATCH_APPOINTMENT) { "预约材料齐备".into() } else { "缺少复诊预约单".into() },
        has_course: has(ATCH_COURSE),
        course_deadline_ok: has(ATCH_COURSE),
        course_note: if has(ATCH_COURSE) { "疗程记录在有效期".into() } else { "缺少疗程记录".into() },
        has_followup_effect: has(ATCH_FOLLOWUP_EFFECT),
        followup_note: if has(ATCH_FOLLOWUP_EFFECT) { "已完成效果回访".into() } else { "未完成效果回访证据".into() },
        has_prescription: has(ATCH_PRESCRIPTION),
        prescription_note: if has(ATCH_PRESCRIPTION) { "处方已取药确认".into() } else { "药房未确认处方".into() },
    }
}

pub fn warn_for_record(rec: &FollowUpRecord) -> Option<WarnInfo> {
    use chrono::Local;
    let today = Local::now().date_naive();

    if rec.status == STATUS_OVERDUE {
        return Some(WarnInfo {
            level: "OVERDUE".into(),
            label: "已逾期".into(),
            days_left: 0,
            deadline_type: "当前节点".into(),
        });
    }

    let dl_str = rec.approval_deadline.clone().or(rec.review_deadline.clone())?;
    let dl_date = chrono::NaiveDate::parse_from_str(&dl_str, "%Y-%m-%d").ok()?;
    let diff = (dl_date - today).num_days();

    let (level, label) = if diff < 0 {
        ("OVERDUE", "已逾期")
    } else if diff <= 2 {
        ("NEAR", "临期")
    } else {
        ("NORMAL", "正常")
    };

    Some(WarnInfo {
        level: level.into(),
        label: label.into(),
        days_left: diff,
        deadline_type: if rec.approval_deadline.is_some() { "复核截止".into() } else { "审核截止".into() },
    })
}

use rocket::serde::json::Json;
use rocket::{get, State};
use std::sync::Mutex;

use crate::auth;
use crate::db;
use crate::models;

fn is_filled(opt: &Option<String>) -> bool {
    opt.as_ref().map_or(false, |s| !s.is_empty())
}

#[get("/<id>/tri-check")]
pub fn tri_check(
    _user: auth::AuthUser,
    id: i64,
    conn: &State<Mutex<rusqlite::Connection>>,
) -> Result<Json<models::TriCheckResult>, (rocket::http::Status, String)> {
    let lock = conn.lock().expect("DB lock failed");

    let _complaint = db::query_complaint_by_id(&lock, id)
        .ok_or((rocket::http::Status::NotFound, "Complaint not found".to_string()))?;

    let handling = db::query_handling_by_complaint_id(&lock, id);
    let compensation = db::query_compensation_by_complaint_id(&lock, id);
    let return_visit = db::query_return_visit_by_complaint_id(&lock, id);

    let complaint_handling_fields = vec![
        models::CheckField {
            name: "complaint_type".to_string(),
            label: "客诉类型".to_string(),
            filled: handling.as_ref().map_or(false, |h| is_filled(&h.complaint_type)),
        },
        models::CheckField {
            name: "complaint_content".to_string(),
            label: "客诉内容".to_string(),
            filled: handling.as_ref().map_or(false, |h| is_filled(&h.complaint_content)),
        },
        models::CheckField {
            name: "occurrence_date".to_string(),
            label: "发生日期".to_string(),
            filled: handling.as_ref().map_or(false, |h| is_filled(&h.occurrence_date)),
        },
        models::CheckField {
            name: "store_name".to_string(),
            label: "门店名称".to_string(),
            filled: handling.as_ref().map_or(false, |h| is_filled(&h.store_name)),
        },
    ];

    let compensation_registration_fields = vec![
        models::CheckField {
            name: "compensation_type".to_string(),
            label: "补偿类型".to_string(),
            filled: compensation.as_ref().map_or(false, |c| is_filled(&c.compensation_type)),
        },
        models::CheckField {
            name: "compensation_amount".to_string(),
            label: "补偿金额".to_string(),
            filled: compensation.as_ref().map_or(false, |c| c.compensation_amount.is_some()),
        },
        models::CheckField {
            name: "compensation_reason".to_string(),
            label: "补偿原因".to_string(),
            filled: compensation.as_ref().map_or(false, |c| is_filled(&c.compensation_reason)),
        },
    ];

    let return_visit_closure_fields = vec![
        models::CheckField {
            name: "visit_method".to_string(),
            label: "回访方式".to_string(),
            filled: return_visit.as_ref().map_or(false, |r| is_filled(&r.visit_method)),
        },
        models::CheckField {
            name: "visit_result".to_string(),
            label: "回访结果".to_string(),
            filled: return_visit.as_ref().map_or(false, |r| is_filled(&r.visit_result)),
        },
        models::CheckField {
            name: "customer_satisfaction".to_string(),
            label: "顾客满意度".to_string(),
            filled: return_visit.as_ref().map_or(false, |r| is_filled(&r.customer_satisfaction)),
        },
    ];

    let complaint_handling_complete = complaint_handling_fields.iter().all(|f| f.filled);
    let compensation_registration_complete = compensation_registration_fields.iter().all(|f| f.filled);
    let return_visit_closure_complete = return_visit_closure_fields.iter().all(|f| f.filled);

    Ok(Json(models::TriCheckResult {
        complaint_handling: models::TriCheckSection {
            complete: complaint_handling_complete,
            fields: complaint_handling_fields,
        },
        compensation_registration: models::TriCheckSection {
            complete: compensation_registration_complete,
            fields: compensation_registration_fields,
        },
        return_visit_closure: models::TriCheckSection {
            complete: return_visit_closure_complete,
            fields: return_visit_closure_fields,
        },
    }))
}

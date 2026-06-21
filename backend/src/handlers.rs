use axum::{
    extract::{Path, Query, State},
    http::header,
    Json,
};
use rusqlite::params;
use serde::Deserialize;
use std::collections::HashMap;

use crate::auth::AuthUser;
use crate::db::DbPool;
use crate::error::AppError;
use crate::models::*;

#[derive(Debug, Deserialize)]
pub struct ListQuery {
    pub status: Option<String>,
    pub station: Option<String>,
    pub page: Option<i64>,
    pub page_size: Option<i64>,
}

pub async fn list_inspections(
    State(pool): State<DbPool>,
    _auth: AuthUser,
    Query(query): Query<ListQuery>,
) -> Result<Json<InspectionListResponse>, AppError> {
    let conn = pool.get()?;
    let page = query.page.unwrap_or(1).max(1);
    let page_size = query.page_size.unwrap_or(20).max(1);
    let offset = (page - 1) * page_size;

    let mut where_clauses = Vec::new();
    let mut param_values: Vec<Box<dyn rusqlite::types::ToSql>> = Vec::new();

    if let Some(ref status) = query.status {
        where_clauses.push("f.status = ?");
        param_values.push(Box::new(status.clone()));
    }
    if let Some(ref station) = query.station {
        where_clauses.push("f.station_name LIKE ?");
        param_values.push(Box::new(format!("%{}%", station)));
    }

    let where_sql = if where_clauses.is_empty() {
        String::new()
    } else {
        format!("WHERE {}", where_clauses.join(" AND "))
    };

    let count_sql = format!("SELECT COUNT(*) FROM inspection_forms f {}", where_sql);
    let count_params: Vec<&dyn rusqlite::types::ToSql> = param_values.iter().map(|p| p.as_ref()).collect();
    let total: i64 = conn.query_row(&count_sql, count_params.as_slice(), |row| row.get(0))?;

    let data_sql = format!(
        "SELECT f.id, f.form_no, f.station_name, f.pile_id, f.pile_type, f.inspector_id, f.status, f.priority, f.version, f.previous_handler_result, f.review_conclusion, f.anomaly_stop_reason, f.created_at, f.updated_at FROM inspection_forms f {} ORDER BY f.created_at DESC LIMIT ? OFFSET ?",
        where_sql
    );
    let mut all_params: Vec<Box<dyn rusqlite::types::ToSql>> = param_values;
    all_params.push(Box::new(page_size));
    all_params.push(Box::new(offset));
    let data_params: Vec<&dyn rusqlite::types::ToSql> = all_params.iter().map(|p| p.as_ref()).collect();

    let mut stmt = conn.prepare(&data_sql)?;
    let list = stmt
        .query_map(data_params.as_slice(), |row| {
            Ok(InspectionForm {
                id: row.get(0)?,
                form_no: row.get(1)?,
                station_name: row.get(2)?,
                pile_id: row.get(3)?,
                pile_type: row.get(4)?,
                inspector_id: row.get(5)?,
                status: row.get(6)?,
                priority: row.get(7)?,
                version: row.get(8)?,
                previous_handler_result: row.get(9)?,
                review_conclusion: row.get(10)?,
                anomaly_stop_reason: row.get(11)?,
                created_at: row.get(12)?,
                updated_at: row.get(13)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    Ok(Json(InspectionListResponse { list, total }))
}

pub async fn get_inspection(
    State(pool): State<DbPool>,
    _auth: AuthUser,
    Path(id): Path<i64>,
) -> Result<Json<InspectionDetail>, AppError> {
    let conn = pool.get()?;

    let form = conn
        .query_row(
            "SELECT id, form_no, station_name, pile_id, pile_type, inspector_id, status, priority, version, previous_handler_result, review_conclusion, anomaly_stop_reason, created_at, updated_at FROM inspection_forms WHERE id = ?",
            params![id],
            |row| {
                Ok(InspectionForm {
                    id: row.get(0)?,
                    form_no: row.get(1)?,
                    station_name: row.get(2)?,
                    pile_id: row.get(3)?,
                    pile_type: row.get(4)?,
                    inspector_id: row.get(5)?,
                    status: row.get(6)?,
                    priority: row.get(7)?,
                    version: row.get(8)?,
                    previous_handler_result: row.get(9)?,
                    review_conclusion: row.get(10)?,
                    anomaly_stop_reason: row.get(11)?,
                    created_at: row.get(12)?,
                    updated_at: row.get(13)?,
                })
            },
        )
        .map_err(|_| AppError::NotFound("Inspection form not found".to_string()))?;

    let mut stmt = conn.prepare(
        "SELECT id, form_id, item_name, item_category, check_result, check_value, standard_value, is_abnormal, remark, original_item_id, is_supplement, created_at FROM inspection_items WHERE form_id = ? ORDER BY id",
    )?;
    let all_items = stmt
        .query_map(params![id], |row| {
            Ok(InspectionItem {
                id: row.get(0)?,
                form_id: row.get(1)?,
                item_name: row.get(2)?,
                item_category: row.get(3)?,
                check_result: row.get(4)?,
                check_value: row.get(5)?,
                standard_value: row.get(6)?,
                is_abnormal: row.get(7)?,
                remark: row.get(8)?,
                original_item_id: row.get(9)?,
                is_supplement: row.get(10)?,
                created_at: row.get(11)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    let mut original_map: HashMap<i64, InspectionItem> = HashMap::new();
    let mut supplement_map: HashMap<i64, Vec<InspectionItem>> = HashMap::new();

    for item in &all_items {
        if item.is_supplement == 0 {
            original_map.insert(item.id, item.clone());
        } else if let Some(orig_id) = item.original_item_id {
            supplement_map.entry(orig_id).or_default().push(item.clone());
        }
    }

    let mut items = Vec::new();
    let mut sorted_ids: Vec<i64> = original_map.keys().cloned().collect();
    sorted_ids.sort();
    for orig_id in sorted_ids {
        if let Some(original) = original_map.remove(&orig_id) {
            let supps = supplement_map.remove(&orig_id).unwrap_or_default();
            items.push(ItemGroup {
                original,
                supplements: supps,
            });
        }
    }

    let mut stmt = conn.prepare(
        "SELECT id, form_id, item_id, supplement_type, original_value, supplement_value, supplement_reason, operator_id, created_at FROM supplement_records WHERE form_id = ? ORDER BY created_at",
    )?;
    let supplement_rows = stmt
        .query_map(params![id], |row| {
            Ok(SupplementRecord {
                id: row.get(0)?,
                form_id: row.get(1)?,
                item_id: row.get(2)?,
                supplement_type: row.get(3)?,
                original_value: row.get(4)?,
                supplement_value: row.get(5)?,
                supplement_reason: row.get(6)?,
                operator_id: row.get(7)?,
                created_at: row.get(8)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    let supplements: Vec<SupplementPair> = supplement_rows
        .into_iter()
        .map(|rec| SupplementPair {
            original: None,
            supplement: rec,
        })
        .collect();

    let mut stmt = conn.prepare(
        "SELECT id, form_id, from_status, to_status, operator_id, operator_name, action_type, action_remark, created_at FROM form_status_log WHERE form_id = ? ORDER BY created_at",
    )?;
    let status_history = stmt
        .query_map(params![id], |row| {
            Ok(FormStatusLog {
                id: row.get(0)?,
                form_id: row.get(1)?,
                from_status: row.get(2)?,
                to_status: row.get(3)?,
                operator_id: row.get(4)?,
                operator_name: row.get(5)?,
                action_type: row.get(6)?,
                action_remark: row.get(7)?,
                created_at: row.get(8)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    let mut stmt = conn.prepare(
        "SELECT id, form_id, anomaly_type, anomaly_reason, handler_id, handler_result, created_at FROM anomaly_records WHERE form_id = ? ORDER BY created_at",
    )?;
    let anomaly_records = stmt
        .query_map(params![id], |row| {
            Ok(AnomalyRecord {
                id: row.get(0)?,
                form_id: row.get(1)?,
                anomaly_type: row.get(2)?,
                anomaly_reason: row.get(3)?,
                handler_id: row.get(4)?,
                handler_result: row.get(5)?,
                created_at: row.get(6)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    Ok(Json(InspectionDetail {
        form,
        items,
        supplements,
        status_history,
        anomaly_records,
    }))
}

pub async fn create_inspection(
    State(pool): State<DbPool>,
    auth: AuthUser,
    Json(body): Json<CreateInspectionRequest>,
) -> Result<Json<serde_json::Value>, AppError> {
    let conn = pool.get()?;

    if auth.role != "admin" && auth.role != "inspector" {
        return Err(AppError::Forbidden("Only admin or inspector can create inspection forms".to_string()));
    }

    let form_no = format!("INS-{}-{}", chrono::Utc::now().format("%Y%m%d%H%M%S"), uuid::Uuid::new_v4().to_string().split('-').next().unwrap());

    conn.execute(
        "INSERT INTO inspection_forms (form_no, station_name, pile_id, pile_type, inspector_id) VALUES (?, ?, ?, ?, ?)",
        params![form_no, body.station_name, body.pile_id, body.pile_type, body.inspector_id],
    )?;
    let form_id = conn.last_insert_rowid();

    for item in &body.items {
        conn.execute(
            "INSERT INTO inspection_items (form_id, item_name, item_category, standard_value) VALUES (?, ?, ?, ?)",
            params![form_id, item.item_name, item.item_category, item.standard_value],
        )?;
    }

    let form = conn.query_row(
        "SELECT id, form_no, station_name, pile_id, pile_type, inspector_id, status, priority, version, previous_handler_result, review_conclusion, anomaly_stop_reason, created_at, updated_at FROM inspection_forms WHERE id = ?",
        params![form_id],
        |row| {
            Ok(InspectionForm {
                id: row.get(0)?,
                form_no: row.get(1)?,
                station_name: row.get(2)?,
                pile_id: row.get(3)?,
                pile_type: row.get(4)?,
                inspector_id: row.get(5)?,
                status: row.get(6)?,
                priority: row.get(7)?,
                version: row.get(8)?,
                previous_handler_result: row.get(9)?,
                review_conclusion: row.get(10)?,
                anomaly_stop_reason: row.get(11)?,
                created_at: row.get(12)?,
                updated_at: row.get(13)?,
            })
        },
    )?;

    Ok(Json(serde_json::json!({ "form": form })))
}

fn validate_action_permission(action: &str, role: &str) -> Result<(), AppError> {
    match action {
        "sign" | "complete_normal" | "report_anomaly" | "submit_repair" => {
            if role != "inspector" && role != "admin" {
                return Err(AppError::Forbidden("unauthorized".to_string()));
            }
        }
        "confirm_fault" | "accept_repair" | "reject_repair" => {
            if role != "reviewer" && role != "admin" {
                return Err(AppError::Forbidden("unauthorized".to_string()));
            }
        }
        "return" | "correct" => {
            if role != "admin" && role != "reviewer" && role != "inspector" {
                return Err(AppError::Forbidden("unauthorized".to_string()));
            }
        }
        _ => return Err(AppError::BadRequest(format!("Unknown action: {}", action))),
    }
    Ok(())
}

fn get_status_transition(action: &str, current_status: &str) -> Result<String, AppError> {
    match action {
        "sign" => {
            if current_status != "pending_sign" {
                return Err(AppError::Conflict("status_conflict".to_string()));
            }
            Ok("inspecting".to_string())
        }
        "complete_normal" => {
            if current_status != "inspecting" && current_status != "repair_accepted" {
                return Err(AppError::Conflict("status_conflict".to_string()));
            }
            Ok("normal_complete".to_string())
        }
        "report_anomaly" => {
            if current_status != "inspecting" {
                return Err(AppError::Conflict("status_conflict".to_string()));
            }
            Ok("anomaly_reported".to_string())
        }
        "confirm_fault" => {
            if current_status != "anomaly_reported" {
                return Err(AppError::Conflict("status_conflict".to_string()));
            }
            Ok("fault_confirmed".to_string())
        }
        "submit_repair" => {
            if current_status != "fault_confirmed" {
                return Err(AppError::Conflict("status_conflict".to_string()));
            }
            Ok("repair_submitted".to_string())
        }
        "accept_repair" => {
            if current_status != "repair_submitted" {
                return Err(AppError::Conflict("status_conflict".to_string()));
            }
            Ok("repair_accepted".to_string())
        }
        "reject_repair" => {
            if current_status != "repair_submitted" {
                return Err(AppError::Conflict("status_conflict".to_string()));
            }
            Ok("fault_confirmed".to_string())
        }
        "return" => {
            if !["inspecting", "anomaly_reported", "fault_confirmed", "repair_submitted"].contains(&current_status) {
                return Err(AppError::Conflict("status_conflict".to_string()));
            }
            Ok("returned".to_string())
        }
        "correct" => {
            if current_status != "returned" {
                return Err(AppError::Conflict("status_conflict".to_string()));
            }
            Ok("correcting".to_string())
        }
        _ => Err(AppError::BadRequest(format!("Unknown action: {}", action))),
    }
}

fn get_previous_status_before_return(conn: &rusqlite::Connection, form_id: i64) -> Result<String, AppError> {
    let prev = conn.query_row(
        "SELECT from_status FROM form_status_log WHERE form_id = ? AND action_type = 'return' ORDER BY created_at DESC LIMIT 1",
        params![form_id],
        |row| row.get::<_, String>(0),
    );
    match prev {
        Ok(s) => Ok(s),
        Err(_) => Ok("inspecting".to_string()),
    }
}

fn process_action(
    conn: &rusqlite::Connection,
    form_id: i64,
    action: &str,
    role: &str,
    user_id: i64,
    data: &Option<serde_json::Value>,
    requested_version: Option<i64>,
) -> Result<serde_json::Value, AppError> {
    validate_action_permission(action, role)?;

    let (current_status, current_version): (String, i64) = conn
        .query_row("SELECT status, version FROM inspection_forms WHERE id = ?", params![form_id], |row| Ok((row.get(0)?, row.get(1)?)))
        .map_err(|_| AppError::NotFound(format!("Form {} not found", form_id)))?;

    if let Some(rv) = requested_version {
        if rv != current_version {
            return Err(AppError::Conflict("old_version".to_string()));
        }
    }

    let new_status = get_status_transition(action, &current_status)?;

    match action {
        "return" => {
            let return_reason = data
                .as_ref()
                .and_then(|d| d.get("return_reason"))
                .and_then(|v| v.as_str())
                .unwrap_or("");
            if return_reason.is_empty() {
                return Err(AppError::BadRequest("missing_evidence".to_string()));
            }
        }
        "correct" => {
            let correction_reason = data
                .as_ref()
                .and_then(|d| d.get("correction_reason"))
                .and_then(|v| v.as_str())
                .unwrap_or("");
            if correction_reason.is_empty() {
                return Err(AppError::BadRequest("missing_evidence".to_string()));
            }
            let has_items = data
                .as_ref()
                .and_then(|d| d.get("items"))
                .and_then(|v| v.as_array())
                .map(|a| !a.is_empty())
                .unwrap_or(false);
            if !has_items {
                return Err(AppError::BadRequest("missing_evidence".to_string()));
            }
        }
        "report_anomaly" => {
            let anomaly_reason = data
                .as_ref()
                .and_then(|d| d.get("anomaly_reason"))
                .and_then(|v| v.as_str())
                .unwrap_or("");
            if anomaly_reason.is_empty() {
                return Err(AppError::BadRequest("missing_evidence".to_string()));
            }
        }
        _ => {}
    }

    let operator_name: String = conn
        .query_row("SELECT display_name FROM users WHERE id = ?", params![user_id], |row| row.get(0))
        .unwrap_or_else(|_| "Unknown".to_string());

    let action_remark = data.as_ref().and_then(|d| {
        match action {
            "return" => d.get("return_reason").and_then(|v| v.as_str()).map(|s| s.to_string()),
            "correct" => d.get("correction_reason").and_then(|v| v.as_str()).map(|s| s.to_string()),
            "report_anomaly" => d.get("anomaly_reason").and_then(|v| v.as_str()).map(|s| s.to_string()),
            _ => None,
        }
    });

    conn.execute(
        "INSERT INTO form_status_log (form_id, from_status, to_status, operator_id, operator_name, action_type, action_remark) VALUES (?, ?, ?, ?, ?, ?, ?)",
        params![form_id, current_status, new_status, user_id, operator_name, action, action_remark],
    )?;

    if action == "correct" {
        let prev_status = get_previous_status_before_return(conn, form_id)?;
        let handler_summary = format!("{}:{}", action, operator_name);
        conn.execute(
            "UPDATE inspection_forms SET status = ?, version = version + 1, previous_handler_result = ?, updated_at = datetime('now') WHERE id = ?",
            params![prev_status, handler_summary, form_id],
        )?;

        if let Some(data_val) = data {
            let correction_reason = data_val
                .get("correction_reason")
                .and_then(|v| v.as_str())
                .unwrap_or("");

            if let Some(items) = data_val.get("items").and_then(|v| v.as_array()) {
                for item in items {
                    let item_id = item.get("item_id").and_then(|v| v.as_i64());
                    let check_result = item.get("check_result").and_then(|v| v.as_str());
                    let check_value = item.get("check_value").and_then(|v| v.as_str());
                    let is_abnormal = item.get("is_abnormal").and_then(|v| v.as_i64()).unwrap_or(0);

                    if let Some(iid) = item_id {
                        let original_check_result: Option<String> = conn
                            .query_row(
                                "SELECT check_result FROM inspection_items WHERE id = ?",
                                params![iid],
                                |row| row.get(0),
                            )
                            .unwrap_or(None);
                        let original_check_value: Option<String> = conn
                            .query_row(
                                "SELECT check_value FROM inspection_items WHERE id = ?",
                                params![iid],
                                |row| row.get(0),
                            )
                            .unwrap_or(None);

                        let original_json = serde_json::json!({
                            "check_result": original_check_result,
                            "check_value": original_check_value,
                        }).to_string();
                        let supplement_json = serde_json::json!({
                            "check_result": check_result,
                            "check_value": check_value,
                        }).to_string();

                        conn.execute(
                            "INSERT INTO inspection_items (form_id, item_name, item_category, standard_value, check_result, check_value, is_abnormal, original_item_id, is_supplement) SELECT form_id, item_name, item_category, standard_value, ?, ?, ?, ?, 1 FROM inspection_items WHERE id = ?",
                            params![check_result, check_value, is_abnormal, iid, iid],
                        )?;

                        conn.execute(
                            "INSERT INTO supplement_records (form_id, item_id, supplement_type, original_value, supplement_value, supplement_reason, operator_id) VALUES (?, ?, 'correction', ?, ?, ?, ?)",
                            params![
                                form_id,
                                iid,
                                original_json,
                                supplement_json,
                                correction_reason,
                                user_id
                            ],
                        )?;
                    }
                }
            }
        }
    } else {
        let handler_summary = format!("{}:{}", action, operator_name);
        let mut update_sql = "UPDATE inspection_forms SET status = ?, version = version + 1, previous_handler_result = ?".to_string();
        let mut update_params: Vec<Box<dyn rusqlite::types::ToSql>> = vec![
            Box::new(new_status),
            Box::new(handler_summary),
        ];

        if action == "report_anomaly" {
            let anomaly_reason = data
                .as_ref()
                .and_then(|d| d.get("anomaly_reason"))
                .and_then(|v| v.as_str())
                .unwrap_or("");
            update_sql.push_str(", anomaly_stop_reason = ?");
            update_params.push(Box::new(anomaly_reason.to_string()));
        }

        if action == "confirm_fault" || action == "accept_repair" || action == "reject_repair" {
            let conclusion = match action {
                "confirm_fault" => format!("fault_confirmed:{}", operator_name),
                "accept_repair" => format!("repair_accepted:{}", operator_name),
                "reject_repair" => format!("repair_rejected:{}", operator_name),
                _ => String::new(),
            };
            update_sql.push_str(", review_conclusion = ?");
            update_params.push(Box::new(conclusion));
        }

        update_sql.push_str(", updated_at = datetime('now') WHERE id = ?");
        update_params.push(Box::new(form_id));

        let params_ref: Vec<&dyn rusqlite::types::ToSql> = update_params.iter().map(|p| p.as_ref()).collect();
        conn.execute(&update_sql, params_ref.as_slice())?;
    }

    let inspector_id: i64 = conn
        .query_row("SELECT inspector_id FROM inspection_forms WHERE id = ?", params![form_id], |row| row.get(0))
        .unwrap_or(user_id);

    match action {
        "report_anomaly" => {
            let anomaly_type = data
                .as_ref()
                .and_then(|d| d.get("anomaly_type"))
                .and_then(|v| v.as_str())
                .unwrap_or("unknown");
            let anomaly_reason = data
                .as_ref()
                .and_then(|d| d.get("anomaly_reason"))
                .and_then(|v| v.as_str())
                .unwrap_or("");

            conn.execute(
                "INSERT INTO anomaly_records (form_id, anomaly_type, anomaly_reason, handler_id) VALUES (?, ?, ?, ?)",
                params![form_id, anomaly_type, anomaly_reason, user_id],
            )?;

            conn.execute(
                "INSERT INTO notifications (form_id, user_id, message) VALUES (?, ?, ?)",
                params![form_id, inspector_id, format!("巡检单 {} 已报告异常: {}", form_id, anomaly_reason)],
            )?;
        }
        "confirm_fault" => {
            conn.execute(
                "UPDATE anomaly_records SET handler_result = 'confirmed' WHERE form_id = ? AND handler_result IS NULL",
                params![form_id],
            )?;
            conn.execute(
                "INSERT INTO notifications (form_id, user_id, message) VALUES (?, ?, ?)",
                params![form_id, inspector_id, format!("巡检单 {} 故障已确认，请提交维修", form_id)],
            )?;
        }
        "accept_repair" => {
            conn.execute(
                "UPDATE anomaly_records SET handler_result = 'repaired' WHERE form_id = ?",
                params![form_id],
            )?;
            conn.execute(
                "INSERT INTO notifications (form_id, user_id, message) VALUES (?, ?, ?)",
                params![form_id, inspector_id, format!("巡检单 {} 维修已通过验收", form_id)],
            )?;
        }
        "reject_repair" => {
            conn.execute(
                "UPDATE anomaly_records SET handler_result = 'rejected' WHERE form_id = ?",
                params![form_id],
            )?;
            conn.execute(
                "INSERT INTO notifications (form_id, user_id, message) VALUES (?, ?, ?)",
                params![form_id, inspector_id, format!("巡检单 {} 维修被退回", form_id)],
            )?;
        }
        "return" => {
            let return_reason = data
                .as_ref()
                .and_then(|d| d.get("return_reason"))
                .and_then(|v| v.as_str())
                .unwrap_or("");
            conn.execute(
                "INSERT INTO notifications (form_id, user_id, message) VALUES (?, ?, ?)",
                params![form_id, inspector_id, format!("巡检单 {} 已被退回: {}", form_id, return_reason)],
            )?;
        }
        "complete_normal" => {
            conn.execute(
                "INSERT INTO notifications (form_id, user_id, message) VALUES (?, ?, ?)",
                params![form_id, inspector_id, format!("巡检单 {} 已完成", form_id)],
            )?;
        }
        "sign" => {
            conn.execute(
                "INSERT INTO notifications (form_id, user_id, message) VALUES (?, ?, ?)",
                params![form_id, user_id, format!("巡检单 {} 已签到开始巡检", form_id)],
            )?;
        }
        "submit_repair" => {
            conn.execute(
                "INSERT INTO notifications (form_id, user_id, message) VALUES (?, ?, ?)",
                params![form_id, inspector_id, format!("巡检单 {} 已提交修复", form_id)],
            )?;
        }
        _ => {}
    }

    let form = conn.query_row(
        "SELECT id, form_no, station_name, pile_id, pile_type, inspector_id, status, priority, version, previous_handler_result, review_conclusion, anomaly_stop_reason, created_at, updated_at FROM inspection_forms WHERE id = ?",
        params![form_id],
        |row| {
            Ok(serde_json::json!({
                "id": row.get::<_, i64>(0)?,
                "form_no": row.get::<_, String>(1)?,
                "station_name": row.get::<_, String>(2)?,
                "pile_id": row.get::<_, String>(3)?,
                "pile_type": row.get::<_, String>(4)?,
                "inspector_id": row.get::<_, i64>(5)?,
                "status": row.get::<_, String>(6)?,
                "priority": row.get::<_, String>(7)?,
                "version": row.get::<_, i64>(8)?,
                "previous_handler_result": row.get::<_, Option<String>>(9)?,
                "review_conclusion": row.get::<_, Option<String>>(10)?,
                "anomaly_stop_reason": row.get::<_, Option<String>>(11)?,
                "created_at": row.get::<_, String>(12)?,
                "updated_at": row.get::<_, String>(13)?,
            }))
        },
    )?;

    Ok(serde_json::json!({ "success": true, "form": form }))
}

pub async fn action_inspection(
    State(pool): State<DbPool>,
    auth: AuthUser,
    Path(id): Path<i64>,
    Json(body): Json<ActionRequest>,
) -> Result<Json<serde_json::Value>, AppError> {
    let conn = pool.get()?;
    let result = process_action(&conn, id, &body.action, &auth.role, auth.user_id, &body.data, body.version)?;
    Ok(Json(result))
}

fn classify_batch_error(e: &AppError) -> String {
    match e {
        AppError::BadRequest(msg) => {
            if msg == "missing_evidence" {
                "missing_evidence".to_string()
            } else {
                "missing_evidence".to_string()
            }
        }
        AppError::Forbidden(_) => "unauthorized".to_string(),
        AppError::Conflict(msg) => {
            if msg == "status_conflict" {
                "status_conflict".to_string()
            } else {
                "old_version".to_string()
            }
        }
        AppError::NotFound(_) => "old_version".to_string(),
        _ => "status_conflict".to_string(),
    }
}

pub async fn batch_action(
    State(pool): State<DbPool>,
    auth: AuthUser,
    Json(body): Json<BatchActionRequest>,
) -> Result<Json<BatchActionResponse>, AppError> {
    validate_action_permission(&body.action, &auth.role)?;

    let mut results = Vec::new();

    for form_id in &body.ids {
        let conn = match pool.get() {
            Ok(c) => c,
            Err(_) => {
                results.push(BatchResult {
                    id: *form_id,
                    success: false,
                    error: Some("status_conflict".to_string()),
                });
                continue;
            }
        };

        let item_version = body.versions.as_ref().and_then(|v| v.get(form_id)).copied();

        match process_action(&conn, *form_id, &body.action, &auth.role, auth.user_id, &body.data, item_version) {
            Ok(_) => results.push(BatchResult {
                id: *form_id,
                success: true,
                error: None,
            }),
            Err(e) => results.push(BatchResult {
                id: *form_id,
                success: false,
                error: Some(classify_batch_error(&e)),
            }),
        }
    }

    Ok(Json(BatchActionResponse { results }))
}

pub async fn get_inspection_history(
    State(pool): State<DbPool>,
    _auth: AuthUser,
    Path(id): Path<i64>,
) -> Result<Json<serde_json::Value>, AppError> {
    let conn = pool.get()?;
    let mut stmt = conn.prepare(
        "SELECT id, form_id, from_status, to_status, operator_id, operator_name, action_type, action_remark, created_at FROM form_status_log WHERE form_id = ? ORDER BY created_at",
    )?;
    let logs: Vec<FormStatusLog> = stmt
        .query_map(params![id], |row| {
            Ok(FormStatusLog {
                id: row.get(0)?,
                form_id: row.get(1)?,
                from_status: row.get(2)?,
                to_status: row.get(3)?,
                operator_id: row.get(4)?,
                operator_name: row.get(5)?,
                action_type: row.get(6)?,
                action_remark: row.get(7)?,
                created_at: row.get(8)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    Ok(Json(serde_json::json!({ "logs": logs })))
}

pub async fn get_supplements(
    State(pool): State<DbPool>,
    _auth: AuthUser,
    Path(id): Path<i64>,
) -> Result<Json<serde_json::Value>, AppError> {
    let conn = pool.get()?;
    let mut stmt = conn.prepare(
        "SELECT id, form_id, item_id, supplement_type, original_value, supplement_value, supplement_reason, operator_id, created_at FROM supplement_records WHERE form_id = ? ORDER BY created_at",
    )?;
    let supplements: Vec<SupplementRecord> = stmt
        .query_map(params![id], |row| {
            Ok(SupplementRecord {
                id: row.get(0)?,
                form_id: row.get(1)?,
                item_id: row.get(2)?,
                supplement_type: row.get(3)?,
                original_value: row.get(4)?,
                supplement_value: row.get(5)?,
                supplement_reason: row.get(6)?,
                operator_id: row.get(7)?,
                created_at: row.get(8)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    Ok(Json(serde_json::json!({ "supplements": supplements })))
}

pub async fn add_supplement(
    State(pool): State<DbPool>,
    auth: AuthUser,
    Path(id): Path<i64>,
    Json(body): Json<SupplementRequest>,
) -> Result<Json<serde_json::Value>, AppError> {
    let conn = pool.get()?;

    let _ = conn
        .query_row("SELECT id FROM inspection_forms WHERE id = ?", params![id], |row| row.get::<_, i64>(0))
        .map_err(|_| AppError::NotFound("Inspection form not found".to_string()))?;

    if !["correction", "supplement", "review"].contains(&body.supplement_type.as_str()) {
        return Err(AppError::BadRequest("Invalid supplement_type".to_string()));
    }

    let original_value = if let Some(item_id) = body.item_id {
        conn.query_row(
            "SELECT check_value FROM inspection_items WHERE id = ?",
            params![item_id],
            |row| row.get::<_, Option<String>>(0),
        )
        .unwrap_or(None)
    } else {
        None
    };

    conn.execute(
        "INSERT INTO supplement_records (form_id, item_id, supplement_type, original_value, supplement_value, supplement_reason, operator_id) VALUES (?, ?, ?, ?, ?, ?, ?)",
        params![id, body.item_id, body.supplement_type, original_value, body.supplement_value, body.supplement_reason, auth.user_id],
    )?;

    if let Some(item_id) = body.item_id {
        conn.execute(
            "INSERT INTO inspection_items (form_id, item_name, item_category, standard_value, check_result, check_value, is_abnormal, original_item_id, is_supplement) SELECT form_id, item_name, item_category, standard_value, check_result, ?, 0, ?, 1 FROM inspection_items WHERE id = ?",
            params![body.supplement_value, item_id, item_id],
        )?;
    }

    Ok(Json(serde_json::json!({ "success": true })))
}

pub async fn list_notifications(
    State(pool): State<DbPool>,
    auth: AuthUser,
) -> Result<Json<serde_json::Value>, AppError> {
    let conn = pool.get()?;
    let mut stmt = conn.prepare(
        "SELECT n.id, n.form_id, n.user_id, n.message, n.is_read, n.created_at FROM notifications n WHERE n.user_id = ? ORDER BY n.created_at DESC",
    )?;
    let list: Vec<Notification> = stmt
        .query_map(params![auth.user_id], |row| {
            Ok(Notification {
                id: row.get(0)?,
                form_id: row.get(1)?,
                user_id: row.get(2)?,
                message: row.get(3)?,
                is_read: row.get(4)?,
                created_at: row.get(5)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    Ok(Json(serde_json::json!({ "list": list })))
}

pub async fn mark_notification_read(
    State(pool): State<DbPool>,
    _auth: AuthUser,
    Path(id): Path<i64>,
) -> Result<Json<serde_json::Value>, AppError> {
    let conn = pool.get()?;
    conn.execute(
        "UPDATE notifications SET is_read = 1 WHERE id = ?",
        params![id],
    )?;
    Ok(Json(serde_json::json!({ "success": true })))
}

pub async fn get_statistics(
    State(pool): State<DbPool>,
    _auth: AuthUser,
) -> Result<Json<StatisticsResponse>, AppError> {
    let conn = pool.get()?;

    let mut by_status = serde_json::Map::new();
    let statuses = [
        "pending_sign",
        "inspecting",
        "anomaly_reported",
        "fault_confirmed",
        "repair_submitted",
        "repair_accepted",
        "normal_complete",
        "returned",
        "correcting",
    ];
    for status in &statuses {
        let count: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM inspection_forms WHERE status = ?",
                params![status],
                |row| row.get(0),
            )
            .unwrap_or(0);
        by_status.insert(status.to_string(), serde_json::Value::Number(count.into()));
    }

    let mut stmt = conn.prepare("SELECT station_name, COUNT(*) FROM inspection_forms GROUP BY station_name")?;
    let by_station_map: serde_json::Map<String, serde_json::Value> = stmt
        .query_map([], |row| {
            let name: String = row.get(0)?;
            let count: i64 = row.get(1)?;
            Ok((name, count))
        })?
        .filter_map(|r| r.ok())
        .map(|(name, count)| (name, serde_json::Value::Number(count.into())))
        .collect();

    let mut stmt = conn.prepare(
        "SELECT id, form_id, anomaly_type, anomaly_reason, handler_id, handler_result, created_at FROM anomaly_records ORDER BY created_at DESC LIMIT 10",
    )?;
    let recent_anomalies: Vec<AnomalyRecord> = stmt
        .query_map([], |row| {
            Ok(AnomalyRecord {
                id: row.get(0)?,
                form_id: row.get(1)?,
                anomaly_type: row.get(2)?,
                anomaly_reason: row.get(3)?,
                handler_id: row.get(4)?,
                handler_result: row.get(5)?,
                created_at: row.get(6)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    Ok(Json(StatisticsResponse {
        by_status: serde_json::Value::Object(by_status),
        by_station: serde_json::Value::Object(by_station_map),
        recent_anomalies,
    }))
}

#[derive(Debug, Deserialize)]
pub struct ExportQuery {
    pub _format: Option<String>,
    pub status: Option<String>,
    pub station: Option<String>,
}

pub async fn export_inspections(
    State(pool): State<DbPool>,
    _auth: AuthUser,
    Query(query): Query<ExportQuery>,
) -> Result<axum::response::Response, AppError> {
    let conn = pool.get()?;

    let mut where_clauses = Vec::new();
    let mut param_values: Vec<Box<dyn rusqlite::types::ToSql>> = Vec::new();

    if let Some(ref status) = query.status {
        if !status.is_empty() {
            where_clauses.push("status = ?");
            param_values.push(Box::new(status.clone()));
        }
    }
    if let Some(ref station) = query.station {
        if !station.is_empty() {
            where_clauses.push("station_name LIKE ?");
            param_values.push(Box::new(format!("%{}%", station)));
        }
    }

    let where_sql = if where_clauses.is_empty() {
        String::new()
    } else {
        format!("WHERE {}", where_clauses.join(" AND "))
    };

    let sql = format!(
        "SELECT id, form_no, station_name, pile_id, pile_type, inspector_id, status, priority, version, previous_handler_result, review_conclusion, anomaly_stop_reason, created_at, updated_at FROM inspection_forms {} ORDER BY created_at DESC",
        where_sql
    );
    let params_ref: Vec<&dyn rusqlite::types::ToSql> = param_values.iter().map(|p| p.as_ref()).collect();

    let mut stmt = conn.prepare(&sql)?;
    let forms = stmt
        .query_map(params_ref.as_slice(), |row| {
            Ok(InspectionForm {
                id: row.get(0)?,
                form_no: row.get(1)?,
                station_name: row.get(2)?,
                pile_id: row.get(3)?,
                pile_type: row.get(4)?,
                inspector_id: row.get(5)?,
                status: row.get(6)?,
                priority: row.get(7)?,
                version: row.get(8)?,
                previous_handler_result: row.get(9)?,
                review_conclusion: row.get(10)?,
                anomaly_stop_reason: row.get(11)?,
                created_at: row.get(12)?,
                updated_at: row.get(13)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    let mut csv = String::from("id,form_no,station_name,pile_id,pile_type,inspector_id,status,priority,created_at,updated_at\n");
    for f in &forms {
        csv.push_str(&format!(
            "{},{},{},{},{},{},{},{},{},{}\n",
            f.id, f.form_no, f.station_name, f.pile_id, f.pile_type, f.inspector_id, f.status, f.priority, f.created_at, f.updated_at
        ));
    }

    Ok(axum::response::Response::builder()
        .header(header::CONTENT_TYPE, "text/csv; charset=utf-8")
        .header(header::CONTENT_DISPOSITION, "attachment; filename=inspections.csv")
        .body(csv.into())
        .unwrap())
}

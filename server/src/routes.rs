use crate::db::Db;
use crate::models::*;
use chrono::Utc;
use rocket::serde::json::Json;
use rocket::State;
use uuid::Uuid;

#[get("/health")]
fn health() -> Json<serde_json::Value> {
    Json(serde_json::json!({ "status": "ok" }))
}

#[post("/login", data = "<req>")]
fn login(db: &State<Db>, req: Json<LoginRequest>) -> Json<serde_json::Value> {
    let conn = db.lock().unwrap();
    let mut stmt = conn
        .prepare("SELECT id, username, password_hash, role, display_name FROM users WHERE username = ?1")
        .unwrap();

    let user = stmt
        .query_row(&[&req.username], |row| {
            Ok(User {
                id: row.get(0)?,
                username: row.get(1)?,
                password_hash: row.get(2)?,
                role: row.get(3)?,
                display_name: row.get(4)?,
            })
        });

    match user {
        Ok(u) if u.password_hash == req.password => {
            let info = UserInfo {
                id: u.id,
                username: u.username,
                role: u.role,
                display_name: u.display_name,
            };
            Json(serde_json::json!({
                "success": true,
                "data": LoginResponse {
                    user: info,
                    token: format!("token-{}", Uuid::new_v4()),
                }
            }))
        }
        _ => Json(serde_json::json!({
            "success": false,
            "error": "用户名或密码错误"
        })),
    }
}

#[get("/work-orders?<role>&<handler_id>&<status>&<stage>&<keyword>")]
fn list_work_orders(
    db: &State<Db>,
    role: Option<&str>,
    handler_id: Option<&str>,
    status: Option<&str>,
    stage: Option<&str>,
    keyword: Option<&str>,
) -> Json<serde_json::Value> {
    let conn = db.lock().unwrap();

    let mut sql = String::from(
        "SELECT id, order_no, merchant_name, merchant_id, order_amount, dispute_type, \
         status, current_handler_id, current_handler_role, stage, \
         after_sale_arbitration, evidence_collection, compensation_confirm, \
         import_source, online_record, has_diff, diff_fields, \
         deadline, is_overdue, missing_evidence, created_at, updated_at \
         FROM arbitration_work_orders WHERE 1=1"
    );
    let mut params: Vec<Box<dyn rusqlite::types::ToSql>> = Vec::new();

    if let Some(r) = role {
        sql.push_str(" AND current_handler_role = ?");
        params.push(Box::new(r.to_string()));
    }
    if let Some(h) = handler_id {
        sql.push_str(" AND current_handler_id = ?");
        params.push(Box::new(h.to_string()));
    }
    if let Some(s) = status {
        sql.push_str(" AND status = ?");
        params.push(Box::new(s.to_string()));
    }
    if let Some(st) = stage {
        sql.push_str(" AND stage = ?");
        params.push(Box::new(st.to_string()));
    }
    if let Some(kw) = keyword {
        sql.push_str(" AND (order_no LIKE ? OR merchant_name LIKE ?)");
        let pattern = format!("%{}%", kw);
        params.push(Box::new(pattern.clone()));
        params.push(Box::new(pattern));
    }

    sql.push_str(" ORDER BY updated_at DESC");

    let param_refs: Vec<&dyn rusqlite::types::ToSql> = params.iter().map(|p| p.as_ref()).collect();
    let mut stmt = conn.prepare(&sql).unwrap();
    let rows = stmt.query_map(param_refs.as_slice(), |row| {
        Ok(WorkOrder {
            id: row.get(0)?,
            order_no: row.get(1)?,
            merchant_name: row.get(2)?,
            merchant_id: row.get(3)?,
            order_amount: row.get(4)?,
            dispute_type: row.get(5)?,
            status: row.get(6)?,
            current_handler_id: row.get(7)?,
            current_handler_role: row.get(8)?,
            stage: row.get(9)?,
            after_sale_arbitration: row.get(10)?,
            evidence_collection: row.get(11)?,
            compensation_confirm: row.get(12)?,
            import_source: row.get(13)?,
            online_record: row.get(14)?,
            has_diff: row.get::<_, i32>(15)? != 0,
            diff_fields: row.get(16)?,
            deadline: row.get(17)?,
            is_overdue: row.get::<_, i32>(18)? != 0,
            missing_evidence: row.get::<_, i32>(19)? != 0,
            created_at: row.get(20)?,
            updated_at: row.get(21)?,
        })
    });

    let mut orders = Vec::new();
    if let Ok(rows) = rows {
        for row in rows {
            if let Ok(o) = row {
                orders.push(o);
            }
        }
    }

    Json(serde_json::json!({ "success": true, "data": orders }))
}

#[get("/work-orders/<id>")]
fn get_work_order(db: &State<Db>, id: &str) -> Json<serde_json::Value> {
    let conn = db.lock().unwrap();

    let order = conn.query_row(
        "SELECT id, order_no, merchant_name, merchant_id, order_amount, dispute_type, \
         status, current_handler_id, current_handler_role, stage, \
         after_sale_arbitration, evidence_collection, compensation_confirm, \
         import_source, online_record, has_diff, diff_fields, \
         deadline, is_overdue, missing_evidence, created_at, updated_at \
         FROM arbitration_work_orders WHERE id = ?1",
        &[id],
        |row| {
            Ok(WorkOrder {
                id: row.get(0)?,
                order_no: row.get(1)?,
                merchant_name: row.get(2)?,
                merchant_id: row.get(3)?,
                order_amount: row.get(4)?,
                dispute_type: row.get(5)?,
                status: row.get(6)?,
                current_handler_id: row.get(7)?,
                current_handler_role: row.get(8)?,
                stage: row.get(9)?,
                after_sale_arbitration: row.get(10)?,
                evidence_collection: row.get(11)?,
                compensation_confirm: row.get(12)?,
                import_source: row.get(13)?,
                online_record: row.get(14)?,
                has_diff: row.get::<_, i32>(15)? != 0,
                diff_fields: row.get(16)?,
                deadline: row.get(17)?,
                is_overdue: row.get::<_, i32>(18)? != 0,
                missing_evidence: row.get::<_, i32>(19)? != 0,
                created_at: row.get(20)?,
                updated_at: row.get(21)?,
            })
        },
    );

    match order {
        Ok(o) => {
            let flow_logs = get_status_flow_logs(&conn, &o.id);
            let audit_notes = get_audit_notes(&conn, &o.id);
            let versions = get_versions(&conn, &o.id);

            let parsed_diff: Vec<DiffField> = if o.has_diff {
                o.diff_fields
                    .as_ref()
                    .and_then(|d| serde_json::from_str(d).ok())
                    .unwrap_or_default()
            } else {
                vec![]
            };

            Json(serde_json::json!({
                "success": true,
                "data": {
                    "order": o,
                    "diff_fields": parsed_diff,
                    "flow_logs": flow_logs,
                    "audit_notes": audit_notes,
                    "versions": versions
                }
            }))
        }
        Err(_) => Json(serde_json::json!({
            "success": false,
            "error": "工单不存在"
        })),
    }
}

#[post("/work-orders/<id>/transition", data = "<req>")]
fn transition_status(
    db: &State<Db>,
    id: &str,
    req: Json<StatusTransitionRequest>,
) -> Json<serde_json::Value> {
    let conn = db.lock().unwrap();

    let current: Result<String, _> = conn.query_row(
        "SELECT status FROM arbitration_work_orders WHERE id = ?1",
        &[id],
        |row| row.get(0),
    );

    let current_status = match current {
        Ok(s) => s,
        Err(_) => return Json(serde_json::json!({ "success": false, "error": "工单不存在" })),
    };

    let valid = match (&current_status as &str, &req.to_status as &str) {
        ("pending_submit", "returned") => true,
        ("returned", "resubmitted") => true,
        ("resubmitted", "returned") => true,
        ("pending_submit", "resubmitted") => true,
        _ => false,
    };

    if !valid {
        return Json(serde_json::json!({
            "success": false,
            "error": format!("不允许的状态流转：{} -> {}", current_status, req.to_status)
        }));
    }

    let now = Utc::now().to_rfc3339();
    let log_id = Uuid::new_v4().to_string();

    let operator_name: String = conn
        .query_row(
            "SELECT display_name FROM users WHERE id = ?1",
            &[&req.operator_id],
            |row| row.get(0),
        )
        .unwrap_or_default();
    let operator_role: String = conn
        .query_row(
            "SELECT role FROM users WHERE id = ?1",
            &[&req.operator_id],
            |row| row.get(0),
        )
        .unwrap_or_default();

    let new_stage = match (req.to_status.as_str(), operator_role.as_str()) {
        ("returned", _) => "correction",
        ("resubmitted", "registrar") => "correction",
        ("resubmitted", "supervisor") => "processing",
        ("resubmitted", "reviewer") => "archiving",
        _ => "correction",
    };

    conn.execute(
        "INSERT INTO status_flow_log (id, work_order_id, from_status, to_status, operator_id, operator_name, operator_role, remark, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        rusqlite::params![log_id, id, current_status, req.to_status, req.operator_id, operator_name, operator_role, req.remark, now],
    ).unwrap();

    let note_id = Uuid::new_v4().to_string();
    let note_content = format!(
        "状态变更：{} -> {}，操作人：{}",
        current_status, req.to_status, operator_name
    );
    conn.execute(
        "INSERT INTO audit_notes (id, work_order_id, note_type, content, operator_id, operator_name, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        rusqlite::params![note_id, id, "status_change", note_content, req.operator_id, operator_name, now],
    ).unwrap();

    let max_version: i32 = conn
        .query_row(
            "SELECT COALESCE(MAX(version), 0) FROM version_control WHERE work_order_id = ?1",
            &[id],
            |row| row.get(0),
        )
        .unwrap_or(0);
    let new_version = max_version + 1;
    let vc_id = Uuid::new_v4().to_string();
    let snapshot = serde_json::json!({
        "status": req.to_status,
        "stage": new_stage,
        "handler": req.operator_id
    })
    .to_string();
    conn.execute(
        "INSERT INTO version_control (id, work_order_id, version, snapshot, operator_id, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        rusqlite::params![vc_id, id, new_version, snapshot, req.operator_id, now],
    ).unwrap();

    conn.execute(
        "UPDATE arbitration_work_orders SET status = ?1, stage = ?2, current_handler_id = ?3, current_handler_role = ?4, updated_at = ?5 WHERE id = ?6",
        rusqlite::params![req.to_status, new_stage, req.operator_id, operator_role, now, id],
    ).unwrap();

    Json(serde_json::json!({ "success": true, "data": { "new_status": req.to_status, "new_stage": new_stage } }))
}

#[post("/work-orders/batch-import", data = "<req>")]
fn batch_import(db: &State<Db>, req: Json<BatchImportRequest>) -> Json<serde_json::Value> {
    let conn = db.lock().unwrap();
    let mut success_count = 0;
    let mut fail_count = 0;
    let mut errors: Vec<ImportError> = Vec::new();
    let mut diff_orders: Vec<WorkOrder> = Vec::new();
    let now = Utc::now().to_rfc3339();

    for item in &req.items {
        if item.order_no.is_empty() || item.merchant_name.is_empty() {
            fail_count += 1;
            errors.push(ImportError {
                order_no: item.order_no.clone(),
                reason: "必填字段为空".to_string(),
            });
            continue;
        }

        let existing: Result<String, _> = conn.query_row(
            "SELECT id FROM arbitration_work_orders WHERE order_no = ?1",
            &[&item.order_no],
            |row| row.get(0),
        );

        if let Ok(existing_id) = existing {
            let existing_order: Result<WorkOrder, _> = conn.query_row(
                "SELECT id, order_no, merchant_name, merchant_id, order_amount, dispute_type, \
                 status, current_handler_id, current_handler_role, stage, \
                 after_sale_arbitration, evidence_collection, compensation_confirm, \
                 import_source, online_record, has_diff, diff_fields, \
                 deadline, is_overdue, missing_evidence, created_at, updated_at \
                 FROM arbitration_work_orders WHERE id = ?1",
                &[&existing_id],
                |row| {
                    Ok(WorkOrder {
                        id: row.get(0)?,
                        order_no: row.get(1)?,
                        merchant_name: row.get(2)?,
                        merchant_id: row.get(3)?,
                        order_amount: row.get(4)?,
                        dispute_type: row.get(5)?,
                        status: row.get(6)?,
                        current_handler_id: row.get(7)?,
                        current_handler_role: row.get(8)?,
                        stage: row.get(9)?,
                        after_sale_arbitration: row.get(10)?,
                        evidence_collection: row.get(11)?,
                        compensation_confirm: row.get(12)?,
                        import_source: row.get(13)?,
                        online_record: row.get(14)?,
                        has_diff: row.get::<_, i32>(15)? != 0,
                        diff_fields: row.get(16)?,
                        deadline: row.get(17)?,
                        is_overdue: row.get::<_, i32>(18)? != 0,
                        missing_evidence: row.get::<_, i32>(19)? != 0,
                        created_at: row.get(20)?,
                        updated_at: row.get(21)?,
                    })
                },
            );

            if let Ok(mut existing_wo) = existing_order {
                let mut diffs: Vec<DiffField> = Vec::new();

                if (existing_wo.order_amount - item.order_amount).abs() > f64::EPSILON {
                    diffs.push(DiffField {
                        field: "order_amount".to_string(),
                        import_value: serde_json::json!(item.order_amount),
                        online_value: serde_json::json!(existing_wo.order_amount),
                    });
                }
                if existing_wo.dispute_type != item.dispute_type {
                    diffs.push(DiffField {
                        field: "dispute_type".to_string(),
                        import_value: serde_json::json!(item.dispute_type),
                        online_value: serde_json::json!(existing_wo.dispute_type),
                    });
                }
                if existing_wo.merchant_name != item.merchant_name {
                    diffs.push(DiffField {
                        field: "merchant_name".to_string(),
                        import_value: serde_json::json!(item.merchant_name),
                        online_value: serde_json::json!(existing_wo.merchant_name),
                    });
                }

                if !diffs.is_empty() {
                    let diff_json = serde_json::to_string(&diffs).unwrap_or_default();
                    conn.execute(
                        "UPDATE arbitration_work_orders SET has_diff = 1, diff_fields = ?1, import_source = 'batch_import', updated_at = ?2 WHERE id = ?3",
                        rusqlite::params![diff_json, now, existing_id],
                    ).unwrap();
                    existing_wo.has_diff = true;
                    existing_wo.diff_fields = Some(diff_json);
                    diff_orders.push(existing_wo);
                }
                success_count += 1;
            }
            continue;
        }

        let id = Uuid::new_v4().to_string();
        let deadline_str = item.deadline.clone().unwrap_or_default();
        let is_overdue = if !deadline_str.is_empty() {
            let dl = chrono::DateTime::parse_from_rfc3339(&format!("{}T23:59:59Z", deadline_str));
            dl.map(|d| d < Utc::now()).unwrap_or(false)
        } else {
            false
        };

        let missing_evidence = item.evidence_collection.is_none()
            || item
                .evidence_collection
                .as_ref()
                .map(|e| e.is_empty())
                .unwrap_or(true);

        conn.execute(
            "INSERT INTO arbitration_work_orders \
             (id, order_no, merchant_name, merchant_id, order_amount, dispute_type, \
              status, current_handler_id, current_handler_role, stage, \
              after_sale_arbitration, evidence_collection, compensation_confirm, \
              import_source, online_record, has_diff, diff_fields, \
              deadline, is_overdue, missing_evidence, created_at, updated_at) \
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22)",
            rusqlite::params![
                id, item.order_no, item.merchant_name, item.merchant_id,
                item.order_amount, item.dispute_type,
                "pending_submit", req.operator_id, "registrar", "correction",
                item.after_sale_arbitration, item.evidence_collection, item.compensation_confirm,
                "batch_import", "online", 0, "[]",
                item.deadline, is_overdue as i32, missing_evidence as i32, now, now
            ],
        ).unwrap();

        let log_id = Uuid::new_v4().to_string();
        let operator_name: String = conn
            .query_row(
                "SELECT display_name FROM users WHERE id = ?1",
                &[&req.operator_id],
                |row| row.get(0),
            )
            .unwrap_or_default();
        conn.execute(
            "INSERT INTO status_flow_log (id, work_order_id, from_status, to_status, operator_id, operator_name, operator_role, remark, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            rusqlite::params![log_id, id, "", "pending_submit", req.operator_id, operator_name, "registrar", "批量导入创建", now],
        ).unwrap();

        success_count += 1;
    }

    Json(serde_json::json!({
        "success": true,
        "data": BatchImportResult {
            success_count,
            fail_count,
            errors,
            diff_orders,
        }
    }))
}

#[get("/work-orders/<id>/flow-logs")]
fn get_flow_logs(db: &State<Db>, id: &str) -> Json<serde_json::Value> {
    let conn = db.lock().unwrap();
    let logs = get_status_flow_logs(&conn, id);
    Json(serde_json::json!({ "success": true, "data": logs }))
}

#[get("/work-orders/<id>/audit-notes")]
fn get_audit_notes_api(db: &State<Db>, id: &str) -> Json<serde_json::Value> {
    let conn = db.lock().unwrap();
    let notes = get_audit_notes(&conn, id);
    Json(serde_json::json!({ "success": true, "data": notes }))
}

#[get("/work-orders/<id>/versions")]
fn get_versions_api(db: &State<Db>, id: &str) -> Json<serde_json::Value> {
    let conn = db.lock().unwrap();
    let versions = get_versions(&conn, id);
    Json(serde_json::json!({ "success": true, "data": versions }))
}

#[post("/work-orders/<id>/audit-notes", data = "<req>")]
fn add_audit_note(
    db: &State<Db>,
    id: &str,
    req: Json<serde_json::Value>,
) -> Json<serde_json::Value> {
    let conn = db.lock().unwrap();

    let exists: bool = conn
        .query_row(
            "SELECT COUNT(*) FROM arbitration_work_orders WHERE id = ?1",
            &[id],
            |row| row.get::<_, i32>(0).map(|c| c > 0),
        )
        .unwrap_or(false);

    if !exists {
        return Json(serde_json::json!({ "success": false, "error": "工单不存在" }));
    }

    let note_id = Uuid::new_v4().to_string();
    let note_type = req["note_type"].as_str().unwrap_or("general");
    let content = req["content"].as_str().unwrap_or("");
    let operator_id = req["operator_id"].as_str().unwrap_or("");

    let operator_name: String = conn
        .query_row(
            "SELECT display_name FROM users WHERE id = ?1",
            &[operator_id],
            |row| row.get(0),
        )
        .unwrap_or_default();

    let now = Utc::now().to_rfc3339();

    conn.execute(
        "INSERT INTO audit_notes (id, work_order_id, note_type, content, operator_id, operator_name, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        rusqlite::params![note_id, id, note_type, content, operator_id, operator_name, now],
    ).unwrap();

    Json(serde_json::json!({ "success": true, "data": { "id": note_id } }))
}

fn get_status_flow_logs(conn: &rusqlite::Connection, work_order_id: &str) -> Vec<StatusFlowLog> {
    let mut stmt = conn
        .prepare(
            "SELECT id, work_order_id, from_status, to_status, operator_id, operator_name, operator_role, remark, created_at \
             FROM status_flow_log WHERE work_order_id = ?1 ORDER BY created_at ASC",
        )
        .unwrap();
    let rows = stmt
        .query_map(&[work_order_id], |row| {
            Ok(StatusFlowLog {
                id: row.get(0)?,
                work_order_id: row.get(1)?,
                from_status: row.get(2)?,
                to_status: row.get(3)?,
                operator_id: row.get(4)?,
                operator_name: row.get(5)?,
                operator_role: row.get(6)?,
                remark: row.get(7)?,
                created_at: row.get(8)?,
            })
        })
        .unwrap();

    rows.filter_map(|r| r.ok()).collect()
}

fn get_audit_notes(conn: &rusqlite::Connection, work_order_id: &str) -> Vec<AuditNote> {
    let mut stmt = conn
        .prepare(
            "SELECT id, work_order_id, note_type, content, operator_id, operator_name, created_at \
             FROM audit_notes WHERE work_order_id = ?1 ORDER BY created_at DESC",
        )
        .unwrap();
    let rows = stmt
        .query_map(&[work_order_id], |row| {
            Ok(AuditNote {
                id: row.get(0)?,
                work_order_id: row.get(1)?,
                note_type: row.get(2)?,
                content: row.get(3)?,
                operator_id: row.get(4)?,
                operator_name: row.get(5)?,
                created_at: row.get(6)?,
            })
        })
        .unwrap();

    rows.filter_map(|r| r.ok()).collect()
}

fn get_versions(conn: &rusqlite::Connection, work_order_id: &str) -> Vec<VersionControl> {
    let mut stmt = conn
        .prepare(
            "SELECT id, work_order_id, version, snapshot, operator_id, created_at \
             FROM version_control WHERE work_order_id = ?1 ORDER BY version ASC",
        )
        .unwrap();
    let rows = stmt
        .query_map(&[work_order_id], |row| {
            Ok(VersionControl {
                id: row.get(0)?,
                work_order_id: row.get(1)?,
                version: row.get(2)?,
                snapshot: row.get(3)?,
                operator_id: row.get(4)?,
                created_at: row.get(5)?,
            })
        })
        .unwrap();

    rows.filter_map(|r| r.ok()).collect()
}

pub fn routes() -> Vec<rocket::Route> {
    routes![
        health,
        login,
        list_work_orders,
        get_work_order,
        transition_status,
        batch_import,
        get_flow_logs,
        get_audit_notes_api,
        get_versions_api,
        add_audit_note,
    ]
}

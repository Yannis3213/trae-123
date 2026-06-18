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

            let status_conflicts = detect_status_conflicts(&conn, &o.id);

            Json(serde_json::json!({
                "success": true,
                "data": {
                    "order": o,
                    "diff_fields": parsed_diff,
                    "flow_logs": flow_logs,
                    "audit_notes": audit_notes,
                    "versions": versions,
                    "status_conflicts": status_conflicts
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

    let current: Result<(String, String, String), _> = conn.query_row(
        "SELECT status, stage, current_handler_id FROM arbitration_work_orders WHERE id = ?1",
        &[id],
        |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
    );

    let (current_status, current_stage, current_handler_id) = match current {
        Ok(s) => s,
        Err(_) => return Json(serde_json::json!({ "success": false, "error": "工单不存在" })),
    };

    if current_status == req.to_status {
        return Json(serde_json::json!({
            "success": false,
            "error": format!("状态冲突：工单已处于「{}」状态，无需重复操作", status_label(&req.to_status))
        }));
    }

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

    if operator_role.is_empty() {
        return Json(serde_json::json!({ "success": false, "error": "操作人不存在" }));
    }

    let (valid, error_msg) = validate_transition(&current_status, &req.to_status, &operator_role);
    if !valid {
        return Json(serde_json::json!({
            "success": false,
            "error": error_msg
        }));
    }

    if current_handler_id != req.operator_id {
        return Json(serde_json::json!({
            "success": false,
            "error": "仅当前处理人可执行状态流转"
        }));
    }

    if let Some(conflict) = check_consecutive_conflict(&conn, id, &req.to_status, &req.operator_id) {
        return Json(serde_json::json!({
            "success": false,
            "error": format!("状态冲突：{}", conflict)
        }));
    }

    let (next_role, next_stage) = determine_next_handler(&req.to_status);

    let next_handler = match find_user_by_role(&conn, &next_role) {
        Some(u) => u,
        None => return Json(serde_json::json!({
            "success": false,
            "error": format!("未找到{}角色的用户", role_label(&next_role))
        })),
    };

    let now = Utc::now().to_rfc3339();
    let log_id = Uuid::new_v4().to_string();

    conn.execute(
        "INSERT INTO status_flow_log (id, work_order_id, from_status, to_status, operator_id, operator_name, operator_role, remark, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        rusqlite::params![log_id, id, current_status, req.to_status, req.operator_id, operator_name, operator_role, req.remark, now],
    ).unwrap();

    let note_id = Uuid::new_v4().to_string();
    let note_content = format!(
        "状态变更：{} -> {}，操作人：{}，下一处理人：{}",
        status_label(&current_status),
        status_label(&req.to_status),
        operator_name,
        next_handler.1
    );
    conn.execute(
        "INSERT INTO audit_notes (id, work_order_id, note_type, content, operator_id, operator_name, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        rusqlite::params![note_id, id, "status_change", note_content, req.operator_id, operator_name, now],
    ).unwrap();

    let stage_note_content = format!(
        "阶段变更：{} -> {}（{}）",
        stage_label(&current_stage),
        stage_label(&next_stage),
        stage_label(&next_stage)
    );
    let stage_note_id = Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO audit_notes (id, work_order_id, note_type, content, operator_id, operator_name, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        rusqlite::params![stage_note_id, id, "stage_change", stage_note_content, req.operator_id, operator_name, now],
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
        "stage": next_stage,
        "handler_id": next_handler.0,
        "handler_name": next_handler.1,
        "handler_role": next_role,
        "operator_id": req.operator_id,
        "operator_name": operator_name,
        "operator_role": operator_role,
        "from_status": current_status,
        "remark": req.remark
    })
    .to_string();
    conn.execute(
        "INSERT INTO version_control (id, work_order_id, version, snapshot, operator_id, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        rusqlite::params![vc_id, id, new_version, snapshot, req.operator_id, now],
    ).unwrap();

    conn.execute(
        "UPDATE arbitration_work_orders SET status = ?1, stage = ?2, current_handler_id = ?3, current_handler_role = ?4, updated_at = ?5 WHERE id = ?6",
        rusqlite::params![req.to_status, next_stage, next_handler.0, next_role, now, id],
    ).unwrap();

    Json(serde_json::json!({
        "success": true,
        "data": {
            "new_status": req.to_status,
            "new_stage": next_stage,
            "next_handler_id": next_handler.0,
            "next_handler_name": next_handler.1,
            "next_handler_role": next_role
        }
    }))
}

#[post("/work-orders/batch-import", data = "<req>")]
fn batch_import(db: &State<Db>, req: Json<BatchImportRequest>) -> Json<serde_json::Value> {
    let conn = db.lock().unwrap();
    let mut success_count = 0;
    let mut fail_count = 0;
    let mut errors: Vec<ImportError> = Vec::new();
    let mut diff_orders: Vec<WorkOrder> = Vec::new();
    let now = Utc::now().to_rfc3339();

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

    let registrar_handler = find_user_by_role(&conn, "registrar");
    let (handler_id, handler_name) = match &registrar_handler {
        Some((id, name)) => (id.clone(), name.clone()),
        None => {
            return Json(serde_json::json!({
                "success": false,
                "error": "未找到仲裁登记员角色的用户作为默认处理人"
            }))
        }
    };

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

                    let max_version: i32 = conn
                        .query_row(
                            "SELECT COALESCE(MAX(version), 0) FROM version_control WHERE work_order_id = ?1",
                            &[&existing_id],
                            |row| row.get(0),
                        )
                        .unwrap_or(0);
                    let new_version = max_version + 1;
                    let vc_id = Uuid::new_v4().to_string();
                    let snapshot = serde_json::json!({
                        "action": "batch_import_diff",
                        "diff_fields": diffs,
                        "previous_values": {
                            "order_amount": existing_wo.order_amount,
                            "dispute_type": existing_wo.dispute_type,
                            "merchant_name": existing_wo.merchant_name
                        },
                        "import_values": {
                            "order_amount": item.order_amount,
                            "dispute_type": item.dispute_type,
                            "merchant_name": item.merchant_name
                        }
                    })
                    .to_string();
                    conn.execute(
                        "INSERT INTO version_control (id, work_order_id, version, snapshot, operator_id, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                        rusqlite::params![vc_id, existing_id, new_version, snapshot, req.operator_id, now],
                    ).unwrap();

                    let note_id = Uuid::new_v4().to_string();
                    let diff_summary: Vec<String> = diffs.iter().map(|d| {
                        format!("{}: {} -> {}", d.field, format_value(&d.import_value), format_value(&d.online_value))
                    }).collect();
                    let note_content = format!("批量导入检测到差异字段：{}", diff_summary.join("；"));
                    conn.execute(
                        "INSERT INTO audit_notes (id, work_order_id, note_type, content, operator_id, operator_name, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                        rusqlite::params![note_id, existing_id, "import_diff", note_content, req.operator_id, operator_name, now],
                    ).unwrap();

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
                "pending_submit", handler_id, "registrar", "correction",
                item.after_sale_arbitration, item.evidence_collection, item.compensation_confirm,
                "batch_import", "online", 0, "[]",
                item.deadline, is_overdue as i32, missing_evidence as i32, now, now
            ],
        ).unwrap();

        let log_id = Uuid::new_v4().to_string();
        conn.execute(
            "INSERT INTO status_flow_log (id, work_order_id, from_status, to_status, operator_id, operator_name, operator_role, remark, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            rusqlite::params![log_id, id, "", "pending_submit", req.operator_id, operator_name, operator_role, "批量导入创建", now],
        ).unwrap();

        let note_id = Uuid::new_v4().to_string();
        let note_content = format!("批量导入创建工单，分配处理人：{}（{}）", handler_name, "仲裁登记员");
        conn.execute(
            "INSERT INTO audit_notes (id, work_order_id, note_type, content, operator_id, operator_name, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            rusqlite::params![note_id, id, "create", note_content, req.operator_id, operator_name, now],
        ).unwrap();

        if is_overdue {
            let overdue_note_id = Uuid::new_v4().to_string();
            let overdue_note = format!("截止日期{}已过，工单已逾期，请尽快处理", deadline_str);
            conn.execute(
                "INSERT INTO audit_notes (id, work_order_id, note_type, content, operator_id, operator_name, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                rusqlite::params![overdue_note_id, id, "overdue_warning", overdue_note, "system", "系统", now],
            ).unwrap();
        }

        if missing_evidence {
            let missing_note_id = Uuid::new_v4().to_string();
            let missing_note = "证据收集字段为空，缺少证据，请补正";
            conn.execute(
                "INSERT INTO audit_notes (id, work_order_id, note_type, content, operator_id, operator_name, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                rusqlite::params![missing_note_id, id, "missing_evidence", missing_note, "system", "系统", now],
            ).unwrap();
        }

        let vc_id = Uuid::new_v4().to_string();
        let snapshot = serde_json::json!({
            "action": "batch_import_create",
            "status": "pending_submit",
            "stage": "correction",
            "handler_id": handler_id,
            "handler_name": handler_name,
            "handler_role": "registrar",
            "order_no": item.order_no,
            "merchant_name": item.merchant_name,
            "order_amount": item.order_amount,
            "dispute_type": item.dispute_type,
            "is_overdue": is_overdue,
            "missing_evidence": missing_evidence
        })
        .to_string();
        conn.execute(
            "INSERT INTO version_control (id, work_order_id, version, snapshot, operator_id, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            rusqlite::params![vc_id, id, 1, snapshot, req.operator_id, now],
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

#[post("/work-orders/<id>/update-evidence", data = "<req>")]
fn update_evidence(
    db: &State<Db>,
    id: &str,
    req: Json<UpdateEvidenceRequest>,
) -> Json<serde_json::Value> {
    let conn = db.lock().unwrap();

    let current: Result<(String, String, String, String, bool), _> = conn.query_row(
        "SELECT status, stage, current_handler_id, current_handler_role, missing_evidence FROM arbitration_work_orders WHERE id = ?1",
        &[id],
        |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?, row.get::<_, i32>(4)? != 0)),
    );

    let (current_status, _current_stage, current_handler_id, _handler_role, was_missing) = match current {
        Ok(s) => s,
        Err(_) => return Json(serde_json::json!({ "success": false, "error": "工单不存在" })),
    };

    if current_status == "archived" {
        return Json(serde_json::json!({
            "success": false,
            "error": "工单已归档，不可编辑证据材料"
        }));
    }

    if current_status != "returned" {
        return Json(serde_json::json!({
            "success": false,
            "error": format!("当前状态「{}」不可补正证据材料，仅已退回状态可操作", status_label(&current_status))
        }));
    }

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

    if operator_role.is_empty() {
        return Json(serde_json::json!({ "success": false, "error": "操作人不存在" }));
    }

    if operator_role != "registrar" {
        return Json(serde_json::json!({
            "success": false,
            "error": "仅仲裁登记员可在退回状态下补正证据材料"
        }));
    }

    if current_handler_id != req.operator_id {
        return Json(serde_json::json!({
            "success": false,
            "error": "仅当前处理人可补正证据材料"
        }));
    }

    let evidence_collection = req.evidence_collection.clone().unwrap_or_default();
    let missing_evidence = evidence_collection.is_empty();

    let now = Utc::now().to_rfc3339();

    conn.execute(
        "UPDATE arbitration_work_orders SET after_sale_arbitration = ?1, evidence_collection = ?2, compensation_confirm = ?3, missing_evidence = ?4, updated_at = ?5 WHERE id = ?6",
        rusqlite::params![
            req.after_sale_arbitration,
            req.evidence_collection,
            req.compensation_confirm,
            missing_evidence as i32,
            now,
            id
        ],
    ).unwrap();

    let note_id = Uuid::new_v4().to_string();
    let note_content = if was_missing && !missing_evidence {
        "补正证据材料：证据已补充完整，缺证标记已清除".to_string()
    } else {
        let mut changes: Vec<String> = Vec::new();
        if req.after_sale_arbitration.is_some() { changes.push("售后仲裁已更新".to_string()); }
        if req.evidence_collection.is_some() { changes.push("证据收集已更新".to_string()); }
        if req.compensation_confirm.is_some() { changes.push("赔付确认已更新".to_string()); }
        format!("补正材料更新：{}", changes.join("、"))
    };
    conn.execute(
        "INSERT INTO audit_notes (id, work_order_id, note_type, content, operator_id, operator_name, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        rusqlite::params![note_id, id, "correction", note_content, req.operator_id, operator_name, now],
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
        "action": "update_evidence",
        "status": current_status,
        "after_sale_arbitration": req.after_sale_arbitration,
        "evidence_collection": req.evidence_collection,
        "compensation_confirm": req.compensation_confirm,
        "missing_evidence": missing_evidence,
        "was_missing_evidence": was_missing,
        "remark": req.remark
    })
    .to_string();
    conn.execute(
        "INSERT INTO version_control (id, work_order_id, version, snapshot, operator_id, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        rusqlite::params![vc_id, id, new_version, snapshot, req.operator_id, now],
    ).unwrap();

    Json(serde_json::json!({
        "success": true,
        "data": {
            "missing_evidence": missing_evidence,
            "version": new_version,
            "note_id": note_id
        }
    }))
}

#[post("/work-orders/<id>/approve", data = "<req>")]
fn approve_work_order(
    db: &State<Db>,
    id: &str,
    req: Json<ApproveRequest>,
) -> Json<serde_json::Value> {
    let conn = db.lock().unwrap();

    let current: Result<(String, String, String), _> = conn.query_row(
        "SELECT status, stage, current_handler_id FROM arbitration_work_orders WHERE id = ?1",
        &[id],
        |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
    );

    let (current_status, _current_stage, current_handler_id) = match current {
        Ok(s) => s,
        Err(_) => return Json(serde_json::json!({ "success": false, "error": "工单不存在" })),
    };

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

    if operator_role.is_empty() {
        return Json(serde_json::json!({ "success": false, "error": "操作人不存在" }));
    }

    if operator_role != "supervisor" {
        return Json(serde_json::json!({
            "success": false,
            "error": "仅仲裁审核主管可办理通过"
        }));
    }

    if current_handler_id != req.operator_id {
        return Json(serde_json::json!({
            "success": false,
            "error": "仅当前处理人可办理通过"
        }));
    }

    if current_status != "pending_submit" && current_status != "resubmitted" {
        return Json(serde_json::json!({
            "success": false,
            "error": format!("当前状态「{}」不可办理通过，仅待提交或重新提交状态可操作", status_label(&current_status))
        }));
    }

    let to_status = "approved";
    let (next_role, next_stage) = determine_next_handler(to_status);

    let next_handler = match find_user_by_role(&conn, &next_role) {
        Some(u) => u,
        None => return Json(serde_json::json!({
            "success": false,
            "error": format!("未找到{}角色的用户", role_label(&next_role))
        })),
    };

    let now = Utc::now().to_rfc3339();
    let log_id = Uuid::new_v4().to_string();

    conn.execute(
        "INSERT INTO status_flow_log (id, work_order_id, from_status, to_status, operator_id, operator_name, operator_role, remark, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        rusqlite::params![log_id, id, current_status, to_status, req.operator_id, operator_name, operator_role, req.remark, now],
    ).unwrap();

    let note_id = Uuid::new_v4().to_string();
    let note_content = format!(
        "办理通过：状态由「{}」变更为「审核通过」，下一处理人：{}（{}）",
        status_label(&current_status),
        next_handler.1,
        role_label(&next_role)
    );
    conn.execute(
        "INSERT INTO audit_notes (id, work_order_id, note_type, content, operator_id, operator_name, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        rusqlite::params![note_id, id, "approve_note", note_content, req.operator_id, operator_name, now],
    ).unwrap();

    let stage_note_id = Uuid::new_v4().to_string();
    let stage_note = format!("阶段变更：办理 -> 归档（审核通过）");
    conn.execute(
        "INSERT INTO audit_notes (id, work_order_id, note_type, content, operator_id, operator_name, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        rusqlite::params![stage_note_id, id, "stage_change", stage_note, req.operator_id, operator_name, now],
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
        "action": "approve",
        "from_status": current_status,
        "to_status": to_status,
        "stage": next_stage,
        "handler_id": next_handler.0,
        "handler_name": next_handler.1,
        "handler_role": next_role,
        "operator_id": req.operator_id,
        "operator_name": operator_name,
        "operator_role": operator_role,
        "remark": req.remark
    })
    .to_string();
    conn.execute(
        "INSERT INTO version_control (id, work_order_id, version, snapshot, operator_id, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        rusqlite::params![vc_id, id, new_version, snapshot, req.operator_id, now],
    ).unwrap();

    conn.execute(
        "UPDATE arbitration_work_orders SET status = ?1, stage = ?2, current_handler_id = ?3, current_handler_role = ?4, updated_at = ?5 WHERE id = ?6",
        rusqlite::params![to_status, next_stage, next_handler.0, next_role, now, id],
    ).unwrap();

    Json(serde_json::json!({
        "success": true,
        "data": {
            "new_status": to_status,
            "new_stage": next_stage,
            "next_handler_id": next_handler.0,
            "next_handler_name": next_handler.1,
            "next_handler_role": next_role
        }
    }))
}

#[post("/work-orders/<id>/archive", data = "<req>")]
fn archive_work_order(
    db: &State<Db>,
    id: &str,
    req: Json<ArchiveRequest>,
) -> Json<serde_json::Value> {
    let conn = db.lock().unwrap();

    let current: Result<(String, String, String), _> = conn.query_row(
        "SELECT status, stage, current_handler_id FROM arbitration_work_orders WHERE id = ?1",
        &[id],
        |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
    );

    let (current_status, _current_stage, current_handler_id) = match current {
        Ok(s) => s,
        Err(_) => return Json(serde_json::json!({ "success": false, "error": "工单不存在" })),
    };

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

    if operator_role.is_empty() {
        return Json(serde_json::json!({ "success": false, "error": "操作人不存在" }));
    }

    if operator_role != "reviewer" {
        return Json(serde_json::json!({
            "success": false,
            "error": "仅B2B复核负责人可执行归档操作"
        }));
    }

    if current_handler_id != req.operator_id {
        return Json(serde_json::json!({
            "success": false,
            "error": "仅当前处理人可执行归档操作"
        }));
    }

    if current_status != "approved" {
        return Json(serde_json::json!({
            "success": false,
            "error": format!("当前状态「{}」不可归档，仅审核通过状态可执行归档", status_label(&current_status))
        }));
    }

    let to_status = "archived";
    let (_next_role, next_stage) = determine_next_handler(to_status);

    let now = Utc::now().to_rfc3339();
    let log_id = Uuid::new_v4().to_string();

    conn.execute(
        "INSERT INTO status_flow_log (id, work_order_id, from_status, to_status, operator_id, operator_name, operator_role, remark, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        rusqlite::params![log_id, id, current_status, to_status, req.operator_id, operator_name, operator_role, req.remark, now],
    ).unwrap();

    let note_id = Uuid::new_v4().to_string();
    let note_content = format!(
        "归档确认：工单由「{}」变更为「已归档」，流程完成",
        status_label(&current_status)
    );
    conn.execute(
        "INSERT INTO audit_notes (id, work_order_id, note_type, content, operator_id, operator_name, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        rusqlite::params![note_id, id, "archive_note", note_content, req.operator_id, operator_name, now],
    ).unwrap();

    let stage_note_id = Uuid::new_v4().to_string();
    let stage_note = "阶段确认：归档阶段完成，工单流程结束".to_string();
    conn.execute(
        "INSERT INTO audit_notes (id, work_order_id, note_type, content, operator_id, operator_name, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        rusqlite::params![stage_note_id, id, "stage_change", stage_note, req.operator_id, operator_name, now],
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
        "action": "archive",
        "from_status": current_status,
        "to_status": to_status,
        "stage": next_stage,
        "archived_by": req.operator_id,
        "archived_by_name": operator_name,
        "archived_by_role": operator_role,
        "remark": req.remark
    })
    .to_string();
    conn.execute(
        "INSERT INTO version_control (id, work_order_id, version, snapshot, operator_id, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        rusqlite::params![vc_id, id, new_version, snapshot, req.operator_id, now],
    ).unwrap();

    conn.execute(
        "UPDATE arbitration_work_orders SET status = ?1, stage = ?2, updated_at = ?3 WHERE id = ?4",
        rusqlite::params![to_status, next_stage, now, id],
    ).unwrap();

    Json(serde_json::json!({
        "success": true,
        "data": {
            "new_status": to_status,
            "new_stage": next_stage,
            "archived": true,
            "version": new_version
        }
    }))
}

fn validate_transition(from: &str, to: &str, role: &str) -> (bool, String) {
    match (from, to, role) {
        ("pending_submit", "returned", "supervisor") => (true, String::new()),
        ("pending_submit", "returned", "reviewer") => (true, String::new()),
        ("pending_submit", "approved", "supervisor") => (true, String::new()),

        ("returned", "resubmitted", "registrar") => (true, String::new()),
        ("returned", "resubmitted", _) => (false, format!("角色「{}」无权限提交补正，仅仲裁登记员可操作", role_label(role))),

        ("resubmitted", "returned", "supervisor") => (true, String::new()),
        ("resubmitted", "returned", "reviewer") => (true, String::new()),
        ("resubmitted", "approved", "supervisor") => (true, String::new()),

        ("approved", "returned", "reviewer") => (true, String::new()),
        ("approved", "archived", "reviewer") => (true, String::new()),

        ("archived", _, _) => (false, "工单已归档，不可变更状态".to_string()),

        _ => (false, format!("不允许的状态流转：{} -> {}", status_label(from), status_label(to))),
    }
}

fn determine_next_handler(to_status: &str) -> (String, String) {
    match to_status {
        "returned" => ("registrar".to_string(), "correction".to_string()),
        "resubmitted" => ("supervisor".to_string(), "processing".to_string()),
        "approved" => ("reviewer".to_string(), "archiving".to_string()),
        "archived" => ("reviewer".to_string(), "archiving".to_string()),
        _ => ("registrar".to_string(), "correction".to_string()),
    }
}

fn find_user_by_role(conn: &rusqlite::Connection, role: &str) -> Option<(String, String)> {
    conn.query_row(
        "SELECT id, display_name FROM users WHERE role = ?1 LIMIT 1",
        &[role],
        |row| Ok((row.get(0)?, row.get(1)?)),
    ).ok()
}

fn check_consecutive_conflict(
    conn: &rusqlite::Connection,
    work_order_id: &str,
    to_status: &str,
    operator_id: &str,
) -> Option<String> {
    let last_log: Result<(String, String, String), _> = conn.query_row(
        "SELECT to_status, operator_id, operator_name FROM status_flow_log WHERE work_order_id = ?1 ORDER BY created_at DESC LIMIT 1",
        &[work_order_id],
        |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
    );

    if let Ok((last_status, last_op_id, last_op_name)) = last_log {
        if last_status == to_status && last_op_id == operator_id {
            return Some(format!(
                "您（{}）上次操作已将工单置为「{}」，请勿重复操作",
                last_op_name,
                status_label(to_status)
            ));
        }
    }
    None
}

fn detect_status_conflicts(conn: &rusqlite::Connection, work_order_id: &str) -> Vec<serde_json::Value> {
    let mut conflicts = Vec::new();

    let order: Result<(bool, bool, bool), _> = conn.query_row(
        "SELECT is_overdue, missing_evidence, has_diff FROM arbitration_work_orders WHERE id = ?1",
        &[work_order_id],
        |row| Ok((row.get::<_, i32>(0)? != 0, row.get::<_, i32>(1)? != 0, row.get::<_, i32>(2)? != 0)),
    );

    if let Ok((is_overdue, missing_evidence, has_diff)) = order {
        if is_overdue {
            conflicts.push(serde_json::json!({
                "type": "overdue",
                "label": "逾期",
                "description": "工单已超过截止日期",
                "severity": "danger"
            }));
        }
        if missing_evidence {
            conflicts.push(serde_json::json!({
                "type": "missing_evidence",
                "label": "缺证据",
                "description": "证据收集字段不完整",
                "severity": "warning"
            }));
        }
        if has_diff {
            conflicts.push(serde_json::json!({
                "type": "import_diff",
                "label": "导入差异",
                "description": "批量导入数据与线上记录不一致",
                "severity": "warning"
            }));
        }
    }

    let logs = get_status_flow_logs(conn, work_order_id);
    for window in logs.windows(2) {
        if window[0].operator_id == window[1].operator_id
            && window[0].from_status == window[1].to_status
            && window[0].to_status == window[1].from_status
        {
            conflicts.push(serde_json::json!({
                "type": "status_loop",
                "label": "状态回流",
                "description": format!("操作人{}在{}和{}之间循环操作", window[0].operator_name, status_label(&window[0].from_status), status_label(&window[0].to_status)),
                "severity": "warning",
                "timestamp": window[1].created_at
            }));
        }
    }

    conflicts
}

fn status_label(s: &str) -> &str {
    match s {
        "pending_submit" => "待提交",
        "returned" => "已退回",
        "resubmitted" => "重新提交",
        "approved" => "审核通过",
        "archived" => "已归档",
        _ => s,
    }
}

fn stage_label(s: &str) -> &str {
    match s {
        "correction" => "补正",
        "processing" => "办理",
        "archiving" => "归档",
        _ => s,
    }
}

fn role_label(s: &str) -> &str {
    match s {
        "registrar" => "仲裁登记员",
        "supervisor" => "仲裁审核主管",
        "reviewer" => "B2B复核负责人",
        _ => s,
    }
}

fn format_value(v: &serde_json::Value) -> String {
    match v {
        serde_json::Value::String(s) => s.clone(),
        serde_json::Value::Number(n) => n.to_string(),
        _ => v.to_string(),
    }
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
        update_evidence,
        approve_work_order,
        archive_work_order,
    ]
}

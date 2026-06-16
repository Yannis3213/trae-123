use rusqlite::{Connection, params};
use chrono::{DateTime, Datelike, Utc, Duration};
use crate::models::*;

pub struct AppState {
    pub conn: Connection,
}

pub fn init_db(database_url: &str) -> Result<Connection, Box<dyn std::error::Error>> {
    let conn = Connection::open(database_url)?;
    conn.execute_batch(include_str!("../schema.sql"))?;
    seed_demo_data(&conn)?;
    Ok(conn)
}

fn seed_demo_data(conn: &Connection) -> Result<(), Box<dyn std::error::Error>> {
    let count: i64 = conn.query_row("SELECT COUNT(*) FROM users", [], |row| row.get(0))?;
    if count > 0 {
        return Ok(());
    }

    let password_hash = bcrypt::hash("123456", bcrypt::DEFAULT_COST)?;

    let users = vec![
        ("registrar", &password_hash, "inquiry_registrar", "张登记"),
        ("supervisor", &password_hash, "inquiry_supervisor", "李审核"),
        ("reviewer", &password_hash, "b2b_reviewer", "王复核"),
    ];

    for (username, pwd_hash, role, name) in &users {
        conn.execute(
            "INSERT INTO users (username, password_hash, role, name) VALUES (?1, ?2, ?3, ?4)",
            params![username, pwd_hash, role, name],
        )?;
    }

    let now = Utc::now();

    for i in 1..=15 {
        let order_no = format!("XJ{:04}{:04}", now.year(), i);
        let status = match i % 5 {
            0 => "pending_review",
            1 => "correction",
            2 => "handling",
            3 => "review",
            _ => "archived",
        };

        let current_role = match status {
            "pending_review" | "correction" => "inquiry_registrar",
            "handling" => "inquiry_supervisor",
            "review" | "archived" => "b2b_reviewer",
            "returned" => "inquiry_registrar",
            _ => "inquiry_registrar",
        };

        let deadline = match i % 3 {
            0 => now + Duration::days(1),
            1 => now - Duration::days(1),
            _ => now + Duration::days(7),
        };

        let supplier_name = format!("供应商{:02}有限公司", i);
        let product_name = format!("商品型号 A-{:03}", i);
        let quantity = 100 * i as i64;
        let unit_price = 50.0 + (i as f64) * 10.0;
        let total_amount = quantity as f64 * unit_price;

        let handled_by = if status == "handling" || status == "review" || status == "archived" {
            Some(2)
        } else {
            None
        };

        let reviewed_by = if status == "review" || status == "archived" {
            Some(3)
        } else {
            None
        };

        conn.execute(
            r#"INSERT INTO inquiry_orders
            (order_no, supplier_name, product_name, quantity, unit_price, total_amount,
             contact_person, contact_phone, remark, status, current_role, deadline,
             created_by, handled_by, reviewed_by)
            VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)"#,
            params![
                order_no,
                supplier_name,
                product_name,
                quantity,
                unit_price,
                total_amount,
                format!("联系人{}", i),
                format!("1380000{:04}", i),
                format!("备注信息-{}", i),
                status,
                current_role,
                deadline.to_rfc3339(),
                1,
                handled_by,
                reviewed_by,
            ],
        )?;

        let order_id = i as i64;

        if i % 3 == 0 {
            conn.execute(
                r#"INSERT INTO inquiry_exceptions (order_id, exception_type, description)
                VALUES (?1, ?2, ?3)"#,
                params![order_id, "missing_materials", "缺少营业执照和资质证明文件"],
            )?;
        }

        if i % 4 == 0 {
            conn.execute(
                r#"INSERT INTO inquiry_exceptions (order_id, exception_type, description, resolved)
                VALUES (?1, ?2, ?3, 1)"#,
                params![order_id, "overdue", "超过办理期限未处理"],
            )?;
        }
    }

    for i in 1..=15 {
        let order_id = i as i64;
        conn.execute(
            r#"INSERT INTO inquiry_status_history
            (order_id, from_status, to_status, operator_id, operator_role, operator_name, action, remark)
            VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)"#,
            params![
                order_id,
                "",
                "pending_review",
                1,
                "inquiry_registrar",
                "张登记",
                "create",
                format!("创建询价单编号XJ{:04}{:04}", now.year(), i),
            ],
        )?;
    }

    Ok(())
}

pub fn get_user_by_username(conn: &Connection, username: &str) -> Option<User> {
    conn.query_row(
        "SELECT id, username, password_hash, role, name, created_at FROM users WHERE username = ?1",
        params![username],
        |row| {
            let role: String = row.get(3)?;
            Ok(User {
                id: row.get(0)?,
                username: row.get(1)?,
                password_hash: row.get(2)?,
                role: role.clone(),
                role_name: get_role_name(&role).to_string(),
                name: row.get(4)?,
                created_at: row.get(5)?,
            })
        },
    ).ok()
}

pub fn get_user_by_id(conn: &Connection, user_id: i64) -> Option<User> {
    conn.query_row(
        "SELECT id, username, password_hash, role, name, created_at FROM users WHERE id = ?1",
        params![user_id],
        |row| {
            let role: String = row.get(3)?;
            Ok(User {
                id: row.get(0)?,
                username: row.get(1)?,
                password_hash: row.get(2)?,
                role: role.clone(),
                role_name: get_role_name(&role).to_string(),
                name: row.get(4)?,
                created_at: row.get(5)?,
            })
        },
    ).ok()
}

pub fn get_user_name(conn: &Connection, user_id: i64) -> Option<String> {
    conn.query_row(
        "SELECT name FROM users WHERE id = ?1",
        params![user_id],
        |row| row.get(0),
    ).ok()
}

fn get_order_exceptions(conn: &Connection, order_id: i64) -> Vec<String> {
    let mut stmt = conn.prepare(
        "SELECT exception_type FROM inquiry_exceptions WHERE order_id = ?1 AND resolved = 0"
    ).unwrap();
    let rows = stmt.query_map(params![order_id], |row| row.get(0));
    match rows {
        Ok(iter) => iter.filter_map(|r| r.ok()).collect(),
        Err(_) => vec![],
    }
}

pub fn list_inquiry_orders(
    conn: &Connection,
    query: &ListQuery,
    current_role: &str,
) -> Result<(Vec<InquiryOrder>, i64), String> {
    let page = query.page.unwrap_or(1);
    let page_size = query.page_size.unwrap_or(20);
    let offset = (page - 1) * page_size;

    let mut sql_where = vec!["1=1".to_string()];
    let mut params_list: Vec<String> = vec![];

    sql_where.push("current_role = ?".to_string());
    params_list.push(current_role.to_string());

    if let Some(status) = &query.status {
        sql_where.push("status = ?".to_string());
        params_list.push(status.clone());
    }

    if let Some(keyword) = &query.keyword {
        sql_where.push("(order_no LIKE ? OR supplier_name LIKE ? OR product_name LIKE ?)".to_string());
        let kw = format!("%{}%", keyword);
        params_list.push(kw.clone());
        params_list.push(kw.clone());
        params_list.push(kw);
    }

    if let Some(_etype) = &query.exception_type {
        sql_where.push("EXISTS (SELECT 1 FROM inquiry_exceptions e WHERE e.order_id = inquiry_orders.id AND e.exception_type = ? AND e.resolved = 0)".to_string());
        params_list.push(_etype.clone());
    }

    let where_clause = sql_where.join(" AND ");

    let count_sql = format!(
        "SELECT COUNT(*) FROM inquiry_orders WHERE {}",
        where_clause
    );

    let count_params: Vec<&dyn rusqlite::ToSql> = params_list.iter()
        .map(|s| s as &dyn rusqlite::ToSql)
        .collect();

    let total: i64 = conn.query_row(&count_sql, count_params.as_slice(), |row| row.get(0))
        .map_err(|e| e.to_string())?;

    let data_sql = format!(
        r#"SELECT id, order_no, supplier_name, product_name, quantity, unit_price, total_amount,
           contact_person, contact_phone, remark, status, current_role, deadline,
           created_by, handled_by, reviewed_by, correction_remark, return_reason,
           evidence_files, version, created_at, updated_at
           FROM inquiry_orders WHERE {}
           ORDER BY created_at DESC LIMIT ? OFFSET ?"#,
        where_clause
    );

    let mut data_params: Vec<&dyn rusqlite::ToSql> = params_list.iter()
        .map(|s| s as &dyn rusqlite::ToSql)
        .collect();
    data_params.push(&page_size);
    data_params.push(&offset);

    let mut stmt = conn.prepare(&data_sql).map_err(|e| e.to_string())?;
    let rows = stmt.query_map(data_params.as_slice(), |row| {
        let status: String = row.get(10)?;
        let current_role_str: String = row.get(11)?;
        let deadline: DateTime<Utc> = row.get(12)?;
        let created_by: i64 = row.get(13)?;
        let handled_by: Option<i64> = row.get(14)?;
        let reviewed_by: Option<i64> = row.get(15)?;
        let id: i64 = row.get(0)?;
        let now = Utc::now();
        let is_overdue = deadline < now && status != "archived";
        let is_expiring = (deadline - now).num_days() <= 3 && (deadline - now).num_days() >= 0 && status != "archived";

        Ok(InquiryOrder {
            id,
            order_no: row.get(1)?,
            supplier_name: row.get(2)?,
            product_name: row.get(3)?,
            quantity: row.get(4)?,
            unit_price: row.get(5)?,
            total_amount: row.get(6)?,
            contact_person: row.get(7)?,
            contact_phone: row.get(8)?,
            remark: row.get(9)?,
            status: status.clone(),
            status_name: get_status_name(&status).to_string(),
            current_role: current_role_str.clone(),
            current_role_name: get_role_name(&current_role_str).to_string(),
            deadline,
            created_by,
            created_by_name: get_user_name(&conn, created_by),
            handled_by,
            handled_by_name: handled_by.and_then(|id| get_user_name(&conn, id)),
            reviewed_by,
            reviewed_by_name: reviewed_by.and_then(|id| get_user_name(&conn, id)),
            correction_remark: row.get(16)?,
            return_reason: row.get(17)?,
            evidence_files: row.get(18)?,
            version: row.get(19)?,
            is_overdue,
            is_expiring,
            exception_types: get_order_exceptions(&conn, id),
            created_at: row.get(20)?,
            updated_at: row.get(21)?,
        })
    }).map_err(|e| e.to_string())?;

    let mut items = vec![];
    for row in rows {
        items.push(row.map_err(|e| e.to_string())?);
    }

    Ok((items, total))
}

pub fn get_inquiry_order(conn: &Connection, id: i64) -> Option<InquiryOrder> {
    conn.query_row(
        r#"SELECT id, order_no, supplier_name, product_name, quantity, unit_price, total_amount,
           contact_person, contact_phone, remark, status, current_role, deadline,
           created_by, handled_by, reviewed_by, correction_remark, return_reason,
           evidence_files, version, created_at, updated_at
           FROM inquiry_orders WHERE id = ?1"#,
        params![id],
        |row| {
            let status: String = row.get(10)?;
            let current_role_str: String = row.get(11)?;
            let deadline: DateTime<Utc> = row.get(12)?;
            let created_by: i64 = row.get(13)?;
            let handled_by: Option<i64> = row.get(14)?;
            let reviewed_by: Option<i64> = row.get(15)?;
            let order_id: i64 = row.get(0)?;
            let now = Utc::now();
            let is_overdue = deadline < now && status != "archived";
            let is_expiring = (deadline - now).num_days() <= 3 && (deadline - now).num_days() >= 0 && status != "archived";

            Ok(InquiryOrder {
                id: order_id,
                order_no: row.get(1)?,
                supplier_name: row.get(2)?,
                product_name: row.get(3)?,
                quantity: row.get(4)?,
                unit_price: row.get(5)?,
                total_amount: row.get(6)?,
                contact_person: row.get(7)?,
                contact_phone: row.get(8)?,
                remark: row.get(9)?,
                status: status.clone(),
                status_name: get_status_name(&status).to_string(),
                current_role: current_role_str.clone(),
                current_role_name: get_role_name(&current_role_str).to_string(),
                deadline,
                created_by,
                created_by_name: get_user_name(&conn, created_by),
                handled_by,
                handled_by_name: handled_by.and_then(|id| get_user_name(&conn, id)),
                reviewed_by,
                reviewed_by_name: reviewed_by.and_then(|id| get_user_name(&conn, id)),
                correction_remark: row.get(16)?,
                return_reason: row.get(17)?,
                evidence_files: row.get(18)?,
                version: row.get(19)?,
                is_overdue,
                is_expiring,
                exception_types: get_order_exceptions(&conn, order_id),
                created_at: row.get(20)?,
                updated_at: row.get(21)?,
            })
        },
    ).ok()
}

pub fn create_inquiry_order(
    conn: &Connection,
    req: &CreateOrderRequest,
    user_id: i64,
) -> Result<InquiryOrder, String> {
    let now = Utc::now();
    let deadline = now + Duration::days(req.deadline_days.unwrap_or(7));
    let order_no = format!("XJ{}{}", now.format("%Y%m%d"), rand_id());
    let total_amount = req.quantity as f64 * req.unit_price;

    conn.execute(
        r#"INSERT INTO inquiry_orders
        (order_no, supplier_name, product_name, quantity, unit_price, total_amount,
         contact_person, contact_phone, remark, status, current_role, deadline, created_by)
        VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)"#,
        params![
            order_no,
            req.supplier_name,
            req.product_name,
            req.quantity,
            req.unit_price,
            total_amount,
            req.contact_person,
            req.contact_phone,
            req.remark,
            "pending_review",
            "inquiry_registrar",
            deadline.to_rfc3339(),
            user_id,
        ],
    ).map_err(|e| e.to_string())?;

    let id = conn.last_insert_rowid();

    let user_name = get_user_name(conn, user_id).unwrap_or_default();
    add_status_history(conn, id, "", "pending_review", user_id, "inquiry_registrar", &user_name, "create", Some("创建询价单".to_string()))?;

    add_audit_trail(conn, user_id, "inquiry_registrar", &user_name, "create", "inquiry_order", id, Some(format!("创建询价单 {}", order_no)))?;

    get_inquiry_order(conn, id).ok_or_else(|| "创建失败".to_string())
}

fn rand_id() -> String {
    use std::time::{SystemTime, UNIX_EPOCH};
    let nanos = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_nanos() % 10000;
    format!("{:04}", nanos)
}

pub fn correct_inquiry_order(
    conn: &Connection,
    id: i64,
    req: &CorrectOrderRequest,
    user_id: i64,
) -> Result<InquiryOrder, String> {
    let order = get_inquiry_order(conn, id).ok_or_else(|| "询价单不存在".to_string())?;

    if order.status != "correction" && order.status != "pending_review" {
        return Err("当前状态不允许补正".to_string());
    }

    if order.version != req.version {
        add_exception(conn, id, "concurrent_conflict", "并发冲突：版本号不匹配，数据已被修改".to_string())?;
        return Err("并发冲突：数据已被修改，请刷新后重试".to_string());
    }

    let user = get_user_by_id(conn, user_id).ok_or_else(|| "用户不存在".to_string())?;
    if user.role != "inquiry_registrar" {
        return Err("只有询价登记员可以补正".to_string());
    }

    let supplier_name = req.supplier_name.as_ref().unwrap_or(&order.supplier_name);
    let product_name = req.product_name.as_ref().unwrap_or(&order.product_name);
    let quantity = req.quantity.unwrap_or(order.quantity);
    let unit_price = req.unit_price.unwrap_or(order.unit_price);
    let total_amount = quantity as f64 * unit_price;

    conn.execute(
        r#"UPDATE inquiry_orders SET
        supplier_name = ?1, product_name = ?2, quantity = ?3, unit_price = ?4,
        total_amount = ?5, contact_person = ?6, contact_phone = ?7, remark = ?8,
        evidence_files = ?9, status = 'handling', current_role = 'inquiry_supervisor',
        version = version + 1, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?10"#,
        params![
            supplier_name,
            product_name,
            quantity,
            unit_price,
            total_amount,
            req.contact_person.as_deref(),
            req.contact_phone.as_deref(),
            req.remark.as_deref(),
            req.evidence_files.as_deref(),
            id,
        ],
    ).map_err(|e| e.to_string())?;

    let user_name = get_user_name(conn, user_id).unwrap_or_default();
    add_status_history(conn, id, &order.status, "handling", user_id, &user.role, &user_name, "correct", Some("补正后提交办理".to_string()))?;

    add_audit_trail(conn, user_id, &user.role, &user_name, "correct", "inquiry_order", id, Some(format!("补正询价单 {}", order.order_no)))?;

    resolve_exception(conn, id, "concurrent_conflict", user_id)?;

    get_inquiry_order(conn, id).ok_or_else(|| "更新失败".to_string())
}

pub fn handle_inquiry_order(
    conn: &Connection,
    id: i64,
    req: &HandleOrderRequest,
    user_id: i64,
) -> Result<InquiryOrder, String> {
    let order = get_inquiry_order(conn, id).ok_or_else(|| "询价单不存在".to_string())?;

    if order.status != "handling" {
        return Err("当前状态不允许办理".to_string());
    }

    if order.version != req.version {
        add_exception(conn, id, "concurrent_conflict", "并发冲突：版本号不匹配，数据已被修改".to_string())?;
        return Err("并发冲突：数据已被修改，请刷新后重试".to_string());
    }

    let user = get_user_by_id(conn, user_id).ok_or_else(|| "用户不存在".to_string())?;
    if user.role != "inquiry_supervisor" {
        return Err("只有询价审核主管可以办理".to_string());
    }

    conn.execute(
        r#"UPDATE inquiry_orders SET
        status = 'review', current_role = 'b2b_reviewer',
        handled_by = ?1, evidence_files = ?2,
        version = version + 1, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?3"#,
        params![
            user_id,
            req.evidence_files.as_deref(),
            id,
        ],
    ).map_err(|e| e.to_string())?;

    let user_name = get_user_name(conn, user_id).unwrap_or_default();
    add_status_history(conn, id, "handling", "review", user_id, &user.role, &user_name, "handle", req.remark.clone())?;

    add_audit_trail(conn, user_id, &user.role, &user_name, "handle", "inquiry_order", id, Some(format!("办理询价单 {}", order.order_no)))?;

    resolve_exception(conn, id, "concurrent_conflict", user_id)?;

    get_inquiry_order(conn, id).ok_or_else(|| "更新失败".to_string())
}

pub fn review_inquiry_order(
    conn: &Connection,
    id: i64,
    req: &ReviewOrderRequest,
    user_id: i64,
) -> Result<InquiryOrder, String> {
    let order = get_inquiry_order(conn, id).ok_or_else(|| "询价单不存在".to_string())?;

    if order.status != "review" {
        return Err("当前状态不允许复核".to_string());
    }

    if order.version != req.version {
        add_exception(conn, id, "concurrent_conflict", "并发冲突：版本号不匹配，数据已被修改".to_string())?;
        return Err("并发冲突：数据已被修改，请刷新后重试".to_string());
    }

    let user = get_user_by_id(conn, user_id).ok_or_else(|| "用户不存在".to_string())?;
    if user.role != "b2b_reviewer" {
        return Err("只有B2B批发平台复核负责人可以复核".to_string());
    }

    let (new_status, new_role, action, return_reason) = if req.passed {
        ("archived", "b2b_reviewer", "review_pass", None)
    } else {
        ("returned", "inquiry_registrar", "review_reject", req.remark.clone())
    };

    conn.execute(
        r#"UPDATE inquiry_orders SET
        status = ?1, current_role = ?2,
        reviewed_by = ?3, evidence_files = ?4, return_reason = ?5,
        version = version + 1, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?6"#,
        params![
            new_status,
            new_role,
            user_id,
            req.evidence_files.as_deref(),
            return_reason,
            id,
        ],
    ).map_err(|e| e.to_string())?;

    let user_name = get_user_name(conn, user_id).unwrap_or_default();
    let action_name = if req.passed { "复核通过并归档" } else { "复核退回" };
    add_status_history(conn, id, "review", new_status, user_id, &user.role, &user_name, action, Some(action_name.to_string()))?;

    add_audit_trail(conn, user_id, &user.role, &user_name, action, "inquiry_order", id, Some(format!("{}询价单 {}", action_name, order.order_no)))?;

    if req.passed {
        resolve_exception(conn, id, "overdue", user_id)?;
    } else {
        add_exception(conn, id, "returned", format!("复核退回：{}", req.remark.clone().unwrap_or_default()))?;
    }
    resolve_exception(conn, id, "concurrent_conflict", user_id)?;

    get_inquiry_order(conn, id).ok_or_else(|| "更新失败".to_string())
}

pub fn return_inquiry_order(
    conn: &Connection,
    id: i64,
    req: &ReturnOrderRequest,
    user_id: i64,
) -> Result<InquiryOrder, String> {
    let order = get_inquiry_order(conn, id).ok_or_else(|| "询价单不存在".to_string())?;

    let user = get_user_by_id(conn, user_id).ok_or_else(|| "用户不存在".to_string())?;

    let can_return = match user.role.as_str() {
        "inquiry_supervisor" => order.status == "handling",
        "b2b_reviewer" => order.status == "review",
        _ => false,
    };

    if !can_return {
        return Err("当前状态或角色不允许退回".to_string());
    }

    let new_status = "correction";
    let new_role = "inquiry_registrar";

    conn.execute(
        r#"UPDATE inquiry_orders SET
        status = ?1, current_role = ?2, correction_remark = ?3,
        version = version + 1, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?4"#,
        params![
            new_status,
            new_role,
            req.reason,
            id,
        ],
    ).map_err(|e| e.to_string())?;

    let user_name = get_user_name(conn, user_id).unwrap_or_default();
    add_status_history(conn, id, &order.status, new_status, user_id, &user.role, &user_name, "return", Some(format!("退回补正：{}", req.reason)))?;

    add_audit_trail(conn, user_id, &user.role, &user_name, "return", "inquiry_order", id, Some(format!("退回询价单 {}：{}", order.order_no, req.reason)))?;

    add_exception(conn, id, "returned", format!("退回补正：{}", req.reason))?;

    get_inquiry_order(conn, id).ok_or_else(|| "更新失败".to_string())
}

pub fn batch_handle_orders(
    conn: &Connection,
    ids: &[i64],
    action: &str,
    remark: Option<String>,
    user_id: i64,
) -> BatchHandleResult {
    let mut success_ids = vec![];
    let mut failed_ids = vec![];

    let user = match get_user_by_id(conn, user_id) {
        Some(u) => u,
        None => {
            for id in ids {
                failed_ids.push(BatchFailedItem { id: *id, reason: "用户不存在".to_string() });
            }
            return BatchHandleResult { success_ids, failed_ids };
        }
    };

    for &id in ids {
        let result = match action {
            "handle" => {
                if user.role == "inquiry_supervisor" {
                    handle_inquiry_order(conn, id, &HandleOrderRequest {
                        remark: remark.clone(),
                        evidence_files: None,
                        version: 1,
                    }, user_id)
                } else {
                    Err("角色无权限".to_string())
                }
            }
            "review_pass" => {
                if user.role == "b2b_reviewer" {
                    review_inquiry_order(conn, id, &ReviewOrderRequest {
                        passed: true,
                        remark: remark.clone(),
                        evidence_files: None,
                        version: 1,
                    }, user_id)
                } else {
                    Err("角色无权限".to_string())
                }
            }
            _ => Err("不支持的批量操作".to_string()),
        };

        match result {
            Ok(_) => success_ids.push(id),
            Err(e) => failed_ids.push(BatchFailedItem { id, reason: e }),
        }
    }

    BatchHandleResult { success_ids, failed_ids }
}

pub fn get_status_history(conn: &Connection, order_id: i64) -> Vec<StatusHistory> {
    let mut stmt = conn.prepare(
        r#"SELECT id, order_id, from_status, to_status, operator_id, operator_role,
           operator_name, action, remark, created_at
           FROM inquiry_status_history WHERE order_id = ?1 ORDER BY created_at DESC"#
    ).unwrap();

    let rows = stmt.query_map(params![order_id], |row| {
        let from_status: String = row.get(2)?;
        let to_status: String = row.get(3)?;
        let operator_role: String = row.get(5)?;
        let action: String = row.get(7)?;

        Ok(StatusHistory {
            id: row.get(0)?,
            order_id: row.get(1)?,
            from_status: from_status.clone(),
            from_status_name: if from_status.is_empty() { "无".to_string() } else { get_status_name(&from_status).to_string() },
            to_status: to_status.clone(),
            to_status_name: get_status_name(&to_status).to_string(),
            operator_id: row.get(4)?,
            operator_role: operator_role.clone(),
            operator_role_name: get_role_name(&operator_role).to_string(),
            operator_name: row.get(6)?,
            action: action.clone(),
            action_name: get_action_name(&action).to_string(),
            remark: row.get(8)?,
            created_at: row.get(9)?,
        })
    });

    match rows {
        Ok(iter) => iter.filter_map(|r| r.ok()).collect(),
        Err(_) => vec![],
    }
}

pub fn get_exceptions(conn: &Connection, order_id: i64) -> Vec<InquiryException> {
    let mut stmt = conn.prepare(
        r#"SELECT id, order_id, exception_type, description, resolved, resolved_at, resolver_id, created_at
           FROM inquiry_exceptions WHERE order_id = ?1 ORDER BY created_at DESC"#
    ).unwrap();

    let rows = stmt.query_map(params![order_id], |row| {
        let etype: String = row.get(2)?;
        Ok(InquiryException {
            id: row.get(0)?,
            order_id: row.get(1)?,
            exception_type: etype.clone(),
            exception_type_name: get_exception_type_name(&etype).to_string(),
            description: row.get(3)?,
            resolved: row.get::<_, i64>(4)? != 0,
            resolved_at: row.get(5)?,
            resolver_id: row.get(6)?,
            created_at: row.get(7)?,
        })
    });

    match rows {
        Ok(iter) => iter.filter_map(|r| r.ok()).collect(),
        Err(_) => vec![],
    }
}

pub fn list_audit_trails(
    conn: &Connection,
    page: u32,
    page_size: u32,
) -> (Vec<AuditTrail>, i64) {
    let offset = (page - 1) * page_size;

    let total: i64 = conn.query_row(
        "SELECT COUNT(*) FROM audit_trails",
        [],
        |row| row.get(0),
    ).unwrap_or(0);

    let mut stmt = conn.prepare(
        r#"SELECT id, user_id, user_role, user_name, action, target_type, target_id, detail, ip_address, created_at
           FROM audit_trails ORDER BY created_at DESC LIMIT ? OFFSET ?"#
    ).unwrap();

    let rows = stmt.query_map(params![page_size, offset], |row| {
        let user_role: String = row.get(2)?;
        let action: String = row.get(4)?;
        Ok(AuditTrail {
            id: row.get(0)?,
            user_id: row.get(1)?,
            user_role: user_role.clone(),
            user_role_name: get_role_name(&user_role).to_string(),
            user_name: row.get(3)?,
            action: action.clone(),
            action_name: get_action_name(&action).to_string(),
            target_type: row.get(5)?,
            target_id: row.get(6)?,
            detail: row.get(7)?,
            ip_address: row.get(8)?,
            created_at: row.get(9)?,
        })
    });

    let items: Vec<AuditTrail> = match rows {
        Ok(iter) => iter.filter_map(|r| r.ok()).collect(),
        Err(_) => vec![],
    };

    (items, total)
}

pub fn get_dashboard_stats(conn: &Connection, current_role: &str) -> DashboardStats {
    let total_count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM inquiry_orders WHERE current_role = ?1",
        params![current_role],
        |row| row.get(0),
    ).unwrap_or(0);

    let pending_count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM inquiry_orders WHERE status = 'pending_review' AND current_role = ?1",
        params![current_role],
        |row| row.get(0),
    ).unwrap_or(0);

    let handling_count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM inquiry_orders WHERE status = 'handling' AND current_role = ?1",
        params![current_role],
        |row| row.get(0),
    ).unwrap_or(0);

    let review_count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM inquiry_orders WHERE status = 'review' AND current_role = ?1",
        params![current_role],
        |row| row.get(0),
    ).unwrap_or(0);

    let archived_count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM inquiry_orders WHERE status = 'archived' AND current_role = ?1",
        params![current_role],
        |row| row.get(0),
    ).unwrap_or(0);

    let now = Utc::now();
    let now_str = now.to_rfc3339();

    let overdue_count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM inquiry_orders WHERE deadline < ?1 AND status != 'archived' AND current_role = ?2",
        params![now_str, current_role],
        |row| row.get(0),
    ).unwrap_or(0);

    let expiring_date = now + Duration::days(3);
    let expiring_str = expiring_date.to_rfc3339();
    let expiring_count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM inquiry_orders WHERE deadline >= ?1 AND deadline <= ?2 AND status != 'archived' AND current_role = ?3",
        params![now_str, expiring_str, current_role],
        |row| row.get(0),
    ).unwrap_or(0);

    let exception_count: i64 = conn.query_row(
        r#"SELECT COUNT(DISTINCT o.id) FROM inquiry_orders o
           INNER JOIN inquiry_exceptions e ON e.order_id = o.id
           WHERE e.resolved = 0 AND o.current_role = ?1"#,
        params![current_role],
        |row| row.get(0),
    ).unwrap_or(0);

    DashboardStats {
        total_count,
        pending_count,
        handling_count,
        review_count,
        archived_count,
        overdue_count,
        expiring_count,
        exception_count,
    }
}

fn add_status_history(
    conn: &Connection,
    order_id: i64,
    from_status: &str,
    to_status: &str,
    operator_id: i64,
    operator_role: &str,
    operator_name: &str,
    action: &str,
    remark: Option<String>,
) -> Result<(), String> {
    conn.execute(
        r#"INSERT INTO inquiry_status_history
        (order_id, from_status, to_status, operator_id, operator_role, operator_name, action, remark)
        VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)"#,
        params![order_id, from_status, to_status, operator_id, operator_role, operator_name, action, remark],
    ).map_err(|e| e.to_string())?;
    Ok(())
}

fn add_exception(
    conn: &Connection,
    order_id: i64,
    exception_type: &str,
    description: String,
) -> Result<(), String> {
    conn.execute(
        r#"INSERT INTO inquiry_exceptions (order_id, exception_type, description)
        VALUES (?1, ?2, ?3)"#,
        params![order_id, exception_type, description],
    ).map_err(|e| e.to_string())?;
    Ok(())
}

fn resolve_exception(
    conn: &Connection,
    order_id: i64,
    exception_type: &str,
    resolver_id: i64,
) -> Result<(), String> {
    conn.execute(
        r#"UPDATE inquiry_exceptions SET resolved = 1, resolved_at = CURRENT_TIMESTAMP, resolver_id = ?1
        WHERE order_id = ?2 AND exception_type = ?3 AND resolved = 0"#,
        params![resolver_id, order_id, exception_type],
    ).map_err(|e| e.to_string())?;
    Ok(())
}

fn add_audit_trail(
    conn: &Connection,
    user_id: i64,
    user_role: &str,
    user_name: &str,
    action: &str,
    target_type: &str,
    target_id: i64,
    detail: Option<String>,
) -> Result<(), String> {
    conn.execute(
        r#"INSERT INTO audit_trails
        (user_id, user_role, user_name, action, target_type, target_id, detail)
        VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)"#,
        params![user_id, user_role, user_name, action, target_type, target_id, detail],
    ).map_err(|e| e.to_string())?;
    Ok(())
}

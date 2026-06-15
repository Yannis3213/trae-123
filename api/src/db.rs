use rusqlite::Connection;
use std::sync::{Arc, Mutex};
use crate::models;

pub type Db = Arc<Mutex<Connection>>;

pub fn init_db(path: &str) -> Result<Db, String> {
    let conn = Connection::open(path).map_err(|e| e.to_string())?;
    conn.execute_batch("PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;")
        .map_err(|e| e.to_string())?;
    create_schema(&conn)?;
    Ok(Arc::new(Mutex::new(conn)))
}

fn create_schema(conn: &Connection) -> Result<(), String> {
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT NOT NULL UNIQUE,
            display_name TEXT NOT NULL,
            role TEXT NOT NULL CHECK(role IN ('window_staff','supervisor','manager')),
            password_hash TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS meter_reading_records (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            meter_code TEXT NOT NULL,
            customer_name TEXT NOT NULL,
            customer_address TEXT NOT NULL,
            reading_value REAL NOT NULL,
            previous_reading REAL NOT NULL DEFAULT 0,
            water_usage REAL NOT NULL DEFAULT 0,
            reading_date TEXT NOT NULL,
            reading_type TEXT NOT NULL DEFAULT 'normal' CHECK(reading_type IN ('normal','estimated','anomaly')),
            status TEXT NOT NULL DEFAULT 'pending_review' CHECK(status IN ('pending_review','review_passed','synchronized','returned')),
            version INTEGER NOT NULL DEFAULT 1,
            handler_id INTEGER NOT NULL,
            handler_role TEXT NOT NULL,
            due_date TEXT NOT NULL,
            has_all_materials INTEGER NOT NULL DEFAULT 0,
            remark TEXT DEFAULT '',
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            FOREIGN KEY (handler_id) REFERENCES users(id)
        );
        CREATE TABLE IF NOT EXISTS attachments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            record_id INTEGER NOT NULL,
            file_name TEXT NOT NULL,
            file_type TEXT NOT NULL,
            file_size INTEGER DEFAULT 0,
            uploaded_by INTEGER NOT NULL,
            uploaded_at TEXT NOT NULL,
            FOREIGN KEY (record_id) REFERENCES meter_reading_records(id) ON DELETE CASCADE,
            FOREIGN KEY (uploaded_by) REFERENCES users(id)
        );
        CREATE TABLE IF NOT EXISTS processing_records (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            record_id INTEGER NOT NULL,
            action TEXT NOT NULL,
            from_status TEXT NOT NULL,
            to_status TEXT NOT NULL,
            handler_id INTEGER NOT NULL,
            handler_name TEXT NOT NULL,
            handler_role TEXT NOT NULL,
            remark TEXT DEFAULT '',
            created_at TEXT NOT NULL,
            FOREIGN KEY (record_id) REFERENCES meter_reading_records(id) ON DELETE CASCADE,
            FOREIGN KEY (handler_id) REFERENCES users(id)
        );
        CREATE TABLE IF NOT EXISTS audit_notes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            record_id INTEGER NOT NULL,
            content TEXT NOT NULL,
            author_id INTEGER NOT NULL,
            author_name TEXT NOT NULL,
            author_role TEXT NOT NULL,
            created_at TEXT NOT NULL,
            FOREIGN KEY (record_id) REFERENCES meter_reading_records(id) ON DELETE CASCADE,
            FOREIGN KEY (author_id) REFERENCES users(id)
        );
        CREATE TABLE IF NOT EXISTS exception_reasons (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            record_id INTEGER NOT NULL,
            reason TEXT NOT NULL,
            created_by INTEGER NOT NULL,
            created_by_name TEXT NOT NULL,
            created_at TEXT NOT NULL,
            FOREIGN KEY (record_id) REFERENCES meter_reading_records(id) ON DELETE CASCADE,
            FOREIGN KEY (created_by) REFERENCES users(id)
        );"
    ).map_err(|e| e.to_string())?;
    Ok(())
}

pub fn get_user_by_username(conn: &Connection, username: &str) -> Result<Option<models::User>, String> {
    let mut stmt = conn.prepare("SELECT id, username, display_name, role FROM users WHERE username = ?1")
        .map_err(|e| e.to_string())?;
    let result = stmt.query_row([username], |row| {
        Ok(models::User {
            id: row.get(0)?,
            username: row.get(1)?,
            display_name: row.get(2)?,
            role: row.get(3)?,
        })
    }).ok();
    Ok(result)
}

pub fn get_user_by_id(conn: &Connection, id: i64) -> Result<Option<models::User>, String> {
    let mut stmt = conn.prepare("SELECT id, username, display_name, role FROM users WHERE id = ?1")
        .map_err(|e| e.to_string())?;
    let result = stmt.query_row([id], |row| {
        Ok(models::User {
            id: row.get(0)?,
            username: row.get(1)?,
            display_name: row.get(2)?,
            role: row.get(3)?,
        })
    }).ok();
    Ok(result)
}

pub fn verify_password(conn: &Connection, username: &str, password: &str) -> Result<bool, String> {
    let mut stmt = conn.prepare("SELECT password_hash FROM users WHERE username = ?1")
        .map_err(|e| e.to_string())?;
    let stored: Option<String> = stmt.query_row([username], |row| row.get(0)).ok();
    Ok(stored.map(|h| h == password).unwrap_or(false))
}

pub fn list_records(conn: &Connection, query: &models::RecordListQuery) -> Result<Vec<models::MeterReadingRecord>, String> {
    let mut sql = String::from(
        "SELECT m.id, m.meter_code, m.customer_name, m.customer_address, m.reading_value, m.previous_reading, \
         m.water_usage, m.reading_date, m.reading_type, m.status, m.version, m.handler_id, m.handler_role, \
         COALESCE(u.display_name, '未指派') as handler_name, \
         m.due_date, m.has_all_materials, m.remark, m.created_at, m.updated_at \
         FROM meter_reading_records m LEFT JOIN users u ON m.handler_id = u.id WHERE 1=1"
    );
    let mut params: Vec<Box<dyn rusqlite::types::ToSql>> = Vec::new();

    if let Some(ref status) = query.status {
        if !status.is_empty() {
            let parts: Vec<&str> = status.split(',').collect();
            if parts.len() > 1 {
                let placeholders: Vec<&str> = (0..parts.len()).map(|_| "?").collect();
                sql.push_str(&format!(" AND m.status IN ({})", placeholders.join(",")));
                for p in parts {
                    params.push(Box::new(p.to_string()));
                }
            } else {
                sql.push_str(" AND m.status = ?");
                params.push(Box::new(status.clone()));
            }
        }
    }
    if let Some(ref role) = query.role {
        if !role.is_empty() {
            sql.push_str(" AND m.handler_role = ?");
            params.push(Box::new(role.clone()));
        }
    }
    if let Some(ref due_status) = query.due_status {
        if !due_status.is_empty() {
            let today = chrono::Local::now().format("%Y-%m-%d").to_string();
            let soon = (chrono::Local::now() + chrono::Duration::days(3)).format("%Y-%m-%d").to_string();
            match due_status.as_str() {
                "normal" => {
                    sql.push_str(" AND m.due_date > ?");
                    params.push(Box::new(soon));
                }
                "due_soon" => {
                    sql.push_str(" AND m.due_date >= ? AND m.due_date <= ?");
                    params.push(Box::new(today));
                    params.push(Box::new(soon));
                }
                "overdue" => {
                    sql.push_str(" AND m.due_date < ?");
                    params.push(Box::new(today));
                }
                _ => {}
            }
        }
    }
    if let Some(ref keyword) = query.keyword {
        if !keyword.is_empty() {
            sql.push_str(" AND (m.meter_code LIKE ? OR m.customer_name LIKE ? OR m.customer_address LIKE ?)");
            let kw = format!("%{}%", keyword);
            params.push(Box::new(kw.clone()));
            params.push(Box::new(kw.clone()));
            params.push(Box::new(kw));
        }
    }
    sql.push_str(" ORDER BY m.updated_at DESC");

    let mut stmt = conn.prepare(&sql).map_err(|e| e.to_string())?;
    let param_refs: Vec<&dyn rusqlite::types::ToSql> = params.iter().map(|p| p.as_ref()).collect();
    let records = stmt.query_map(param_refs.as_slice(), |row| {
        Ok(models::MeterReadingRecord {
            id: row.get(0)?,
            meter_code: row.get(1)?,
            customer_name: row.get(2)?,
            customer_address: row.get(3)?,
            reading_value: row.get(4)?,
            previous_reading: row.get(5)?,
            water_usage: row.get(6)?,
            reading_date: row.get(7)?,
            reading_type: row.get(8)?,
            status: row.get(9)?,
            version: row.get(10)?,
            handler_id: row.get(11)?,
            handler_role: row.get(12)?,
            handler_name: row.get(13)?,
            due_date: row.get(14)?,
            has_all_materials: row.get::<_, i64>(15)? != 0,
            remark: row.get(16)?,
            created_at: row.get(17)?,
            updated_at: row.get(18)?,
        })
    }).map_err(|e| e.to_string())?
    .collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;

    Ok(records)
}

pub fn get_record_by_id(conn: &Connection, id: i64) -> Result<Option<models::MeterReadingRecord>, String> {
    let mut stmt = conn.prepare(
        "SELECT m.id, m.meter_code, m.customer_name, m.customer_address, m.reading_value, m.previous_reading, \
         m.water_usage, m.reading_date, m.reading_type, m.status, m.version, m.handler_id, m.handler_role, \
         COALESCE(u.display_name, '未指派') as handler_name, \
         m.due_date, m.has_all_materials, m.remark, m.created_at, m.updated_at \
         FROM meter_reading_records m LEFT JOIN users u ON m.handler_id = u.id WHERE m.id = ?1"
    ).map_err(|e| e.to_string())?;
    let result = stmt.query_row([id], |row| {
        Ok(models::MeterReadingRecord {
            id: row.get(0)?,
            meter_code: row.get(1)?,
            customer_name: row.get(2)?,
            customer_address: row.get(3)?,
            reading_value: row.get(4)?,
            previous_reading: row.get(5)?,
            water_usage: row.get(6)?,
            reading_date: row.get(7)?,
            reading_type: row.get(8)?,
            status: row.get(9)?,
            version: row.get(10)?,
            handler_id: row.get(11)?,
            handler_role: row.get(12)?,
            handler_name: row.get(13)?,
            due_date: row.get(14)?,
            has_all_materials: row.get::<_, i64>(15)? != 0,
            remark: row.get(16)?,
            created_at: row.get(17)?,
            updated_at: row.get(18)?,
        })
    }).ok();
    Ok(result)
}

pub fn create_record(conn: &Connection, req: &models::CreateRecordRequest, user: &models::User) -> Result<models::MeterReadingRecord, String> {
    let now = chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
    let water_usage = req.reading_value - req.previous_reading;
    let reading_type = req.reading_type.as_deref().unwrap_or("normal");
    let remark = req.remark.as_deref().unwrap_or("");

    conn.execute(
        "INSERT INTO meter_reading_records (meter_code, customer_name, customer_address, reading_value, \
         previous_reading, water_usage, reading_date, reading_type, status, version, handler_id, \
         handler_role, due_date, has_all_materials, remark, created_at, updated_at) \
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 'pending_review', 1, ?9, ?10, ?11, 0, ?12, ?13, ?14)",
        rusqlite::params![
            req.meter_code, req.customer_name, req.customer_address, req.reading_value,
            req.previous_reading, water_usage, req.reading_date, reading_type,
            user.id, user.role, req.due_date, remark, now, now
        ],
    ).map_err(|e| e.to_string())?;

    let id = conn.last_insert_rowid();
    add_processing_record(conn, id, "create", "", "pending_review", user, "")?;
    get_record_by_id(conn, id)?.ok_or("Failed to retrieve created record".into())
}

pub fn update_record(conn: &Connection, id: i64, req: &models::UpdateRecordRequest, user: &models::User) -> Result<models::MeterReadingRecord, String> {
    let existing = get_record_by_id(conn, id)?.ok_or("Record not found")?;
    if existing.version != req.version {
        return Err("版本冲突：记录已被其他人员修改，请刷新后重试".into());
    }
    if existing.status != "pending_review" && existing.status != "returned" {
        return Err("当前状态不允许修改，仅待审核和退回补正状态可编辑".into());
    }
    if user.role != "window_staff" {
        return Err("仅窗口人员可修改抄表记录".into());
    }

    let reading_value = req.reading_value.unwrap_or(existing.reading_value);
    let previous_reading = req.previous_reading.unwrap_or(existing.previous_reading);
    let water_usage = reading_value - previous_reading;
    let now = chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
    let has_all = req.has_all_materials.unwrap_or(existing.has_all_materials) as i64;
    let remark = req.remark.as_deref().unwrap_or(&existing.remark);
    let due_date = req.due_date.as_deref().unwrap_or(&existing.due_date);
    let reading_type = req.reading_type.as_deref().unwrap_or(&existing.reading_type);
    let reading_date = req.reading_date.as_deref().unwrap_or(&existing.reading_date);

    conn.execute(
        "UPDATE meter_reading_records SET reading_value=?1, previous_reading=?2, water_usage=?3, \
         reading_date=?4, reading_type=?5, due_date=?6, has_all_materials=?7, remark=?8, \
         version=version+1, updated_at=?9 WHERE id=?10 AND version=?11",
        rusqlite::params![
            reading_value, previous_reading, water_usage, reading_date, reading_type,
            due_date, has_all, remark, now, id, req.version
        ],
    ).map_err(|e| e.to_string())?;

    if conn.changes() == 0 {
        return Err("版本冲突：记录已被其他人员修改，请刷新后重试".into());
    }

    add_processing_record(conn, id, "update", &existing.status, &existing.status, user, "修改抄表记录")?;
    get_record_by_id(conn, id)?.ok_or("Failed to retrieve updated record".into())
}

pub fn process_record(conn: &Connection, id: i64, req: &models::ProcessRecordRequest, user: &models::User) -> Result<models::MeterReadingRecord, String> {
    let existing = get_record_by_id(conn, id)?.ok_or("记录不存在")?;
    if existing.version != req.version {
        return Err("版本冲突：记录已被其他人员修改，请刷新后重试".into());
    }

    check_handler_permission(&existing, user)?;

    let action = req.action.as_str();
    if action == "complete_materials" {
        let update_req = models::UpdateRecordRequest {
            reading_value: None,
            previous_reading: None,
            reading_date: None,
            reading_type: None,
            due_date: None,
            remark: req.remark.clone(),
            has_all_materials: Some(true),
            version: req.version,
        };
        return complete_materials(conn, id, &update_req, user);
    }
    if action == "return" {
        let return_req = models::ReturnRecordRequest {
            remark: req.remark.clone().unwrap_or("退回".to_string()),
            version: req.version,
        };
        return return_record(conn, id, &return_req, user);
    }

    let next_status = match (action, existing.status.as_str(), user.role.as_str()) {
        ("approve", "pending_review", "supervisor") => "review_passed",
        ("sync", "review_passed", "manager") => "synchronized",
        _ => return Err(format!(
            "越权操作：{}角色无法将状态从{}通过{}动作推进", user.role, existing.status, action
        )),
    };

    if !existing.has_all_materials {
        return Err("资料缺失：必须补齐所有材料后才能推进到下一步".into());
    }

    let today = chrono::Local::now().format("%Y-%m-%d").to_string();
    if existing.due_date < today && existing.status != "returned" {
        add_exception_reason(conn, id, &format!("超期拦截：到期日{}，已逾期，需先处理超期事项再推进", existing.due_date), user)?;
        return Err(format!("超期拦截：到期日{}，记录已逾期，保持待处理状态，请先处理超期", existing.due_date));
    }

    let now = chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
    let remark = req.remark.as_deref().unwrap_or("");
    let (new_handler_role, new_handler_id) = match next_status {
        "review_passed" => ("manager", get_first_manager_id(conn).unwrap_or(3)),
        "synchronized" => ("manager", user.id),
        _ => (existing.handler_role.as_str(), existing.handler_id),
    };

    conn.execute(
        "UPDATE meter_reading_records SET status=?1, version=version+1, handler_id=?2, \
         handler_role=?3, updated_at=?4 WHERE id=?5 AND version=?6",
        rusqlite::params![next_status, new_handler_id, new_handler_role, now, id, req.version],
    ).map_err(|e| e.to_string())?;

    if conn.changes() == 0 {
        return Err("版本冲突：记录已被其他人员修改，请刷新后重试".into());
    }

    let action_label = match action {
        "approve" => "审核通过",
        "sync" => "同步归档",
        _ => action,
    };
    add_processing_record(conn, id, action_label, &existing.status, next_status, user, remark)?;

    if next_status == "review_passed" {
        let manager_name: Option<String> = conn.query_row(
            "SELECT display_name FROM users WHERE id=?1",
            [new_handler_id],
            |row| row.get(0),
        ).ok();
        let manager_name_str = manager_name.unwrap_or_else(|| "营业经理".to_string());
        conn.execute(
            "INSERT INTO audit_notes (record_id, content, author_id, author_name, author_role, created_at) \
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            rusqlite::params![
                id,
                format!("责任人交接：审核通过，责任人由{}（{}）变更为{}（经理）", user.display_name, user.role, manager_name_str),
                user.id,
                user.display_name,
                user.role,
                now
            ],
        ).map_err(|e| e.to_string())?;
    }

    get_record_by_id(conn, id)?.ok_or("Failed to retrieve processed record".into())
}

pub fn return_record(conn: &Connection, id: i64, req: &models::ReturnRecordRequest, user: &models::User) -> Result<models::MeterReadingRecord, String> {
    let existing = get_record_by_id(conn, id)?.ok_or("记录不存在")?;
    if existing.version != req.version {
        return Err("版本冲突：记录已被其他人员修改，请刷新后重试".into());
    }

    check_handler_permission(&existing, user)?;

    match (existing.status.as_str(), user.role.as_str()) {
        ("pending_review", "supervisor") => {},
        ("review_passed", "manager") => {},
        _ => return Err(format!("越权操作：{}角色无法退回状态为{}的记录", user.role, existing.status)),
    }

    let now = chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
    let window_staff_id = get_first_window_staff_id(conn).unwrap_or(1);

    conn.execute(
        "UPDATE meter_reading_records SET status='returned', version=version+1, handler_role='window_staff', \
         handler_id=?1, updated_at=?2 WHERE id=?3 AND version=?4",
        rusqlite::params![window_staff_id, now, id, req.version],
    ).map_err(|e| e.to_string())?;

    if conn.changes() == 0 {
        return Err("版本冲突：记录已被其他人员修改，请刷新后重试".into());
    }

    add_processing_record(conn, id, "return", &existing.status, "returned", user, &req.remark)?;
    add_exception_reason(conn, id, &format!("退回补正：{}", req.remark), user)?;

    let window_staff_name: Option<String> = conn.query_row(
        "SELECT display_name FROM users WHERE id=?1",
        [window_staff_id],
        |row| row.get(0),
    ).ok();
    let window_staff_name_str = window_staff_name.unwrap_or_else(|| "窗口人员".to_string());
    conn.execute(
        "INSERT INTO audit_notes (record_id, content, author_id, author_name, author_role, created_at) \
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        rusqlite::params![
            id,
            format!("责任人交接：退回补正，责任人由{}（{}）变更为{}（窗口人员），退回原因：{}", user.display_name, user.role, window_staff_name_str, req.remark),
            user.id,
            user.display_name,
            user.role,
            now
        ],
    ).map_err(|e| e.to_string())?;

    get_record_by_id(conn, id)?.ok_or("Failed to retrieve returned record".into())
}

fn get_first_window_staff_id(conn: &Connection) -> Result<i64, String> {
    let id: Option<i64> = conn.query_row(
        "SELECT id FROM users WHERE role='window_staff' LIMIT 1",
        [],
        |row| row.get(0),
    ).ok();
    Ok(id.unwrap_or(1))
}

fn get_first_manager_id(conn: &Connection) -> Result<i64, String> {
    let id: Option<i64> = conn.query_row(
        "SELECT id FROM users WHERE role='manager' LIMIT 1",
        [],
        |row| row.get(0),
    ).ok();
    Ok(id.unwrap_or(3))
}

fn check_handler_permission(existing: &models::MeterReadingRecord, user: &models::User) -> Result<(), String> {
    if existing.handler_id != user.id {
        return Err(format!(
            "越权操作：当前记录责任人为{}（ID:{}），您（{}，ID:{}）不是当前责任人，无权推进此记录",
            existing.handler_name, existing.handler_id, user.display_name, user.id
        ));
    }
    if existing.handler_role != user.role {
        return Err(format!(
            "越权操作：当前记录责任人角色为{}，您的角色为{}，角色不匹配，无权推进此记录",
            existing.handler_role, user.role
        ));
    }
    Ok(())
}

pub fn complete_materials(conn: &Connection, id: i64, req: &models::UpdateRecordRequest, user: &models::User) -> Result<models::MeterReadingRecord, String> {
    let existing = get_record_by_id(conn, id)?.ok_or("记录不存在")?;
    if existing.version != req.version {
        return Err("版本冲突：记录已被其他人员修改，请刷新后重试".into());
    }
    if existing.status == "synchronized" {
        return Err("已同步的记录不允许修改材料状态".into());
    }
    if user.role != "window_staff" {
        return Err("仅窗口人员可补齐材料".into());
    }
    if existing.has_all_materials {
        return Err("材料已齐全，无需重复操作".into());
    }

    check_handler_permission(&existing, user)?;

    let now = chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
    let remark = req.remark.as_deref().unwrap_or("");
    
    let (new_status, to_status_label, new_handler_role, new_handler_id) = if existing.status == "returned" {
        let supervisor_id: Option<i64> = conn.query_row(
            "SELECT id FROM users WHERE role='supervisor' LIMIT 1",
            [],
            |row| row.get(0),
        ).ok();
        ("pending_review", "pending_review", "supervisor", supervisor_id.unwrap_or(2))
    } else {
        (existing.status.as_str(), existing.status.as_str(), "window_staff", user.id)
    };

    conn.execute(
        "UPDATE meter_reading_records SET has_all_materials=1, version=version+1, status=?1, handler_id=?2, handler_role=?3, remark=?4, updated_at=?5 WHERE id=?6 AND version=?7",
        rusqlite::params![new_status, new_handler_id, new_handler_role, remark, now, id, req.version],
    ).map_err(|e| e.to_string())?;

    if conn.changes() == 0 {
        return Err("版本冲突：记录已被其他人员修改，请刷新后重试".into());
    }

    add_processing_record(conn, id, "complete_materials", &existing.status, to_status_label, user, &format!("补齐材料{}", if remark.is_empty() { "".to_string() } else { format!("：{}", remark) }))?;

    conn.execute(
        "INSERT INTO attachments (record_id, file_name, file_type, file_size, uploaded_by, uploaded_at) \
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        rusqlite::params![id, "补正材料凭证.pdf", "application/pdf", 102400, user.id, now],
    ).map_err(|e| e.to_string())?;

    conn.execute(
        "INSERT INTO audit_notes (record_id, content, author_id, author_name, author_role, created_at) \
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        rusqlite::params![id, format!("窗口人员{}已补齐相关材料，确认材料齐全", user.display_name), user.id, user.display_name, user.role, now],
    ).map_err(|e| e.to_string())?;

    if existing.status == "returned" {
        conn.execute(
            "INSERT INTO exception_reasons (record_id, reason, created_by, created_by_name, created_at) \
             VALUES (?1, ?2, ?3, ?4, ?5)",
            rusqlite::params![id, format!("补正完成：退回补正材料已补齐，由{}提交复核", user.display_name), user.id, user.display_name, now],
        ).map_err(|e| e.to_string())?;

        let supervisor_name: Option<String> = conn.query_row(
            "SELECT display_name FROM users WHERE id=?1",
            [new_handler_id],
            |row| row.get(0),
        ).ok();
        let supervisor_name_str = supervisor_name.unwrap_or_else(|| "抄表主管".to_string());
        conn.execute(
            "INSERT INTO audit_notes (record_id, content, author_id, author_name, author_role, created_at) \
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            rusqlite::params![
                id,
                format!("责任人交接：补齐材料完成，责任人由{}（窗口人员）变更为{}（抄表主管），提交审核", user.display_name, supervisor_name_str),
                user.id,
                user.display_name,
                user.role,
                now
            ],
        ).map_err(|e| e.to_string())?;
    }

    get_record_by_id(conn, id)?.ok_or("Failed to retrieve updated record".into())
}

pub fn add_processing_record(conn: &Connection, record_id: i64, action: &str, from_status: &str, to_status: &str, user: &models::User, remark: &str) -> Result<(), String> {
    let now = chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
    conn.execute(
        "INSERT INTO processing_records (record_id, action, from_status, to_status, handler_id, \
         handler_name, handler_role, remark, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        rusqlite::params![record_id, action, from_status, to_status, user.id, user.display_name, user.role, remark, now],
    ).map_err(|e| e.to_string())?;
    Ok(())
}

pub fn add_exception_reason(conn: &Connection, record_id: i64, reason: &str, user: &models::User) -> Result<(), String> {
    let now = chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
    conn.execute(
        "INSERT INTO exception_reasons (record_id, reason, created_by, created_by_name, created_at) \
         VALUES (?1, ?2, ?3, ?4, ?5)",
        rusqlite::params![record_id, reason, user.id, user.display_name, now],
    ).map_err(|e| e.to_string())?;
    Ok(())
}

pub fn get_attachments(conn: &Connection, record_id: i64) -> Result<Vec<models::Attachment>, String> {
    let mut stmt = conn.prepare(
        "SELECT id, record_id, file_name, file_type, file_size, uploaded_by, uploaded_at \
         FROM attachments WHERE record_id = ?1 ORDER BY uploaded_at DESC"
    ).map_err(|e| e.to_string())?;
    let items = stmt.query_map([record_id], |row| {
        Ok(models::Attachment {
            id: row.get(0)?,
            record_id: row.get(1)?,
            file_name: row.get(2)?,
            file_type: row.get(3)?,
            file_size: row.get(4)?,
            uploaded_by: row.get(5)?,
            uploaded_at: row.get(6)?,
        })
    }).map_err(|e| e.to_string())?
    .collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
    Ok(items)
}

pub fn add_attachment(conn: &Connection, record_id: i64, req: &models::AddAttachmentRequest, user: &models::User) -> Result<models::Attachment, String> {
    let now = chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
    let file_size = req.file_size.unwrap_or(0);
    conn.execute(
        "INSERT INTO attachments (record_id, file_name, file_type, file_size, uploaded_by, uploaded_at) \
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        rusqlite::params![record_id, req.file_name, req.file_type, file_size, user.id, now],
    ).map_err(|e| e.to_string())?;
    let id = conn.last_insert_rowid();
    Ok(models::Attachment {
        id,
        record_id,
        file_name: req.file_name.clone(),
        file_type: req.file_type.clone(),
        file_size,
        uploaded_by: user.id,
        uploaded_at: now,
    })
}

pub fn get_processing_records(conn: &Connection, record_id: i64) -> Result<Vec<models::ProcessingRecord>, String> {
    let mut stmt = conn.prepare(
        "SELECT id, record_id, action, from_status, to_status, handler_id, handler_name, \
         handler_role, remark, created_at FROM processing_records WHERE record_id = ?1 ORDER BY created_at DESC"
    ).map_err(|e| e.to_string())?;
    let items = stmt.query_map([record_id], |row| {
        Ok(models::ProcessingRecord {
            id: row.get(0)?,
            record_id: row.get(1)?,
            action: row.get(2)?,
            from_status: row.get(3)?,
            to_status: row.get(4)?,
            handler_id: row.get(5)?,
            handler_name: row.get(6)?,
            handler_role: row.get(7)?,
            remark: row.get(8)?,
            created_at: row.get(9)?,
        })
    }).map_err(|e| e.to_string())?
    .collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
    Ok(items)
}

pub fn get_audit_notes(conn: &Connection, record_id: i64) -> Result<Vec<models::AuditNote>, String> {
    let mut stmt = conn.prepare(
        "SELECT id, record_id, content, author_id, author_name, author_role, created_at \
         FROM audit_notes WHERE record_id = ?1 ORDER BY created_at DESC"
    ).map_err(|e| e.to_string())?;
    let items = stmt.query_map([record_id], |row| {
        Ok(models::AuditNote {
            id: row.get(0)?,
            record_id: row.get(1)?,
            content: row.get(2)?,
            author_id: row.get(3)?,
            author_name: row.get(4)?,
            author_role: row.get(5)?,
            created_at: row.get(6)?,
        })
    }).map_err(|e| e.to_string())?
    .collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
    Ok(items)
}

pub fn add_audit_note(conn: &Connection, record_id: i64, req: &models::AddAuditNoteRequest, user: &models::User) -> Result<models::AuditNote, String> {
    let now = chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
    conn.execute(
        "INSERT INTO audit_notes (record_id, content, author_id, author_name, author_role, created_at) \
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        rusqlite::params![record_id, req.content, user.id, user.display_name, user.role, now],
    ).map_err(|e| e.to_string())?;
    let id = conn.last_insert_rowid();
    Ok(models::AuditNote {
        id,
        record_id,
        content: req.content.clone(),
        author_id: user.id,
        author_name: user.display_name.clone(),
        author_role: user.role.clone(),
        created_at: now,
    })
}

pub fn get_exception_reasons(conn: &Connection, record_id: i64) -> Result<Vec<models::ExceptionReason>, String> {
    let mut stmt = conn.prepare(
        "SELECT id, record_id, reason, created_by, created_by_name, created_at \
         FROM exception_reasons WHERE record_id = ?1 ORDER BY created_at DESC"
    ).map_err(|e| e.to_string())?;
    let items = stmt.query_map([record_id], |row| {
        Ok(models::ExceptionReason {
            id: row.get(0)?,
            record_id: row.get(1)?,
            reason: row.get(2)?,
            created_by: row.get(3)?,
            created_by_name: row.get(4)?,
            created_at: row.get(5)?,
        })
    }).map_err(|e| e.to_string())?
    .collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
    Ok(items)
}

pub fn get_stats_overview(conn: &Connection) -> Result<models::StatsOverview, String> {
    let today = chrono::Local::now().format("%Y-%m-%d").to_string();
    let soon = (chrono::Local::now() + chrono::Duration::days(3)).format("%Y-%m-%d").to_string();

    let total: i64 = conn.query_row("SELECT COUNT(*) FROM meter_reading_records", [], |r| r.get(0)).unwrap_or(0);
    let pending_review: i64 = conn.query_row("SELECT COUNT(*) FROM meter_reading_records WHERE status='pending_review'", [], |r| r.get(0)).unwrap_or(0);
    let review_passed: i64 = conn.query_row("SELECT COUNT(*) FROM meter_reading_records WHERE status='review_passed'", [], |r| r.get(0)).unwrap_or(0);
    let synchronized: i64 = conn.query_row("SELECT COUNT(*) FROM meter_reading_records WHERE status='synchronized'", [], |r| r.get(0)).unwrap_or(0);
    let returned: i64 = conn.query_row("SELECT COUNT(*) FROM meter_reading_records WHERE status='returned'", [], |r| r.get(0)).unwrap_or(0);
    let overdue: i64 = conn.query_row("SELECT COUNT(*) FROM meter_reading_records WHERE due_date < ?1 AND status != 'synchronized'", [today.clone()], |r| r.get(0)).unwrap_or(0);
    let due_soon: i64 = conn.query_row("SELECT COUNT(*) FROM meter_reading_records WHERE due_date >= ?1 AND due_date <= ?2 AND status != 'synchronized'", rusqlite::params![today, soon], |r| r.get(0)).unwrap_or(0);
    let missing_materials: i64 = conn.query_row("SELECT COUNT(*) FROM meter_reading_records WHERE has_all_materials=0 AND status != 'synchronized'", [], |r| r.get(0)).unwrap_or(0);

    Ok(models::StatsOverview {
        total, pending_review, review_passed, synchronized, returned, overdue, due_soon, missing_materials,
    })
}

pub fn get_due_warnings(conn: &Connection) -> Result<Vec<models::DueWarningItem>, String> {
    let today = chrono::Local::now().format("%Y-%m-%d").to_string();
    let soon = (chrono::Local::now() + chrono::Duration::days(3)).format("%Y-%m-%d").to_string();

    let mut stmt = conn.prepare(
        "SELECT m.id, m.meter_code, m.customer_name, m.customer_address, m.reading_value, \
         m.previous_reading, m.water_usage, m.reading_date, m.reading_type, m.status, m.version, \
         m.handler_id, m.handler_role, m.due_date, m.has_all_materials, m.remark, m.created_at, \
         m.updated_at, COALESCE(u.display_name, '未指派') as handler_name \
         FROM meter_reading_records m \
         LEFT JOIN users u ON m.handler_id = u.id \
         WHERE m.status != 'synchronized' \
         ORDER BY m.due_date ASC, m.status ASC"
    ).map_err(|e| e.to_string())?;

    let items = stmt.query_map([], |row| {
        let handler_name: String = row.get(18)?;
        let record = models::MeterReadingRecord {
            id: row.get(0)?,
            meter_code: row.get(1)?,
            customer_name: row.get(2)?,
            customer_address: row.get(3)?,
            reading_value: row.get(4)?,
            previous_reading: row.get(5)?,
            water_usage: row.get(6)?,
            reading_date: row.get(7)?,
            reading_type: row.get(8)?,
            status: row.get(9)?,
            version: row.get(10)?,
            handler_id: row.get(11)?,
            handler_role: row.get(12)?,
            handler_name: handler_name.clone(),
            due_date: row.get(13)?,
            has_all_materials: row.get::<_, i64>(14)? != 0,
            remark: row.get(15)?,
            created_at: row.get(16)?,
            updated_at: row.get(17)?,
        };
        let due_date: String = row.get(13)?;
        let due_status = if due_date < today {
            "overdue".to_string()
        } else if due_date <= soon {
            "due_soon".to_string()
        } else {
            "normal".to_string()
        };
        Ok(models::DueWarningItem { record, due_status, handler_name })
    }).map_err(|e| e.to_string())?
    .collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;

    Ok(items)
}

pub fn batch_process(conn: &Connection, req: &models::BatchProcessRequest, user: &models::User) -> Result<Vec<models::BatchProcessResult>, String> {
    let mut results = Vec::new();
    for rid in &req.record_ids {
        let existing = match get_record_by_id(conn, *rid) {
            Ok(Some(r)) => r,
            _ => {
                results.push(models::BatchProcessResult { record_id: *rid, success: false, reason: "记录不存在".into() });
                continue;
            }
        };

        let process_req = models::ProcessRecordRequest {
            action: req.action.clone(),
            remark: req.remark.clone(),
            version: existing.version,
        };

        match process_record(conn, *rid, &process_req, user) {
            Ok(_) => results.push(models::BatchProcessResult { record_id: *rid, success: true, reason: "处理成功".into() }),
            Err(e) => results.push(models::BatchProcessResult { record_id: *rid, success: false, reason: e }),
        }
    }
    Ok(results)
}

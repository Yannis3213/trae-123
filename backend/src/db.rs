use rusqlite::{params, Connection, OptionalExtension};
use std::sync::Arc;
use tokio::sync::Mutex;

use crate::models::{
    AuditTrail, BatchImport, BatchImportItem, BatchImportRow, ServiceTicket, User,
};

pub type Db = Arc<Mutex<Connection>>;

pub fn init_db() -> rusqlite::Result<Db> {
    let conn = Connection::open("service_tickets.db")?;
    conn.execute_batch("PRAGMA foreign_keys = ON;")?;

    let migration_sql = include_str!("../migrations/001_init.sql");
    conn.execute_batch(migration_sql)?;

    Ok(Arc::new(Mutex::new(conn)))
}

pub async fn execute<F, R>(db: &Db, f: F) -> R
where
    F: FnOnce(&Connection) -> R,
{
    let conn = db.lock().await;
    f(&conn)
}

pub fn row_to_user(row: &rusqlite::Row) -> rusqlite::Result<User> {
    Ok(User {
        id: row.get(0)?,
        username: row.get(1)?,
        password: row.get(2)?,
        role: row.get(3)?,
        display_name: row.get(4)?,
        created_at: row.get(5)?,
    })
}

pub fn row_to_ticket(row: &rusqlite::Row) -> rusqlite::Result<ServiceTicket> {
    Ok(ServiceTicket {
        id: row.get(0)?,
        ticket_no: row.get(1)?,
        customer_name: row.get(2)?,
        customer_contact: row.get(3)?,
        service_type: row.get(4)?,
        priority: row.get(5)?,
        description: row.get(6)?,
        status: row.get(7)?,
        evidence: row.get(8)?,
        exception_reason: row.get(9)?,
        assigned_to: row.get(10)?,
        created_by: row.get(11)?,
        reviewed_by: row.get(12)?,
        registered_at: row.get(13)?,
        processed_at: row.get(14)?,
        verified_at: row.get(15)?,
        archived_at: row.get(16)?,
        due_at: row.get(17)?,
        retry_count: row.get(18)?,
        last_retry_at: row.get(19)?,
    })
}

pub fn row_to_audit(row: &rusqlite::Row) -> rusqlite::Result<AuditTrail> {
    Ok(AuditTrail {
        id: row.get(0)?,
        ticket_id: row.get(1)?,
        action: row.get(2)?,
        old_status: row.get(3)?,
        new_status: row.get(4)?,
        operator_id: row.get(5)?,
        operator_name: row.get(6)?,
        remark: row.get(7)?,
        evidence: row.get(8)?,
        created_at: row.get(9)?,
    })
}

pub fn row_to_batch_import(row: &rusqlite::Row) -> rusqlite::Result<BatchImport> {
    Ok(BatchImport {
        id: row.get(0)?,
        batch_no: row.get(1)?,
        file_name: row.get(2)?,
        total_count: row.get(3)?,
        success_count: row.get(4)?,
        new_count: row.get(5)?,
        overwrite_count: row.get(6)?,
        conflict_count: row.get(7)?,
        fail_count: row.get(8)?,
        status: row.get(9)?,
        imported_by: row.get(10)?,
        imported_at: row.get(11)?,
        error_log: row.get(12)?,
    })
}

pub fn row_to_batch_item(row: &rusqlite::Row) -> rusqlite::Result<BatchImportItem> {
    Ok(BatchImportItem {
        id: row.get(0)?,
        batch_id: row.get(1)?,
        ticket_no: row.get(2)?,
        row_index: row.get(3)?,
        action: row.get(4)?,
        status: row.get(5)?,
        ticket_id: row.get(6)?,
        error_message: row.get(7)?,
        retry_count: row.get(8)?,
        last_retry_at: row.get(9)?,
        raw_data: row.get(10)?,
        created_at: row.get(11)?,
    })
}

pub fn insert_user(conn: &Connection, user: &User) -> rusqlite::Result<()> {
    conn.execute(
        "INSERT INTO users (id, username, password, role, display_name, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![
            user.id,
            user.username,
            user.password,
            user.role,
            user.display_name,
            user.created_at,
        ],
    )?;
    Ok(())
}

pub fn insert_ticket(conn: &Connection, t: &ServiceTicket) -> rusqlite::Result<()> {
    conn.execute(
        "INSERT INTO service_tickets (
            id, ticket_no, customer_name, customer_contact, service_type, priority,
            description, status, evidence, exception_reason, assigned_to, created_by,
            reviewed_by, registered_at, processed_at, verified_at, archived_at, due_at,
            retry_count, last_retry_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20)",
        params![
            t.id, t.ticket_no, t.customer_name, t.customer_contact, t.service_type,
            t.priority, t.description, t.status, t.evidence, t.exception_reason,
            t.assigned_to, t.created_by, t.reviewed_by, t.registered_at,
            t.processed_at, t.verified_at, t.archived_at, t.due_at, t.retry_count,
            t.last_retry_at,
        ],
    )?;
    Ok(())
}

pub fn insert_audit(conn: &Connection, a: &AuditTrail) -> rusqlite::Result<()> {
    conn.execute(
        "INSERT INTO audit_trails (
            id, ticket_id, action, old_status, new_status, operator_id, operator_name,
            remark, evidence, created_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
        params![
            a.id, a.ticket_id, a.action, a.old_status, a.new_status, a.operator_id,
            a.operator_name, a.remark, a.evidence, a.created_at,
        ],
    )?;
    Ok(())
}

pub fn insert_batch_import(conn: &Connection, b: &BatchImport) -> rusqlite::Result<()> {
    conn.execute(
        "INSERT INTO batch_imports (
            id, batch_no, file_name, total_count, success_count, new_count, overwrite_count,
            conflict_count, fail_count, status, imported_by, imported_at, error_log
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)",
        params![
            b.id, b.batch_no, b.file_name, b.total_count, b.success_count, b.new_count,
            b.overwrite_count, b.conflict_count, b.fail_count, b.status, b.imported_by,
            b.imported_at, b.error_log,
        ],
    )?;
    Ok(())
}

pub fn insert_batch_item(conn: &Connection, i: &BatchImportItem) -> rusqlite::Result<()> {
    conn.execute(
        "INSERT INTO batch_import_items (
            id, batch_id, ticket_no, row_index, action, status, ticket_id, error_message,
            retry_count, last_retry_at, raw_data, created_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)",
        params![
            i.id, i.batch_id, i.ticket_no, i.row_index, i.action, i.status, i.ticket_id,
            i.error_message, i.retry_count, i.last_retry_at, i.raw_data, i.created_at,
        ],
    )?;
    Ok(())
}

pub fn get_user_by_username(conn: &Connection, username: &str) -> rusqlite::Result<Option<User>> {
    conn.query_row(
        "SELECT id, username, password, role, display_name, created_at FROM users WHERE username = ?1",
        params![username],
        row_to_user,
    )
    .optional()
}

pub fn get_user_by_id(conn: &Connection, id: &str) -> rusqlite::Result<Option<User>> {
    conn.query_row(
        "SELECT id, username, password, role, display_name, created_at FROM users WHERE id = ?1",
        params![id],
        row_to_user,
    )
    .optional()
}

pub fn get_all_users(conn: &Connection) -> rusqlite::Result<Vec<User>> {
    let mut stmt = conn.prepare(
        "SELECT id, username, password, role, display_name, created_at FROM users ORDER BY created_at",
    )?;
    let rows = stmt.query_map([], row_to_user)?;
    let mut users = Vec::new();
    for row in rows {
        users.push(row?);
    }
    Ok(users)
}

pub fn get_ticket_by_id(conn: &Connection, id: &str) -> rusqlite::Result<Option<ServiceTicket>> {
    conn.query_row(
        "SELECT id, ticket_no, customer_name, customer_contact, service_type, priority,
         description, status, evidence, exception_reason, assigned_to, created_by,
         reviewed_by, registered_at, processed_at, verified_at, archived_at, due_at,
         retry_count, last_retry_at FROM service_tickets WHERE id = ?1",
        params![id],
        row_to_ticket,
    )
    .optional()
}

pub fn get_ticket_by_no(conn: &Connection, ticket_no: &str) -> rusqlite::Result<Option<ServiceTicket>> {
    conn.query_row(
        "SELECT id, ticket_no, customer_name, customer_contact, service_type, priority,
         description, status, evidence, exception_reason, assigned_to, created_by,
         reviewed_by, registered_at, processed_at, verified_at, archived_at, due_at,
         retry_count, last_retry_at FROM service_tickets WHERE ticket_no = ?1",
        params![ticket_no],
        row_to_ticket,
    )
    .optional()
}

pub fn get_tickets(
    conn: &Connection,
    status: Option<&str>,
    assigned_to: Option<&str>,
    priority: Option<&str>,
) -> rusqlite::Result<Vec<ServiceTicket>> {
    let mut sql = String::from(
        "SELECT id, ticket_no, customer_name, customer_contact, service_type, priority,
         description, status, evidence, exception_reason, assigned_to, created_by,
         reviewed_by, registered_at, processed_at, verified_at, archived_at, due_at,
         retry_count, last_retry_at FROM service_tickets WHERE 1=1",
    );
    let mut params_vec: Vec<Box<dyn rusqlite::ToSql>> = Vec::new();

    if let Some(s) = status {
        sql.push_str(" AND status = ?");
        params_vec.push(Box::new(s.to_string()));
    }
    if let Some(a) = assigned_to {
        sql.push_str(" AND assigned_to = ?");
        params_vec.push(Box::new(a.to_string()));
    }
    if let Some(p) = priority {
        sql.push_str(" AND priority = ?");
        params_vec.push(Box::new(p.to_string()));
    }
    sql.push_str(" ORDER BY registered_at DESC");

    let mut stmt = conn.prepare(&sql)?;
    let param_refs: Vec<&dyn rusqlite::ToSql> = params_vec.iter().map(|b| b.as_ref()).collect();
    let rows = stmt.query_map(param_refs.as_slice(), row_to_ticket)?;
    let mut tickets = Vec::new();
    for row in rows {
        tickets.push(row?);
    }
    Ok(tickets)
}

pub fn update_ticket_status(
    conn: &Connection,
    ticket_id: &str,
    new_status: &str,
) -> rusqlite::Result<()> {
    conn.execute(
        "UPDATE service_tickets SET status = ?1 WHERE id = ?2",
        params![new_status, ticket_id],
    )?;
    Ok(())
}

pub fn get_audits_by_ticket(conn: &Connection, ticket_id: &str) -> rusqlite::Result<Vec<AuditTrail>> {
    let mut stmt = conn.prepare(
        "SELECT id, ticket_id, action, old_status, new_status, operator_id, operator_name,
         remark, evidence, created_at FROM audit_trails WHERE ticket_id = ?1 ORDER BY created_at",
    )?;
    let rows = stmt.query_map(params![ticket_id], row_to_audit)?;
    let mut audits = Vec::new();
    for row in rows {
        audits.push(row?);
    }
    Ok(audits)
}

pub fn get_all_batch_imports(conn: &Connection) -> rusqlite::Result<Vec<BatchImport>> {
    let mut stmt = conn.prepare(
        "SELECT id, batch_no, file_name, total_count, success_count, new_count, overwrite_count,
         conflict_count, fail_count, status, imported_by, imported_at, error_log
         FROM batch_imports ORDER BY imported_at DESC",
    )?;
    let rows = stmt.query_map([], row_to_batch_import)?;
    let mut batches = Vec::new();
    for row in rows {
        batches.push(row?);
    }
    Ok(batches)
}

pub fn get_batch_import_by_id(conn: &Connection, id: &str) -> rusqlite::Result<Option<BatchImport>> {
    conn.query_row(
        "SELECT id, batch_no, file_name, total_count, success_count, new_count, overwrite_count,
         conflict_count, fail_count, status, imported_by, imported_at, error_log
         FROM batch_imports WHERE id = ?1",
        params![id],
        row_to_batch_import,
    )
    .optional()
}

pub fn get_items_by_batch(conn: &Connection, batch_id: &str) -> rusqlite::Result<Vec<BatchImportItem>> {
    let mut stmt = conn.prepare(
        "SELECT id, batch_id, ticket_no, row_index, action, status, ticket_id, error_message,
         retry_count, last_retry_at, raw_data, created_at
         FROM batch_import_items WHERE batch_id = ?1 ORDER BY row_index",
    )?;
    let rows = stmt.query_map(params![batch_id], row_to_batch_item)?;
    let mut items = Vec::new();
    for row in rows {
        items.push(row?);
    }
    Ok(items)
}

pub fn get_batch_item_by_id(
    conn: &Connection,
    item_id: &str,
) -> rusqlite::Result<Option<BatchImportItem>> {
    conn.query_row(
        "SELECT id, batch_id, ticket_no, row_index, action, status, ticket_id, error_message,
         retry_count, last_retry_at, raw_data, created_at
         FROM batch_import_items WHERE id = ?1",
        params![item_id],
        row_to_batch_item,
    )
    .optional()
}

pub fn validate_batch_row(row: &BatchImportRow) -> Result<(), String> {
    if row.ticket_no.trim().is_empty() {
        return Err("工单号不能为空".to_string());
    }
    if row.customer_name.trim().is_empty() {
        return Err("客户名称不能为空".to_string());
    }
    if row.customer_contact.trim().is_empty() {
        return Err("客户联系方式不能为空".to_string());
    }
    if row.service_type.trim().is_empty() {
        return Err("服务类型不能为空".to_string());
    }
    if !matches!(
        row.priority.as_str(),
        "low" | "medium" | "high" | "urgent"
    ) {
        return Err("优先级不合法".to_string());
    }
    if row.description.trim().is_empty() {
        return Err("描述不能为空".to_string());
    }
    if row.due_at.trim().is_empty() {
        return Err("截止时间不能为空".to_string());
    }
    Ok(())
}

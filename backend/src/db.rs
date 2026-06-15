use sqlx::{SqlitePool, sqlite::SqlitePoolOptions, Row};
use sqlx::sqlite::SqliteRow;
use chrono::{Utc, DateTime};
use uuid::Uuid;
use anyhow::Result;

use crate::models::*;

pub async fn init_pool(database_url: &str) -> Result<SqlitePool> {
    let pool = SqlitePoolOptions::new()
        .max_connections(5)
        .connect(database_url)
        .await?;
    Ok(pool)
}

pub async fn run_migrations(pool: &SqlitePool) -> Result<()> {
    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            username TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            name TEXT NOT NULL,
            role TEXT NOT NULL,
            department TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )
        "#
    ).execute(pool).await?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS complaint_tickets (
            id TEXT PRIMARY KEY,
            ticket_no TEXT UNIQUE NOT NULL,
            title TEXT NOT NULL,
            content TEXT NOT NULL,
            customer_name TEXT NOT NULL,
            customer_phone TEXT NOT NULL,
            service_type TEXT NOT NULL,
            status TEXT NOT NULL,
            current_handler TEXT,
            current_handler_role TEXT,
            priority TEXT NOT NULL DEFAULT 'medium',
            version INTEGER NOT NULL DEFAULT 1,
            deadline TEXT,
            is_overdue INTEGER NOT NULL DEFAULT 0,
            source TEXT NOT NULL DEFAULT 'online',
            batch_id TEXT,
            batch_no TEXT,
            offline_ticket_no TEXT,
            has_offline_record INTEGER NOT NULL DEFAULT 0,
            online_offline_conflict INTEGER NOT NULL DEFAULT 0,
            conflict_details TEXT,
            processing_stage TEXT,
            review_status TEXT,
            reviewed_by TEXT,
            reviewed_at TEXT,
            created_by TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now')),
            closed_at TEXT,
            FOREIGN KEY (created_by) REFERENCES users(id)
        )
        "#
    ).execute(pool).await?;

    let columns = sqlx::query("PRAGMA table_info(complaint_tickets)")
        .fetch_all(pool)
        .await?;
    let col_names: Vec<String> = columns.iter()
        .map(|r| r.get::<String, _>("name"))
        .collect();

    if !col_names.iter().any(|c| c == "batch_no") {
        sqlx::query("ALTER TABLE complaint_tickets ADD COLUMN batch_no TEXT").execute(pool).await?;
    }
    if !col_names.iter().any(|c| c == "offline_ticket_no") {
        sqlx::query("ALTER TABLE complaint_tickets ADD COLUMN offline_ticket_no TEXT").execute(pool).await?;
    }
    if !col_names.iter().any(|c| c == "has_offline_record") {
        sqlx::query("ALTER TABLE complaint_tickets ADD COLUMN has_offline_record INTEGER NOT NULL DEFAULT 0").execute(pool).await?;
    }
    if !col_names.iter().any(|c| c == "online_offline_conflict") {
        sqlx::query("ALTER TABLE complaint_tickets ADD COLUMN online_offline_conflict INTEGER NOT NULL DEFAULT 0").execute(pool).await?;
    }
    if !col_names.iter().any(|c| c == "conflict_details") {
        sqlx::query("ALTER TABLE complaint_tickets ADD COLUMN conflict_details TEXT").execute(pool).await?;
    }
    if !col_names.iter().any(|c| c == "processing_stage") {
        sqlx::query("ALTER TABLE complaint_tickets ADD COLUMN processing_stage TEXT").execute(pool).await?;
    }
    if !col_names.iter().any(|c| c == "review_status") {
        sqlx::query("ALTER TABLE complaint_tickets ADD COLUMN review_status TEXT").execute(pool).await?;
    }
    if !col_names.iter().any(|c| c == "reviewed_by") {
        sqlx::query("ALTER TABLE complaint_tickets ADD COLUMN reviewed_by TEXT").execute(pool).await?;
    }
    if !col_names.iter().any(|c| c == "reviewed_at") {
        sqlx::query("ALTER TABLE complaint_tickets ADD COLUMN reviewed_at TEXT").execute(pool).await?;
    }

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS attachments (
            id TEXT PRIMARY KEY,
            ticket_id TEXT NOT NULL,
            file_name TEXT NOT NULL,
            file_path TEXT NOT NULL,
            file_type TEXT NOT NULL,
            file_size INTEGER NOT NULL DEFAULT 0,
            evidence_type TEXT NOT NULL DEFAULT 'complaint_material',
            uploaded_by TEXT NOT NULL,
            uploaded_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (ticket_id) REFERENCES complaint_tickets(id),
            FOREIGN KEY (uploaded_by) REFERENCES users(id)
        )
        "#
    ).execute(pool).await?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS processing_records (
            id TEXT PRIMARY KEY,
            ticket_id TEXT NOT NULL,
            action TEXT NOT NULL,
            from_status TEXT NOT NULL,
            to_status TEXT NOT NULL,
            operator TEXT NOT NULL,
            operator_role TEXT NOT NULL,
            remark TEXT,
            sequence INTEGER NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (ticket_id) REFERENCES complaint_tickets(id),
            FOREIGN KEY (operator) REFERENCES users(id)
        )
        "#
    ).execute(pool).await?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS audit_notes (
            id TEXT PRIMARY KEY,
            ticket_id TEXT NOT NULL,
            content TEXT NOT NULL,
            author TEXT NOT NULL,
            author_role TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (ticket_id) REFERENCES complaint_tickets(id),
            FOREIGN KEY (author) REFERENCES users(id)
        )
        "#
    ).execute(pool).await?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS import_batches (
            id TEXT PRIMARY KEY,
            batch_no TEXT UNIQUE NOT NULL,
            file_name TEXT NOT NULL,
            total_count INTEGER NOT NULL DEFAULT 0,
            success_count INTEGER NOT NULL DEFAULT 0,
            fail_count INTEGER NOT NULL DEFAULT 0,
            status TEXT NOT NULL DEFAULT 'processing',
            imported_by TEXT NOT NULL,
            imported_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (imported_by) REFERENCES users(id)
        )
        "#
    ).execute(pool).await?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS import_records (
            id TEXT PRIMARY KEY,
            batch_id TEXT NOT NULL,
            row_no INTEGER NOT NULL,
            ticket_no TEXT,
            ticket_id TEXT,
            status TEXT NOT NULL,
            error_message TEXT,
            raw_data TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (batch_id) REFERENCES import_batches(id)
        )
        "#
    ).execute(pool).await?;

    sqlx::query("CREATE INDEX IF NOT EXISTS idx_tickets_status ON complaint_tickets(status)").execute(pool).await?;
    sqlx::query("CREATE INDEX IF NOT EXISTS idx_tickets_handler ON complaint_tickets(current_handler)").execute(pool).await?;
    sqlx::query("CREATE INDEX IF NOT EXISTS idx_tickets_created ON complaint_tickets(created_at)").execute(pool).await?;
    sqlx::query("CREATE INDEX IF NOT EXISTS idx_attachments_ticket ON attachments(ticket_id)").execute(pool).await?;
    sqlx::query("CREATE INDEX IF NOT EXISTS idx_records_ticket ON processing_records(ticket_id)").execute(pool).await?;
    sqlx::query("CREATE INDEX IF NOT EXISTS idx_notes_ticket ON audit_notes(ticket_id)").execute(pool).await?;
    sqlx::query("CREATE INDEX IF NOT EXISTS idx_import_records_batch ON import_records(batch_id)").execute(pool).await?;

    Ok(())
}

fn row_to_user(row: &SqliteRow) -> User {
    User {
        id: Uuid::parse_str(&row.get::<String, _>("id")).unwrap_or_default(),
        username: row.get("username"),
        name: row.get("name"),
        role: row.get::<String, _>("role"),
        role_name: role_name(&row.get::<String, _>("role")).to_string(),
        department: row.get("department"),
        created_at: chrono::DateTime::parse_from_rfc3339(&row.get::<String, _>("created_at"))
            .map(|d| d.with_timezone(&Utc))
            .unwrap_or_else(|_| Utc::now()),
    }
}

fn row_to_ticket(row: &SqliteRow) -> ComplaintTicket {
    let status = row.get::<String, _>("status");
    let source = row.get::<String, _>("source");
    let processing_stage: Option<String> = row.get("processing_stage");
    let review_status: Option<String> = row.get("review_status");
    ComplaintTicket {
        id: Uuid::parse_str(&row.get::<String, _>("id")).unwrap_or_default(),
        ticket_no: row.get("ticket_no"),
        title: row.get("title"),
        content: row.get("content"),
        customer_name: row.get("customer_name"),
        customer_phone: row.get("customer_phone"),
        service_type: row.get("service_type"),
        status: status.clone(),
        status_name: status_name(&status).to_string(),
        current_handler: row.get::<Option<String>, _>("current_handler")
            .and_then(|s| Uuid::parse_str(&s).ok()),
        current_handler_name: row.get("current_handler_name"),
        current_handler_role: row.get("current_handler_role"),
        priority: row.get("priority"),
        version: row.get::<i32, _>("version"),
        deadline: row.get::<Option<String>, _>("deadline")
            .and_then(|s| chrono::DateTime::parse_from_rfc3339(&s).ok().map(|d| d.with_timezone(&Utc))),
        is_overdue: row.get::<i32, _>("is_overdue") != 0,
        source: source.clone(),
        source_name: source_name(&source).to_string(),
        batch_id: row.get::<Option<String>, _>("batch_id")
            .and_then(|s| Uuid::parse_str(&s).ok()),
        batch_no: row.get("batch_no"),
        offline_ticket_no: row.get("offline_ticket_no"),
        has_offline_record: row.get::<Option<i32>, _>("has_offline_record").unwrap_or(0) != 0,
        online_offline_conflict: row.get::<Option<i32>, _>("online_offline_conflict").unwrap_or(0) != 0,
        conflict_details: row.get("conflict_details"),
        created_by: Uuid::parse_str(&row.get::<String, _>("created_by")).unwrap_or_default(),
        created_by_name: row.get::<Option<String>, _>("created_by_name").unwrap_or_default(),
        created_at: chrono::DateTime::parse_from_rfc3339(&row.get::<String, _>("created_at"))
            .map(|d| d.with_timezone(&Utc))
            .unwrap_or_else(|_| Utc::now()),
        updated_at: chrono::DateTime::parse_from_rfc3339(&row.get::<String, _>("updated_at"))
            .map(|d| d.with_timezone(&Utc))
            .unwrap_or_else(|_| Utc::now()),
        closed_at: row.get::<Option<String>, _>("closed_at")
            .and_then(|s| chrono::DateTime::parse_from_rfc3339(&s).ok().map(|d| d.with_timezone(&Utc))),
        processing_stage: processing_stage.clone(),
        processing_stage_name: processing_stage.as_ref().map(|s| processing_stage_name(s).to_string()),
        review_status: review_status.clone(),
        reviewed_by: row.get::<Option<String>, _>("reviewed_by")
            .and_then(|s| Uuid::parse_str(&s).ok()),
        reviewed_by_name: row.get::<Option<String>, _>("reviewed_by_name"),
        reviewed_at: row.get::<Option<String>, _>("reviewed_at")
            .and_then(|s| chrono::DateTime::parse_from_rfc3339(&s).ok().map(|d| d.with_timezone(&Utc))),
    }
}

fn row_to_attachment(row: &SqliteRow) -> Attachment {
    let etype = row.get::<String, _>("evidence_type");
    Attachment {
        id: Uuid::parse_str(&row.get::<String, _>("id")).unwrap_or_default(),
        ticket_id: Uuid::parse_str(&row.get::<String, _>("ticket_id")).unwrap_or_default(),
        file_name: row.get("file_name"),
        file_path: row.get("file_path"),
        file_type: row.get("file_type"),
        file_size: row.get::<i64, _>("file_size"),
        evidence_type: etype.clone(),
        evidence_name: evidence_type_name(&etype).to_string(),
        uploaded_by: Uuid::parse_str(&row.get::<String, _>("uploaded_by")).unwrap_or_default(),
        uploaded_by_name: row.get::<Option<String>, _>("uploaded_by_name").unwrap_or_default(),
        uploaded_at: chrono::DateTime::parse_from_rfc3339(&row.get::<String, _>("uploaded_at"))
            .map(|d| d.with_timezone(&Utc))
            .unwrap_or_else(|_| Utc::now()),
    }
}

fn row_to_record(row: &SqliteRow) -> ProcessingRecord {
    let action = row.get::<String, _>("action");
    let role = row.get::<String, _>("operator_role");
    ProcessingRecord {
        id: Uuid::parse_str(&row.get::<String, _>("id")).unwrap_or_default(),
        ticket_id: Uuid::parse_str(&row.get::<String, _>("ticket_id")).unwrap_or_default(),
        action: action.clone(),
        action_name: action_name(&action).to_string(),
        from_status: row.get("from_status"),
        to_status: row.get("to_status"),
        operator: Uuid::parse_str(&row.get::<String, _>("operator")).unwrap_or_default(),
        operator_name: row.get::<Option<String>, _>("operator_name").unwrap_or_default(),
        operator_role: role.clone(),
        operator_role_name: role_name(&role).to_string(),
        remark: row.get("remark"),
        sequence: row.get::<i32, _>("sequence"),
        created_at: chrono::DateTime::parse_from_rfc3339(&row.get::<String, _>("created_at"))
            .map(|d| d.with_timezone(&Utc))
            .unwrap_or_else(|_| Utc::now()),
    }
}

fn row_to_note(row: &SqliteRow) -> AuditNote {
    AuditNote {
        id: Uuid::parse_str(&row.get::<String, _>("id")).unwrap_or_default(),
        ticket_id: Uuid::parse_str(&row.get::<String, _>("ticket_id")).unwrap_or_default(),
        content: row.get("content"),
        author: Uuid::parse_str(&row.get::<String, _>("author")).unwrap_or_default(),
        author_name: row.get::<Option<String>, _>("author_name").unwrap_or_default(),
        author_role: row.get::<String, _>("author_role"),
        created_at: chrono::DateTime::parse_from_rfc3339(&row.get::<String, _>("created_at"))
            .map(|d| d.with_timezone(&Utc))
            .unwrap_or_else(|_| Utc::now()),
    }
}

fn row_to_batch(row: &SqliteRow) -> ImportBatch {
    ImportBatch {
        id: Uuid::parse_str(&row.get::<String, _>("id")).unwrap_or_default(),
        batch_no: row.get("batch_no"),
        file_name: row.get("file_name"),
        total_count: row.get::<i32, _>("total_count"),
        success_count: row.get::<i32, _>("success_count"),
        fail_count: row.get::<i32, _>("fail_count"),
        status: row.get("status"),
        imported_by: Uuid::parse_str(&row.get::<String, _>("imported_by")).unwrap_or_default(),
        imported_by_name: row.get::<Option<String>, _>("imported_by_name").unwrap_or_default(),
        imported_at: chrono::DateTime::parse_from_rfc3339(&row.get::<String, _>("imported_at"))
            .map(|d| d.with_timezone(&Utc))
            .unwrap_or_else(|_| Utc::now()),
    }
}

fn row_to_import_record(row: &SqliteRow) -> ImportRecord {
    ImportRecord {
        id: Uuid::parse_str(&row.get::<String, _>("id")).unwrap_or_default(),
        batch_id: Uuid::parse_str(&row.get::<String, _>("batch_id")).unwrap_or_default(),
        row_no: row.get::<i32, _>("row_no"),
        ticket_no: row.get("ticket_no"),
        ticket_id: row.get::<Option<String>, _>("ticket_id")
            .and_then(|s| Uuid::parse_str(&s).ok()),
        status: row.get("status"),
        error_message: row.get("error_message"),
        raw_data: row.get("raw_data"),
        created_at: chrono::DateTime::parse_from_rfc3339(&row.get::<String, _>("created_at"))
            .map(|d| d.with_timezone(&Utc))
            .unwrap_or_else(|_| Utc::now()),
    }
}

pub async fn get_user_by_username(pool: &SqlitePool, username: &str) -> Result<Option<UserWithPassword>> {
    let row = sqlx::query(
        "SELECT id, username, password_hash, name, role, department, created_at FROM users WHERE username = ?"
    )
    .bind(username)
    .fetch_optional(pool)
    .await?;

    Ok(row.map(|r| {
        let user = row_to_user(&r);
        UserWithPassword {
            user,
            password_hash: r.get("password_hash"),
        }
    }))
}

pub async fn get_user_by_id(pool: &SqlitePool, id: &Uuid) -> Result<Option<User>> {
    let row = sqlx::query(
        "SELECT id, username, password_hash, name, role, department, created_at FROM users WHERE id = ?"
    )
    .bind(id.to_string())
    .fetch_optional(pool)
    .await?;

    Ok(row.map(|r| row_to_user(&r)))
}

pub async fn list_users(pool: &SqlitePool, role: Option<&str>) -> Result<Vec<User>> {
    let query = if let Some(role_filter) = role {
        sqlx::query("SELECT id, username, password_hash, name, role, department, created_at FROM users WHERE role = ? ORDER BY name")
            .bind(role_filter)
    } else {
        sqlx::query("SELECT id, username, password_hash, name, role, department, created_at FROM users ORDER BY name")
    };

    let rows = query.fetch_all(pool).await?;
    Ok(rows.iter().map(|r| row_to_user(r)).collect())
}

pub async fn get_ticket_by_id(pool: &SqlitePool, id: &Uuid) -> Result<Option<ComplaintTicket>> {
    let row = sqlx::query(
        r#"
        SELECT t.*,
               u1.name as created_by_name,
               u2.name as current_handler_name,
               u3.name as reviewed_by_name
        FROM complaint_tickets t
        LEFT JOIN users u1 ON t.created_by = u1.id
        LEFT JOIN users u2 ON t.current_handler = u2.id
        LEFT JOIN users u3 ON t.reviewed_by = u3.id
        WHERE t.id = ?
        "#
    )
    .bind(id.to_string())
    .fetch_optional(pool)
    .await?;

    Ok(row.map(|r| row_to_ticket(&r)))
}

pub async fn get_ticket_by_no(pool: &SqlitePool, ticket_no: &str) -> Result<Option<ComplaintTicket>> {
    let row = sqlx::query(
        r#"
        SELECT t.*,
               u1.name as created_by_name,
               u2.name as current_handler_name,
               u3.name as reviewed_by_name
        FROM complaint_tickets t
        LEFT JOIN users u1 ON t.created_by = u1.id
        LEFT JOIN users u2 ON t.current_handler = u2.id
        LEFT JOIN users u3 ON t.reviewed_by = u3.id
        WHERE t.ticket_no = ?
        "#
    )
    .bind(ticket_no)
    .fetch_optional(pool)
    .await?;

    Ok(row.map(|r| row_to_ticket(&r)))
}

pub async fn list_tickets(
    pool: &SqlitePool,
    query: &TicketListQuery,
    user_id: &Uuid,
    user_role: &str,
) -> Result<(Vec<ComplaintTicket>, i64)> {
    let mut conditions: Vec<String> = Vec::new();
    let mut params: Vec<String> = Vec::new();

    if let Some(status) = &query.status {
        conditions.push("t.status = ?".to_string());
        params.push(status.clone());
    }

    if let Some(priority) = &query.priority {
        conditions.push("t.priority = ?".to_string());
        params.push(priority.clone());
    }

    if let Some(service_type) = &query.service_type {
        conditions.push("t.service_type = ?".to_string());
        params.push(service_type.clone());
    }

    if let Some(keyword) = &query.keyword {
        if !keyword.is_empty() {
            conditions.push("(t.title LIKE ? OR t.ticket_no LIKE ? OR t.customer_name LIKE ?)".to_string());
            let kw = format!("%{}%", keyword);
            params.push(kw.clone());
            params.push(kw.clone());
            params.push(kw);
        }
    }

    if let Some(source) = &query.source {
        conditions.push("t.source = ?".to_string());
        params.push(source.clone());
    }

    if let Some(is_overdue) = query.is_overdue {
        conditions.push("t.is_overdue = ?".to_string());
        params.push(if is_overdue { "1".to_string() } else { "0".to_string() });
    }

    if query.my_tickets.unwrap_or(false) {
        conditions.push("t.current_handler = ?".to_string());
        params.push(user_id.to_string());
    }

    let where_clause = if conditions.is_empty() {
        String::new()
    } else {
        format!("WHERE {}", conditions.join(" AND "))
    };

    let page = query.page.unwrap_or(1);
    let page_size = query.page_size.unwrap_or(20);
    let offset = (page - 1) * page_size;

    let count_sql = format!(
        "SELECT COUNT(*) as count FROM complaint_tickets t {}",
        where_clause
    );

    let mut count_query = sqlx::query(&count_sql);
    for p in &params {
        count_query = count_query.bind(p.clone());
    }
    let count_row = count_query.fetch_one(pool).await?;
    let total: i64 = count_row.get("count");

    let sql = format!(
        r#"
        SELECT t.*,
               u1.name as created_by_name,
               u2.name as current_handler_name,
               u3.name as reviewed_by_name
        FROM complaint_tickets t
        LEFT JOIN users u1 ON t.created_by = u1.id
        LEFT JOIN users u2 ON t.current_handler = u2.id
        LEFT JOIN users u3 ON t.reviewed_by = u3.id
        {}
        ORDER BY t.created_at DESC
        LIMIT ? OFFSET ?
        "#,
        where_clause
    );

    let mut query_builder = sqlx::query(&sql);
    for p in &params {
        query_builder = query_builder.bind(p.clone());
    }
    query_builder = query_builder.bind(page_size as i64);
    query_builder = query_builder.bind(offset as i64);

    let rows = query_builder.fetch_all(pool).await?;
    let tickets: Vec<ComplaintTicket> = rows.iter().map(|r| row_to_ticket(r)).collect();

    Ok((tickets, total))
}

pub async fn get_ticket_stats(pool: &SqlitePool, user_id: &Uuid) -> Result<TicketStats> {
    let total: i64 = sqlx::query("SELECT COUNT(*) as count FROM complaint_tickets")
        .fetch_one(pool)
        .await?
        .get("count");

    let pending_dispatch: i64 = sqlx::query("SELECT COUNT(*) as count FROM complaint_tickets WHERE status = 'pending_dispatch'")
        .fetch_one(pool)
        .await?
        .get("count");

    let processing: i64 = sqlx::query("SELECT COUNT(*) as count FROM complaint_tickets WHERE status = 'processing'")
        .fetch_one(pool)
        .await?
        .get("count");

    let closed: i64 = sqlx::query("SELECT COUNT(*) as count FROM complaint_tickets WHERE status = 'closed'")
        .fetch_one(pool)
        .await?
        .get("count");

    let returned: i64 = sqlx::query("SELECT COUNT(*) as count FROM complaint_tickets WHERE status = 'returned_for_correction'")
        .fetch_one(pool)
        .await?
        .get("count");

    let overdue: i64 = sqlx::query("SELECT COUNT(*) as count FROM complaint_tickets WHERE is_overdue = 1 AND status != 'closed'")
        .fetch_one(pool)
        .await?
        .get("count");

    let my_todo: i64 = sqlx::query("SELECT COUNT(*) as count FROM complaint_tickets WHERE current_handler = ? AND status NOT IN ('closed')")
        .bind(user_id.to_string())
        .fetch_one(pool)
        .await?
        .get("count");

    let evidence_pending_count: i64 = sqlx::query(
        r#"
        SELECT COUNT(DISTINCT t.id) FROM complaint_tickets t
        WHERE t.status = 'returned_for_correction'
        AND NOT EXISTS (
            SELECT 1 FROM attachments a
            WHERE a.ticket_id = t.id AND a.evidence_type = 'complaint_material'
        )
        "#
    )
    .fetch_one(pool)
    .await?
    .get("count");

    let inspection_pending_count: i64 = sqlx::query(
        r#"
        SELECT COUNT(DISTINCT t.id) FROM complaint_tickets t
        WHERE t.status = 'processing'
        AND NOT EXISTS (
            SELECT 1 FROM attachments a
            WHERE a.ticket_id = t.id AND a.evidence_type = 'inspection_report'
        )
        "#
    )
    .fetch_one(pool)
    .await?
    .get("count");

    let resolution_pending_count: i64 = sqlx::query(
        r#"
        SELECT COUNT(DISTINCT t.id) FROM complaint_tickets t
        WHERE t.status = 'processing'
        AND NOT EXISTS (
            SELECT 1 FROM attachments a
            WHERE a.ticket_id = t.id AND a.evidence_type = 'resolution_proof'
        )
        "#
    )
    .fetch_one(pool)
    .await?
    .get("count");

    Ok(TicketStats {
        total,
        pending_dispatch,
        processing,
        closed,
        returned,
        overdue,
        my_todo,
        evidence_pending_count,
        inspection_pending_count,
        resolution_pending_count,
    })
}

pub async fn generate_ticket_no(pool: &SqlitePool, now: &DateTime<Utc>) -> Result<String> {
    let month_str = now.format("%Y%m").to_string();
    let row = sqlx::query(
        "SELECT COUNT(*) as cnt FROM complaint_tickets WHERE strftime('%Y%m', created_at) = ?"
    )
    .bind(&month_str)
    .fetch_one(pool)
    .await?;

    let count: i64 = row.get("cnt");
    Ok(format!("TS{}{:04}", month_str, count + 1))
}

pub async fn create_ticket(pool: &SqlitePool, ticket: &ComplaintTicket) -> Result<()> {
    sqlx::query(
        r#"
        INSERT INTO complaint_tickets (
            id, ticket_no, title, content, customer_name, customer_phone,
            service_type, status, current_handler, current_handler_role,
            priority, version, deadline, is_overdue, source, batch_id, batch_no,
            offline_ticket_no, has_offline_record, online_offline_conflict, conflict_details,
            processing_stage, review_status, reviewed_by, reviewed_at,
            created_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        "#
    )
    .bind(ticket.id.to_string())
    .bind(&ticket.ticket_no)
    .bind(&ticket.title)
    .bind(&ticket.content)
    .bind(&ticket.customer_name)
    .bind(&ticket.customer_phone)
    .bind(&ticket.service_type)
    .bind(&ticket.status)
    .bind(ticket.current_handler.map(|h| h.to_string()))
    .bind(&ticket.current_handler_role)
    .bind(&ticket.priority)
    .bind(ticket.version)
    .bind(ticket.deadline.map(|d| d.to_rfc3339()))
    .bind(if ticket.is_overdue { 1 } else { 0 })
    .bind(&ticket.source)
    .bind(ticket.batch_id.map(|b| b.to_string()))
    .bind(&ticket.batch_no)
    .bind(&ticket.offline_ticket_no)
    .bind(if ticket.has_offline_record { 1 } else { 0 })
    .bind(if ticket.online_offline_conflict { 1 } else { 0 })
    .bind(&ticket.conflict_details)
    .bind(&ticket.processing_stage)
    .bind(&ticket.review_status)
    .bind(ticket.reviewed_by.map(|b| b.to_string()))
    .bind(ticket.reviewed_at.map(|d| d.to_rfc3339()))
    .bind(ticket.created_by.to_string())
    .bind(ticket.created_at.to_rfc3339())
    .bind(ticket.updated_at.to_rfc3339())
    .execute(pool)
    .await?;

    Ok(())
}

pub async fn update_ticket(pool: &SqlitePool, ticket: &ComplaintTicket) -> Result<()> {
    sqlx::query(
        r#"
        UPDATE complaint_tickets SET
            title = ?, content = ?, customer_name = ?, customer_phone = ?,
            service_type = ?, status = ?, current_handler = ?, current_handler_role = ?,
            priority = ?, version = ?, deadline = ?, is_overdue = ?,
            batch_id = ?, batch_no = ?, offline_ticket_no = ?, has_offline_record = ?,
            online_offline_conflict = ?, conflict_details = ?,
            processing_stage = ?, review_status = ?, reviewed_by = ?, reviewed_at = ?,
            updated_at = ?, closed_at = ?
        WHERE id = ?
        "#
    )
    .bind(&ticket.title)
    .bind(&ticket.content)
    .bind(&ticket.customer_name)
    .bind(&ticket.customer_phone)
    .bind(&ticket.service_type)
    .bind(&ticket.status)
    .bind(ticket.current_handler.map(|h| h.to_string()))
    .bind(&ticket.current_handler_role)
    .bind(&ticket.priority)
    .bind(ticket.version)
    .bind(ticket.deadline.map(|d| d.to_rfc3339()))
    .bind(if ticket.is_overdue { 1 } else { 0 })
    .bind(ticket.batch_id.map(|b| b.to_string()))
    .bind(&ticket.batch_no)
    .bind(&ticket.offline_ticket_no)
    .bind(if ticket.has_offline_record { 1 } else { 0 })
    .bind(if ticket.online_offline_conflict { 1 } else { 0 })
    .bind(&ticket.conflict_details)
    .bind(&ticket.processing_stage)
    .bind(&ticket.review_status)
    .bind(ticket.reviewed_by.map(|b| b.to_string()))
    .bind(ticket.reviewed_at.map(|d| d.to_rfc3339()))
    .bind(ticket.updated_at.to_rfc3339())
    .bind(ticket.closed_at.map(|d| d.to_rfc3339()))
    .bind(ticket.id.to_string())
    .execute(pool)
    .await?;

    Ok(())
}

pub async fn list_attachments(pool: &SqlitePool, ticket_id: &Uuid) -> Result<Vec<Attachment>> {
    let rows = sqlx::query(
        r#"
        SELECT a.*, u.name as uploaded_by_name
        FROM attachments a
        LEFT JOIN users u ON a.uploaded_by = u.id
        WHERE a.ticket_id = ?
        ORDER BY a.uploaded_at DESC
        "#
    )
    .bind(ticket_id.to_string())
    .fetch_all(pool)
    .await?;

    Ok(rows.iter().map(|r| row_to_attachment(r)).collect())
}

pub async fn create_attachment(pool: &SqlitePool, attachment: &Attachment) -> Result<()> {
    sqlx::query(
        r#"
        INSERT INTO attachments (
            id, ticket_id, file_name, file_path, file_type,
            file_size, evidence_type, uploaded_by, uploaded_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        "#
    )
    .bind(attachment.id.to_string())
    .bind(attachment.ticket_id.to_string())
    .bind(&attachment.file_name)
    .bind(&attachment.file_path)
    .bind(&attachment.file_type)
    .bind(attachment.file_size)
    .bind(&attachment.evidence_type)
    .bind(attachment.uploaded_by.to_string())
    .bind(attachment.uploaded_at.to_rfc3339())
    .execute(pool)
    .await?;

    Ok(())
}

pub async fn get_attachment_by_id(pool: &SqlitePool, id: &Uuid) -> Result<Option<Attachment>> {
    let row = sqlx::query(
        r#"
        SELECT a.*, u.name as uploaded_by_name
        FROM attachments a
        LEFT JOIN users u ON a.uploaded_by = u.id
        WHERE a.id = ?
        "#
    )
    .bind(id.to_string())
    .fetch_optional(pool)
    .await?;

    Ok(row.map(|r| row_to_attachment(&r)))
}

pub async fn list_processing_records(pool: &SqlitePool, ticket_id: &Uuid) -> Result<Vec<ProcessingRecord>> {
    let rows = sqlx::query(
        r#"
        SELECT pr.*, u.name as operator_name
        FROM processing_records pr
        LEFT JOIN users u ON pr.operator = u.id
        WHERE pr.ticket_id = ?
        ORDER BY pr.sequence ASC, pr.created_at ASC
        "#
    )
    .bind(ticket_id.to_string())
    .fetch_all(pool)
    .await?;

    Ok(rows.iter().map(|r| row_to_record(r)).collect())
}

pub async fn create_processing_record(pool: &SqlitePool, record: &ProcessingRecord) -> Result<()> {
    sqlx::query(
        r#"
        INSERT INTO processing_records (
            id, ticket_id, action, from_status, to_status,
            operator, operator_role, remark, sequence, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        "#
    )
    .bind(record.id.to_string())
    .bind(record.ticket_id.to_string())
    .bind(&record.action)
    .bind(&record.from_status)
    .bind(&record.to_status)
    .bind(record.operator.to_string())
    .bind(&record.operator_role)
    .bind(&record.remark)
    .bind(record.sequence)
    .bind(record.created_at.to_rfc3339())
    .execute(pool)
    .await?;

    Ok(())
}

pub async fn get_next_sequence(pool: &SqlitePool, ticket_id: &Uuid) -> Result<i32> {
    let row = sqlx::query(
        "SELECT COALESCE(MAX(sequence), 0) + 1 as next_seq FROM processing_records WHERE ticket_id = ?"
    )
    .bind(ticket_id.to_string())
    .fetch_one(pool)
    .await?;

    Ok(row.get::<i32, _>("next_seq"))
}

pub async fn list_audit_notes(pool: &SqlitePool, ticket_id: &Uuid) -> Result<Vec<AuditNote>> {
    let rows = sqlx::query(
        r#"
        SELECT an.*, u.name as author_name
        FROM audit_notes an
        LEFT JOIN users u ON an.author = u.id
        WHERE an.ticket_id = ?
        ORDER BY an.created_at DESC
        "#
    )
    .bind(ticket_id.to_string())
    .fetch_all(pool)
    .await?;

    Ok(rows.iter().map(|r| row_to_note(r)).collect())
}

pub async fn create_audit_note(pool: &SqlitePool, note: &AuditNote) -> Result<()> {
    sqlx::query(
        r#"
        INSERT INTO audit_notes (
            id, ticket_id, content, author, author_role, created_at
        ) VALUES (?, ?, ?, ?, ?, ?)
        "#
    )
    .bind(note.id.to_string())
    .bind(note.ticket_id.to_string())
    .bind(&note.content)
    .bind(note.author.to_string())
    .bind(&note.author_role)
    .bind(note.created_at.to_rfc3339())
    .execute(pool)
    .await?;

    Ok(())
}

pub async fn create_import_batch(pool: &SqlitePool, batch: &ImportBatch) -> Result<()> {
    sqlx::query(
        r#"
        INSERT INTO import_batches (
            id, batch_no, file_name, total_count, success_count,
            fail_count, status, imported_by, imported_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        "#
    )
    .bind(batch.id.to_string())
    .bind(&batch.batch_no)
    .bind(&batch.file_name)
    .bind(batch.total_count)
    .bind(batch.success_count)
    .bind(batch.fail_count)
    .bind(&batch.status)
    .bind(batch.imported_by.to_string())
    .bind(batch.imported_at.to_rfc3339())
    .execute(pool)
    .await?;

    Ok(())
}

pub async fn update_import_batch(pool: &SqlitePool, batch: &ImportBatch) -> Result<()> {
    sqlx::query(
        r#"
        UPDATE import_batches SET
            total_count = ?, success_count = ?, fail_count = ?, status = ?
        WHERE id = ?
        "#
    )
    .bind(batch.total_count)
    .bind(batch.success_count)
    .bind(batch.fail_count)
    .bind(&batch.status)
    .bind(batch.id.to_string())
    .execute(pool)
    .await?;

    Ok(())
}

pub async fn get_import_batch(pool: &SqlitePool, id: &Uuid) -> Result<Option<ImportBatch>> {
    let row = sqlx::query(
        r#"
        SELECT b.*, u.name as imported_by_name
        FROM import_batches b
        LEFT JOIN users u ON b.imported_by = u.id
        WHERE b.id = ?
        "#
    )
    .bind(id.to_string())
    .fetch_optional(pool)
    .await?;

    Ok(row.map(|r| row_to_batch(&r)))
}

pub async fn list_import_batches(pool: &SqlitePool) -> Result<Vec<ImportBatch>> {
    let rows = sqlx::query(
        r#"
        SELECT b.*, u.name as imported_by_name
        FROM import_batches b
        LEFT JOIN users u ON b.imported_by = u.id
        ORDER BY b.imported_at DESC
        LIMIT 50
        "#
    )
    .fetch_all(pool)
    .await?;

    Ok(rows.iter().map(|r| row_to_batch(r)).collect())
}

pub async fn create_import_record(pool: &SqlitePool, record: &ImportRecord) -> Result<()> {
    sqlx::query(
        r#"
        INSERT INTO import_records (
            id, batch_id, row_no, ticket_no, ticket_id,
            status, error_message, raw_data, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        "#
    )
    .bind(record.id.to_string())
    .bind(record.batch_id.to_string())
    .bind(record.row_no)
    .bind(&record.ticket_no)
    .bind(record.ticket_id.map(|t| t.to_string()))
    .bind(&record.status)
    .bind(&record.error_message)
    .bind(&record.raw_data)
    .bind(record.created_at.to_rfc3339())
    .execute(pool)
    .await?;

    Ok(())
}

pub async fn list_import_records(pool: &SqlitePool, batch_id: &Uuid) -> Result<Vec<ImportRecord>> {
    let rows = sqlx::query(
        "SELECT * FROM import_records WHERE batch_id = ? ORDER BY row_no ASC"
    )
    .bind(batch_id.to_string())
    .fetch_all(pool)
    .await?;

    Ok(rows.iter().map(|r| row_to_import_record(r)).collect())
}

pub async fn has_evidence_type(pool: &SqlitePool, ticket_id: &Uuid, evidence_type: &str) -> Result<bool> {
    let row = sqlx::query(
        "SELECT COUNT(*) as count FROM attachments WHERE ticket_id = ? AND evidence_type = ?"
    )
    .bind(ticket_id.to_string())
    .bind(evidence_type)
    .fetch_one(pool)
    .await?;

    Ok(row.get::<i64, _>("count") > 0)
}

pub async fn check_offline_ticket_exists(pool: &SqlitePool, offline_ticket_no: &str) -> Result<bool> {
    let row = sqlx::query(
        "SELECT COUNT(*) as count FROM complaint_tickets WHERE offline_ticket_no = ?"
    )
    .bind(offline_ticket_no)
    .fetch_one(pool)
    .await?;

    Ok(row.get::<i64, _>("count") > 0)
}

pub async fn update_import_batch_counts(
    pool: &SqlitePool,
    batch_id: &Uuid,
    total: i32,
    success: i32,
    fail: i32,
) -> Result<()> {
    sqlx::query(
        "UPDATE import_batches SET total_count = ?, success_count = ?, fail_count = ? WHERE id = ?"
    )
    .bind(total)
    .bind(success)
    .bind(fail)
    .bind(batch_id.to_string())
    .execute(pool)
    .await?;

    Ok(())
}

pub async fn list_import_batches_paginated(
    pool: &SqlitePool,
    page: i32,
    page_size: i32,
) -> Result<(Vec<ImportBatch>, i64)> {
    let offset = (page - 1) * page_size;

    let count_row = sqlx::query("SELECT COUNT(*) as count FROM import_batches")
        .fetch_one(pool)
        .await?;
    let total: i64 = count_row.get("count");

    let rows = sqlx::query(
        r#"
        SELECT b.*, u.name as imported_by_name
        FROM import_batches b
        LEFT JOIN users u ON b.imported_by = u.id
        ORDER BY b.imported_at DESC
        LIMIT ? OFFSET ?
        "#
    )
    .bind(page_size)
    .bind(offset)
    .fetch_all(pool)
    .await?;

    let batches: Vec<ImportBatch> = rows.iter().map(|r| row_to_batch(r)).collect();
    Ok((batches, total))
}

pub async fn get_import_batch_by_id(pool: &SqlitePool, id: &Uuid) -> Result<Option<ImportBatch>> {
    let row = sqlx::query(
        r#"
        SELECT b.*, u.name as imported_by_name
        FROM import_batches b
        LEFT JOIN users u ON b.imported_by = u.id
        WHERE b.id = ?
        "#
    )
    .bind(id.to_string())
    .fetch_optional(pool)
    .await?;

    Ok(row.map(|r| row_to_batch(&r)))
}

pub async fn seed_data(pool: &SqlitePool) -> Result<()> {
    let user_count: i64 = sqlx::query("SELECT COUNT(*) as count FROM users")
        .fetch_one(pool)
        .await?
        .get("count");

    if user_count > 0 {
        return Ok(());
    }

    let password_hash = bcrypt::hash("123456", bcrypt::DEFAULT_COST).unwrap();

    let users = vec![
        ("registrar", "投诉登记员小王", ROLE_REGISTRAR, "投诉受理部"),
        ("supervisor", "投诉审核主管老李", ROLE_SUPERVISOR, "质量管控部"),
        ("reviewer", "平台复核负责人张总", ROLE_REVIEWER, "运营管理中心"),
        ("dispatch", "派单客服小陈", ROLE_DISPATCH, "客户服务中心"),
        ("inspector", "服务督导刘队", ROLE_INSPECTOR, "服务质量部"),
        ("citymanager", "城市经理王总", ROLE_CITY_MANAGER, "城市运营部"),
    ];

    for (username, name, role, dept) in users {
        let id = Uuid::new_v4();
        sqlx::query(
            "INSERT INTO users (id, username, password_hash, name, role, department) VALUES (?, ?, ?, ?, ?, ?)"
        )
        .bind(id.to_string())
        .bind(username)
        .bind(&password_hash)
        .bind(name)
        .bind(role)
        .bind(dept)
        .execute(pool)
        .await?;
    }

    let ticket_count: i64 = sqlx::query("SELECT COUNT(*) as count FROM complaint_tickets")
        .fetch_one(pool)
        .await?
        .get("count");

    if ticket_count > 0 {
        return Ok(());
    }

    let registrar_id: String = sqlx::query("SELECT id FROM users WHERE username = 'registrar'")
        .fetch_one(pool)
        .await?
        .get("id");

    let dispatch_id: String = sqlx::query("SELECT id FROM users WHERE username = 'dispatch'")
        .fetch_one(pool)
        .await?
        .get("id");

    let inspector_id: String = sqlx::query("SELECT id FROM users WHERE username = 'inspector'")
        .fetch_one(pool)
        .await?
        .get("id");

    let city_manager_id: String = sqlx::query("SELECT id FROM users WHERE username = 'citymanager'")
        .fetch_one(pool)
        .await?
        .get("id");

    let reviewer_id: String = sqlx::query("SELECT id FROM users WHERE username = 'reviewer'")
        .fetch_one(pool)
        .await?
        .get("id");

    let now = Utc::now();

    let sample_tickets = vec![
        (
            "TS202506001", "家政服务人员迟到问题投诉",
            "预约今天上午9点的保洁服务，人员到10点半才到，严重影响当天安排",
            "张伟", "13800138001", "保洁服务",
            STATUS_PENDING_DISPATCH, None, None,
            "high", SOURCE_ONLINE, false,
            None, None,
            false, false, None,
            None, None,
        ),
        (
            "TS202506002", "厨房清洁不彻底投诉",
            "上周的深度保洁服务，厨房油烟机和灶台都没擦干净，有明显油污残留",
            "李娜", "13900139002", "深度保洁",
            STATUS_PROCESSING, Some(&inspector_id), Some(ROLE_INSPECTOR),
            "medium", SOURCE_ONLINE, false,
            Some(STAGE_INSPECTION), None,
            false, false, None,
            None, None,
        ),
        (
            "TS202506003", "月嫂服务态度问题",
            "月嫂工作期间态度不好，对宝宝照顾不细心，多次玩手机",
            "王芳", "13700137003", "月嫂服务",
            STATUS_CLOSED, None, None,
            "high", SOURCE_ONLINE, false,
            Some(STAGE_ARCHIVED), None,
            false, false, None,
            None, None,
        ),
        (
            "TS202506004", "维修服务收费不合理",
            "空调维修后收费比报价高出50%，没有提前告知额外费用",
            "刘强", "13600136004", "家电维修",
            STATUS_RETURNED, Some(&registrar_id), Some(ROLE_REGISTRAR),
            "medium", SOURCE_BATCH_IMPORT, false,
            Some(STAGE_REGISTRATION), None,
            false, false, None,
            Some("BATCH202506001"), None,
        ),
        (
            "TS202506005", "保姆私自外出",
            "住家保姆经常私自外出，违反服务协议，需要严肃处理",
            "赵丽", "13500135005", "保姆服务",
            STATUS_PROCESSING, Some(&city_manager_id), Some(ROLE_CITY_MANAGER),
            "high", SOURCE_OFFLINE, true,
            Some(STAGE_CITY_MANAGER_CONFIRM), None,
            true, false, None,
            None, Some("OFF202506005"),
        ),
        (
            "TS202506006", "老人陪护服务不到位",
            "陪护人员未按时给老人服药，且餐食准备不符合要求",
            "陈明", "13400134006", "老人陪护",
            STATUS_PENDING_DISPATCH, None, None,
            "high", SOURCE_ONLINE, false,
            None, None,
            false, false, None,
            None, None,
        ),
        (
            "TS202506007", "家电清洗损坏家具",
            "空调清洗过程中，污水弄脏了沙发和地板，造成家具损坏",
            "孙涛", "13300133007", "家电清洗",
            STATUS_PROCESSING, Some(&inspector_id), Some(ROLE_INSPECTOR),
            "medium", SOURCE_ONLINE, true,
            Some(STAGE_INSPECTION), None,
            false, false, None,
            None, None,
        ),
        (
            "TS202506008", "钟点工频繁换人的问题",
            "本月钟点工已经换了三个人，每次都要重新交代工作内容，影响服务质量",
            "周敏", "13200132008", "钟点工",
            STATUS_CLOSED, None, None,
            "low", SOURCE_BATCH_IMPORT, false,
            Some(STAGE_ARCHIVED), None,
            false, false, None,
            Some("BATCH202506001"), None,
        ),
        (
            "TS202506009", "育儿嫂专业技能不足投诉",
            "育儿嫂不会给新生儿拍嗝，也不会正确冲泡奶粉，达不到专业要求",
            "吴静", "13100131009", "育儿嫂服务",
            STATUS_REVIEW, Some(&reviewer_id), Some(ROLE_REVIEWER),
            "high", SOURCE_ONLINE, false,
            Some(STAGE_REVIEW), Some(REVIEW_STATUS_PENDING),
            false, false, None,
            None, None,
        ),
        (
            "TS202506010", "搬家服务物品损坏投诉",
            "搬家过程中打碎了玻璃茶几和装饰花瓶，价值约5000元",
            "郑华", "13000130010", "搬家服务",
            STATUS_PROCESSING, Some(&inspector_id), Some(ROLE_INSPECTOR),
            "high", SOURCE_BATCH_IMPORT, true,
            Some(STAGE_INSPECTION), None,
            false, true, Some("线下已有登记但线上重复提交，疑似冲突"),
            Some("BATCH202506001"), Some("OFF202506010"),
        ),
    ];

    for (i, (ticket_no, title, content, customer_name, customer_phone, service_type,
             status, handler, handler_role, priority, source, is_overdue,
             processing_stage, review_status,
             has_offline_record, online_offline_conflict, conflict_details,
             batch_no, offline_ticket_no)) in sample_tickets.iter().enumerate()
    {
        let ticket_id = Uuid::new_v4();
        let days_ago = chrono::Duration::days(sample_tickets.len() as i64 - i as i64);
        let created_at = now - days_ago;
        let deadline = if *status != STATUS_CLOSED && *status != STATUS_REVIEW {
            if *is_overdue {
                Some(now - chrono::Duration::days(1))
            } else {
                Some(created_at + chrono::Duration::days(7))
            }
        } else {
            None
        };

        let handler_uuid = handler.and_then(|h| Uuid::parse_str(h).ok());
        let handler_name = if handler_uuid.is_some() {
            if *handler_role == Some(ROLE_REGISTRAR) {
                Some("投诉登记员小王".to_string())
            } else if *handler_role == Some(ROLE_DISPATCH) {
                Some("派单客服小陈".to_string())
            } else if *handler_role == Some(ROLE_INSPECTOR) {
                Some("服务督导刘队".to_string())
            } else if *handler_role == Some(ROLE_SUPERVISOR) {
                Some("投诉审核主管老李".to_string())
            } else if *handler_role == Some(ROLE_CITY_MANAGER) {
                Some("城市经理王总".to_string())
            } else if *handler_role == Some(ROLE_REVIEWER) {
                Some("平台复核负责人张总".to_string())
            } else {
                None
            }
        } else {
            None
        };

        let ticket = ComplaintTicket {
            id: ticket_id,
            ticket_no: ticket_no.to_string(),
            title: title.to_string(),
            content: content.to_string(),
            customer_name: customer_name.to_string(),
            customer_phone: customer_phone.to_string(),
            service_type: service_type.to_string(),
            status: status.to_string(),
            status_name: status_name(status).to_string(),
            current_handler: handler_uuid,
            current_handler_name: handler_name,
            current_handler_role: handler_role.map(|r| r.to_string()),
            priority: priority.to_string(),
            version: 1,
            deadline,
            is_overdue: *is_overdue,
            source: source.to_string(),
            source_name: source_name(source).to_string(),
            batch_id: None,
            batch_no: batch_no.map(|b| b.to_string()),
            offline_ticket_no: offline_ticket_no.map(|b| b.to_string()),
            has_offline_record: *has_offline_record,
            online_offline_conflict: *online_offline_conflict,
            conflict_details: conflict_details.map(|c| c.to_string()),
            created_by: Uuid::parse_str(&registrar_id).unwrap(),
            created_by_name: "投诉登记员小王".to_string(),
            created_at,
            updated_at: created_at,
            closed_at: if *status == STATUS_CLOSED { Some(created_at + chrono::Duration::days(2)) } else { None },
            processing_stage: processing_stage.map(|s| s.to_string()),
            processing_stage_name: processing_stage.map(|s| processing_stage_name(s).to_string()),
            review_status: review_status.map(|s| s.to_string()),
            reviewed_by: if review_status.is_some() { Some(Uuid::parse_str(&reviewer_id).unwrap()) } else { None },
            reviewed_by_name: if review_status.is_some() { Some("平台复核负责人张总".to_string()) } else { None },
            reviewed_at: if review_status.is_some() { Some(created_at + chrono::Duration::days(3)) } else { None },
        };

        create_ticket(pool, &ticket).await?;

        let seq = get_next_sequence(pool, &ticket_id).await?;
        let create_record = ProcessingRecord {
            id: Uuid::new_v4(),
            ticket_id,
            action: "create".to_string(),
            action_name: "创建工单".to_string(),
            from_status: "".to_string(),
            to_status: STATUS_PENDING_DISPATCH.to_string(),
            operator: Uuid::parse_str(&registrar_id).unwrap(),
            operator_name: "投诉登记员小王".to_string(),
            operator_role: ROLE_REGISTRAR.to_string(),
            operator_role_name: "投诉登记员".to_string(),
            remark: Some("客户通过400热线投诉，已登记工单".to_string()),
            sequence: seq,
            created_at,
        };
        create_processing_record(pool, &create_record).await?;

        if *status == STATUS_PROCESSING {
            let seq2 = get_next_sequence(pool, &ticket_id).await?;
            let assign_record = ProcessingRecord {
                id: Uuid::new_v4(),
                ticket_id,
                action: "assign".to_string(),
                action_name: "派单".to_string(),
                from_status: STATUS_PENDING_DISPATCH.to_string(),
                to_status: STATUS_PROCESSING.to_string(),
                operator: Uuid::parse_str(&dispatch_id).unwrap(),
                operator_name: "派单客服小陈".to_string(),
                operator_role: ROLE_DISPATCH.to_string(),
                operator_role_name: "派单客服".to_string(),
                remark: Some("已派单给服务督导核查处理".to_string()),
                sequence: seq2,
                created_at: created_at + chrono::Duration::hours(1),
            };
            create_processing_record(pool, &assign_record).await?;

            let stage = processing_stage.unwrap_or("");
            if stage == STAGE_INSPECTION {
                let seq3 = get_next_sequence(pool, &ticket_id).await?;
                let accept_record = ProcessingRecord {
                    id: Uuid::new_v4(),
                    ticket_id,
                    action: "accept".to_string(),
                    action_name: "接单处理".to_string(),
                    from_status: STATUS_PROCESSING.to_string(),
                    to_status: STATUS_PROCESSING.to_string(),
                    operator: Uuid::parse_str(&inspector_id).unwrap(),
                    operator_name: "服务督导刘队".to_string(),
                    operator_role: ROLE_INSPECTOR.to_string(),
                    operator_role_name: "服务督导".to_string(),
                    remark: Some("已接单，正在核查证据".to_string()),
                    sequence: seq3,
                    created_at: created_at + chrono::Duration::hours(2),
                };
                create_processing_record(pool, &accept_record).await?;
            } else if stage == STAGE_CITY_MANAGER_CONFIRM {
                let seq3 = get_next_sequence(pool, &ticket_id).await?;
                let accept_record = ProcessingRecord {
                    id: Uuid::new_v4(),
                    ticket_id,
                    action: "accept".to_string(),
                    action_name: "接单处理".to_string(),
                    from_status: STATUS_PROCESSING.to_string(),
                    to_status: STATUS_PROCESSING.to_string(),
                    operator: Uuid::parse_str(&inspector_id).unwrap(),
                    operator_name: "服务督导刘队".to_string(),
                    operator_role: ROLE_INSPECTOR.to_string(),
                    operator_role_name: "服务督导".to_string(),
                    remark: Some("已完成核查，提交城市经理确认".to_string()),
                    sequence: seq3,
                    created_at: created_at + chrono::Duration::hours(2),
                };
                create_processing_record(pool, &accept_record).await?;

                let seq4 = get_next_sequence(pool, &ticket_id).await?;
                let submit_record = ProcessingRecord {
                    id: Uuid::new_v4(),
                    ticket_id,
                    action: "submit_to_city_manager".to_string(),
                    action_name: "提交城市经理确认".to_string(),
                    from_status: STATUS_PROCESSING.to_string(),
                    to_status: STATUS_PROCESSING.to_string(),
                    operator: Uuid::parse_str(&inspector_id).unwrap(),
                    operator_name: "服务督导刘队".to_string(),
                    operator_role: ROLE_INSPECTOR.to_string(),
                    operator_role_name: "服务督导".to_string(),
                    remark: Some("核查完成，已提交城市经理确认关闭".to_string()),
                    sequence: seq4,
                    created_at: created_at + chrono::Duration::hours(5),
                };
                create_processing_record(pool, &submit_record).await?;
            }
        }

        if *status == STATUS_REVIEW {
            let seq2 = get_next_sequence(pool, &ticket_id).await?;
            let assign_record = ProcessingRecord {
                id: Uuid::new_v4(),
                ticket_id,
                action: "assign".to_string(),
                action_name: "派单".to_string(),
                from_status: STATUS_PENDING_DISPATCH.to_string(),
                to_status: STATUS_PROCESSING.to_string(),
                operator: Uuid::parse_str(&dispatch_id).unwrap(),
                operator_name: "派单客服小陈".to_string(),
                operator_role: ROLE_DISPATCH.to_string(),
                operator_role_name: "派单客服".to_string(),
                remark: Some("派发工单".to_string()),
                sequence: seq2,
                created_at: created_at + chrono::Duration::hours(1),
            };
            create_processing_record(pool, &assign_record).await?;

            let seq3 = get_next_sequence(pool, &ticket_id).await?;
            let inspect_record = ProcessingRecord {
                id: Uuid::new_v4(),
                ticket_id,
                action: "inspect".to_string(),
                action_name: "证据核查".to_string(),
                from_status: STATUS_PROCESSING.to_string(),
                to_status: STATUS_PROCESSING.to_string(),
                operator: Uuid::parse_str(&inspector_id).unwrap(),
                operator_name: "服务督导刘队".to_string(),
                operator_role: ROLE_INSPECTOR.to_string(),
                operator_role_name: "服务督导".to_string(),
                remark: Some("已完成证据核查，情况属实".to_string()),
                sequence: seq3,
                created_at: created_at + chrono::Duration::hours(3),
            };
            create_processing_record(pool, &inspect_record).await?;

            let seq4 = get_next_sequence(pool, &ticket_id).await?;
            let submit_city_record = ProcessingRecord {
                id: Uuid::new_v4(),
                ticket_id,
                action: "submit_to_city_manager".to_string(),
                action_name: "提交城市经理确认".to_string(),
                from_status: STATUS_PROCESSING.to_string(),
                to_status: STATUS_PROCESSING.to_string(),
                operator: Uuid::parse_str(&inspector_id).unwrap(),
                operator_name: "服务督导刘队".to_string(),
                operator_role: ROLE_INSPECTOR.to_string(),
                operator_role_name: "服务督导".to_string(),
                remark: Some("提交城市经理确认".to_string()),
                sequence: seq4,
                created_at: created_at + chrono::Duration::hours(6),
            };
            create_processing_record(pool, &submit_city_record).await?;

            let seq5 = get_next_sequence(pool, &ticket_id).await?;
            let city_confirm_record = ProcessingRecord {
                id: Uuid::new_v4(),
                ticket_id,
                action: "city_manager_confirm".to_string(),
                action_name: "城市经理确认".to_string(),
                from_status: STATUS_PROCESSING.to_string(),
                to_status: STATUS_REVIEW.to_string(),
                operator: Uuid::parse_str(&city_manager_id).unwrap(),
                operator_name: "城市经理王总".to_string(),
                operator_role: ROLE_CITY_MANAGER.to_string(),
                operator_role_name: "城市经理".to_string(),
                remark: Some("已确认处理方案，提交复核归档".to_string()),
                sequence: seq5,
                created_at: created_at + chrono::Duration::days(1),
            };
            create_processing_record(pool, &city_confirm_record).await?;
        }

        if *status == STATUS_CLOSED {
            let seq2 = get_next_sequence(pool, &ticket_id).await?;
            let assign_record = ProcessingRecord {
                id: Uuid::new_v4(),
                ticket_id,
                action: "assign".to_string(),
                action_name: "派单".to_string(),
                from_status: STATUS_PENDING_DISPATCH.to_string(),
                to_status: STATUS_PROCESSING.to_string(),
                operator: Uuid::parse_str(&dispatch_id).unwrap(),
                operator_name: "派单客服小陈".to_string(),
                operator_role: ROLE_DISPATCH.to_string(),
                operator_role_name: "派单客服".to_string(),
                remark: Some("派发工单".to_string()),
                sequence: seq2,
                created_at: created_at + chrono::Duration::hours(1),
            };
            create_processing_record(pool, &assign_record).await?;

            let seq3 = get_next_sequence(pool, &ticket_id).await?;
            let process_record = ProcessingRecord {
                id: Uuid::new_v4(),
                ticket_id,
                action: "process".to_string(),
                action_name: "处理中更新".to_string(),
                from_status: STATUS_PROCESSING.to_string(),
                to_status: STATUS_PROCESSING.to_string(),
                operator: Uuid::parse_str(&inspector_id).unwrap(),
                operator_name: "服务督导刘队".to_string(),
                operator_role: ROLE_INSPECTOR.to_string(),
                operator_role_name: "服务督导".to_string(),
                remark: Some("已核实情况，联系服务人员处理".to_string()),
                sequence: seq3,
                created_at: created_at + chrono::Duration::hours(5),
            };
            create_processing_record(pool, &process_record).await?;

            let seq4 = get_next_sequence(pool, &ticket_id).await?;
            let close_record = ProcessingRecord {
                id: Uuid::new_v4(),
                ticket_id,
                action: "close".to_string(),
                action_name: "关闭工单".to_string(),
                from_status: STATUS_PROCESSING.to_string(),
                to_status: STATUS_CLOSED.to_string(),
                operator: Uuid::parse_str(&city_manager_id).unwrap(),
                operator_name: "城市经理王总".to_string(),
                operator_role: ROLE_CITY_MANAGER.to_string(),
                operator_role_name: "城市经理".to_string(),
                remark: Some("已圆满解决，客户满意，关闭工单".to_string()),
                sequence: seq4,
                created_at: created_at + chrono::Duration::days(2),
            };
            create_processing_record(pool, &close_record).await?;
        }

        if *status == STATUS_RETURNED {
            let seq2 = get_next_sequence(pool, &ticket_id).await?;
            let return_record = ProcessingRecord {
                id: Uuid::new_v4(),
                ticket_id,
                action: "return".to_string(),
                action_name: "退回补正".to_string(),
                from_status: STATUS_PROCESSING.to_string(),
                to_status: STATUS_RETURNED.to_string(),
                operator: Uuid::parse_str(&inspector_id).unwrap(),
                operator_name: "服务督导刘队".to_string(),
                operator_role: ROLE_INSPECTOR.to_string(),
                operator_role_name: "服务督导".to_string(),
                remark: Some("投诉材料不完整，缺少收费凭证和服务协议，请补正后重新提交".to_string()),
                sequence: seq2,
                created_at: created_at + chrono::Duration::hours(3),
            };
            create_processing_record(pool, &return_record).await?;
        }
    }

    let first_ticket_id: String = sqlx::query("SELECT id FROM complaint_tickets WHERE ticket_no = 'TS202506002'")
        .fetch_one(pool)
        .await?
        .get("id");

    let attach_id = Uuid::new_v4();
    sqlx::query(
        r#"
        INSERT INTO attachments (
            id, ticket_id, file_name, file_path, file_type,
            file_size, evidence_type, uploaded_by, uploaded_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        "#
    )
    .bind(attach_id.to_string())
    .bind(&first_ticket_id)
    .bind("厨房油污照片.jpg")
    .bind("uploads/sample_kitchen.jpg")
    .bind("image/jpeg")
    .bind(1024000i64)
    .bind(EVIDENCE_TYPE_COMPLAINT)
    .bind(&registrar_id)
    .bind(now.to_rfc3339())
    .execute(pool)
    .await?;

    Ok(())
}

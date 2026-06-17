use rusqlite::{params, Connection, Result};
use chrono::Local;

pub struct Database {
    pub conn: Connection,
}

impl Database {
    pub fn new(db_path: &str) -> Result<Self> {
        let conn = Connection::open(db_path)?;
        conn.execute_batch("PRAGMA foreign_keys = ON;")?;
        Ok(Self { conn })
    }

    pub fn init_schema(&self, schema_path: &str) -> Result<()> {
        let schema = std::fs::read_to_string(schema_path)
            .map_err(|e| rusqlite::Error::InvalidParameterName(e.to_string()))?;
        self.conn.execute_batch(&schema)?;
        self.migrate_add_columns()?;
        Ok(())
    }

    fn migrate_add_columns(&self) -> Result<()> {
        let _ = self.conn.execute(
            "ALTER TABLE promotion_tasks ADD COLUMN process_overdue INTEGER DEFAULT 0",
            [],
        );
        let _ = self.conn.execute(
            "ALTER TABLE promotion_tasks ADD COLUMN review_overdue INTEGER DEFAULT 0",
            [],
        );
        let _ = self.conn.execute(
            "ALTER TABLE promotion_tasks ADD COLUMN process_overdue_user_id INTEGER",
            [],
        );
        let _ = self.conn.execute(
            "ALTER TABLE promotion_tasks ADD COLUMN review_overdue_user_id INTEGER",
            [],
        );
        let _ = self.conn.execute(
            "ALTER TABLE promotion_tasks ADD COLUMN process_overdue_reason TEXT",
            [],
        );
        let _ = self.conn.execute(
            "ALTER TABLE promotion_tasks ADD COLUMN review_overdue_reason TEXT",
            [],
        );
        let _ = self.conn.execute(
            "ALTER TABLE promotion_tasks ADD COLUMN process_overdue_user_name TEXT",
            [],
        );
        let _ = self.conn.execute(
            "ALTER TABLE promotion_tasks ADD COLUMN review_overdue_user_name TEXT",
            [],
        );
        let _ = self.conn.execute(
            "ALTER TABLE task_audit_logs ADD COLUMN task_no TEXT",
            [],
        );
        let _ = self.conn.execute(
            "ALTER TABLE task_audit_logs ADD COLUMN evidence_id INTEGER",
            [],
        );
        let _ = self.conn.execute(
            "ALTER TABLE task_evidences ADD COLUMN audit_log_id INTEGER",
            [],
        );
        let _ = self.conn.execute(
            "ALTER TABLE task_evidences ADD COLUMN uploader_name TEXT",
            [],
        );
        let _ = self.conn.execute(
            "ALTER TABLE task_evidences ADD COLUMN file_name TEXT",
            [],
        );
        let _ = self.conn.execute(
            "ALTER TABLE task_evidences ADD COLUMN file_size INTEGER",
            [],
        );
        Ok(())
    }

    pub fn seed_data(&self, seed_path: &str) -> Result<()> {
        let seed = std::fs::read_to_string(seed_path)
            .map_err(|e| rusqlite::Error::InvalidParameterName(e.to_string()))?;
        self.conn.execute_batch(&seed)?;
        Ok(())
    }

    pub fn update_overdue_status(&self) -> Result<()> {
        let warning_days = 2;

        self.conn.execute(
            "UPDATE promotion_tasks 
             SET is_overdue = CASE 
                 WHEN deadline < date('now') AND status NOT IN ('completed', 'reviewed') THEN 1
                 ELSE 0
             END,
             overdue_level = CASE
                 WHEN deadline < date('now') AND status NOT IN ('completed', 'reviewed') THEN 'overdue'
                 WHEN julianday(deadline) - julianday(date('now')) <= ?1 AND status NOT IN ('completed', 'reviewed') THEN 'warning'
                 ELSE 'normal'
             END
             WHERE 1=1",
            params![warning_days],
        )?;

        self.conn.execute(
            "UPDATE promotion_tasks 
             SET process_overdue = 1,
                 process_overdue_user_id = store_manager_id,
                 process_overdue_reason = '门店主管超过处理截止时间未提交过程核验',
                 process_overdue_user_name = (SELECT name FROM users WHERE id = store_manager_id),
                 failure_reason = COALESCE(failure_reason, '门店主管未按时提交过程核验')
             WHERE status IN ('assigned', 'in_progress', 'returned')
               AND process_deadline IS NOT NULL 
               AND datetime(process_deadline) < datetime('now')
               AND process_overdue = 0",
            [],
        )?;

        self.conn.execute(
            "UPDATE promotion_tasks 
             SET review_overdue = 1,
                 review_overdue_user_id = area_supervisor_id,
                 review_overdue_reason = '区域督导超过复核截止时间未完成复核',
                 review_overdue_user_name = (SELECT name FROM users WHERE id = area_supervisor_id),
                 failure_reason = COALESCE(failure_reason, '区域督导超时未复核')
             WHERE status = 'pending_review'
               AND review_deadline IS NOT NULL 
               AND datetime(review_deadline) < datetime('now')
               AND review_overdue = 0",
            [],
        )?;

        Ok(())
    }
}

#[derive(Debug, serde::Serialize, serde::Deserialize, Clone)]
pub struct User {
    pub id: i64,
    pub username: String,
    pub name: String,
    pub role: String,
    pub store: Option<String>,
    pub area: Option<String>,
    pub created_at: String,
}

#[derive(Debug, serde::Serialize, serde::Deserialize, Clone)]
pub struct PromotionTask {
    pub id: i64,
    pub task_no: String,
    pub title: String,
    pub description: Option<String>,
    pub category: Option<String>,
    pub promotion_type: Option<String>,
    pub store: String,
    pub start_date: String,
    pub end_date: String,
    pub deadline: String,
    pub budget: f64,
    pub actual_cost: f64,
    pub status: String,
    pub current_role: String,
    pub buyer_id: Option<i64>,
    pub store_manager_id: Option<i64>,
    pub area_supervisor_id: Option<i64>,
    pub created_by: i64,
    pub created_at: String,
    pub updated_at: String,
    pub last_assigned_at: Option<String>,
    pub process_deadline: Option<String>,
    pub review_deadline: Option<String>,
    pub is_overdue: i64,
    pub overdue_level: String,
    pub return_reason: Option<String>,
    pub failure_reason: Option<String>,
    pub process_overdue: Option<i64>,
    pub review_overdue: Option<i64>,
    pub process_overdue_user_id: Option<i64>,
    pub review_overdue_user_id: Option<i64>,
    pub process_overdue_reason: Option<String>,
    pub review_overdue_reason: Option<String>,
    pub process_overdue_user_name: Option<String>,
    pub review_overdue_user_name: Option<String>,
    pub buyer_name: Option<String>,
    pub store_manager_name: Option<String>,
    pub area_supervisor_name: Option<String>,
    pub creator_name: Option<String>,
}

#[derive(Debug, serde::Serialize, serde::Deserialize, Clone)]
pub struct AuditLog {
    pub id: i64,
    pub task_id: i64,
    pub task_no: Option<String>,
    pub operator_id: i64,
    pub operator_name: String,
    pub operator_role: String,
    pub action: String,
    pub from_status: Option<String>,
    pub to_status: String,
    pub remark: Option<String>,
    pub evidence_url: Option<String>,
    pub evidence_id: Option<i64>,
    pub created_at: String,
}

#[derive(Debug, serde::Serialize, serde::Deserialize, Clone)]
pub struct TaskEvidence {
    pub id: i64,
    pub task_id: i64,
    pub audit_log_id: Option<i64>,
    pub uploader_id: i64,
    pub uploader_name: Option<String>,
    pub evidence_type: String,
    pub title: String,
    pub description: Option<String>,
    pub file_url: Option<String>,
    pub file_name: Option<String>,
    pub file_size: Option<i64>,
    pub created_at: String,
}

pub fn get_user_by_username(conn: &Connection, username: &str) -> Result<Option<User>> {
    let mut stmt = conn.prepare(
        "SELECT id, username, name, role, store, area, created_at 
         FROM users WHERE username = ?1",
    )?;
    let mut rows = stmt.query(params![username])?;

    if let Some(row) = rows.next()? {
        Ok(Some(User {
            id: row.get(0)?,
            username: row.get(1)?,
            name: row.get(2)?,
            role: row.get(3)?,
            store: row.get(4)?,
            area: row.get(5)?,
            created_at: row.get(6)?,
        }))
    } else {
        Ok(None)
    }
}

pub fn get_user_by_id(conn: &Connection, id: i64) -> Result<Option<User>> {
    let mut stmt = conn.prepare(
        "SELECT id, username, name, role, store, area, created_at 
         FROM users WHERE id = ?1",
    )?;
    let mut rows = stmt.query(params![id])?;

    if let Some(row) = rows.next()? {
        Ok(Some(User {
            id: row.get(0)?,
            username: row.get(1)?,
            name: row.get(2)?,
            role: row.get(3)?,
            store: row.get(4)?,
            area: row.get(5)?,
            created_at: row.get(6)?,
        }))
    } else {
        Ok(None)
    }
}

pub fn list_users_by_role(conn: &Connection, role: &str) -> Result<Vec<User>> {
    let mut stmt = conn.prepare(
        "SELECT id, username, name, role, store, area, created_at 
         FROM users WHERE role = ?1 ORDER BY id",
    )?;
    let rows = stmt.query_map(params![role], |row| {
        Ok(User {
            id: row.get(0)?,
            username: row.get(1)?,
            name: row.get(2)?,
            role: row.get(3)?,
            store: row.get(4)?,
            area: row.get(5)?,
            created_at: row.get(6)?,
        })
    })?;

    let mut users = Vec::new();
    for user in rows {
        users.push(user?);
    }
    Ok(users)
}

pub fn row_to_task(row: &rusqlite::Row) -> Result<PromotionTask> {
    Ok(PromotionTask {
        id: row.get(0)?,
        task_no: row.get(1)?,
        title: row.get(2)?,
        description: row.get(3)?,
        category: row.get(4)?,
        promotion_type: row.get(5)?,
        store: row.get(6)?,
        start_date: row.get(7)?,
        end_date: row.get(8)?,
        deadline: row.get(9)?,
        budget: row.get(10)?,
        actual_cost: row.get(11)?,
        status: row.get(12)?,
        current_role: row.get(13)?,
        buyer_id: row.get(14)?,
        store_manager_id: row.get(15)?,
        area_supervisor_id: row.get(16)?,
        created_by: row.get(17)?,
        created_at: row.get(18)?,
        updated_at: row.get(19)?,
        last_assigned_at: row.get(20)?,
        process_deadline: row.get(21)?,
        review_deadline: row.get(22)?,
        is_overdue: row.get(23)?,
        overdue_level: row.get(24)?,
        return_reason: row.get(25)?,
        failure_reason: row.get(26)?,
        process_overdue: row.get(27).ok(),
        review_overdue: row.get(28).ok(),
        process_overdue_user_id: row.get(29).ok(),
        review_overdue_user_id: row.get(30).ok(),
        process_overdue_reason: row.get(31).ok(),
        review_overdue_reason: row.get(32).ok(),
        process_overdue_user_name: row.get(33).ok(),
        review_overdue_user_name: row.get(34).ok(),
        buyer_name: row.get(35)?,
        store_manager_name: row.get(36)?,
        area_supervisor_name: row.get(37)?,
        creator_name: row.get(38)?,
    })
}

pub fn get_task_by_id(conn: &Connection, id: i64) -> Result<Option<PromotionTask>> {
    let mut stmt = conn.prepare(
        "SELECT t.*, 
                ub.name as buyer_name,
                us.name as store_manager_name,
                ua.name as area_supervisor_name,
                uc.name as creator_name
         FROM promotion_tasks t
         LEFT JOIN users ub ON t.buyer_id = ub.id
         LEFT JOIN users us ON t.store_manager_id = us.id
         LEFT JOIN users ua ON t.area_supervisor_id = ua.id
         LEFT JOIN users uc ON t.created_by = uc.id
         WHERE t.id = ?1",
    )?;
    let mut rows = stmt.query(params![id])?;

    if let Some(row) = rows.next()? {
        Ok(Some(row_to_task(&row)?))
    } else {
        Ok(None)
    }
}

pub fn list_tasks(
    conn: &Connection,
    status: Option<&str>,
    store: Option<&str>,
    current_role: Option<&str>,
    keyword: Option<&str>,
    overdue_level: Option<&str>,
    limit: i64,
    offset: i64,
) -> Result<(Vec<PromotionTask>, i64)> {
    let mut conditions = Vec::new();
    let mut params_vec: Vec<String> = Vec::new();

    if let Some(s) = status {
        if s != "all" && !s.is_empty() {
            conditions.push("t.status = ?{}");
            params_vec.push(s.to_string());
        }
    }
    if let Some(st) = store {
        if st != "all" && !st.is_empty() {
            conditions.push("t.store = ?{}");
            params_vec.push(st.to_string());
        }
    }
    if let Some(cr) = current_role {
        if cr != "all" && !cr.is_empty() {
            conditions.push("t.current_role = ?{}");
            params_vec.push(cr.to_string());
        }
    }
    if let Some(kw) = keyword {
        if !kw.is_empty() {
            conditions.push("(t.title LIKE ?{} OR t.task_no LIKE ?{})");
            params_vec.push(format!("%{}%", kw));
            params_vec.push(format!("%{}%", kw));
        }
    }
    if let Some(ol) = overdue_level {
        if ol != "all" && !ol.is_empty() {
            conditions.push("t.overdue_level = ?{}");
            params_vec.push(ol.to_string());
        }
    }

    let where_clause = if conditions.is_empty() {
        String::from("")
    } else {
        let mut indexed = Vec::new();
        let mut param_idx = 1;
        for cond in &conditions {
            let placeholders = cond.matches("?{}").count();
            let mut replaced = cond.to_string();
            for _ in 0..placeholders {
                replaced = replaced.replacen("?{}", &format!("?{}", param_idx), 1);
                param_idx += 1;
            }
            indexed.push(replaced);
        }
        format!("WHERE {}", indexed.join(" AND "))
    };

    let count_sql = format!(
        "SELECT COUNT(*) FROM promotion_tasks t {}",
        where_clause
    );
    let mut count_stmt = conn.prepare(&count_sql)?;
    let count: i64 = count_stmt.query_row(
        rusqlite::params_from_iter(params_vec.iter().map(|s| s.as_str())),
        |row| row.get(0),
    )?;

    let query_sql = format!(
        "SELECT t.*, 
                ub.name as buyer_name,
                us.name as store_manager_name,
                ua.name as area_supervisor_name,
                uc.name as creator_name
         FROM promotion_tasks t
         LEFT JOIN users ub ON t.buyer_id = ub.id
         LEFT JOIN users us ON t.store_manager_id = us.id
         LEFT JOIN users ua ON t.area_supervisor_id = ua.id
         LEFT JOIN users uc ON t.created_by = uc.id
         {}
         ORDER BY t.id DESC LIMIT ?{} OFFSET ?{}",
        where_clause,
        params_vec.len() + 1,
        params_vec.len() + 2
    );

    let mut stmt = conn.prepare(&query_sql)?;
    let mut final_params: Vec<String> = params_vec.clone();
    final_params.push(limit.to_string());
    final_params.push(offset.to_string());

    let rows = stmt.query_map(
        rusqlite::params_from_iter(final_params.iter().map(|s| s.as_str())),
        |row| row_to_task(row),
    )?;

    let mut tasks = Vec::new();
    for task in rows {
        tasks.push(task?);
    }

    Ok((tasks, count))
}

pub fn create_task(
    conn: &Connection,
    task_no: &str,
    title: &str,
    description: Option<&str>,
    category: Option<&str>,
    promotion_type: Option<&str>,
    store: &str,
    start_date: &str,
    end_date: &str,
    deadline: &str,
    budget: f64,
    created_by: i64,
) -> Result<i64> {
    let now = Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
    conn.execute(
        "INSERT INTO promotion_tasks (
            task_no, title, description, category, promotion_type, store,
            start_date, end_date, deadline, budget, status, current_role,
            buyer_id, created_by, created_at, updated_at, overdue_level,
            process_overdue, review_overdue
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, 'pending_assign', 'buyer', ?11, ?12, ?13, ?13, 'normal', 0, 0)",
        params![
            task_no, title, description, category, promotion_type, store,
            start_date, end_date, deadline, budget, created_by, created_by, now
        ],
    )?;
    Ok(conn.last_insert_rowid())
}

pub fn update_task_status(
    conn: &Connection,
    task_id: i64,
    status: &str,
    current_role: &str,
) -> Result<()> {
    let now = Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
    conn.execute(
        "UPDATE promotion_tasks SET status = ?1, current_role = ?2, updated_at = ?3 WHERE id = ?4",
        params![status, current_role, now, task_id],
    )?;
    Ok(())
}

pub fn assign_task(
    conn: &Connection,
    task_id: i64,
    store_manager_id: i64,
    process_deadline: &str,
) -> Result<()> {
    let now = Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
    conn.execute(
        "UPDATE promotion_tasks 
         SET store_manager_id = ?1, status = 'assigned', current_role = 'store_manager',
             last_assigned_at = ?2, process_deadline = ?3, updated_at = ?2
         WHERE id = ?4",
        params![store_manager_id, now, process_deadline, task_id],
    )?;
    Ok(())
}

pub fn submit_task_review(
    conn: &Connection,
    task_id: i64,
    area_supervisor_id: i64,
    actual_cost: f64,
    review_deadline: &str,
) -> Result<()> {
    let now = Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
    conn.execute(
        "UPDATE promotion_tasks 
         SET area_supervisor_id = ?1, actual_cost = ?2, status = 'pending_review', 
             current_role = 'area_supervisor', review_deadline = ?3, updated_at = ?4
         WHERE id = ?5",
        params![area_supervisor_id, actual_cost, review_deadline, now, task_id],
    )?;
    Ok(())
}

pub fn return_task(
    conn: &Connection,
    task_id: i64,
    return_reason: &str,
) -> Result<()> {
    let now = Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
    conn.execute(
        "UPDATE promotion_tasks 
         SET status = 'returned', current_role = 'store_manager', 
             return_reason = ?1, updated_at = ?2
         WHERE id = ?3",
        params![return_reason, now, task_id],
    )?;
    Ok(())
}

pub fn review_task(
    conn: &Connection,
    task_id: i64,
) -> Result<()> {
    let now = Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
    conn.execute(
        "UPDATE promotion_tasks 
         SET status = 'reviewed', current_role = 'buyer', 
             return_reason = NULL, updated_at = ?1
         WHERE id = ?2",
        params![now, task_id],
    )?;
    Ok(())
}

pub fn archive_task(
    conn: &Connection,
    task_id: i64,
) -> Result<()> {
    let now = Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
    conn.execute(
        "UPDATE promotion_tasks 
         SET status = 'completed', current_role = 'buyer', updated_at = ?1
         WHERE id = ?2",
        params![now, task_id],
    )?;
    Ok(())
}

pub fn add_audit_log(
    conn: &Connection,
    task_id: i64,
    task_no: Option<&str>,
    operator_id: i64,
    operator_name: &str,
    operator_role: &str,
    action: &str,
    from_status: Option<&str>,
    to_status: &str,
    remark: Option<&str>,
    evidence_url: Option<&str>,
    evidence_id: Option<i64>,
) -> Result<i64> {
    let now = Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
    conn.execute(
        "INSERT INTO task_audit_logs (
            task_id, task_no, operator_id, operator_name, operator_role, action,
            from_status, to_status, remark, evidence_url, evidence_id, created_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)",
        params![
            task_id, task_no, operator_id, operator_name, operator_role, action,
            from_status, to_status, remark, evidence_url, evidence_id, now
        ],
    )?;
    Ok(conn.last_insert_rowid())
}

pub fn list_audit_logs(conn: &Connection, task_id: i64) -> Result<Vec<AuditLog>> {
    let mut stmt = conn.prepare(
        "SELECT id, task_id, task_no, operator_id, operator_name, operator_role, action,
                from_status, to_status, remark, evidence_url, evidence_id, created_at
         FROM task_audit_logs WHERE task_id = ?1 ORDER BY id DESC",
    )?;
    let rows = stmt.query_map(params![task_id], |row| {
        Ok(AuditLog {
            id: row.get(0)?,
            task_id: row.get(1)?,
            task_no: row.get(2).ok(),
            operator_id: row.get(3)?,
            operator_name: row.get(4)?,
            operator_role: row.get(5)?,
            action: row.get(6)?,
            from_status: row.get(7)?,
            to_status: row.get(8)?,
            remark: row.get(9)?,
            evidence_url: row.get(10)?,
            evidence_id: row.get(11).ok(),
            created_at: row.get(12)?,
        })
    })?;

    let mut logs = Vec::new();
    for log in rows {
        logs.push(log?);
    }
    Ok(logs)
}

pub fn list_all_audit_logs(
    conn: &Connection,
    task_id: Option<i64>,
    task_no: Option<&str>,
    operator_name: Option<&str>,
    operator_role: Option<&str>,
    action: Option<&str>,
    date_from: Option<&str>,
    date_to: Option<&str>,
    limit: i64,
    offset: i64,
) -> Result<(Vec<AuditLog>, i64)> {
    let mut conditions: Vec<String> = Vec::new();
    let mut params_vec: Vec<String> = Vec::new();

    if let Some(tid) = task_id {
        conditions.push("task_id = ?{}".to_string());
        params_vec.push(tid.to_string());
    }
    if let Some(tn) = task_no {
        if !tn.is_empty() {
            conditions.push("task_no LIKE ?{}".to_string());
            params_vec.push(format!("%{}%", tn));
        }
    }
    if let Some(on) = operator_name {
        if !on.is_empty() {
            conditions.push("operator_name LIKE ?{}".to_string());
            params_vec.push(format!("%{}%", on));
        }
    }
    if let Some(or) = operator_role {
        if or != "all" && !or.is_empty() {
            conditions.push("operator_role = ?{}".to_string());
            params_vec.push(or.to_string());
        }
    }
    if let Some(ac) = action {
        if ac != "all" && !ac.is_empty() {
            conditions.push("action = ?{}".to_string());
            params_vec.push(ac.to_string());
        }
    }
    if let Some(df) = date_from {
        if !df.is_empty() {
            conditions.push("date(created_at) >= date(?{})".to_string());
            params_vec.push(df.to_string());
        }
    }
    if let Some(dt) = date_to {
        if !dt.is_empty() {
            conditions.push("date(created_at) <= date(?{})".to_string());
            params_vec.push(dt.to_string());
        }
    }

    let where_clause = if conditions.is_empty() {
        String::from("")
    } else {
        let mut indexed = Vec::new();
        let mut param_idx = 1;
        for cond in &conditions {
            let replaced = cond.replacen("?{}", &format!("?{}", param_idx), 1);
            indexed.push(replaced);
            param_idx += 1;
        }
        format!("WHERE {}", indexed.join(" AND "))
    };

    let count_sql = format!("SELECT COUNT(*) FROM task_audit_logs {}", where_clause);
    let mut count_stmt = conn.prepare(&count_sql)?;
    let count: i64 = count_stmt.query_row(
        rusqlite::params_from_iter(params_vec.iter().map(|s| s.as_str())),
        |row| row.get(0),
    )?;

    let query_sql = format!(
        "SELECT id, task_id, task_no, operator_id, operator_name, operator_role, action,
                from_status, to_status, remark, evidence_url, evidence_id, created_at
         FROM task_audit_logs {}
         ORDER BY id DESC LIMIT ?{} OFFSET ?{}",
        where_clause,
        params_vec.len() + 1,
        params_vec.len() + 2
    );

    let mut stmt = conn.prepare(&query_sql)?;
    let mut final_params: Vec<String> = params_vec.clone();
    final_params.push(limit.to_string());
    final_params.push(offset.to_string());

    let rows = stmt.query_map(
        rusqlite::params_from_iter(final_params.iter().map(|s| s.as_str())),
        |row| {
            Ok(AuditLog {
                id: row.get(0)?,
                task_id: row.get(1)?,
                task_no: row.get(2).ok(),
                operator_id: row.get(3)?,
                operator_name: row.get(4)?,
                operator_role: row.get(5)?,
                action: row.get(6)?,
                from_status: row.get(7)?,
                to_status: row.get(8)?,
                remark: row.get(9)?,
                evidence_url: row.get(10)?,
                evidence_id: row.get(11).ok(),
                created_at: row.get(12)?,
            })
        },
    )?;

    let mut logs = Vec::new();
    for log in rows {
        logs.push(log?);
    }

    Ok((logs, count))
}

pub fn list_evidences(conn: &Connection, task_id: i64) -> Result<Vec<TaskEvidence>> {
    let mut stmt = conn.prepare(
        "SELECT id, task_id, audit_log_id, uploader_id, uploader_name, evidence_type, 
                title, description, file_url, file_name, file_size, created_at
         FROM task_evidences WHERE task_id = ?1 ORDER BY id DESC",
    )?;
    let rows = stmt.query_map(params![task_id], |row| {
        Ok(TaskEvidence {
            id: row.get(0)?,
            task_id: row.get(1)?,
            audit_log_id: row.get(2).ok(),
            uploader_id: row.get(3)?,
            uploader_name: row.get(4).ok(),
            evidence_type: row.get(5)?,
            title: row.get(6)?,
            description: row.get(7)?,
            file_url: row.get(8)?,
            file_name: row.get(9).ok(),
            file_size: row.get(10).ok(),
            created_at: row.get(11)?,
        })
    })?;

    let mut evidences = Vec::new();
    for e in rows {
        evidences.push(e?);
    }
    Ok(evidences)
}

pub fn add_evidence(
    conn: &Connection,
    task_id: i64,
    audit_log_id: Option<i64>,
    uploader_id: i64,
    uploader_name: Option<&str>,
    evidence_type: &str,
    title: &str,
    description: Option<&str>,
    file_url: Option<&str>,
    file_name: Option<&str>,
    file_size: Option<i64>,
) -> Result<i64> {
    let now = Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
    conn.execute(
        "INSERT INTO task_evidences (
            task_id, audit_log_id, uploader_id, uploader_name, evidence_type, 
            title, description, file_url, file_name, file_size, created_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
        params![
            task_id, audit_log_id, uploader_id, uploader_name, evidence_type,
            title, description, file_url, file_name, file_size, now
        ],
    )?;
    Ok(conn.last_insert_rowid())
}

pub fn get_task_stats(conn: &Connection) -> Result<serde_json::Value> {
    let total: i64 = conn.query_row("SELECT COUNT(*) FROM promotion_tasks", [], |row| row.get(0))?;
    let pending_assign: i64 = conn.query_row("SELECT COUNT(*) FROM promotion_tasks WHERE status = 'pending_assign'", [], |row| row.get(0))?;
    let assigned: i64 = conn.query_row("SELECT COUNT(*) FROM promotion_tasks WHERE status = 'assigned'", [], |row| row.get(0))?;
    let in_progress: i64 = conn.query_row("SELECT COUNT(*) FROM promotion_tasks WHERE status = 'in_progress'", [], |row| row.get(0))?;
    let pending_review: i64 = conn.query_row("SELECT COUNT(*) FROM promotion_tasks WHERE status = 'pending_review'", [], |row| row.get(0))?;
    let reviewed: i64 = conn.query_row("SELECT COUNT(*) FROM promotion_tasks WHERE status = 'reviewed'", [], |row| row.get(0))?;
    let returned: i64 = conn.query_row("SELECT COUNT(*) FROM promotion_tasks WHERE status = 'returned'", [], |row| row.get(0))?;
    let completed: i64 = conn.query_row("SELECT COUNT(*) FROM promotion_tasks WHERE status = 'completed'", [], |row| row.get(0))?;
    let overdue: i64 = conn.query_row("SELECT COUNT(*) FROM promotion_tasks WHERE is_overdue = 1", [], |row| row.get(0))?;
    let warning: i64 = conn.query_row("SELECT COUNT(*) FROM promotion_tasks WHERE overdue_level = 'warning' AND is_overdue = 0", [], |row| row.get(0))?;
    let process_overdue_count: i64 = conn.query_row("SELECT COUNT(*) FROM promotion_tasks WHERE process_overdue = 1", [], |row| row.get(0))?;
    let review_overdue_count: i64 = conn.query_row("SELECT COUNT(*) FROM promotion_tasks WHERE review_overdue = 1", [], |row| row.get(0))?;

    Ok(serde_json::json!({
        "total": total,
        "pending_assign": pending_assign,
        "assigned": assigned,
        "in_progress": in_progress,
        "pending_review": pending_review,
        "reviewed": reviewed,
        "returned": returned,
        "completed": completed,
        "overdue": overdue,
        "warning": warning,
        "process_overdue": process_overdue_count,
        "review_overdue": review_overdue_count,
    }))
}

pub fn list_stores(conn: &Connection) -> Result<Vec<String>> {
    let mut stmt = conn.prepare("SELECT DISTINCT store FROM promotion_tasks ORDER BY store")?;
    let rows = stmt.query_map([], |row| row.get(0))?;
    let mut stores = Vec::new();
    for store in rows {
        stores.push(store?);
    }
    Ok(stores)
}

use rusqlite::{Connection, OptionalExtension};
use std::sync::Mutex;

use crate::models::*;

pub type DbPool = Mutex<Connection>;

pub fn init_db() -> Result<DbPool, String> {
    let data_dir = "./data";
    std::fs::create_dir_all(data_dir).map_err(|e| format!("Failed to create data dir: {}", e))?;

    let db_path = format!("{}/probation.db", data_dir);
    let conn = Connection::open(&db_path).map_err(|e| format!("Failed to open db: {}", e))?;

    conn.execute_batch("PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;")
        .map_err(|e| format!("Failed to set pragmas: {}", e))?;

    create_schema(&conn)?;
    seed_if_empty(&conn)?;

    Ok(Mutex::new(conn))
}

fn create_schema(conn: &Connection) -> Result<(), String> {
    conn.execute_batch(
        "
        CREATE TABLE IF NOT EXISTS applications (
            id TEXT PRIMARY KEY,
            employee_name TEXT NOT NULL,
            employee_id TEXT NOT NULL,
            department TEXT NOT NULL,
            position TEXT NOT NULL,
            hire_date TEXT NOT NULL,
            probation_end_date TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'pending_review',
            priority TEXT NOT NULL DEFAULT 'normal',
            current_handler TEXT NOT NULL DEFAULT '',
            current_handler_role TEXT NOT NULL DEFAULT '',
            responsible_person TEXT NOT NULL,
            version INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS attachments (
            id TEXT PRIMARY KEY,
            application_id TEXT NOT NULL,
            file_name TEXT NOT NULL,
            file_type TEXT NOT NULL,
            uploaded_by TEXT NOT NULL,
            uploaded_at TEXT NOT NULL,
            category TEXT NOT NULL,
            FOREIGN KEY (application_id) REFERENCES applications(id)
        );

        CREATE TABLE IF NOT EXISTS processing_records (
            id TEXT PRIMARY KEY,
            application_id TEXT NOT NULL,
            action TEXT NOT NULL,
            handler TEXT NOT NULL,
            handler_role TEXT NOT NULL,
            comment TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL,
            failure_type TEXT NOT NULL DEFAULT '',
            requested_version INTEGER NOT NULL DEFAULT 0,
            current_version INTEGER NOT NULL DEFAULT 0,
            FOREIGN KEY (application_id) REFERENCES applications(id)
        );

        CREATE TABLE IF NOT EXISTS audit_notes (
            id TEXT PRIMARY KEY,
            application_id TEXT NOT NULL,
            note TEXT NOT NULL,
            created_by TEXT NOT NULL,
            created_at TEXT NOT NULL,
            FOREIGN KEY (application_id) REFERENCES applications(id)
        );

        CREATE TABLE IF NOT EXISTS exception_reasons (
            id TEXT PRIMARY KEY,
            application_id TEXT NOT NULL,
            reason_type TEXT NOT NULL,
            description TEXT NOT NULL,
            created_by TEXT NOT NULL,
            created_at TEXT NOT NULL,
            resolved INTEGER NOT NULL DEFAULT 0,
            FOREIGN KEY (application_id) REFERENCES applications(id)
        );
        ",
    )
    .map_err(|e| format!("Failed to create schema: {}", e))?;

    Ok(())
}

fn seed_if_empty(conn: &Connection) -> Result<(), String> {
    let count: i64 = conn
        .query_row("SELECT COUNT(*) FROM applications", [], |row| row.get(0))
        .map_err(|e| format!("Failed to count: {}", e))?;

    if count > 0 {
        return Ok(());
    }

    let now = chrono::Utc::now().to_rfc3339();

    seed_applications(conn, &now)?;
    seed_attachments(conn, &now)?;
    seed_processing_records(conn, &now)?;
    seed_audit_notes(conn, &now)?;
    seed_exception_reasons(conn, &now)?;

    Ok(())
}

fn new_id() -> String {
    uuid::Uuid::new_v4().to_string()
}

fn seed_applications(conn: &Connection, now: &str) -> Result<(), String> {
    use chrono::{Duration, Local};
    let today = Local::now().date_naive();
    let date_str = |d: chrono::NaiveDate| d.format("%Y-%m-%d").to_string();

    let normal_end = today + Duration::days(30);
    let approaching_end = today + Duration::days(5);
    let overdue_end = today - Duration::days(10);
    let returned_end = today + Duration::days(15);
    let approved_end = today + Duration::days(20);
    let synced_end = today - Duration::days(5);
    let hire_offset = Duration::days(90);

    let apps = vec![
        (
            "normal_zhangsan",
            "张三", "EMP001", "技术部", "前端工程师",
            date_str(normal_end - hire_offset), date_str(normal_end),
            "pending_review", "normal", "李主管", "compensation_supervisor", "王专员",
        ),
        (
            "approaching_qian",
            "钱十", "EMP010", "行政部", "行政专员",
            date_str(approaching_end - hire_offset), date_str(approaching_end),
            "pending_review", "urgent", "李主管", "compensation_supervisor", "王专员",
        ),
        (
            "missing_lisi",
            "李四", "EMP002", "市场部", "市场专员",
            date_str(overdue_end - hire_offset), date_str(overdue_end),
            "pending_review", "urgent", "李主管", "compensation_supervisor", "王专员",
        ),
        (
            "overdue_wangwu",
            "王五", "EMP003", "产品部", "产品经理",
            date_str(overdue_end - hire_offset), date_str(overdue_end),
            "pending_review", "critical", "李主管", "compensation_supervisor", "王专员",
        ),
        (
            "returned_chenqi",
            "陈七", "EMP004", "运营部", "运营专员",
            date_str(returned_end - hire_offset), date_str(returned_end),
            "returned", "normal", "王专员", "hr_specialist", "王专员",
        ),
        (
            "approved_zhouba",
            "周八", "EMP005", "技术部", "后端工程师",
            date_str(approved_end - hire_offset), date_str(approved_end),
            "approved", "normal", "刘负责人", "hrbp_lead", "王专员",
        ),
        (
            "approved_sunjiu",
            "孙九", "EMP007", "人事部", "招聘专员",
            date_str(approaching_end - hire_offset), date_str(approaching_end),
            "approved", "urgent", "刘负责人", "hrbp_lead", "王专员",
        ),
        (
            "synced_wushi",
            "吴十", "EMP008", "法务部", "法务助理",
            date_str(synced_end - hire_offset), date_str(synced_end),
            "synchronized", "normal", "", "", "王专员",
        ),
        (
            "approved_block_zhaoshi",
            "赵十", "EMP011", "财务部", "会计",
            date_str(overdue_end - hire_offset), date_str(overdue_end),
            "approved", "urgent", "刘负责人", "hrbp_lead", "王专员",
        ),
    ];

    for (id, name, emp_id, dept, pos, hire, prob_end, status, priority, handler, handler_role, resp) in apps {
        conn.execute(
            "INSERT INTO applications (id, employee_name, employee_id, department, position, hire_date, probation_end_date, status, priority, current_handler, current_handler_role, responsible_person, version, created_at, updated_at) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,1,?13,?13)",
            rusqlite::params![id, name, emp_id, dept, pos, hire, prob_end, status, priority, handler, handler_role, resp, now],
        ).map_err(|e| format!("Failed to seed application {}: {}", name, e))?;
    }

    Ok(())
}

fn seed_attachments(conn: &Connection, now: &str) -> Result<(), String> {
    let attachments = vec![
        ("att_zs_1", "normal_zhangsan", "试用期评价表", "pdf", "王专员", "evaluation"),
        ("att_zs_2", "normal_zhangsan", "劳动合同", "pdf", "王专员", "contract"),
        ("att_qs_1", "approaching_qian", "试用期评价表", "pdf", "王专员", "evaluation"),
        ("att_qs_2", "approaching_qian", "劳动合同", "pdf", "王专员", "contract"),
        ("att_ls_2", "missing_lisi", "劳动合同", "pdf", "王专员", "contract"),
        ("att_ww_1", "overdue_wangwu", "试用期评价表", "pdf", "王专员", "evaluation"),
        ("att_ww_2", "overdue_wangwu", "劳动合同", "pdf", "王专员", "contract"),
        ("att_cq_2", "returned_chenqi", "劳动合同", "pdf", "王专员", "contract"),
        ("att_zb_1", "approved_zhouba", "试用期评价表", "pdf", "王专员", "evaluation"),
        ("att_zb_2", "approved_zhouba", "劳动合同", "pdf", "王专员", "contract"),
        ("att_sj_1", "approved_sunjiu", "试用期评价表", "pdf", "王专员", "evaluation"),
        ("att_sj_2", "approved_sunjiu", "劳动合同", "pdf", "王专员", "contract"),
        ("att_ws_1", "synced_wushi", "试用期评价表", "pdf", "王专员", "evaluation"),
        ("att_ws_2", "synced_wushi", "劳动合同", "pdf", "王专员", "contract"),
        ("att_zs_zb_1", "approved_block_zhaoshi", "试用期评价表", "pdf", "王专员", "evaluation"),
        ("att_zs_zb_2", "approved_block_zhaoshi", "劳动合同", "pdf", "王专员", "contract"),
    ];

    for (id, app_id, file_name, file_type, uploaded_by, category) in attachments {
        conn.execute(
            "INSERT INTO attachments (id, application_id, file_name, file_type, uploaded_by, uploaded_at, category) VALUES (?1,?2,?3,?4,?5,?6,?7)",
            rusqlite::params![id, app_id, file_name, file_type, uploaded_by, now, category],
        ).map_err(|e| format!("Failed to seed attachment: {}", e))?;
    }

    Ok(())
}

fn seed_processing_records(conn: &Connection, now: &str) -> Result<(), String> {
    let records: Vec<(&str, &str, &str, &str, &str, &str, &str, i32, i32)> = vec![
        (
            "pr_cq_1", "returned_chenqi", "return", "李主管",
            "compensation_supervisor", "试用期评价表缺失，请人事专员补充后重新提交",
            "", 1, 1,
        ),
        (
            "pr_ww_intercept_1", "overdue_wangwu", "intercept_note", "系统",
            "system", "试用期已逾期10天，薪酬主管未完成审批，已标记为逾期预警",
            "", 1, 1,
        ),
        (
            "pr_zb_1", "approved_zhouba", "approve", "李主管",
            "compensation_supervisor", "材料齐全，审批通过",
            "", 1, 1,
        ),
        (
            "pr_ws_1", "synced_wushi", "approve", "李主管",
            "compensation_supervisor", "审批通过",
            "", 1, 1,
        ),
        (
            "pr_ws_2", "synced_wushi", "sync", "刘负责人",
            "hrbp_lead", "已同步至人事系统，流程办结",
            "", 1, 1,
        ),
        (
            "pr_sj_1", "approved_sunjiu", "approve", "李主管",
            "compensation_supervisor", "材料齐全，审批通过",
            "", 1, 1,
        ),
        (
            "pr_zs_zb_1", "approved_block_zhaoshi", "approve", "李主管",
            "compensation_supervisor", "材料齐全，审批通过",
            "", 1, 1,
        ),
        (
            "pr_zs_zb_intercept_1", "approved_block_zhaoshi", "force_advance_overdue", "刘负责人",
            "hrbp_lead", "误操作尝试逾期推进被拦截：当前状态为'审核通过'，该操作仅对'待审核'状态的逾期单据有效。请使用「同步归档」功能办理。",
            "invalid_state", 1, 1,
        ),
    ];

    for (id, app_id, action, handler, handler_role, comment, failure_type, req_ver, cur_ver) in records {
        conn.execute(
            "INSERT INTO processing_records (id, application_id, action, handler, handler_role, comment, created_at, failure_type, requested_version, current_version) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)",
            rusqlite::params![id, app_id, action, handler, handler_role, comment, now, failure_type, req_ver, cur_ver],
        ).map_err(|e| format!("Failed to seed processing record: {}", e))?;
    }

    Ok(())
}

fn seed_audit_notes(conn: &Connection, now: &str) -> Result<(), String> {
    let notes = vec![
        (
            "an_ww_1", "overdue_wangwu",
            "该申请已逾期10天，当前处理人为李主管（薪酬主管），需尽快推进审批。系统已自动标记逾期预警。",
            "系统",
        ),
        (
            "an_cq_1", "returned_chenqi",
            "因缺少试用期评价表被退回，当前处理人已回退至人事专员王专员，待补充材料后重新提交。",
            "李主管",
        ),
        (
            "an_ls_1", "missing_lisi",
            "逾期预警：试用期已超时，目前缺少试用期评价表（缺材料），需人事专员补齐后再由HRBP负责人执行逾期推进。",
            "系统",
        ),
        (
            "an_zs_zb_1", "approved_block_zhaoshi",
            "审核通过后误操作尝试逾期推进被拦截：当前状态为'审核通过'，逾期推进仅适用于'待审核'状态的逾期单据。请使用「同步归档」功能将该申请同步至人事系统。",
            "刘负责人",
        ),
    ];

    for (id, app_id, note, created_by) in notes {
        conn.execute(
            "INSERT INTO audit_notes (id, application_id, note, created_by, created_at) VALUES (?1,?2,?3,?4,?5)",
            rusqlite::params![id, app_id, note, created_by, now],
        ).map_err(|e| format!("Failed to seed audit note: {}", e))?;
    }

    Ok(())
}

fn seed_exception_reasons(conn: &Connection, now: &str) -> Result<(), String> {
    let reasons = vec![
        ("er_ww_1", "overdue_wangwu", "overdue", "试用期已超时", "系统", 0),
        ("er_ls_1", "missing_lisi", "overdue", "试用期已超时（缺附件，HRBP无法推进）", "系统", 0),
        ("er_ls_2", "missing_lisi", "missing_material", "缺少试用期评价表（evaluation）", "李主管", 0),
        ("er_cq_1", "returned_chenqi", "return", "材料退回", "李主管", 0),
        ("er_cq_2", "returned_chenqi", "missing_material", "试用期评价表缺失", "李主管", 0),
        ("er_zs_zb_1", "approved_block_zhaoshi", "overdue", "试用期已超时（状态已审核通过，需同步归档）", "系统", 0),
        ("er_zs_zb_2", "approved_block_zhaoshi", "invalid_state", "误操作：审核通过状态下尝试执行逾期推进，正确操作应为「同步归档」", "刘负责人", 0),
    ];

    for (id, app_id, reason_type, description, created_by, resolved) in reasons {
        conn.execute(
            "INSERT INTO exception_reasons (id, application_id, reason_type, description, created_by, created_at, resolved) VALUES (?1,?2,?3,?4,?5,?6,?7)",
            rusqlite::params![id, app_id, reason_type, description, created_by, now, resolved],
        ).map_err(|e| format!("Failed to seed exception reason: {}", e))?;
    }

    Ok(())
}

pub fn query_application(conn: &Connection, id: &str) -> Result<Option<Application>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT id, employee_name, employee_id, department, position, hire_date, probation_end_date, status, priority, current_handler, current_handler_role, responsible_person, version, created_at, updated_at FROM applications WHERE id = ?1",
        )
        .map_err(|e| format!("Prepare error: {}", e))?;

    let today = chrono::Local::now().date_naive();
    let result = stmt
        .query_row(rusqlite::params![id], |row| {
            let end_str: String = row.get(6)?;
            let end_date = chrono::NaiveDate::parse_from_str(&end_str, "%Y-%m-%d").unwrap_or(today);
            let days = (end_date - today).num_days();
            Ok(Application {
                id: row.get(0)?,
                employee_name: row.get(1)?,
                employee_id: row.get(2)?,
                department: row.get(3)?,
                position: row.get(4)?,
                hire_date: row.get(5)?,
                probation_end_date: end_str,
                status: row.get(7)?,
                priority: row.get(8)?,
                current_handler: row.get(9)?,
                current_handler_role: row.get(10)?,
                responsible_person: row.get(11)?,
                version: row.get(12)?,
                created_at: row.get(13)?,
                updated_at: row.get(14)?,
                exception_tags: Vec::new(),
                is_overdue: days < 0,
                days_to_end: days,
            })
        })
        .optional()
        .map_err(|e| format!("Query error: {}", e))?;

    Ok(result)
}

pub fn query_attachments(conn: &Connection, app_id: &str) -> Result<Vec<Attachment>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT id, application_id, file_name, file_type, uploaded_by, uploaded_at, category FROM attachments WHERE application_id = ?1",
        )
        .map_err(|e| format!("Prepare error: {}", e))?;

    let rows = stmt
        .query_map(rusqlite::params![app_id], |row| {
            Ok(Attachment {
                id: row.get(0)?,
                application_id: row.get(1)?,
                file_name: row.get(2)?,
                file_type: row.get(3)?,
                uploaded_by: row.get(4)?,
                uploaded_at: row.get(5)?,
                category: row.get(6)?,
            })
        })
        .map_err(|e| format!("Query error: {}", e))?;

    let mut result = Vec::new();
    for row in rows {
        result.push(row.map_err(|e| format!("Row error: {}", e))?);
    }
    Ok(result)
}

pub fn query_processing_records(conn: &Connection, app_id: &str) -> Result<Vec<ProcessingRecord>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT id, application_id, action, handler, handler_role, comment, created_at, failure_type, requested_version, current_version FROM processing_records WHERE application_id = ?1 ORDER BY created_at",
        )
        .map_err(|e| format!("Prepare error: {}", e))?;

    let rows = stmt
        .query_map(rusqlite::params![app_id], |row| {
            Ok(ProcessingRecord {
                id: row.get(0)?,
                application_id: row.get(1)?,
                action: row.get(2)?,
                handler: row.get(3)?,
                handler_role: row.get(4)?,
                comment: row.get(5)?,
                created_at: row.get(6)?,
                failure_type: row.get(7)?,
                requested_version: row.get(8)?,
                current_version: row.get(9)?,
            })
        })
        .map_err(|e| format!("Query error: {}", e))?;

    let mut result = Vec::new();
    for row in rows {
        result.push(row.map_err(|e| format!("Row error: {}", e))?);
    }
    Ok(result)
}

pub fn query_audit_notes(conn: &Connection, app_id: &str) -> Result<Vec<AuditNote>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT id, application_id, note, created_by, created_at FROM audit_notes WHERE application_id = ?1 ORDER BY created_at",
        )
        .map_err(|e| format!("Prepare error: {}", e))?;

    let rows = stmt
        .query_map(rusqlite::params![app_id], |row| {
            Ok(AuditNote {
                id: row.get(0)?,
                application_id: row.get(1)?,
                note: row.get(2)?,
                created_by: row.get(3)?,
                created_at: row.get(4)?,
            })
        })
        .map_err(|e| format!("Query error: {}", e))?;

    let mut result = Vec::new();
    for row in rows {
        result.push(row.map_err(|e| format!("Row error: {}", e))?);
    }
    Ok(result)
}

pub fn query_exception_reasons(conn: &Connection, app_id: &str) -> Result<Vec<ExceptionReason>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT id, application_id, reason_type, description, created_by, created_at, resolved FROM exception_reasons WHERE application_id = ?1 ORDER BY created_at",
        )
        .map_err(|e| format!("Prepare error: {}", e))?;

    let rows = stmt
        .query_map(rusqlite::params![app_id], |row| {
            Ok(ExceptionReason {
                id: row.get(0)?,
                application_id: row.get(1)?,
                reason_type: row.get(2)?,
                description: row.get(3)?,
                created_by: row.get(4)?,
                created_at: row.get(5)?,
                resolved: row.get(6)?,
            })
        })
        .map_err(|e| format!("Query error: {}", e))?;

    let mut result = Vec::new();
    for row in rows {
        result.push(row.map_err(|e| format!("Row error: {}", e))?);
    }
    Ok(result)
}

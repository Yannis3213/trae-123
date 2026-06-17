use crate::models::*;
use bcrypt::{hash, DEFAULT_COST};
use chrono::{Duration, Utc};
use rusqlite::{params, Connection};
use std::path::Path;
use uuid::Uuid;

pub const REQUIRED_EVIDENCE: [&str; 3] = [
    "patient_id_card",
    "informed_consent",
    "medical_history",
];

pub fn init_database(db_path: &str) -> Result<(), Box<dyn std::error::Error>> {
    let path = Path::new(db_path);
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }

    let conn = Connection::open(db_path)?;
    create_tables(&conn)?;
    seed_data(&conn)?;

    Ok(())
}

fn create_tables(conn: &Connection) -> Result<(), rusqlite::Error> {
    conn.execute(
        "CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            username TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            real_name TEXT NOT NULL,
            role TEXT NOT NULL,
            created_at TEXT NOT NULL
        )",
        [],
    )?;

    conn.execute(
        "CREATE TABLE IF NOT EXISTS followup_tasks (
            id TEXT PRIMARY KEY,
            task_no TEXT UNIQUE NOT NULL,
            patient_name TEXT NOT NULL,
            patient_id_card TEXT NOT NULL,
            phone TEXT NOT NULL,
            surgery_type TEXT NOT NULL,
            surgery_date TEXT,
            status TEXT NOT NULL,
            sub_status TEXT NOT NULL,
            evidence_json TEXT NOT NULL,
            current_handler_id TEXT,
            current_handler_name TEXT,
            version INTEGER NOT NULL DEFAULT 1,
            ophthalmologist_processed INTEGER NOT NULL DEFAULT 0,
            ophthalmologist_processed_at TEXT,
            deadline_at TEXT NOT NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        )",
        [],
    )?;

    conn.execute(
        "CREATE TABLE IF NOT EXISTS attachments (
            id TEXT PRIMARY KEY,
            task_id TEXT NOT NULL,
            file_name TEXT NOT NULL,
            file_type TEXT NOT NULL,
            file_size INTEGER NOT NULL,
            uploaded_by TEXT NOT NULL,
            uploaded_at TEXT NOT NULL,
            FOREIGN KEY (task_id) REFERENCES followup_tasks(id)
        )",
        [],
    )?;

    conn.execute(
        "CREATE TABLE IF NOT EXISTS processing_logs (
            id TEXT PRIMARY KEY,
            task_id TEXT NOT NULL,
            operator_id TEXT NOT NULL,
            operator_name TEXT NOT NULL,
            operator_role TEXT NOT NULL,
            action TEXT NOT NULL,
            old_status TEXT,
            new_status TEXT,
            old_sub_status TEXT,
            new_sub_status TEXT,
            remark TEXT,
            version INTEGER,
            created_at TEXT NOT NULL,
            FOREIGN KEY (task_id) REFERENCES followup_tasks(id)
        )",
        [],
    )?;

    conn.execute(
        "CREATE TABLE IF NOT EXISTS anomaly_causes (
            id TEXT PRIMARY KEY,
            task_id TEXT NOT NULL,
            cause_type TEXT NOT NULL,
            cause_detail TEXT NOT NULL,
            reported_by TEXT NOT NULL,
            reported_by_name TEXT,
            processed_by TEXT,
            processed_by_name TEXT,
            resolution TEXT,
            version INTEGER,
            reported_at TEXT NOT NULL,
            FOREIGN KEY (task_id) REFERENCES followup_tasks(id)
        )",
        [],
    )?;

    conn.execute(
        "CREATE TABLE IF NOT EXISTS preoperative_assessments (
            id TEXT PRIMARY KEY,
            task_id TEXT NOT NULL,
            visual_acuity TEXT NOT NULL,
            intraocular_pressure TEXT NOT NULL,
            corneal_thickness TEXT NOT NULL,
            fundus_examination TEXT NOT NULL,
            assessment_result TEXT NOT NULL,
            assessed_by TEXT NOT NULL,
            assessed_at TEXT NOT NULL,
            FOREIGN KEY (task_id) REFERENCES followup_tasks(id)
        )",
        [],
    )?;

    conn.execute(
        "CREATE TABLE IF NOT EXISTS surgery_schedules (
            id TEXT PRIMARY KEY,
            task_id TEXT NOT NULL,
            scheduled_date TEXT NOT NULL,
            operating_room TEXT NOT NULL,
            chief_surgeon TEXT NOT NULL,
            assistant TEXT NOT NULL,
            anesthesia_type TEXT NOT NULL,
            instruments_prepared INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL,
            FOREIGN KEY (task_id) REFERENCES followup_tasks(id)
        )",
        [],
    )?;

    conn.execute(
        "CREATE TABLE IF NOT EXISTS postoperative_followups (
            id TEXT PRIMARY KEY,
            task_id TEXT NOT NULL,
            followup_date TEXT NOT NULL,
            visual_acuity_postop TEXT NOT NULL,
            intraocular_pressure_postop TEXT NOT NULL,
            wound_healing TEXT NOT NULL,
            complications TEXT,
            medication TEXT NOT NULL,
            next_followup TEXT,
            followup_by TEXT NOT NULL,
            created_at TEXT NOT NULL,
            FOREIGN KEY (task_id) REFERENCES followup_tasks(id)
        )",
        [],
    )?;

    conn.execute("CREATE INDEX IF NOT EXISTS idx_tasks_status ON followup_tasks(status)", [])?;
    conn.execute("CREATE INDEX IF NOT EXISTS idx_tasks_sub_status ON followup_tasks(sub_status)", [])?;
    conn.execute("CREATE INDEX IF NOT EXISTS idx_tasks_deadline ON followup_tasks(deadline_at)", [])?;
    conn.execute("CREATE INDEX IF NOT EXISTS idx_logs_task_id ON processing_logs(task_id)", [])?;
    conn.execute("CREATE INDEX IF NOT EXISTS idx_anomaly_task_id ON anomaly_causes(task_id)", [])?;

    Ok(())
}

fn seed_data(conn: &Connection) -> Result<(), Box<dyn std::error::Error>> {
    let mut stmt = conn.prepare("SELECT COUNT(*) FROM users")?;
    let count: i64 = stmt.query_row([], |row| row.get(0))?;
    if count > 0 {
        return Ok(());
    }

    let password_hash = hash("123456", DEFAULT_COST)?;

    let optometrist_id = Uuid::new_v4();
    let ophthalmologist_id = Uuid::new_v4();
    let operations_manager_id = Uuid::new_v4();

    let users = vec![
        (
            optometrist_id,
            "optometrist",
            password_hash.clone(),
            "刘验光师",
            "optometrist",
        ),
        (
            ophthalmologist_id,
            "ophthalmologist",
            password_hash.clone(),
            "陈医生",
            "ophthalmologist",
        ),
        (
            operations_manager_id,
            "operations",
            password_hash.clone(),
            "周主管",
            "operations_manager",
        ),
    ];

    for (id, username, pwd_hash, real_name, role) in &users {
        conn.execute(
            "INSERT INTO users (id, username, password_hash, real_name, role, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![
                id.to_string(),
                username,
                pwd_hash,
                real_name,
                role,
                Utc::now().to_rfc3339(),
            ],
        )?;
    }

    let now = Utc::now();

    let evidence_complete = serde_json::json!({
        "patient_id_card": true,
        "informed_consent": true,
        "medical_history": true,
        "optometry_report": true,
    });

    let evidence_missing = serde_json::json!({
        "patient_id_card": true,
        "informed_consent": false,
        "medical_history": false,
    });

    let evidence_returned = serde_json::json!({
        "patient_id_card": true,
        "informed_consent": true,
        "medical_history": true,
        "informed_consent_signed": false,
    });

    let tasks = vec![
        (
            Uuid::new_v4(), "SF202606001", "张三", "110101199001011234", "13800138001",
            "白内障超声乳化术", Some(now - Duration::days(7)),
            "pending_verification", "normal",
            evidence_complete.clone(),
            Some(optometrist_id), Some("刘验光师".to_string()),
            1, false, None,
            now + Duration::days(3),
        ),
        (
            Uuid::new_v4(), "SF202606002", "李四", "110101199002022345", "13800138002",
            "LASIK准分子激光手术", Some(now - Duration::days(5)),
            "pending_verification", "missing_materials",
            evidence_missing,
            Some(optometrist_id), Some("刘验光师".to_string()),
            1, false, None,
            now + Duration::days(2),
        ),
        (
            Uuid::new_v4(), "SF202606003", "王五", "110101199003033456", "13800138003",
            "青光眼手术", Some(now - Duration::days(10)),
            "pending_verification", "normal",
            evidence_complete.clone(),
            Some(ophthalmologist_id), Some("陈医生".to_string()),
            2, true, Some(now - Duration::hours(1)),
            now + Duration::days(5),
        ),
        (
            Uuid::new_v4(), "SF202606004", "赵六", "110101199004044567", "13800138004",
            "ICL晶体植入术", Some(now - Duration::days(3)),
            "pending_verification", "returned_for_correction",
            evidence_returned,
            Some(optometrist_id), Some("刘验光师".to_string()),
            1, false, None,
            now + Duration::days(4),
        ),
        (
            Uuid::new_v4(), "SF202606005", "孙七", "110101199005055678", "13800138005",
            "视网膜脱离修复术", Some(now - Duration::days(14)),
            "pending_verification", "normal",
            evidence_complete.clone(),
            Some(ophthalmologist_id), Some("陈医生".to_string()),
            1, false, None,
            now + Duration::days(1),
        ),
        (
            Uuid::new_v4(), "SF202606006", "周八", "110101199006066789", "13800138006",
            "斜视矫正术", Some(now - Duration::days(20)),
            "pending_verification", "overdue",
            evidence_complete.clone(),
            Some(ophthalmologist_id), Some("陈医生".to_string()),
            1, false, None,
            now - Duration::days(1),
        ),
        (
            Uuid::new_v4(), "SF202606007", "吴九", "110101199007077890", "13800138007",
            "玻璃体切割术", Some(now - Duration::days(8)),
            "pending_verification", "status_conflict",
            evidence_complete.clone(),
            Some(ophthalmologist_id), Some("陈医生".to_string()),
            3, false, None,
            now + Duration::days(6),
        ),
    ];

    let mut task_ids = Vec::new();
    for (id, task_no, patient_name, patient_id_card, phone, surgery_type, surgery_date, status, sub_status, evidence_json, handler_id, handler_name, version, ophthalmologist_processed, ophthalmologist_processed_at, deadline) in &tasks {
        task_ids.push(*id);
        conn.execute(
            "INSERT INTO followup_tasks (
                id, task_no, patient_name, patient_id_card, phone, surgery_type,
                surgery_date, status, sub_status, evidence_json,
                current_handler_id, current_handler_name,
                version, ophthalmologist_processed, ophthalmologist_processed_at,
                deadline_at, created_at, updated_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18)",
            params![
                id.to_string(),
                task_no,
                patient_name,
                patient_id_card,
                phone,
                surgery_type,
                surgery_date.map(|d| d.to_rfc3339()),
                status,
                sub_status,
                serde_json::to_string(&evidence_json)?,
                handler_id.map(|u| u.to_string()),
                handler_name.clone(),
                version,
                if *ophthalmologist_processed { 1 } else { 0 },
                ophthalmologist_processed_at.map(|d| d.to_rfc3339()),
                deadline.to_rfc3339(),
                now.to_rfc3339(),
                now.to_rfc3339(),
            ],
        )?;
    }

    let attachment_id1 = Uuid::new_v4();
    conn.execute(
        "INSERT INTO attachments (id, task_id, file_name, file_type, file_size, uploaded_by, uploaded_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![
            attachment_id1.to_string(),
            task_ids[0].to_string(),
            "验光报告.pdf",
            "application/pdf",
            1024000i64,
            optometrist_id.to_string(),
            now.to_rfc3339(),
        ],
    )?;

    let log_id1 = Uuid::new_v4();
    conn.execute(
        "INSERT INTO processing_logs (
            id, task_id, operator_id, operator_name, operator_role,
            action, old_status, new_status, old_sub_status, new_sub_status, remark, created_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)",
        params![
            log_id1.to_string(),
            task_ids[2].to_string(),
            ophthalmologist_id.to_string(),
            "陈医生",
            "ophthalmologist",
            "材料核验",
            None::<String>,
            Some("pending_verification"),
            None::<String>,
            Some("normal"),
            Some("材料齐全，待核验".to_string()),
            now.to_rfc3339(),
        ],
    )?;

    let log_id2 = Uuid::new_v4();
    conn.execute(
        "INSERT INTO processing_logs (
            id, task_id, operator_id, operator_name, operator_role,
            action, old_status, new_status, old_sub_status, new_sub_status, remark, created_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)",
        params![
            log_id2.to_string(),
            task_ids[3].to_string(),
            ophthalmologist_id.to_string(),
            "陈医生",
            "ophthalmologist",
            "退回补正",
            Some("pending_verification"),
            Some("pending_verification"),
            Some("normal"),
            Some("returned_for_correction"),
            Some("知情同意书未签字".to_string()),
            (now - Duration::hours(2)).to_rfc3339(),
        ],
    )?;

    let anomaly_id1 = Uuid::new_v4();
    conn.execute(
        "INSERT INTO anomaly_causes (id, task_id, cause_type, cause_detail, reported_by, reported_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![
            anomaly_id1.to_string(),
            task_ids[1].to_string(),
            "missing_materials",
            "缺少知情同意书和既往病史说明",
            ophthalmologist_id.to_string(),
            now.to_rfc3339(),
        ],
    )?;

    let anomaly_id2 = Uuid::new_v4();
    conn.execute(
        "INSERT INTO anomaly_causes (id, task_id, cause_type, cause_detail, reported_by, reported_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![
            anomaly_id2.to_string(),
            task_ids[3].to_string(),
            "returned_for_correction",
            "知情同意书未签字，需患者重新签署",
            ophthalmologist_id.to_string(),
            (now - Duration::hours(2)).to_rfc3339(),
        ],
    )?;

    let anomaly_id3 = Uuid::new_v4();
    conn.execute(
        "INSERT INTO anomaly_causes (id, task_id, cause_type, cause_detail, reported_by, reported_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![
            anomaly_id3.to_string(),
            task_ids[5].to_string(),
            "overdue",
            "已过截止日期，需特殊处理",
            operations_manager_id.to_string(),
            now.to_rfc3339(),
        ],
    )?;

    let preop_id = Uuid::new_v4();
    conn.execute(
        "INSERT INTO preoperative_assessments (
            id, task_id, visual_acuity, intraocular_pressure, corneal_thickness,
            fundus_examination, assessment_result, assessed_by, assessed_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        params![
            preop_id.to_string(),
            task_ids[0].to_string(),
            "右眼: 0.1, 左眼: 0.08",
            "右眼: 16mmHg, 左眼: 15mmHg",
            "右眼: 540μm, 左眼: 545μm",
            "眼底正常，无视网膜病变",
            "符合手术条件",
            ophthalmologist_id.to_string(),
            (now - Duration::days(8)).to_rfc3339(),
        ],
    )?;

    let schedule_id = Uuid::new_v4();
    conn.execute(
        "INSERT INTO surgery_schedules (
            id, task_id, scheduled_date, operating_room, chief_surgeon,
            assistant, anesthesia_type, instruments_prepared, created_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        params![
            schedule_id.to_string(),
            task_ids[0].to_string(),
            (now - Duration::days(7)).to_rfc3339(),
            "手术室A",
            "陈医生",
            "李护士",
            "表面麻醉",
            true,
            (now - Duration::days(10)).to_rfc3339(),
        ],
    )?;

    let postop_id = Uuid::new_v4();
    conn.execute(
        "INSERT INTO postoperative_followups (
            id, task_id, followup_date, visual_acuity_postop, intraocular_pressure_postop,
            wound_healing, complications, medication, next_followup, followup_by, created_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
        params![
            postop_id.to_string(),
            task_ids[2].to_string(),
            (now - Duration::days(3)).to_rfc3339(),
            "右眼: 0.8, 左眼: 0.6",
            "右眼: 14mmHg, 左眼: 13mmHg",
            "愈合良好",
            None::<String>,
            "左氧氟沙星滴眼液，每日4次",
            Some((now + Duration::days(7)).to_rfc3339()),
            ophthalmologist_id.to_string(),
            (now - Duration::days(3)).to_rfc3339(),
        ],
    )?;

    Ok(())
}

pub fn get_connection() -> Result<Connection, Box<dyn std::error::Error>> {
    let conn = Connection::open("data/app.db")?;
    Ok(conn)
}

use anyhow::{Context, Result};
use chrono::{Duration, Utc};
use rusqlite::{Connection, params};
use std::path::Path;
use std::sync::Mutex;

pub struct Database {
    pub conn: Mutex<Connection>,
}

impl Database {
    pub fn new(path: &str) -> Result<Self> {
        let exists = Path::new(path).exists();
        let conn = Connection::open(path).context("Failed to open database")?;
        let db = Database {
            conn: Mutex::new(conn),
        };
        if !exists {
            db.init_schema()?;
            db.seed_data()?;
        }
        Ok(db)
    }

    fn init_schema(&self) -> Result<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute_batch(
            r#"
            CREATE TABLE users (
                id TEXT PRIMARY KEY,
                username TEXT UNIQUE NOT NULL,
                password TEXT NOT NULL,
                role TEXT NOT NULL,
                real_name TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE foster_applications (
                id TEXT PRIMARY KEY,
                clue_no TEXT UNIQUE NOT NULL,
                owner_name TEXT NOT NULL,
                owner_phone TEXT NOT NULL,
                pet_name TEXT NOT NULL,
                pet_type TEXT NOT NULL,
                pet_breed TEXT NOT NULL,
                pet_age INTEGER NOT NULL,
                pet_gender TEXT NOT NULL,
                appointment_date TEXT NOT NULL,
                start_date TEXT NOT NULL,
                end_date TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'pending_sign',
                health_check_status TEXT NOT NULL DEFAULT 'pending',
                pickup_confirm_status TEXT NOT NULL DEFAULT 'pending',
                current_handler TEXT,
                deadline TEXT,
                is_overdue INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE audit_logs (
                id TEXT PRIMARY KEY,
                application_id TEXT,
                clue_no TEXT,
                operator_id TEXT NOT NULL,
                operator_name TEXT NOT NULL,
                action TEXT NOT NULL,
                from_status TEXT,
                to_status TEXT,
                reason TEXT,
                evidence TEXT,
                correction_target TEXT,
                previous_result TEXT,
                status_conflict INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            );

            CREATE TABLE correction_requests (
                id TEXT PRIMARY KEY,
                application_id TEXT NOT NULL,
                clue_no TEXT NOT NULL,
                requester_id TEXT NOT NULL,
                requester_name TEXT NOT NULL,
                target_handler TEXT NOT NULL,
                reason TEXT NOT NULL,
                field_list TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'pending',
                created_at TEXT NOT NULL,
                resolved_at TEXT
            );

            CREATE TABLE batch_imports (
                id TEXT PRIMARY KEY,
                filename TEXT NOT NULL,
                operator_id TEXT NOT NULL,
                operator_name TEXT NOT NULL,
                total_count INTEGER NOT NULL,
                success_count INTEGER NOT NULL DEFAULT 0,
                failed_count INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            );

            CREATE TABLE batch_import_items (
                id TEXT PRIMARY KEY,
                batch_id TEXT NOT NULL,
                clue_no TEXT,
                row_index INTEGER NOT NULL,
                success INTEGER NOT NULL,
                error_message TEXT,
                created_at TEXT NOT NULL
            );

            CREATE INDEX idx_foster_status ON foster_applications(status);
            CREATE INDEX idx_foster_clue ON foster_applications(clue_no);
            CREATE INDEX idx_audit_app ON audit_logs(application_id);
            CREATE INDEX idx_correction_app ON correction_requests(application_id);
            "#,
        ).context("Failed to create tables")?;
        Ok(())
    }

    fn seed_data(&self) -> Result<()> {
        let conn = self.conn.lock().unwrap();
        let now = Utc::now();

        let users = vec![
            ("u001", "vet01", "vet123456", "veterinarian", "张医师"),
            ("u002", "vet02", "vet123456", "veterinarian", "李医师"),
            ("u003", "admin", "admin123456", "reviewer", "王复核员"),
            ("u004", "nurse", "nurse123456", "handler", "赵护士"),
        ];
        for (id, username, password, role, real_name) in &users {
            conn.execute(
                "INSERT INTO users (id, username, password, role, real_name, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                params![id, username, password, role, real_name, now.to_rfc3339()],
            ).context("Failed to insert user")?;
        }

        let cases = vec![
            (
                "FA001", "线索-2026-0001", "陈先生", "13800138001",
                "旺财", "犬", "金毛寻回犬", 3, "公",
                now.checked_add_signed(Duration::days(1)).unwrap(),
                now.checked_add_signed(Duration::days(2)).unwrap(),
                now.checked_add_signed(Duration::days(10)).unwrap(),
                "signed", "passed", "confirmed",
                "u004", "赵护士",
                now.checked_add_signed(Duration::days(1)).unwrap(),
                0, None,
            ),
            (
                "FA002", "线索-2026-0002", "刘女士", "13800138002",
                "咪咪", "猫", "英短蓝猫", 2, "母",
                now,
                now.checked_add_signed(Duration::days(1)).unwrap(),
                now.checked_add_signed(Duration::days(7)).unwrap(),
                "pending_sign", "missing", "pending",
                "u002", "李医师",
                now.checked_sub_signed(Duration::days(1)).unwrap(),
                1, Some("缺少宠物疫苗接种证明原件照片"),
            ),
            (
                "FA003", "线索-2026-0003", "王先生", "13800138003",
                "豆豆", "犬", "柯基", 4, "公",
                now.checked_add_signed(Duration::days(1)).unwrap(),
                now.checked_add_signed(Duration::days(3)).unwrap(),
                now.checked_add_signed(Duration::days(15)).unwrap(),
                "abnormal_return", "rejected", "pending",
                "u001", "张医师",
                now.checked_add_signed(Duration::days(2)).unwrap(),
                0, Some("退回补正：宠物健康检查报告中血常规指标异常，需要重新提交"),
            ),
            (
                "FA004", "线索-2026-0004", "赵女士", "13800138004",
                "橘子", "猫", "中华田园猫", 5, "公",
                now.checked_add_signed(Duration::days(2)).unwrap(),
                now.checked_add_signed(Duration::days(3)).unwrap(),
                now.checked_add_signed(Duration::days(14)).unwrap(),
                "pending_sign", "pending", "pending",
                "u001", "张医师",
                now.checked_add_signed(Duration::days(2)).unwrap(),
                0, Some("状态冲突：张医师和李医师同时操作，保留张医师的签收未完成状态，李医师需等待补正"),
            ),
        ];

        for (id, clue_no, owner_name, owner_phone, pet_name, pet_type, pet_breed,
             pet_age, pet_gender, appt_date, start_date, end_date, status,
             health_status, pickup_status, handler_id, handler_name,
             deadline, overdue, abnormal_reason) in &cases {
            conn.execute(
                r#"INSERT INTO foster_applications
                (id, clue_no, owner_name, owner_phone, pet_name, pet_type, pet_breed,
                 pet_age, pet_gender, appointment_date, start_date, end_date, status,
                 health_check_status, pickup_confirm_status, current_handler, deadline,
                 is_overdue, created_at, updated_at)
                VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18,?19,?20)"#,
                params![
                    id, clue_no, owner_name, owner_phone, pet_name, pet_type, pet_breed,
                    pet_age, pet_gender, appt_date.to_rfc3339(), start_date.to_rfc3339(),
                    end_date.to_rfc3339(), status, health_status, pickup_status,
                    handler_id, deadline.to_rfc3339(), overdue,
                    now.to_rfc3339(), now.to_rfc3339()
                ],
            ).context("Failed to insert foster application")?;

            if let Some(reason) = abnormal_reason {
                let log_id = uuid::Uuid::new_v4().to_string();
                let action = if status == &"abnormal_return" { "退回补正" }
                    else if *overdue == 1 { "逾期标记" }
                    else { "状态冲突处理" };
                let from = match *status {
                    "signed" => "pending_sign",
                    "abnormal_return" => "pending_sign",
                    _ => "pending_sign",
                };
                let target = if status == &"abnormal_return" { "u002" }
                    else if status == &"pending_sign" && *overdue == 0 { "u002" }
                    else { "u001" };
                let target_name = if status == &"abnormal_return" { "李医师" }
                    else if status == &"pending_sign" && *overdue == 0 { "李医师" }
                    else { "张医师" };
                let conflict = if *overdue == 0 && status == &"pending_sign" { 1 } else { 0 };
                conn.execute(
                    r#"INSERT INTO audit_logs
                    (id, application_id, clue_no, operator_id, operator_name, action,
                     from_status, to_status, reason, evidence, correction_target,
                     status_conflict, created_at)
                    VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13)"#,
                    params![
                        log_id, id, clue_no, "u003", "王复核员", action,
                        from, status, reason,
                        if *overdue == 1 { Some(serde_json::json!({"reminder_count": 2, "last_reminder": (now.checked_sub_signed(Duration::hours(6)).unwrap()).to_rfc3339()}).to_string()) } else { None },
                        Some(format!("{}({})", target_name, target)),
                        conflict, now.to_rfc3339()
                    ],
                ).context("Failed to insert audit log")?;

                if status == &"abnormal_return" {
                    let corr_id = uuid::Uuid::new_v4().to_string();
                    conn.execute(
                        r#"INSERT INTO correction_requests
                        (id, application_id, clue_no, requester_id, requester_name,
                         target_handler, reason, field_list, status, created_at)
                        VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)"#,
                        params![
                            corr_id, id, clue_no, "u003", "王复核员",
                            format!("{}({})", target_name, target),
                            (*reason).to_string(),
                            serde_json::json!(["health_check_report", "blood_test_report"]).to_string(),
                            "pending", now.to_rfc3339()
                        ],
                    ).context("Failed to insert correction request")?;
                }
            }

            if status == &"signed" {
                let log_id = uuid::Uuid::new_v4().to_string();
                conn.execute(
                    r#"INSERT INTO audit_logs
                    (id, application_id, clue_no, operator_id, operator_name, action,
                     from_status, to_status, reason, evidence, status_conflict, created_at)
                    VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12)"#,
                    params![
                        log_id, id, clue_no, handler_id, handler_name,
                        "签收完成", "pending_sign", "signed",
                        "全部材料核验通过，接回确认完成",
                        serde_json::json!({
                            "vaccine_cert": "IMG_VAC_20260615_001.jpg",
                            "health_report": "RPT_HEALTH_20260618_FA001.pdf",
                            "blood_test": "RPT_BLOOD_20260618_FA001.pdf",
                            "pickup_signature": "陈先生(电子签20260619)",
                            "pickup_time": start_date.to_rfc3339()
                        }).to_string(),
                        0, now.to_rfc3339()
                    ],
                ).context("Failed to insert audit log for signed case")?;
            }
        }

        let batch_id = uuid::Uuid::new_v4().to_string();
        conn.execute(
            r#"INSERT INTO batch_imports
            (id, filename, operator_id, operator_name, total_count,
             success_count, failed_count, created_at)
            VALUES (?1,?2,?3,?4,?5,?6,?7,?8)"#,
            params![
                batch_id, "寄养申请批量导入_20260615.xlsx",
                "u003", "王复核员", 8_i32, 6_i32, 2_i32,
                now.checked_sub_signed(Duration::days(5)).unwrap().to_rfc3339()
            ],
        ).context("Failed to insert batch import")?;

        let batch_items = vec![
            (1_i32, true, None, Some("线索-2026-0001")),
            (2_i32, true, None, Some("线索-2026-0002")),
            (3_i32, true, None, Some("线索-2026-0003")),
            (4_i32, true, None, Some("线索-2026-0004")),
            (5_i32, true, None, Some("线索-2026-0005")),
            (6_i32, true, None, Some("线索-2026-0006")),
            (7_i32, false, Some("字段校验失败：宠物年龄必须大于0且小于30岁，收到值：45"), None),
            (8_i32, false, Some("线索编号重复：线索-2026-0002 已存在"), None),
        ];
        for (idx, success, err, clue) in &batch_items {
            let item_id = uuid::Uuid::new_v4().to_string();
            conn.execute(
                r#"INSERT INTO batch_import_items
                (id, batch_id, clue_no, row_index, success, error_message, created_at)
                VALUES (?1,?2,?3,?4,?5,?6,?7)"#,
                params![
                    item_id, batch_id, clue, idx,
                    if *success { 1 } else { 0 },
                    err, now.checked_sub_signed(Duration::days(5)).unwrap().to_rfc3339()
                ],
            ).context("Failed to insert batch import item")?;
        }

        Ok(())
    }
}

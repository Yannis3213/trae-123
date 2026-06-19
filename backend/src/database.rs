use anyhow::{Context, Result};
use chrono::{Duration, Utc};
use rusqlite::{params, Connection};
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
        db.init_schema()?;
        if !exists {
            db.seed_data()?;
        }
        db.ensure_system_config()?;
        Ok(db)
    }

    fn init_schema(&self) -> Result<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute_batch(
            r#"
            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                username TEXT UNIQUE NOT NULL,
                password TEXT NOT NULL,
                role TEXT NOT NULL,
                real_name TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS foster_applications (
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
                current_handler_name TEXT,
                deadline TEXT,
                is_overdue INTEGER NOT NULL DEFAULT 0,
                last_conflict_reason TEXT,
                last_correction_target TEXT,
                last_preserved_status TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS audit_logs (
                id TEXT PRIMARY KEY,
                application_id TEXT,
                clue_no TEXT,
                operator_id TEXT NOT NULL,
                operator_name TEXT NOT NULL,
                action TEXT NOT NULL,
                action_type TEXT NOT NULL DEFAULT 'other',
                from_status TEXT,
                to_status TEXT,
                reason TEXT,
                evidence TEXT,
                correction_target TEXT,
                previous_handler_id TEXT,
                previous_result TEXT,
                status_conflict INTEGER NOT NULL DEFAULT 0,
                preserved_status TEXT,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS correction_requests (
                id TEXT PRIMARY KEY,
                application_id TEXT NOT NULL,
                clue_no TEXT NOT NULL,
                requester_id TEXT NOT NULL,
                requester_name TEXT NOT NULL,
                target_handler TEXT NOT NULL,
                target_handler_id TEXT,
                reason TEXT NOT NULL,
                field_list TEXT NOT NULL,
                conflict_type TEXT NOT NULL DEFAULT 'return',
                status TEXT NOT NULL DEFAULT 'pending',
                created_at TEXT NOT NULL,
                resolved_at TEXT
            );

            CREATE TABLE IF NOT EXISTS batch_imports (
                id TEXT PRIMARY KEY,
                filename TEXT NOT NULL,
                operator_id TEXT NOT NULL,
                operator_name TEXT NOT NULL,
                total_count INTEGER NOT NULL,
                success_count INTEGER NOT NULL DEFAULT 0,
                failed_count INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS batch_import_items (
                id TEXT PRIMARY KEY,
                batch_id TEXT NOT NULL,
                clue_no TEXT,
                row_index INTEGER NOT NULL,
                success INTEGER NOT NULL,
                error_message TEXT,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS system_config (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL,
                description TEXT,
                updated_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_foster_status ON foster_applications(status);
            CREATE INDEX IF NOT EXISTS idx_foster_clue ON foster_applications(clue_no);
            CREATE INDEX IF NOT EXISTS idx_foster_handler ON foster_applications(current_handler);
            CREATE INDEX IF NOT EXISTS idx_audit_app ON audit_logs(application_id);
            CREATE INDEX IF NOT EXISTS idx_audit_conflict ON audit_logs(status_conflict);
            CREATE INDEX IF NOT EXISTS idx_correction_app ON correction_requests(application_id);
            CREATE INDEX IF NOT EXISTS idx_correction_status ON correction_requests(status);
            "#,
        ).context("Failed to create tables")?;
        Ok(())
    }

    fn seed_data(&self) -> Result<()> {
        let conn = self.conn.lock().unwrap();
        let now = Utc::now();

        // === 用户表 ===
        let users = vec![
            ("u001", "vet01", "vet123456", "veterinarian", "张医师"),
            ("u002", "vet02", "vet123456", "veterinarian", "李医师"),
            ("u003", "admin", "admin123456", "reviewer", "王复核员"),
            ("u004", "nurse", "nurse123456", "handler", "赵护士"),
        ];
        for (id, username, password, role, real_name) in &users {
            conn.execute(
                "INSERT INTO users (id, username, password, role, real_name, created_at) VALUES (?1,?2,?3,?4,?5,?6)",
                params![id, username, password, role, real_name, now.to_rfc3339()],
            ).context("Failed to insert user")?;
        }

        // === 工具：插入一条审计日志 ===
        struct AuditSeed<'a> {
            app_id: &'a str,
            clue_no: &'a str,
            op_id: &'a str,
            op_name: &'a str,
            action: &'a str,
            action_type: &'a str,
            from: Option<&'a str>,
            to: Option<&'a str>,
            reason: Option<&'a str>,
            evidence: Option<String>,
            correction_target: Option<&'a str>,
            prev_handler: Option<&'a str>,
            prev_result: Option<&'a str>,
            conflict: i32,
            preserved: Option<&'a str>,
            offset_hours: i64,
        }

        let insert_audit = |c: &Connection, a: AuditSeed| {
            let log_id = uuid::Uuid::new_v4().to_string();
            let t = now.checked_add_signed(Duration::hours(a.offset_hours)).unwrap().to_rfc3339();
            c.execute(
                r#"INSERT INTO audit_logs
                (id, application_id, clue_no, operator_id, operator_name, action, action_type,
                 from_status, to_status, reason, evidence, correction_target,
                 previous_handler_id, previous_result, status_conflict, preserved_status, created_at)
                VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17)"#,
                params![
                    log_id, a.app_id, a.clue_no, a.op_id, a.op_name, a.action, a.action_type,
                    a.from, a.to, a.reason, a.evidence, a.correction_target,
                    a.prev_handler, a.prev_result, a.conflict, a.preserved, t
                ],
            ).unwrap();
        };

        let insert_correction = |c: &Connection, app_id: &str, clue: &str,
            req_id: &str, req_name: &str, target: &str, target_id: &str,
            reason: &str, fields: &str, ctype: &str, offset_hours: i64| {
            let corr_id = uuid::Uuid::new_v4().to_string();
            let t = now.checked_add_signed(Duration::hours(offset_hours)).unwrap().to_rfc3339();
            c.execute(
                r#"INSERT INTO correction_requests
                (id, application_id, clue_no, requester_id, requester_name,
                 target_handler, target_handler_id, reason, field_list, conflict_type, status, created_at)
                VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12)"#,
                params![corr_id, app_id, clue, req_id, req_name, target, target_id, reason, fields, ctype, "pending", t],
            ).unwrap();
        };

        // ====== 案例①：顺利流程 · 线索-2026-0001 · FA001 ======
        // 全过程：创建登记 → 兽医师初检 → 健康检查通过 → 接回确认 → 复核签收完成
        {
            let id = "FA001";
            let clue = "线索-2026-0001";
            let deadline = now.checked_add_signed(Duration::days(2)).unwrap().to_rfc3339();
            conn.execute(
                r#"INSERT INTO foster_applications
                (id, clue_no, owner_name, owner_phone, pet_name, pet_type, pet_breed,
                 pet_age, pet_gender, appointment_date, start_date, end_date, status,
                 health_check_status, pickup_confirm_status, current_handler, current_handler_name,
                 deadline, is_overdue, last_conflict_reason, last_correction_target, last_preserved_status,
                 created_at, updated_at)
                VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18,?19,?20,?21,?22,?23,?24)"#,
                params![
                    id, clue, "陈先生", "13800138001", "旺财", "犬", "金毛寻回犬",
                    3, "公",
                    now.checked_add_signed(Duration::days(1)).unwrap().to_rfc3339(),
                    now.checked_add_signed(Duration::days(2)).unwrap().to_rfc3339(),
                    now.checked_add_signed(Duration::days(10)).unwrap().to_rfc3339(),
                    "signed", "passed", "confirmed",
                    "u004", "赵护士",
                    deadline, 0,
                    None::<String>, None::<String>, None::<String>,
                    now.checked_add_signed(Duration::hours(-24)).unwrap().to_rfc3339(),
                    now.checked_add_signed(Duration::hours(-2)).unwrap().to_rfc3339()
                ],
            ).context("Failed to insert FA001")?;

            // 过程审计日志（从早到晚倒序插入会被 ORDER BY DESC 正确展示，这里按时间正序写）
            insert_audit(&conn, AuditSeed {
                app_id: id, clue_no: clue, op_id: "u003", op_name: "王复核员",
                action: "创建登记", action_type: "create",
                from: None, to: Some("pending_sign"),
                reason: None, evidence: None, correction_target: None,
                prev_handler: None, prev_result: None,
                conflict: 0, preserved: None, offset_hours: -24,
            });
            insert_audit(&conn, AuditSeed {
                app_id: id, clue_no: clue, op_id: "u001", op_name: "张医师",
                action: "分配处理人", action_type: "assign",
                from: Some("pending_sign"), to: Some("pending_sign"),
                reason: Some("兽医师张医师接手寄养申请，开始材料核验"),
                evidence: None, correction_target: None,
                prev_handler: None, prev_result: None,
                conflict: 0, preserved: None, offset_hours: -20,
            });
            insert_audit(&conn, AuditSeed {
                app_id: id, clue_no: clue, op_id: "u001", op_name: "张医师",
                action: "健康检查通过", action_type: "health_check",
                from: Some("pending_sign"), to: Some("pending_sign"),
                reason: Some("宠物健康检查报告、血常规、疫苗证全部核验通过"),
                evidence: Some(serde_json::json!({
                    "vaccine_cert": "IMG_VAC_20260615_001.jpg",
                    "health_report": "RPT_HEALTH_20260618_FA001.pdf",
                    "blood_test": "RPT_BLOOD_20260618_FA001.pdf",
                    "check_doctor": "张医师",
                    "check_time": now.checked_add_signed(Duration::hours(-12)).unwrap().to_rfc3339()
                }).to_string()),
                correction_target: None,
                prev_handler: None, prev_result: None,
                conflict: 0, preserved: None, offset_hours: -12,
            });
            insert_audit(&conn, AuditSeed {
                app_id: id, clue_no: clue, op_id: "u002", op_name: "李医师",
                action: "提交签收（带前手结果）", action_type: "sign_attempt",
                from: Some("pending_sign"), to: Some("pending_sign"),
                reason: Some("李医师作为第二操作人，提供了张医师的检查结果后办理"),
                evidence: None,
                correction_target: None,
                prev_handler: Some("u001"),
                prev_result: Some("张医师已完成健康检查，结论：通过，无异常"),
                conflict: 0, preserved: None, offset_hours: -5,
            });
            insert_audit(&conn, AuditSeed {
                app_id: id, clue_no: clue, op_id: "u004", op_name: "赵护士",
                action: "接回确认完成", action_type: "pickup",
                from: Some("pending_sign"), to: Some("pending_sign"),
                reason: Some("主人陈先生到场，电子签名确认接回，宠物状态良好"),
                evidence: Some(serde_json::json!({
                    "pickup_signature": "陈先生(电子签20260619)",
                    "pickup_time": now.checked_add_signed(Duration::hours(-3)).unwrap().to_rfc3339(),
                    "pet_condition": "良好，食欲正常，排便正常"
                }).to_string()),
                correction_target: None,
                prev_handler: None, prev_result: None,
                conflict: 0, preserved: None, offset_hours: -3,
            });
            insert_audit(&conn, AuditSeed {
                app_id: id, clue_no: clue, op_id: "u003", op_name: "王复核员",
                action: "签收完成·复核归档", action_type: "sign",
                from: Some("pending_sign"), to: Some("signed"),
                reason: Some("全部材料核验通过，健康检查通过，接回确认完成，证据链完整，准予签收归档"),
                evidence: Some(serde_json::json!({
                    "vaccine_cert": "IMG_VAC_20260615_001.jpg",
                    "health_report": "RPT_HEALTH_20260618_FA001.pdf",
                    "blood_test": "RPT_BLOOD_20260618_FA001.pdf",
                    "pickup_signature": "陈先生(电子签20260619)",
                    "reviewer": "王复核员",
                    "review_time": now.checked_add_signed(Duration::hours(-2)).unwrap().to_rfc3339()
                }).to_string()),
                correction_target: None,
                prev_handler: Some("u004"),
                prev_result: Some("赵护士已完成接回确认，主人电子签名齐全"),
                conflict: 0, preserved: None, offset_hours: -2,
            });
        }

        // ====== 案例②：缺证据 + 已逾期 · 线索-2026-0002 · FA002 ======
        // 全过程：创建 → 兽医师初检 → 发现缺证据 → 催办两次 → 逾期标记
        {
            let id = "FA002";
            let clue = "线索-2026-0002";
            let deadline = now.checked_sub_signed(Duration::days(1)).unwrap().to_rfc3339();
            let conflict_reason = "签收前校验失败，缺少：健康检查报告未通过、接回确认未完成、缺少证据链上传";
            let correction_target = "李医师(u002)";
            let preserved = "pending_sign";
            conn.execute(
                r#"INSERT INTO foster_applications
                (id, clue_no, owner_name, owner_phone, pet_name, pet_type, pet_breed,
                 pet_age, pet_gender, appointment_date, start_date, end_date, status,
                 health_check_status, pickup_confirm_status, current_handler, current_handler_name,
                 deadline, is_overdue, last_conflict_reason, last_correction_target, last_preserved_status,
                 created_at, updated_at)
                VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18,?19,?20,?21,?22,?23,?24)"#,
                params![
                    id, clue, "刘女士", "13800138002", "咪咪", "猫", "英短蓝猫",
                    2, "母",
                    now.checked_sub_signed(Duration::days(2)).unwrap().to_rfc3339(),
                    now.checked_sub_signed(Duration::days(1)).unwrap().to_rfc3339(),
                    now.checked_add_signed(Duration::days(5)).unwrap().to_rfc3339(),
                    "pending_sign", "missing", "pending",
                    "u002", "李医师",
                    deadline, 1,
                    conflict_reason, correction_target, preserved,
                    now.checked_add_signed(Duration::hours(-50)).unwrap().to_rfc3339(),
                    now.checked_add_signed(Duration::hours(-2)).unwrap().to_rfc3339()
                ],
            ).context("Failed to insert FA002")?;

            insert_audit(&conn, AuditSeed {
                app_id: id, clue_no: clue, op_id: "u003", op_name: "王复核员",
                action: "创建登记", action_type: "create",
                from: None, to: Some("pending_sign"),
                reason: None, evidence: None, correction_target: None,
                prev_handler: None, prev_result: None,
                conflict: 0, preserved: None, offset_hours: -50,
            });
            insert_audit(&conn, AuditSeed {
                app_id: id, clue_no: clue, op_id: "u002", op_name: "李医师",
                action: "分配处理人（兽医师接手）", action_type: "assign",
                from: Some("pending_sign"), to: Some("pending_sign"),
                reason: Some("兽医师李医师接手该寄养申请，开始核验材料"),
                evidence: None, correction_target: None,
                prev_handler: None, prev_result: None,
                conflict: 0, preserved: None, offset_hours: -48,
            });
            insert_audit(&conn, AuditSeed {
                app_id: id, clue_no: clue, op_id: "u002", op_name: "李医师",
                action: "材料初审：缺证据", action_type: "material_check",
                from: Some("pending_sign"), to: Some("pending_sign"),
                reason: Some("宠物疫苗接种证明原件照片缺失，只有复印件，需补充原件照片"),
                evidence: None,
                correction_target: None,
                prev_handler: None, prev_result: None,
                conflict: 0, preserved: None, offset_hours: -36,
            });
            insert_audit(&conn, AuditSeed {
                app_id: id, clue_no: clue, op_id: "u003", op_name: "王复核员",
                action: "第一次催办", action_type: "reminder",
                from: Some("pending_sign"), to: Some("pending_sign"),
                reason: Some("催办李医师：疫苗证原件照片未补，距时限还有1天，请尽快跟进"),
                evidence: Some(serde_json::json!({
                    "reminder_count": 1,
                    "reminder_time": now.checked_add_signed(Duration::hours(-28)).unwrap().to_rfc3339(),
                    "reminder_channel": "系统消息+短信"
                }).to_string()),
                correction_target: Some("李医师(u002)"),
                prev_handler: None, prev_result: None,
                conflict: 0, preserved: None, offset_hours: -28,
            });
            insert_audit(&conn, AuditSeed {
                app_id: id, clue_no: clue, op_id: "u003", op_name: "王复核员",
                action: "第二次催办", action_type: "reminder",
                from: Some("pending_sign"), to: Some("pending_sign"),
                reason: Some("二次催办：距时限仅剩6小时，疫苗证原件照片仍未补"),
                evidence: Some(serde_json::json!({
                    "reminder_count": 2,
                    "reminder_time": now.checked_add_signed(Duration::hours(-8)).unwrap().to_rfc3339(),
                    "reminder_channel": "系统消息+电话"
                }).to_string()),
                correction_target: Some("李医师(u002)"),
                prev_handler: None, prev_result: None,
                conflict: 0, preserved: None, offset_hours: -8,
            });
            insert_audit(&conn, AuditSeed {
                app_id: id, clue_no: clue, op_id: "system", op_name: "系统自动",
                action: "逾期标记 · 状态冲突保留原值", action_type: "overdue",
                from: Some("pending_sign"), to: Some("pending_sign"),
                reason: Some("处理时限已过，逾期1天。保留原状态待签收，等待补正材料后继续"),
                evidence: Some(serde_json::json!({
                    "overdue_days": 1,
                    "deadline": deadline,
                    "reminder_count": 2
                }).to_string()),
                correction_target: Some("李医师(u002)"),
                prev_handler: None, prev_result: None,
                conflict: 1, preserved: Some("pending_sign"), offset_hours: -2,
            });

            // 补正请求（逾期 + 缺证据）
            insert_correction(&conn, id, clue,
                "system", "系统自动",
                "李医师(u002)", "u002",
                conflict_reason,
                &serde_json::json!(["health_check_report", "pickup_confirmation", "evidence_chain"]).to_string(),
                "missing_evidence", -2);
        }

        // ====== 案例③：退回补正 · 线索-2026-0003 · FA003 ======
        // 全过程：创建 → 健康检查未通过 → 复核退回 → 补正请求生成 → 异常回传状态
        {
            let id = "FA003";
            let clue = "线索-2026-0003";
            let deadline = now.checked_add_signed(Duration::days(2)).unwrap().to_rfc3339();
            let conflict_reason = "退回补正：宠物健康检查报告中血常规指标异常（白细胞偏高），需要重新提交最新检查报告";
            let correction_target = "张医师(u001)";
            let preserved = "pending_sign";
            conn.execute(
                r#"INSERT INTO foster_applications
                (id, clue_no, owner_name, owner_phone, pet_name, pet_type, pet_breed,
                 pet_age, pet_gender, appointment_date, start_date, end_date, status,
                 health_check_status, pickup_confirm_status, current_handler, current_handler_name,
                 deadline, is_overdue, last_conflict_reason, last_correction_target, last_preserved_status,
                 created_at, updated_at)
                VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18,?19,?20,?21,?22,?23,?24)"#,
                params![
                    id, clue, "王先生", "13800138003", "豆豆", "犬", "柯基",
                    4, "公",
                    now.checked_add_signed(Duration::days(1)).unwrap().to_rfc3339(),
                    now.checked_add_signed(Duration::days(3)).unwrap().to_rfc3339(),
                    now.checked_add_signed(Duration::days(15)).unwrap().to_rfc3339(),
                    "abnormal_return", "rejected", "pending",
                    "u001", "张医师",
                    deadline, 0,
                    conflict_reason, correction_target, preserved,
                    now.checked_add_signed(Duration::hours(-72)).unwrap().to_rfc3339(),
                    now.checked_add_signed(Duration::hours(-4)).unwrap().to_rfc3339()
                ],
            ).context("Failed to insert FA003")?;

            insert_audit(&conn, AuditSeed {
                app_id: id, clue_no: clue, op_id: "u003", op_name: "王复核员",
                action: "创建登记", action_type: "create",
                from: None, to: Some("pending_sign"),
                reason: None, evidence: None, correction_target: None,
                prev_handler: None, prev_result: None,
                conflict: 0, preserved: None, offset_hours: -72,
            });
            insert_audit(&conn, AuditSeed {
                app_id: id, clue_no: clue, op_id: "u001", op_name: "张医师",
                action: "分配处理人", action_type: "assign",
                from: Some("pending_sign"), to: Some("pending_sign"),
                reason: Some("兽医师张医师接手，开始健康检查"),
                evidence: None, correction_target: None,
                prev_handler: None, prev_result: None,
                conflict: 0, preserved: None, offset_hours: -70,
            });
            insert_audit(&conn, AuditSeed {
                app_id: id, clue_no: clue, op_id: "u001", op_name: "张医师",
                action: "健康检查未通过", action_type: "health_check",
                from: Some("pending_sign"), to: Some("pending_sign"),
                reason: Some("血常规检查异常：白细胞计数 18.5（参考值 6.0-17.0），疑似有炎症，需复检"),
                evidence: Some(serde_json::json!({
                    "blood_test_report": "RPT_BLOOD_20260617_FA003.pdf",
                    "abnormal_items": ["白细胞计数偏高", "中性粒细胞比例升高"],
                    "suggestion": "建议24小时后复检血常规"
                }).to_string()),
                correction_target: None,
                prev_handler: None, prev_result: None,
                conflict: 0, preserved: None, offset_hours: -24,
            });
            insert_audit(&conn, AuditSeed {
                app_id: id, clue_no: clue, op_id: "u001", op_name: "张医师",
                action: "尝试签收（失败·材料不合格）", action_type: "sign_attempt",
                from: Some("pending_sign"), to: Some("pending_sign"),
                reason: Some("张医师尝试提交签收，但健康检查未通过，且未提供上一处理人结果，系统拒绝"),
                evidence: None,
                correction_target: Some("张医师(u001)"),
                prev_handler: None, prev_result: None,
                conflict: 1, preserved: Some("pending_sign"), offset_hours: -12,
            });
            insert_audit(&conn, AuditSeed {
                app_id: id, clue_no: clue, op_id: "u003", op_name: "王复核员",
                action: "复核退回补正", action_type: "return",
                from: Some("pending_sign"), to: Some("abnormal_return"),
                reason: Some(conflict_reason),
                evidence: None,
                correction_target: Some("张医师(u001)"),
                prev_handler: Some("u001"),
                prev_result: Some("张医师完成初检，结论：血常规异常未通过"),
                conflict: 0, preserved: None, offset_hours: -4,
            });

            // 补正请求（退回补正）
            insert_correction(&conn, id, clue,
                "u003", "王复核员",
                "张医师(u001)", "u001",
                conflict_reason,
                &serde_json::json!(["health_check_report", "blood_test_report", "recheck_certificate"]).to_string(),
                "return", -4);
        }

        // ====== 案例④：状态冲突 · 线索-2026-0004 · FA004 ======
        // 全过程：创建 → 张医师处理 → 李医师同时操作 → 状态冲突（保留张医师原值） → 提示张医师补正
        {
            let id = "FA004";
            let clue = "线索-2026-0004";
            let deadline = now.checked_add_signed(Duration::days(2)).unwrap().to_rfc3339();
            let conflict_reason = "状态冲突：当前处理人张医师(u001)与操作人李医师(u002)不一致，进入签收前必须检查上一处理人张医师的处理结果，上一结果未提供";
            let correction_target = "张医师(u001)";
            let preserved = "pending_sign";
            conn.execute(
                r#"INSERT INTO foster_applications
                (id, clue_no, owner_name, owner_phone, pet_name, pet_type, pet_breed,
                 pet_age, pet_gender, appointment_date, start_date, end_date, status,
                 health_check_status, pickup_confirm_status, current_handler, current_handler_name,
                 deadline, is_overdue, last_conflict_reason, last_correction_target, last_preserved_status,
                 created_at, updated_at)
                VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18,?19,?20,?21,?22,?23,?24)"#,
                params![
                    id, clue, "赵女士", "13800138004", "橘子", "猫", "中华田园猫",
                    5, "公",
                    now.checked_add_signed(Duration::days(2)).unwrap().to_rfc3339(),
                    now.checked_add_signed(Duration::days(3)).unwrap().to_rfc3339(),
                    now.checked_add_signed(Duration::days(14)).unwrap().to_rfc3339(),
                    "pending_sign", "pending", "pending",
                    "u001", "张医师",
                    deadline, 0,
                    conflict_reason, correction_target, preserved,
                    now.checked_add_signed(Duration::hours(-36)).unwrap().to_rfc3339(),
                    now.checked_add_signed(Duration::hours(-1)).unwrap().to_rfc3339()
                ],
            ).context("Failed to insert FA004")?;

            insert_audit(&conn, AuditSeed {
                app_id: id, clue_no: clue, op_id: "u003", op_name: "王复核员",
                action: "创建登记", action_type: "create",
                from: None, to: Some("pending_sign"),
                reason: None, evidence: None, correction_target: None,
                prev_handler: None, prev_result: None,
                conflict: 0, preserved: None, offset_hours: -36,
            });
            insert_audit(&conn, AuditSeed {
                app_id: id, clue_no: clue, op_id: "u001", op_name: "张医师",
                action: "分配处理人（张医师接手）", action_type: "assign",
                from: Some("pending_sign"), to: Some("pending_sign"),
                reason: Some("张医师作为主办兽医师接手，开始准备健康检查"),
                evidence: None, correction_target: None,
                prev_handler: None, prev_result: None,
                conflict: 0, preserved: None, offset_hours: -30,
            });
            insert_audit(&conn, AuditSeed {
                app_id: id, clue_no: clue, op_id: "u001", op_name: "张医师",
                action: "材料初审中", action_type: "material_check",
                from: Some("pending_sign"), to: Some("pending_sign"),
                reason: Some("正在核对疫苗证、体检报告、血常规报告，尚未完成"),
                evidence: None, correction_target: None,
                prev_handler: None, prev_result: None,
                conflict: 0, preserved: None, offset_hours: -3,
            });
            insert_audit(&conn, AuditSeed {
                app_id: id, clue_no: clue, op_id: "u002", op_name: "李医师",
                action: "并发操作冲突 · 保留原值", action_type: "conflict_handler",
                from: Some("pending_sign"), to: Some("pending_sign"),
                reason: Some(conflict_reason),
                evidence: Some(serde_json::json!({
                    "conflict_type": "handler_conflict",
                    "current_handler": "张医师(u001)",
                    "operator": "李医师(u002)",
                    "target_status_attempted": "signed",
                    "preserved_status": "pending_sign",
                    "resolution": "保留原值，张医师需先完成处理并提供结果"
                }).to_string()),
                correction_target: Some("张医师(u001)"),
                prev_handler: Some("u001"),
                prev_result: None,
                conflict: 1, preserved: Some("pending_sign"), offset_hours: -1,
            });

            // 补正请求（状态冲突 · handler_conflict）
            insert_correction(&conn, id, clue,
                "u002", "李医师",
                "张医师(u001)", "u001",
                conflict_reason,
                &serde_json::json!(["previous_handler_result"]).to_string(),
                "handler_conflict", -1);
        }

        // ====== 批量导入历史记录 ======
        {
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
                (1, true, None, Some("线索-2026-0001")),
                (2, true, None, Some("线索-2026-0002")),
                (3, true, None, Some("线索-2026-0003")),
                (4, true, None, Some("线索-2026-0004")),
                (5, true, None, Some("线索-2026-0005")),
                (6, true, None, Some("线索-2026-0006")),
                (7, false, Some("字段校验失败：宠物年龄必须大于0且小于30岁，收到值：45"), None),
                (8, false, Some("线索编号重复：线索-2026-0002 已存在"), None),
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
        }

        // === system_config 初始化 ===
        let now_str = now.to_rfc3339();
        let configs = vec![
            ("frontend_port", "3005", "前端 SolidStart 服务端口"),
            ("backend_port", "8005", "后端 Rust Axum 服务端口"),
            ("api_base_url", "http://127.0.0.1:8005", "前端 API 基址"),
            ("allowed_origins", r#"["http://localhost:3005","http://127.0.0.1:3005"]"#, "CORS 允许来源白名单"),
            ("data_version", "2026.06.20-v1", "演示数据版本号"),
            ("db_path", "data/pet_foster.db", "SQLite 数据库文件路径"),
            ("initialized_at", &now_str, "数据库初始化时间"),
        ];
        for (key, value, desc) in &configs {
            conn.execute(
                "INSERT INTO system_config (key, value, description, updated_at) VALUES (?1,?2,?3,?4)",
                params![key, value, desc, now_str],
            ).context("Failed to insert system_config")?;
        }

        // 配置初始化审计日志
        let config_reason = "前端端口=3005, 后端端口=8005, CORS白名单=[http://localhost:3005, http://127.0.0.1:3005], 数据版本=2026.06.20-v1";
        insert_audit(&conn, AuditSeed {
            app_id: "SYSTEM", clue_no: "",
            op_id: "system", op_name: "系统自动",
            action: "系统配置初始化", action_type: "config_init",
            from: None, to: None,
            reason: Some(config_reason),
            evidence: Some(serde_json::json!({
                "frontend_port": 3005,
                "backend_port": 8005,
                "api_base_url": "http://127.0.0.1:8005",
                "allowed_origins": ["http://localhost:3005", "http://127.0.0.1:3005"],
                "data_version": "2026.06.20-v1",
                "db_path": "data/pet_foster.db"
            }).to_string()),
            correction_target: None,
            prev_handler: None, prev_result: None,
            conflict: 0, preserved: None, offset_hours: 0,
        });

        Ok(())
    }

    fn ensure_system_config(&self) -> Result<()> {
        let conn = self.conn.lock().unwrap();
        let now = Utc::now();
        let now_str = now.to_rfc3339();

        let has_config: i32 = conn.query_row(
            "SELECT COUNT(*) FROM system_config WHERE key = 'frontend_port'",
            [],
            |row| row.get(0),
        ).unwrap_or(0);

        if has_config == 0 {
            let configs = vec![
                ("frontend_port", "3005", "前端 SolidStart 服务端口"),
                ("backend_port", "8005", "后端 Rust Axum 服务端口"),
                ("api_base_url", "http://127.0.0.1:8005", "前端 API 基址"),
                ("allowed_origins", r#"["http://localhost:3005","http://127.0.0.1:3005"]"#, "CORS 允许来源白名单"),
                ("data_version", "2026.06.20-v1", "演示数据版本号"),
                ("db_path", "data/pet_foster.db", "SQLite 数据库文件路径"),
                ("initialized_at", &now_str, "数据库初始化时间"),
            ];
            for (key, value, desc) in &configs {
                conn.execute(
                    "INSERT INTO system_config (key, value, description, updated_at) VALUES (?1,?2,?3,?4)",
                    params![key, value, desc, now_str],
                ).context("Failed to seed system_config")?;
            }
        }

        let has_audit: i32 = conn.query_row(
            "SELECT COUNT(*) FROM audit_logs WHERE action_type = 'config_init'",
            [],
            |row| row.get(0),
        ).unwrap_or(0);

        if has_audit == 0 {
            use uuid::Uuid;
            let audit_id = Uuid::new_v4().to_string();
            let evidence = serde_json::json!({
                "frontend_port": 3005,
                "backend_port": 8005,
                "api_base_url": "http://127.0.0.1:8005",
                "allowed_origins": ["http://localhost:3005", "http://127.0.0.1:3005"],
                "data_version": "2026.06.20-v1",
                "db_path": "data/pet_foster.db"
            }).to_string();
            let reason = "系统配置初始化（幂等补种）：前端端口=3005, 后端端口=8005, CORS白名单=[http://localhost:3005, http://127.0.0.1:3005], 数据版本=2026.06.20-v1";
            conn.execute(
                r#"INSERT INTO audit_logs
                (id, application_id, clue_no, operator_id, operator_name, action, action_type,
                 from_status, to_status, reason, evidence, correction_target,
                 previous_handler_id, previous_result, status_conflict, preserved_status, created_at)
                VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17)"#,
                params![
                    audit_id, "SYSTEM", "",
                    "system", "系统自动",
                    "系统配置初始化", "config_init",
                    None::<String>, None::<String>,
                    Some(reason), Some(evidence),
                    None::<String>, None::<String>, None::<String>,
                    0, None::<String>, now_str
                ],
            ).context("Failed to seed config_init audit")?;
        }

        Ok(())
    }
}

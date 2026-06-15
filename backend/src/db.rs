use anyhow::Context;
use chrono::Utc;
use rusqlite::{params, Connection};
use std::path::PathBuf;
use uuid::Uuid;

use crate::models::*;

#[derive(Clone)]
pub struct Database {
    path: PathBuf,
}

impl Database {
    pub fn new(path: &str) -> anyhow::Result<Self> {
        let path = PathBuf::from(path);
        let mut conn = Connection::open(&path).context("Failed to open database")?;

        Self::init_schema_internal(&mut conn)?;
        Self::seed_demo_data_internal(&mut conn)?;

        Ok(Database {
            path,
        })
    }

    pub fn new_blocking(path: &str) -> anyhow::Result<Self> {
        Self::new(path)
    }

    fn init_schema_internal(conn: &mut Connection) -> anyhow::Result<()> {
        conn.execute_batch(
            r#"
            PRAGMA foreign_keys = ON;

            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                username TEXT UNIQUE NOT NULL,
                display_name TEXT NOT NULL,
                role TEXT NOT NULL,
                station TEXT NOT NULL,
                password_hash TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS visit_records (
                id TEXT PRIMARY KEY,
                batch_id TEXT,
                source TEXT NOT NULL,
                visit_date TEXT NOT NULL,
                visitor_name TEXT NOT NULL,
                visitor_id_card TEXT NOT NULL,
                visited_person TEXT NOT NULL,
                visited_address TEXT NOT NULL,
                visit_purpose TEXT NOT NULL,
                visit_content TEXT NOT NULL,
                status TEXT NOT NULL,
                risk_level TEXT NOT NULL,
                verification_status TEXT NOT NULL,
                current_handler_id TEXT,
                current_handler_name TEXT,
                dispatcher_id TEXT,
                officer_id TEXT,
                chief_id TEXT,
                version INTEGER NOT NULL DEFAULT 1,
                is_overdue INTEGER NOT NULL DEFAULT 0,
                has_missing_materials INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_visit_status ON visit_records(status);
            CREATE INDEX IF NOT EXISTS idx_visit_risk ON visit_records(risk_level);
            CREATE INDEX IF NOT EXISTS idx_visit_handler ON visit_records(current_handler_id);
            CREATE INDEX IF NOT EXISTS idx_visit_batch ON visit_records(batch_id);
            CREATE INDEX IF NOT EXISTS idx_visit_source ON visit_records(source);
            CREATE INDEX IF NOT EXISTS idx_visit_created ON visit_records(created_at);
            CREATE INDEX IF NOT EXISTS idx_visit_dispatcher ON visit_records(dispatcher_id);
            CREATE INDEX IF NOT EXISTS idx_visit_officer ON visit_records(officer_id);

            CREATE TABLE IF NOT EXISTS attachments (
                id TEXT PRIMARY KEY,
                visit_record_id TEXT NOT NULL,
                file_name TEXT NOT NULL,
                file_type TEXT NOT NULL,
                file_size INTEGER NOT NULL,
                evidence_type TEXT NOT NULL,
                uploaded_by TEXT NOT NULL,
                uploaded_at TEXT NOT NULL,
                FOREIGN KEY (visit_record_id) REFERENCES visit_records(id)
            );

            CREATE INDEX IF NOT EXISTS idx_attach_visit ON attachments(visit_record_id);

            CREATE TABLE IF NOT EXISTS processing_records (
                id TEXT PRIMARY KEY,
                visit_record_id TEXT NOT NULL,
                handler_id TEXT NOT NULL,
                handler_name TEXT NOT NULL,
                handler_role TEXT NOT NULL,
                action TEXT NOT NULL,
                from_status TEXT NOT NULL,
                to_status TEXT NOT NULL,
                comment TEXT,
                sequence INTEGER NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (visit_record_id) REFERENCES visit_records(id)
            );

            CREATE INDEX IF NOT EXISTS idx_processing_visit ON processing_records(visit_record_id);
            CREATE INDEX IF NOT EXISTS idx_processing_seq ON processing_records(visit_record_id, sequence);

            CREATE TABLE IF NOT EXISTS audit_notes (
                id TEXT PRIMARY KEY,
                visit_record_id TEXT NOT NULL,
                note_type TEXT NOT NULL DEFAULT 'general',
                operator_id TEXT NOT NULL,
                operator_name TEXT NOT NULL,
                note TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (visit_record_id) REFERENCES visit_records(id)
            );

            CREATE INDEX IF NOT EXISTS idx_audit_visit ON audit_notes(visit_record_id);

            CREATE TABLE IF NOT EXISTS exception_reasons (
                id TEXT PRIMARY KEY,
                visit_record_id TEXT NOT NULL,
                reporter_id TEXT NOT NULL,
                reporter_name TEXT NOT NULL,
                exception_type TEXT NOT NULL,
                reason TEXT NOT NULL,
                resolved INTEGER NOT NULL DEFAULT 0,
                resolved_by TEXT,
                resolved_at TEXT,
                created_at TEXT NOT NULL,
                FOREIGN KEY (visit_record_id) REFERENCES visit_records(id)
            );

            CREATE INDEX IF NOT EXISTS idx_exception_visit ON exception_reasons(visit_record_id);

            CREATE TABLE IF NOT EXISTS import_batches (
                batch_id TEXT PRIMARY KEY,
                source TEXT NOT NULL,
                imported_by TEXT NOT NULL,
                imported_by_name TEXT NOT NULL,
                total_items INTEGER NOT NULL,
                success_count INTEGER NOT NULL,
                failed_count INTEGER NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS import_batch_items (
                id TEXT PRIMARY KEY,
                batch_id TEXT NOT NULL,
                visit_record_id TEXT,
                item_index INTEGER NOT NULL,
                success INTEGER NOT NULL,
                error_type TEXT,
                error_message TEXT,
                source_hash TEXT,
                FOREIGN KEY (batch_id) REFERENCES import_batches(batch_id)
            );

            CREATE INDEX IF NOT EXISTS idx_batch_items_batch ON import_batch_items(batch_id);
            "#,
        )?;
        Ok(())
    }

    fn seed_demo_data_internal(conn: &mut Connection) -> anyhow::Result<()> {
        let count: i64 = conn.query_row("SELECT COUNT(*) FROM users", [], |row| row.get(0))?;
        if count > 0 {
            return Ok(());
        }

        let dispatcher_id = Uuid::parse_str("00000000-0000-0000-0000-000000000001").unwrap();
        let officer_id = Uuid::parse_str("00000000-0000-0000-0000-000000000002").unwrap();
        let chief_id = Uuid::parse_str("00000000-0000-0000-0000-000000000003").unwrap();

        let demo_users = vec![
            (
                dispatcher_id,
                "dispatcher001",
                "接警员小王",
                Role::Dispatcher,
                "东城派出所",
                "123456",
            ),
            (
                officer_id,
                "officer001",
                "民警老李",
                Role::PoliceOfficer,
                "东城派出所",
                "123456",
            ),
            (
                chief_id,
                "chief001",
                "张所长",
                Role::StationChief,
                "东城派出所",
                "123456",
            ),
        ];

        for (id, username, display_name, role, station, password) in demo_users {
            conn.execute(
                "INSERT INTO users (id, username, display_name, role, station, password_hash, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                params![
                    id.to_string(),
                    username,
                    display_name,
                    role.as_str(),
                    station,
                    password,
                    Utc::now().to_rfc3339(),
                ],
            )?;
        }

        let now = Utc::now();
        let one_day_ago = now - chrono::Duration::days(1);
        let two_days_ago = now - chrono::Duration::days(2);
        let three_days_ago = now - chrono::Duration::days(3);

        let record1_id = Uuid::parse_str("10000000-0000-0000-0000-000000000001").unwrap();
        let record2_id = Uuid::parse_str("10000000-0000-0000-0000-000000000002").unwrap();
        let record3_id = Uuid::parse_str("10000000-0000-0000-0000-000000000003").unwrap();
        let record4_id = Uuid::parse_str("10000000-0000-0000-0000-000000000004").unwrap();
        let record5_id = Uuid::parse_str("10000000-0000-0000-0000-000000000005").unwrap();
        let record6_id = Uuid::parse_str("10000000-0000-0000-0000-000000000006").unwrap();

        let batch_id = "BATCH-DEMO-001";

        let demo_records = vec![
            (
                record1_id, batch_id, "offline_ledger", three_days_ago,
                "张三", "110101199001011234", "李四", "东城区XX街道1号",
                "日常走访", "入户走访，了解生活情况",
                VisitStatus::PendingDispatch, RiskLevel::Low, VerificationStatus::NotStarted,
                None as Option<Uuid>, None as Option<String>,
                Some(dispatcher_id), None as Option<Uuid>, None as Option<Uuid>,
                1i64, 0i64, 0i64,
                three_days_ago, two_days_ago,
            ),
            (
                record2_id, batch_id, "offline_ledger", three_days_ago,
                "王五", "110101199002022345", "赵六", "东城区XX街道2号",
                "重点人员管控", "定期走访，了解思想动态",
                VisitStatus::PendingDispatch, RiskLevel::Medium, VerificationStatus::NotStarted,
                None as Option<Uuid>, None as Option<String>,
                Some(dispatcher_id), None as Option<Uuid>, None as Option<Uuid>,
                1i64, 0i64, 0i64,
                three_days_ago, two_days_ago,
            ),
            (
                record3_id, batch_id, "offline_ledger", two_days_ago,
                "孙七", "110101199003033456", "周八", "东城区XX街道3号",
                "矛盾纠纷调解", "邻里纠纷调解回访",
                VisitStatus::Processing, RiskLevel::High, VerificationStatus::Pending,
                Some(officer_id), Some("民警老李".to_string()),
                Some(dispatcher_id), Some(officer_id), None as Option<Uuid>,
                2i64, 0i64, 0i64,
                two_days_ago, one_day_ago,
            ),
            (
                record4_id, batch_id, "offline_ledger", two_days_ago,
                "吴九", "110101199004044567", "郑十", "东城区XX街道4号",
                "重点人员管控", "社区矫正人员走访",
                VisitStatus::Processing, RiskLevel::Critical, VerificationStatus::Pending,
                Some(officer_id), Some("民警老李".to_string()),
                Some(dispatcher_id), Some(officer_id), None as Option<Uuid>,
                2i64, 0i64, 0i64,
                two_days_ago, one_day_ago,
            ),
            (
                record5_id, batch_id, "community_report", three_days_ago,
                "冯十一", "110101199005055678", "陈十二", "东城区XX街道5号",
                "日常走访", "入户走访，信息采集",
                VisitStatus::Closed, RiskLevel::Low, VerificationStatus::Verified,
                None as Option<Uuid>, None as Option<String>,
                Some(dispatcher_id), Some(officer_id), Some(chief_id),
                3i64, 0i64, 0i64,
                three_days_ago, one_day_ago,
            ),
            (
                record6_id, batch_id, "superior_assignment", three_days_ago,
                "褚十三", "110101199006066789", "卫十四", "东城区XX街道6号",
                "上级交办核查", "重点人员核查",
                VisitStatus::Closed, RiskLevel::High, VerificationStatus::Verified,
                None as Option<Uuid>, None as Option<String>,
                Some(dispatcher_id), Some(officer_id), Some(chief_id),
                3i64, 0i64, 1i64,
                three_days_ago, one_day_ago,
            ),
        ];

        for (
            id, batch_id, source, visit_date,
            visitor_name, visitor_id_card, visited_person, visited_address,
            visit_purpose, visit_content,
            status, risk_level, verification_status,
            current_handler_id, current_handler_name,
            dispatcher_id, officer_id, chief_id,
            version, is_overdue, has_missing_materials,
            created_at, updated_at,
        ) in demo_records
        {
            conn.execute(
                r#"INSERT INTO visit_records
                   (id, batch_id, source, visit_date, visitor_name, visitor_id_card, visited_person,
                    visited_address, visit_purpose, visit_content, status, risk_level, verification_status,
                    current_handler_id, current_handler_name, dispatcher_id, officer_id, chief_id,
                    version, is_overdue, has_missing_materials, created_at, updated_at)
                   VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18,?19,?20,?21,?22,?23)"#,
                params![
                    id.to_string(), batch_id, source, visit_date.to_rfc3339(),
                    visitor_name, visitor_id_card, visited_person, visited_address,
                    visit_purpose, visit_content, status.as_str(), risk_level.as_str(), verification_status.as_str(),
                    current_handler_id.map(|u| u.to_string()), current_handler_name,
                    dispatcher_id.map(|u| u.to_string()), officer_id.map(|u| u.to_string()), chief_id.map(|u| u.to_string()),
                    version, is_overdue, has_missing_materials,
                    created_at.to_rfc3339(), updated_at.to_rfc3339(),
                ],
            )?;
        }

        conn.execute(
            r#"INSERT INTO import_batches
               (batch_id, source, imported_by, imported_by_name, total_items, success_count, failed_count, created_at)
               VALUES (?1,?2,?3,?4,?5,?6,?7,?8)"#,
            params![
                batch_id, "offline_ledger",
                dispatcher_id.to_string(), "接警员小王",
                6i64, 6i64, 0i64, three_days_ago.to_rfc3339(),
            ],
        )?;

        let batch_items = vec![
            (record1_id, 0, true),
            (record2_id, 1, true),
            (record3_id, 2, true),
            (record4_id, 3, true),
            (record5_id, 4, true),
            (record6_id, 5, true),
        ];

        for (record_id, index, success) in batch_items {
            let item_id = Uuid::new_v4();
            conn.execute(
                r#"INSERT INTO import_batch_items
                   (id, batch_id, visit_record_id, item_index, success, error_type, error_message, source_hash)
                   VALUES (?1,?2,?3,?4,?5,NULL,NULL,?6)"#,
                params![
                    item_id.to_string(), batch_id, record_id.to_string(),
                    index as i64, if success { 1i64 } else { 0i64 },
                    format!("hash_{}", index),
                ],
            )?;
        }

        let att1_id = Uuid::parse_str("20000000-0000-0000-0000-000000000001").unwrap();
        let att2_id = Uuid::parse_str("20000000-0000-0000-0000-000000000002").unwrap();
        let att3_id = Uuid::parse_str("20000000-0000-0000-0000-000000000003").unwrap();
        let att4_id = Uuid::parse_str("20000000-0000-0000-0000-000000000004").unwrap();
        let att5_id = Uuid::parse_str("20000000-0000-0000-0000-000000000005").unwrap();
        let att6_id = Uuid::parse_str("20000000-0000-0000-0000-000000000006").unwrap();
        let att7_id = Uuid::parse_str("20000000-0000-0000-0000-000000000007").unwrap();
        let att8_id = Uuid::parse_str("20000000-0000-0000-0000-000000000008").unwrap();

        let demo_attachments = vec![
            (att1_id, record1_id, "走访通知书.pdf", "application/pdf", 1024000, "登记凭证", dispatcher_id, two_days_ago),
            (att2_id, record2_id, "重点人员登记表.jpg", "image/jpeg", 2048000, "登记凭证", dispatcher_id, two_days_ago),
            (att3_id, record3_id, "走访现场照片1.jpg", "image/jpeg", 3072000, "现场照片", officer_id, one_day_ago),
            (att4_id, record3_id, "走访现场照片2.jpg", "image/jpeg", 2560000, "现场照片", officer_id, one_day_ago),
            (att5_id, record3_id, "谈话笔录.docx", "application/docx", 512000, "谈话笔录", officer_id, one_day_ago),
            (att6_id, record4_id, "社区矫正签到表.jpg", "image/jpeg", 1536000, "现场照片", officer_id, one_day_ago),
            (att7_id, record4_id, "思想汇报.pdf", "application/pdf", 768000, "思想汇报", officer_id, one_day_ago),
            (att8_id, record4_id, "保证书.docx", "application/docx", 256000, "签字确认", officer_id, one_day_ago),
        ];

        for (id, record_id, file_name, file_type, file_size, evidence_type, uploaded_by, created_at) in demo_attachments {
            conn.execute(
                r#"INSERT INTO attachments
                   (id, visit_record_id, file_name, file_type, file_size, evidence_type, uploaded_by, uploaded_at)
                   VALUES (?1,?2,?3,?4,?5,?6,?7,?8)"#,
                params![
                    id.to_string(), record_id.to_string(), file_name, file_type,
                    file_size as i64, evidence_type, uploaded_by.to_string(),
                    created_at.to_rfc3339(),
                ],
            )?;
        }

        let proc_demo = vec![
            (record1_id, dispatcher_id, "接警员小王", Role::Dispatcher,
             "登记走访记录", Some(VisitStatus::PendingDispatch), Some(VisitStatus::PendingDispatch),
             Some("从离线台账批量导入".to_string()), 1, three_days_ago),
            (record3_id, dispatcher_id, "接警员小王", Role::Dispatcher,
             "派发给民警处理", Some(VisitStatus::PendingDispatch), Some(VisitStatus::Processing),
             Some("派发关联证据 1 份: 走访现场照片1.jpg (现场照片)".to_string()), 1, two_days_ago),
            (record3_id, officer_id, "民警老李", Role::PoliceOfficer,
             "民警处理中", Some(VisitStatus::Processing), Some(VisitStatus::Processing),
             Some("已上传 3 份证据，正在核验".to_string()), 2, one_day_ago),
            (record5_id, dispatcher_id, "接警员小王", Role::Dispatcher,
             "派发给民警处理", Some(VisitStatus::PendingDispatch), Some(VisitStatus::Processing),
             Some("派发关联证据 1 份: 走访通知书.pdf (登记凭证)".to_string()), 1, three_days_ago),
            (record5_id, officer_id, "民警老李", Role::PoliceOfficer,
             "民警处理完成，提交归档", Some(VisitStatus::Processing), Some(VisitStatus::Closed),
             Some("归档关联证据 2 份: 走访现场照片1.jpg (现场照片); 谈话笔录.docx (谈话笔录)".to_string()), 2, two_days_ago),
            (record6_id, dispatcher_id, "接警员小王", Role::Dispatcher,
             "派发给民警处理", Some(VisitStatus::PendingDispatch), Some(VisitStatus::Processing),
             Some("派发关联证据 1 份: 重点人员登记表.jpg (登记凭证)".to_string()), 1, three_days_ago),
            (record6_id, officer_id, "民警老李", Role::PoliceOfficer,
             "退回补正", Some(VisitStatus::Processing), Some(VisitStatus::PendingDispatch),
             Some("退回补正: 缺少被走访人签字确认单".to_string()), 2, two_days_ago),
            (record6_id, dispatcher_id, "接警员小王", Role::Dispatcher,
             "补充材料后重派", Some(VisitStatus::PendingDispatch), Some(VisitStatus::Processing),
             Some("已补充签字确认单".to_string()), 3, (two_days_ago + chrono::Duration::hours(2))),
            (record6_id, officer_id, "民警老李", Role::PoliceOfficer,
             "民警处理完成，提交归档", Some(VisitStatus::Processing), Some(VisitStatus::Closed),
             Some("归档关联证据 2 份: 社区矫正签到表.jpg (现场照片); 思想汇报.pdf (思想汇报)".to_string()), 4, one_day_ago),
        ];

        for (record_id, handler_id, handler_name, handler_role, action, from_status, to_status, comment, seq, created_at) in proc_demo {
            let proc_id = Uuid::new_v4();
            conn.execute(
                r#"INSERT INTO processing_records
                   (id, visit_record_id, handler_id, handler_name, handler_role, action,
                    from_status, to_status, comment, sequence, created_at)
                   VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11)"#,
                params![
                    proc_id.to_string(), record_id.to_string(), handler_id.to_string(),
                    handler_name, handler_role.as_str(), action,
                    from_status.map(|s| s.as_str()), to_status.map(|s| s.as_str()),
                    comment, seq as i32, created_at.to_rfc3339(),
                ],
            )?;
        }

        let audit_demo = vec![
            (record1_id, "dispatch_evidence",
             "派发关联证据 1 份: 走访通知书.pdf (登记凭证)",
             dispatcher_id, "接警员小王", two_days_ago),
            (record3_id, "dispatch_evidence",
             "派发关联证据 3 份: 走访现场照片1.jpg (现场照片); 走访现场照片2.jpg (现场照片); 谈话笔录.docx (谈话笔录)",
             dispatcher_id, "接警员小王", two_days_ago),
            (record5_id, "dispatch_evidence",
             "派发关联证据 1 份: 走访通知书.pdf (登记凭证)",
             dispatcher_id, "接警员小王", three_days_ago),
            (record5_id, "archive_evidence",
             "归档关联证据 2 份: 走访现场照片1.jpg (现场照片); 谈话笔录.docx (谈话笔录)",
             officer_id, "民警老李", two_days_ago),
            (record6_id, "dispatch_evidence",
             "派发关联证据 2 份: 重点人员登记表.jpg (登记凭证); 保证书.docx (签字确认)",
             dispatcher_id, "接警员小王", three_days_ago),
            (record6_id, "archive_evidence",
             "归档关联证据 2 份: 社区矫正签到表.jpg (现场照片); 思想汇报.pdf (思想汇报)",
             officer_id, "民警老李", one_day_ago),
            (record6_id, "review_note",
             "所长复核通过，风险等级高，已纳入重点关注台账",
             chief_id, "张所长", one_day_ago),
        ];

        for (record_id, note_type, note, operator_id, operator_name, created_at) in audit_demo {
            let audit_id = Uuid::new_v4();
            conn.execute(
                r#"INSERT INTO audit_notes
                   (id, visit_record_id, note_type, operator_id, operator_name, note, created_at)
                   VALUES (?1,?2,?3,?4,?5,?6,?7)"#,
                params![
                    audit_id.to_string(), record_id.to_string(), note_type,
                    operator_id.to_string(), operator_name, note,
                    created_at.to_rfc3339(),
                ],
            )?;
        }

        let exc_demo = vec![
            (record6_id, officer_id, "民警老李",
             "退回补正", "缺少被走访人签字确认单，需补充后重新派发",
             two_days_ago),
        ];

        for (record_id, reporter_id, reporter_name, exception_type, reason, created_at) in exc_demo {
            let exc_id = Uuid::new_v4();
            conn.execute(
                r#"INSERT INTO exception_reasons
                   (id, visit_record_id, reporter_id, reporter_name, exception_type, reason,
                    resolved, resolved_by, resolved_at, created_at)
                   VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)"#,
                params![
                    exc_id.to_string(), record_id.to_string(), reporter_id.to_string(),
                    reporter_name, exception_type, reason,
                    1i64, Some(dispatcher_id.to_string()),
                    Some((two_days_ago + chrono::Duration::hours(1)).to_rfc3339()),
                    created_at.to_rfc3339(),
                ],
            )?;
        }

        Ok(())
    }

    pub async fn with_connection<F, R>(&self, f: F) -> anyhow::Result<R>
    where
        F: FnOnce(&Connection) -> anyhow::Result<R> + Send + 'static,
        R: Send + 'static,
    {
        let path = self.path.clone();
        let result = tokio::task::spawn_blocking(move || {
            let conn = Connection::open(path)?;
            f(&conn)
        })
        .await
        .map_err(|e| anyhow::anyhow!("Task join error: {}", e))??;
        Ok(result)
    }

    pub async fn with_connection_mut<F, R>(&self, f: F) -> anyhow::Result<R>
    where
        F: FnOnce(&mut Connection) -> anyhow::Result<R> + Send + 'static,
        R: Send + 'static,
    {
        let path = self.path.clone();
        let result = tokio::task::spawn_blocking(move || {
            let mut conn = Connection::open(path)?;
            f(&mut conn)
        })
        .await
        .map_err(|e| anyhow::anyhow!("Task join error: {}", e))??;
        Ok(result)
    }

    pub fn get_user_by_username_blocking(&self, username: &str) -> anyhow::Result<Option<User>> {
        let conn = Connection::open(&self.path)?;
        let mut stmt = conn.prepare("SELECT id, username, display_name, role, station, password_hash, created_at FROM users WHERE username = ?1")?;
        let mut rows = stmt.query(params![username])?;

        if let Some(row) = rows.next()? {
            Ok(Some(User {
                id: Uuid::parse_str(&row.get::<_, String>(0)?)?,
                username: row.get(1)?,
                display_name: row.get(2)?,
                role: Role::from_str(&row.get::<_, String>(3)?).unwrap_or(Role::Dispatcher),
                station: row.get(4)?,
                password_hash: row.get(5)?,
                created_at: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(6)?)?.with_timezone(&Utc),
            }))
        } else {
            Ok(None)
        }
    }

    pub async fn get_user_by_username(&self, username: &str) -> anyhow::Result<Option<User>> {
        let username = username.to_string();
        let path = self.path.clone();
        let result = tokio::task::spawn_blocking(move || -> anyhow::Result<Option<User>> {
            let conn = Connection::open(path)?;
            let mut stmt = conn.prepare("SELECT id, username, display_name, role, station, password_hash, created_at FROM users WHERE username = ?1")?;
            let mut rows = stmt.query(params![username])?;

            if let Some(row) = rows.next()? {
                Ok(Some(User {
                    id: Uuid::parse_str(&row.get::<_, String>(0)?)?,
                    username: row.get(1)?,
                    display_name: row.get(2)?,
                    role: Role::from_str(&row.get::<_, String>(3)?).unwrap_or(Role::Dispatcher),
                    station: row.get(4)?,
                    password_hash: row.get(5)?,
                    created_at: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(6)?)?.with_timezone(&Utc),
                }))
            } else {
                Ok(None)
            }
        })
        .await
        .map_err(|e| anyhow::anyhow!("Task join error: {}", e))??;
        Ok(result)
    }
}

use bcrypt::{hash, DEFAULT_COST};
use chrono::{Duration, NaiveDate, Utc};
use rusqlite::{params, Connection};
use std::path::Path;
use uuid::Uuid;

fn hash_password(password: &str) -> String {
    hash(password, DEFAULT_COST).unwrap()
}

fn generate_record_no() -> String {
    format!("MZ{}", chrono::Local::now().format("%Y%m%d"))
}

fn main() -> anyhow::Result<()> {
    dotenv::dotenv().ok();

    let db_path = Path::new(env!("CARGO_MANIFEST_DIR")).join("seed_records.db");
    if db_path.exists() {
        std::fs::remove_file(&db_path)?;
    }

    let upload_dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("uploads");
    if upload_dir.exists() {
        std::fs::remove_dir_all(&upload_dir)?;
    }
    std::fs::create_dir_all(&upload_dir)?;

    let conn = Connection::open(&db_path)?;
    conn.execute("PRAGMA foreign_keys = ON", [])?;

    conn.execute_batch(
        "
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            name TEXT NOT NULL,
            role TEXT NOT NULL CHECK(role IN ('REGISTER', 'AUDIT', 'REVIEW', 'POND_ADMIN', 'WATER_ENGINEER')),
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS seed_records (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            record_no TEXT UNIQUE NOT NULL,
            pond_no TEXT NOT NULL,
            species TEXT NOT NULL,
            quantity INTEGER NOT NULL,
            unit TEXT NOT NULL DEFAULT '尾',
            seed_date DATE NOT NULL,
            status TEXT NOT NULL DEFAULT 'DRAFT' CHECK(status IN ('DRAFT', 'PENDING_AUDIT', 'REJECTED_AUDIT', 'PENDING_REVIEW', 'REJECTED_REVIEW', 'ARCHIVED', 'EXCEPTION')),
            version INTEGER NOT NULL DEFAULT 1,
            created_by INTEGER NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_by INTEGER,
            updated_at TIMESTAMP,
            auditor_id INTEGER,
            auditor_comment TEXT,
            reviewed_by INTEGER,
            review_comment TEXT,
            archived_by INTEGER,
            archived_at TIMESTAMP,
            exception_reason TEXT,
            reception_confirm_status TEXT,
            FOREIGN KEY (created_by) REFERENCES users(id),
            FOREIGN KEY (auditor_id) REFERENCES users(id),
            FOREIGN KEY (reviewed_by) REFERENCES users(id),
            FOREIGN KEY (archived_by) REFERENCES users(id)
        );

        CREATE TABLE IF NOT EXISTS attachments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            seed_record_id INTEGER NOT NULL,
            evidence_type TEXT NOT NULL CHECK(evidence_type IN ('SEED_INPUT', 'SURVIVAL_OBSERVATION', 'BATCH_ARCHIVE')),
            file_name TEXT NOT NULL,
            file_path TEXT NOT NULL,
            file_size INTEGER NOT NULL,
            uploaded_by INTEGER NOT NULL,
            uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (seed_record_id) REFERENCES seed_records(id),
            FOREIGN KEY (uploaded_by) REFERENCES users(id)
        );

        CREATE TABLE IF NOT EXISTS processing_records (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            seed_record_id INTEGER NOT NULL,
            action TEXT NOT NULL,
            from_status TEXT,
            to_status TEXT,
            operator_id INTEGER NOT NULL,
            operator_role TEXT NOT NULL,
            comment TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (seed_record_id) REFERENCES seed_records(id),
            FOREIGN KEY (operator_id) REFERENCES users(id)
        );

        CREATE TABLE IF NOT EXISTS audit_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            user_role TEXT NOT NULL,
            action TEXT NOT NULL,
            resource_type TEXT,
            resource_id INTEGER,
            old_value TEXT,
            new_value TEXT,
            ip_address TEXT,
            user_agent TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id)
        );

        CREATE TABLE IF NOT EXISTS exception_reasons (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            seed_record_id INTEGER NOT NULL,
            reason_type TEXT NOT NULL,
            description TEXT NOT NULL,
            required_action TEXT,
            responsible_role TEXT,
            resolved BOOLEAN DEFAULT 0,
            resolved_by INTEGER,
            resolved_at TIMESTAMP,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (seed_record_id) REFERENCES seed_records(id),
            FOREIGN KEY (resolved_by) REFERENCES users(id)
        );

        CREATE TABLE IF NOT EXISTS import_batches (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            batch_no TEXT UNIQUE NOT NULL,
            source TEXT NOT NULL,
            imported_by INTEGER NOT NULL,
            total_count INTEGER NOT NULL DEFAULT 0,
            success_count INTEGER NOT NULL DEFAULT 0,
            failed_count INTEGER NOT NULL DEFAULT 0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (imported_by) REFERENCES users(id)
        );

        CREATE TABLE IF NOT EXISTS import_records (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            batch_id INTEGER NOT NULL,
            line_number INTEGER,
            record_no TEXT,
            data TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING', 'SUCCESS', 'FAILED', 'RETRIED')),
            seed_record_id INTEGER,
            error_message TEXT,
            conflict_type TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (batch_id) REFERENCES import_batches(id),
            FOREIGN KEY (seed_record_id) REFERENCES seed_records(id)
        );
        ",
    )?;

    println!("=== 创建用户账号 ===");

    let pwd_hash = hash_password("123456");

    let users = vec![
        ("register1", "苗种登记员-张三", "REGISTER", &pwd_hash),
        ("register2", "苗种登记员-李四", "REGISTER", &pwd_hash),
        ("audit1", "苗种审核主管-王主管", "AUDIT", &pwd_hash),
        ("review1", "水产养殖基地复核负责人-刘主任", "REVIEW", &pwd_hash),
        ("pondadmin1", "塘口管理员-陈叔", "POND_ADMIN", &pwd_hash),
        ("watereng1", "水质工程师-赵工", "WATER_ENGINEER", &pwd_hash),
    ];

    let mut user_ids: std::collections::HashMap<String, i64> = std::collections::HashMap::new();

    for (username, name, role, hash) in &users {
        conn.execute(
            "INSERT INTO users (username, password_hash, name, role) VALUES (?1, ?2, ?3, ?4)",
            params![username, hash, name, role],
        )?;
        let id = conn.last_insert_rowid();
        user_ids.insert(role.to_string(), id);
        user_ids.insert(username.to_string(), id);
        println!("  ✅ {} / {} / {} / 密码: 123456", username, name, role);
    }

    let register_id = user_ids.get("REGISTER").unwrap();
    let register2_id = user_ids.get("register2").unwrap();
    let audit_id = user_ids.get("AUDIT").unwrap();
    let review_id = user_ids.get("REVIEW").unwrap();
    let pond_admin_id = user_ids.get("POND_ADMIN").unwrap();
    let water_engineer_id = user_ids.get("WATER_ENGINEER").unwrap();

    println!("\n=== 创建演示苗种记录 ===");

    let today = Utc::now().date_naive();
    let yesterday = today - Duration::days(1);
    let three_days_ago = today - Duration::days(3);
    let week_ago = today - Duration::days(7);

    create_demo_record(
        &conn, &upload_dir,
        "MZ202406150001", "A01", "草鱼苗", 5000, three_days_ago,
        *register_id, "DRAFT", false, false, false,
        None, None, None,
    )?;
    println!("  📝 记录1: 草稿状态 - 草鱼苗 A01塘 5000尾 (无证据)");

    create_demo_record(
        &conn, &upload_dir,
        "MZ202406150002", "A02", "鲢鱼苗", 8000, three_days_ago,
        *register_id, "PENDING_AUDIT", true, true, false,
        Some(*pond_admin_id), Some(*water_engineer_id), None,
    )?;
    println!("  ⏳ 记录2: 待审核状态 - 鲢鱼苗 A02塘 8000尾 (已传苗种入塘、成活观察证据)");

    create_demo_record(
        &conn, &upload_dir,
        "MZ202406150003", "B01", "鳙鱼苗", 6000, week_ago,
        *register2_id, "REJECTED_AUDIT", true, true, false,
        Some(*pond_admin_id), Some(*water_engineer_id), Some(*audit_id),
    )?;
    conn.execute(
        "UPDATE seed_records SET auditor_comment = ?1 WHERE record_no = ?2",
        params!["数量与实际不符，请核对后重新提交", "MZ202406150003"],
    )?;
    conn.execute(
        "INSERT INTO exception_reasons (seed_record_id, reason_type, description, required_action, responsible_role)
         SELECT id, 'REJECTED', '退回补正: 数量与实际不符，请核对后重新提交', '请根据审核意见修改后重新提交', 'REGISTER'
         FROM seed_records WHERE record_no = ?1",
        params!["MZ202406150003"],
    )?;
    println!("  ❌ 记录3: 审核退回状态 - 鳙鱼苗 B01塘 6000尾 (退回补正: 数量不符)");

    create_demo_record(
        &conn, &upload_dir,
        "MZ202406150004", "B02", "鲤鱼苗", 10000, yesterday,
        *register_id, "PENDING_REVIEW", true, true, false,
        Some(*pond_admin_id), Some(*water_engineer_id), Some(*audit_id),
    )?;
    conn.execute(
        "INSERT INTO exception_reasons (seed_record_id, reason_type, description, required_action, responsible_role)
         SELECT id, 'MISSING_EVIDENCE', '缺少批次归档证据', '请苗种登记员上传批次归档证据后才能归档', 'REGISTER'
         FROM seed_records WHERE record_no = ?1",
        params!["MZ202406150004"],
    )?;
    println!("  ⏳ 记录4: 待复核状态 - 鲤鱼苗 B02塘 10000尾 (缺批次归档证据，无法归档)");

    create_demo_record(
        &conn, &upload_dir,
        "MZ202406150005", "C01", "鲫鱼苗", 7500, week_ago,
        *register2_id, "ARCHIVED", true, true, true,
        Some(*pond_admin_id), Some(*water_engineer_id), Some(*audit_id),
    )?;
    conn.execute(
        "UPDATE seed_records SET reviewed_by = ?1, archived_by = ?2, archived_at = ?3, auditor_comment = '资料齐全，审核通过', review_comment = '复核通过，准予归档' WHERE record_no = ?4",
        params![*review_id, *review_id, Utc::now(), "MZ202406150005"],
    )?;
    conn.execute(
        "INSERT INTO processing_records (seed_record_id, action, from_status, to_status, operator_id, operator_role, comment)
         SELECT id, 'REVIEW', 'PENDING_REVIEW', 'PENDING_REVIEW', ?1, 'REVIEW', '复核通过' FROM seed_records WHERE record_no = ?2",
        params![*review_id, "MZ202406150005"],
    )?;
    conn.execute(
        "INSERT INTO processing_records (seed_record_id, action, from_status, to_status, operator_id, operator_role, comment)
         SELECT id, 'ARCHIVE', 'PENDING_REVIEW', 'ARCHIVED', ?1, 'REVIEW', '归档完成' FROM seed_records WHERE record_no = ?2",
        params![*review_id, "MZ202406150005"],
    )?;
    conn.execute(
        "INSERT INTO audit_logs (user_id, user_role, action, resource_type, resource_id, old_value, new_value)
         SELECT ?1, 'REVIEW', 'ARCHIVE_SEED_RECORD', 'seed_record', id, 'PENDING_REVIEW', 'ARCHIVED' FROM seed_records WHERE record_no = ?2",
        params![*review_id, "MZ202406150005"],
    )?;
    println!("  ✅ 记录5: 已归档状态 - 鲫鱼苗 C01塘 7500尾 (完整闭环)");

    create_demo_record(
        &conn, &upload_dir,
        "MZ202406150006", "C02", "青鱼苗", 3000, week_ago,
        *register_id, "EXCEPTION", true, false, false,
        Some(*pond_admin_id), None, Some(*audit_id),
    )?;
    conn.execute(
        "UPDATE seed_records SET status = 'EXCEPTION', exception_reason = ?1 WHERE record_no = ?2",
        params!["缺少成活观察证据;水质工程师尚未处理", "MZ202406150006"],
    )?;
    conn.execute(
        "INSERT INTO exception_reasons (seed_record_id, reason_type, description, required_action, responsible_role)
         SELECT id, 'MISSING_EVIDENCE', '缺少成活观察证据', '请补充相关证据', 'REGISTER'
         FROM seed_records WHERE record_no = ?1",
        params!["MZ202406150006"],
    )?;
    conn.execute(
        "INSERT INTO exception_reasons (seed_record_id, reason_type, description, required_action, responsible_role)
         SELECT id, 'WATER_NOT_PROCESSED', '水质工程师尚未处理', '请水质工程师先处理', 'WATER_ENGINEER'
         FROM seed_records WHERE record_no = ?1",
        params!["MZ202406150006"],
    )?;
    println!("  ⚠️  记录6: 异常状态 - 青鱼苗 C02塘 3000尾 (缺成活观察证据+水质工程师未处理)");

    create_demo_record(
        &conn, &upload_dir,
        "MZ202406150007", "D01", "罗非鱼苗", 12000, three_days_ago,
        *register2_id, "PENDING_REVIEW", true, true, false,
        Some(*pond_admin_id), Some(*water_engineer_id), Some(*audit_id),
    )?;
    conn.execute(
        "INSERT INTO audit_logs (user_id, user_role, action, resource_type, resource_id, old_value, new_value)
         SELECT ?1, 'AUDIT', 'APPROVE_SEED_RECORD', 'seed_record', id, 'PENDING_AUDIT', 'PENDING_REVIEW' FROM seed_records WHERE record_no = ?2",
        params![*audit_id, "MZ202406150007"],
    )?;
    println!("  ⏳ 记录7: 待复核状态 - 罗非鱼苗 D01塘 12000尾 (水质工程师已处理，可复核)");

    println!("\n=== 创建批量导入演示数据 ===");

    let batch_no = "IMP202406150001";
    conn.execute(
        "INSERT INTO import_batches (batch_no, source, imported_by, total_count, success_count, failed_count)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![batch_no, "Excel离线台账-2024年6月第一批", *register_id, 4, 2, 2],
    )?;
    let batch_id = conn.last_insert_rowid();

    let import_records = vec![
        (1, "MZ202406150008", "E01", "鲈鱼苗", 4000, three_days_ago, "SUCCESS", None, None),
        (2, "MZ202406150009", "E02", "黑鱼苗", 5500, three_days_ago, "SUCCESS", None, None),
        (3, "MZ202406150001", "F01", "鲶鱼苗", 6000, three_days_ago, "FAILED", Some("记录编号 MZ202406150001 已存在"), Some("DUPLICATE_RECORD_NO")),
        (4, "MZ202406150010", "F02", "鳜鱼苗", 3500, three_days_ago, "FAILED", Some("数据格式错误: 日期格式无效"), Some("DATABASE_ERROR")),
    ];

    for (line_no, record_no, pond_no, species, quantity, seed_date, status, error, conflict) in &import_records {
        let data = serde_json::json!({
            "line_number": line_no,
            "record_no": record_no,
            "pond_no": pond_no,
            "species": species,
            "quantity": quantity,
            "unit": "尾",
            "seed_date": seed_date.to_string()
        }).to_string();

        let mut seed_record_id: Option<i64> = None;
        if *status == "SUCCESS" {
            conn.execute(
                "INSERT INTO seed_records (record_no, pond_no, species, quantity, unit, seed_date, status, version, created_by)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
                params![record_no, pond_no, species, quantity, "尾", seed_date, "DRAFT", 1, register_id],
            )?;
            seed_record_id = Some(conn.last_insert_rowid());
            println!("  📥 导入成功: {} - {}{} {}", record_no, pond_no, species, quantity);
        } else {
            println!("  ❌ 导入失败: {} - {}", record_no, error.unwrap_or(&"未知错误"));
        }

        conn.execute(
            "INSERT INTO import_records (batch_id, line_number, record_no, data, status, seed_record_id, error_message, conflict_type)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![batch_id, line_no, record_no, data, status, seed_record_id, error, conflict],
        )?;
    }

    conn.execute(
        "INSERT INTO audit_logs (user_id, user_role, action, resource_type, resource_id, old_value, new_value)
         VALUES (?1, ?2, 'BATCH_IMPORT', 'import_batch', ?3, NULL, ?4)",
        params![*register_id, "REGISTER", batch_id, format!("{}: 成功2 失败2", batch_no)],
    )?;

    let batch_process_audit = conn.execute(
        "INSERT INTO audit_logs (user_id, user_role, action, resource_type, resource_id, old_value, new_value)
         VALUES (?1, ?2, 'BATCH_PROCESS', 'seed_record', NULL, NULL, ?3)",
        params![*audit_id, "AUDIT", "批量APPROVE: 成功2 失败3，失败详情:\n- MZ202406150006: status_conflict - 记录 MZ202406150006 状态为 EXCEPTION，无法审核，状态冲突保留原值\n- MZ202406150003: status_conflict - 记录 MZ202406150003 状态为 REJECTED_AUDIT，无法审核，状态冲突保留原值\n- MZ202406150001: version_conflict - 记录 MZ202406150001 版本冲突：前端版本 1, 后端最新版本 2, 请刷新后重试"],
    )?;

    let batch_retry_audit = conn.execute(
        "INSERT INTO audit_logs (user_id, user_role, action, resource_type, resource_id, old_value, new_value)
         VALUES (?1, ?2, 'BATCH_RETRY', 'import_batch', ?3, NULL, ?4)",
        params![*register_id, "REGISTER", batch_id, format!("{}: 重试成功1 失败1，失败详情:\n- 行2 MZ202406150002: duplicate_conflict - 记录编号已存在", batch_no)],
    )?;

    let record3_id: i64 = conn.query_row(
        "SELECT id FROM seed_records WHERE record_no = ?1",
        ["MZ202406150003"],
        |row| row.get(0),
    )?;
    let record6_id: i64 = conn.query_row(
        "SELECT id FROM seed_records WHERE record_no = ?1",
        ["MZ202406150006"],
        |row| row.get(0),
    )?;
    let record4_id: i64 = conn.query_row(
        "SELECT id FROM seed_records WHERE record_no = ?1",
        ["MZ202406150004"],
        |row| row.get(0),
    )?;

    conn.execute(
        "INSERT INTO exception_reasons (seed_record_id, reason_type, description, required_action, responsible_role)
         VALUES (?1, ?2, ?3, ?4, ?5)",
        params![record6_id, "STATUS_CONFLICT", "记录状态为EXCEPTION不可直接审核", "需苗种登记员先处理异常后重新提交", "REGISTER"],
    )?;

    conn.execute(
        "INSERT INTO exception_reasons (seed_record_id, reason_type, description, required_action, responsible_role)
         VALUES (?1, ?2, ?3, ?4, ?5)",
        params![record3_id, "VERSION_CONFLICT", "版本冲突，前端版本过时", "请刷新页面获取最新数据后重试", "REGISTER"],
    )?;

    conn.execute(
        "INSERT INTO processing_records (seed_record_id, action, from_status, to_status, operator_id, operator_role, comment)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![record4_id, "BATCH_PROCESS_FAILED", Some("PENDING_REVIEW"), Some("PENDING_REVIEW"), *review_id, "REVIEW", "批量处理失败：缺少批次归档证据"],
    )?;

    conn.execute(
        "INSERT INTO processing_records (seed_record_id, action, from_status, to_status, operator_id, operator_role, comment)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![record6_id, "BATCH_PROCESS_FAILED", Some("EXCEPTION"), Some("EXCEPTION"), *audit_id, "AUDIT", "批量处理失败：状态冲突，EXCEPTION状态不可审核"],
    )?;

    conn.execute(
        "INSERT INTO processing_records (seed_record_id, action, from_status, to_status, operator_id, operator_role, comment)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![record3_id, "BATCH_RETRY_FAILED", Some("REJECTED_AUDIT"), Some("REJECTED_AUDIT"), *register_id, "REGISTER", "批量重试失败：数据冲突，记录编号已存在"],
    )?;

    let record8_id: i64 = conn.query_row(
        "SELECT id FROM seed_records WHERE record_no = ?1",
        ["MZ202406150008"],
        |row| row.get(0),
    )?;
    let record9_id: i64 = conn.query_row(
        "SELECT id FROM seed_records WHERE record_no = ?1",
        ["MZ202406150009"],
        |row| row.get(0),
    )?;
    let record5_id: i64 = conn.query_row(
        "SELECT id FROM seed_records WHERE record_no = ?1",
        ["MZ202406150005"],
        |row| row.get(0),
    )?;

    conn.execute(
        "UPDATE seed_records SET reception_confirm_status = 'CONFIRMED' WHERE id IN (?1, ?2, ?3)",
        params![record5_id, record8_id, record9_id],
    )?;

    let record1_id: i64 = conn.query_row(
        "SELECT id FROM seed_records WHERE record_no = ?1",
        ["MZ202406150001"],
        |row| row.get(0),
    )?;
    let record2_id: i64 = conn.query_row(
        "SELECT id FROM seed_records WHERE record_no = ?1",
        ["MZ202406150002"],
        |row| row.get(0),
    )?;
    let record7_id: i64 = conn.query_row(
        "SELECT id FROM seed_records WHERE record_no = ?1",
        ["MZ202406150007"],
        |row| row.get(0),
    )?;

    conn.execute(
        "UPDATE seed_records SET reception_confirm_status = 'PENDING' WHERE id IN (?1, ?2, ?3, ?4)",
        params![record1_id, record3_id, record4_id, record6_id],
    )?;

    let file_id1 = Uuid::new_v4().to_string();
    let file_name1 = format!("{}_seed_input.jpg", file_id1);
    let file_path1 = upload_dir.join(&file_name1);
    std::fs::write(&file_path1, b"demo_seed_input_8_content")?;
    conn.execute(
        "INSERT INTO attachments (seed_record_id, evidence_type, file_name, file_path, file_size, uploaded_by)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![record8_id, "SEED_INPUT", file_name1, file_path1.to_string_lossy().to_string(), 102400i64, *pond_admin_id],
    )?;

    let file_id2 = Uuid::new_v4().to_string();
    let file_name2 = format!("{}_seed_input.jpg", file_id2);
    let file_path2 = upload_dir.join(&file_name2);
    std::fs::write(&file_path2, b"demo_seed_input_9_content")?;
    conn.execute(
        "INSERT INTO attachments (seed_record_id, evidence_type, file_name, file_path, file_size, uploaded_by)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![record9_id, "SEED_INPUT", file_name2, file_path2.to_string_lossy().to_string(), 102400i64, *pond_admin_id],
    )?;

    conn.execute(
        "INSERT INTO processing_records (seed_record_id, action, from_status, to_status, operator_id, operator_role, comment)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![record8_id, "BATCH_IMPORT", None, Some("DRAFT"), *register_id, "REGISTER", "批量导入创建-鲈鱼苗"],
    )?;

    conn.execute(
        "INSERT INTO processing_records (seed_record_id, action, from_status, to_status, operator_id, operator_role, comment)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![record9_id, "BATCH_IMPORT", None, Some("DRAFT"), *register_id, "REGISTER", "批量导入创建-黑鱼苗"],
    )?;

    conn.execute(
        "INSERT INTO exception_reasons (seed_record_id, reason_type, description, required_action, responsible_role)
         VALUES (?1, ?2, ?3, ?4, ?5)",
        params![record8_id, "MISSING_EVIDENCE", "缺少成活观察证据", "请水质工程师上传成活观察证据", "WATER_ENGINEER"],
    )?;

    conn.execute(
        "INSERT INTO exception_reasons (seed_record_id, reason_type, description, required_action, responsible_role)
         VALUES (?1, ?2, ?3, ?4, ?5)",
        params![record9_id, "MISSING_EVIDENCE", "缺少成活观察证据", "请水质工程师上传成活观察证据", "WATER_ENGINEER"],
    )?;

    conn.execute(
        "INSERT INTO processing_records (seed_record_id, action, from_status, to_status, operator_id, operator_role, comment)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![record8_id, "UPLOAD_ATTACHMENT", None, None, *pond_admin_id, "POND_ADMIN", "上传苗种入塘证据"],
    )?;

    conn.execute(
        "INSERT INTO processing_records (seed_record_id, action, from_status, to_status, operator_id, operator_role, comment)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![record9_id, "UPLOAD_ATTACHMENT", None, None, *pond_admin_id, "POND_ADMIN", "上传苗种入塘证据"],
    )?;

    let record1_id: i64 = conn.query_row(
        "SELECT id FROM seed_records WHERE record_no = ?1",
        ["MZ202406150001"],
        |row| row.get(0),
    )?;
    let record2_id: i64 = conn.query_row(
        "SELECT id FROM seed_records WHERE record_no = ?1",
        ["MZ202406150002"],
        |row| row.get(0),
    )?;
    let record7_id: i64 = conn.query_row(
        "SELECT id FROM seed_records WHERE record_no = ?1",
        ["MZ202406150007"],
        |row| row.get(0),
    )?;

    conn.execute(
        "INSERT INTO processing_records (seed_record_id, action, from_status, to_status, operator_id, operator_role, comment)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![record1_id, "CREATE", None, Some("DRAFT"), *register_id, "REGISTER", "创建草稿-草鱼苗"],
    )?;

    conn.execute(
        "INSERT INTO processing_records (seed_record_id, action, from_status, to_status, operator_id, operator_role, comment)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![record2_id, "SUBMIT", Some("DRAFT"), Some("PENDING_AUDIT"), *register_id, "REGISTER", "提交审核-鲢鱼苗"],
    )?;

    conn.execute(
        "INSERT INTO processing_records (seed_record_id, action, from_status, to_status, operator_id, operator_role, comment)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![record7_id, "APPROVE", Some("PENDING_AUDIT"), Some("PENDING_REVIEW"), *audit_id, "AUDIT", "审核通过-罗非鱼苗"],
    )?;

    conn.execute(
        "INSERT INTO exception_reasons (seed_record_id, reason_type, description, required_action, responsible_role)
         VALUES (?1, ?2, ?3, ?4, ?5)",
        params![record1_id, "MISSING_EVIDENCE", "缺少所有证据", "请先上传苗种入塘证据，再提交审核", "REGISTER"],
    )?;

    conn.execute(
        "INSERT INTO processing_records (seed_record_id, action, from_status, to_status, operator_id, operator_role, comment)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![record3_id, "REJECT", Some("PENDING_AUDIT"), Some("REJECTED_AUDIT"), *audit_id, "AUDIT", "审核退回-鳙鱼苗：数量与实际不符"],
    )?;

    conn.execute(
        "INSERT INTO audit_logs (user_id, user_role, action, resource_type, resource_id, old_value, new_value)
         VALUES (?1, ?2, 'BATCH_APPROVE_PARTIAL', 'seed_record', NULL, NULL, ?3)",
        params![*audit_id, "AUDIT", "批量审核部分成功：成功2条（MZ202406150002、MZ202406150007），失败3条，失败详情见处理记录。版本冲突：MZ202406150001 前端版本1与后端版本2冲突"],
    )?;

    println!("\n=== 演示数据初始化完成 ===");
    println!("\n账号列表:");
    for (username, name, role, _) in &users {
        println!("  用户名: {:<12} 姓名: {:<20} 角色: {:<16} 密码: 123456", username, name, role);
    }
    println!("\n测试场景:");
    println!("  ✅ 正常流转: 记录5 (已完整归档，接收确认: CONFIRMED)");
    println!("  ⚠️  缺材料: 记录6 (缺成活观察证据+水质工程师未处理，接收确认: PENDING)");
    println!("  ⚠️  缺批次归档证据: 记录4 (缺批次归档证据，无法归档，接收确认: PENDING)");
    println!("  ⏳ 超时待办: 记录4、7 (基地负责人待复核)");
    println!("  ❌ 退回补正: 记录3 (审核退回: 数量与实际不符，接收确认: PENDING)");
    println!("  🔄 状态冲突: 记录6 (EXCEPTION状态不可直接提交)");
    println!("  🔄 版本冲突: 记录1、3 (批量处理时版本冲突演示，接收确认: PENDING)");
    println!("  📦 批量审计: 批量处理/重试失败原因已记录到审计日志");
    println!("  📋 离线台账: 记录8、9 (Excel批量导入，已传苗种入塘证据，接收确认: CONFIRMED)");
    println!("  📋 证据摘要: 列表接口已返回三类证据 completeness 状态");

    Ok(())
}

fn create_demo_record(
    conn: &Connection,
    upload_dir: &Path,
    record_no: &str,
    pond_no: &str,
    species: &str,
    quantity: i64,
    seed_date: NaiveDate,
    created_by: i64,
    status: &str,
    has_seed_input: bool,
    has_survival: bool,
    has_archive: bool,
    pond_admin_id: Option<i64>,
    water_engineer_id: Option<i64>,
    auditor_id: Option<i64>,
) -> anyhow::Result<i64> {
    let version = if status == "DRAFT" { 1 } else { 2 };

    conn.execute(
        "INSERT INTO seed_records (record_no, pond_no, species, quantity, unit, seed_date, status, version, created_by, auditor_id)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
        params![
            record_no, pond_no, species, quantity, "尾", seed_date, status, version, created_by, auditor_id
        ],
    )?;

    let seed_record_id = conn.last_insert_rowid();

    conn.execute(
        "INSERT INTO processing_records (seed_record_id, action, from_status, to_status, operator_id, operator_role, comment)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![seed_record_id, "CREATE", None::<&str>, Some("DRAFT"), created_by, "REGISTER", "创建苗种记录"],
    )?;

    if status != "DRAFT" {
        conn.execute(
            "INSERT INTO processing_records (seed_record_id, action, from_status, to_status, operator_id, operator_role, comment)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![seed_record_id, "SUBMIT", Some("DRAFT"), Some("PENDING_AUDIT"), created_by, "REGISTER", "提交审核"],
        )?;
    }

    if has_seed_input {
        let file_id = Uuid::new_v4().to_string();
        let file_name = format!("{}_seed_input.jpg", file_id);
        let file_path = upload_dir.join(&file_name);
        std::fs::write(&file_path, b"demo_seed_input_content")?;

        let uploader = pond_admin_id.unwrap_or(created_by);
        let uploader_role = if pond_admin_id.is_some() { "POND_ADMIN" } else { "REGISTER" };

        conn.execute(
            "INSERT INTO attachments (seed_record_id, evidence_type, file_name, file_path, file_size, uploaded_by)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![seed_record_id, "SEED_INPUT", file_name, file_path.to_string_lossy().to_string(), 102400i64, uploader],
        )?;

        conn.execute(
            "INSERT INTO processing_records (seed_record_id, action, from_status, to_status, operator_id, operator_role, comment)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![seed_record_id, "UPLOAD_ATTACHMENT", None::<&str>, None::<&str>, uploader, uploader_role, "上传苗种入塘证据"],
        )?;
    }

    if has_survival {
        let file_id = Uuid::new_v4().to_string();
        let file_name = format!("{}_survival.jpg", file_id);
        let file_path = upload_dir.join(&file_name);
        std::fs::write(&file_path, b"demo_survival_content")?;

        let uploader = water_engineer_id.unwrap_or(created_by);
        let uploader_role = if water_engineer_id.is_some() { "WATER_ENGINEER" } else { "REGISTER" };

        conn.execute(
            "INSERT INTO attachments (seed_record_id, evidence_type, file_name, file_path, file_size, uploaded_by)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![seed_record_id, "SURVIVAL_OBSERVATION", file_name, file_path.to_string_lossy().to_string(), 204800i64, uploader],
        )?;

        conn.execute(
            "INSERT INTO processing_records (seed_record_id, action, from_status, to_status, operator_id, operator_role, comment)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![seed_record_id, "UPLOAD_ATTACHMENT", None::<&str>, None::<&str>, uploader, uploader_role, "上传成活观察证据"],
        )?;

        if let Some(we_id) = water_engineer_id {
            conn.execute(
                "INSERT INTO processing_records (seed_record_id, action, from_status, to_status, operator_id, operator_role, comment)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                params![seed_record_id, "WATER_CHECK", None::<&str>, None::<&str>, we_id, "WATER_ENGINEER", "水质检测合格，成活率达标"],
            )?;
        }
    }

    if has_archive {
        let file_id = Uuid::new_v4().to_string();
        let file_name = format!("{}_archive.pdf", file_id);
        let file_path = upload_dir.join(&file_name);
        std::fs::write(&file_path, b"demo_archive_content")?;

        conn.execute(
            "INSERT INTO attachments (seed_record_id, evidence_type, file_name, file_path, file_size, uploaded_by)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![seed_record_id, "BATCH_ARCHIVE", file_name, file_path.to_string_lossy().to_string(), 512000i64, created_by],
        )?;

        conn.execute(
            "INSERT INTO processing_records (seed_record_id, action, from_status, to_status, operator_id, operator_role, comment)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![seed_record_id, "UPLOAD_ATTACHMENT", None::<&str>, None::<&str>, created_by, "REGISTER", "上传批次归档证据"],
        )?;
    }

    if auditor_id.is_some() && status != "DRAFT" {
        conn.execute(
            "INSERT INTO processing_records (seed_record_id, action, from_status, to_status, operator_id, operator_role, comment)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![seed_record_id, "APPROVE", Some("PENDING_AUDIT"), Some("PENDING_REVIEW"), auditor_id.unwrap(), "AUDIT", "审核通过"],
        )?;
    }

    if status == "REJECTED_AUDIT" {
        conn.execute(
            "INSERT INTO processing_records (seed_record_id, action, from_status, to_status, operator_id, operator_role, comment)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![seed_record_id, "REJECT", Some("PENDING_AUDIT"), Some("REJECTED_AUDIT"), auditor_id.unwrap(), "AUDIT", "退回补正"],
        )?;
    }

    Ok(seed_record_id)
}

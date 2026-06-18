use rusqlite::Connection;
use std::fs;
use std::path::Path;

use crate::models;

pub struct DbConn(pub Connection);

pub fn init_db() -> Connection {
    let data_dir = "data";
    if !Path::new(data_dir).exists() {
        fs::create_dir_all(data_dir).expect("Failed to create data directory");
    }
    let uploads_dir = "data/uploads";
    if !Path::new(uploads_dir).exists() {
        fs::create_dir_all(uploads_dir).expect("Failed to create uploads directory");
    }

    let conn = Connection::open("data/complaint.db").expect("Failed to open database");
    conn.execute_batch("PRAGMA journal_mode=WAL;").ok();
    create_schema(&conn);
    seed_data(&conn);
    conn
}

fn create_schema(conn: &Connection) {
    conn.execute_batch(
        "
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT NOT NULL UNIQUE,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL CHECK(role IN ('registrar', 'reviewer', 'archiver')),
            display_name TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS complaints (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            complaint_no TEXT NOT NULL UNIQUE,
            title TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','submitted','under_review','reviewed','under_archive','archived','returned')),
            assignee_id INTEGER REFERENCES users(id),
            creator_id INTEGER NOT NULL REFERENCES users(id),
            deadline TEXT,
            batch_no TEXT,
            source TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS complaint_handling (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            complaint_id INTEGER NOT NULL UNIQUE REFERENCES complaints(id),
            complaint_type TEXT,
            complaint_content TEXT,
            occurrence_date TEXT,
            store_name TEXT,
            product_name TEXT,
            customer_name TEXT,
            customer_contact TEXT,
            handling_opinion TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS compensation_registration (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            complaint_id INTEGER NOT NULL UNIQUE REFERENCES complaints(id),
            compensation_type TEXT,
            compensation_amount REAL,
            compensation_reason TEXT,
            approval_status TEXT,
            verifier TEXT,
            verified_at TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS return_visit_closure (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            complaint_id INTEGER NOT NULL UNIQUE REFERENCES complaints(id),
            visit_method TEXT,
            visit_result TEXT,
            customer_satisfaction TEXT,
            closure_evidence TEXT,
            visited_by TEXT,
            visited_at TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS audit_trail (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            complaint_id INTEGER NOT NULL REFERENCES complaints(id),
            operator_id INTEGER NOT NULL REFERENCES users(id),
            action TEXT NOT NULL,
            from_status TEXT,
            to_status TEXT,
            opinion TEXT,
            audit_note TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS attachments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            complaint_id INTEGER NOT NULL REFERENCES complaints(id),
            uploader_id INTEGER NOT NULL REFERENCES users(id),
            file_name TEXT NOT NULL,
            file_path TEXT NOT NULL,
            file_type TEXT,
            file_size INTEGER,
            category TEXT CHECK(category IN ('handling','compensation','visit')),
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS import_batches (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            batch_no TEXT NOT NULL UNIQUE,
            operator_id INTEGER NOT NULL REFERENCES users(id),
            total_count INTEGER NOT NULL DEFAULT 0,
            passed_count INTEGER NOT NULL DEFAULT 0,
            failed_count INTEGER NOT NULL DEFAULT 0,
            source_file TEXT,
            status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','confirmed','cancelled')),
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS import_errors (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            batch_id INTEGER NOT NULL REFERENCES import_batches(id),
            row_number INTEGER,
            field_name TEXT,
            error_type TEXT NOT NULL CHECK(error_type IN ('duplicate','missing','mismatch','conflict')),
            error_detail TEXT,
            original_value TEXT
        );

        CREATE INDEX IF NOT EXISTS idx_complaints_status ON complaints(status);
        CREATE INDEX IF NOT EXISTS idx_complaints_assignee ON complaints(assignee_id);
        CREATE INDEX IF NOT EXISTS idx_complaints_creator ON complaints(creator_id);
        CREATE INDEX IF NOT EXISTS idx_complaints_batch_no ON complaints(batch_no);
        CREATE INDEX IF NOT EXISTS idx_audit_trail_complaint ON audit_trail(complaint_id);
        CREATE INDEX IF NOT EXISTS idx_attachments_complaint ON attachments(complaint_id);
        CREATE INDEX IF NOT EXISTS idx_import_batches_batch_no ON import_batches(batch_no);
        ",
    )
    .expect("Failed to create schema");
}

fn seed_data(conn: &Connection) {
    let user_count: i64 = conn
        .query_row("SELECT COUNT(*) FROM users", [], |row| row.get(0))
        .unwrap_or(0);

    if user_count > 0 {
        return;
    }

    conn.execute_batch(
        "
        INSERT INTO users (id, username, password_hash, role, display_name) VALUES
            (1, 'registrar01', 'pass123', 'registrar', '客诉登记员-张三'),
            (2, 'reviewer01', 'pass123', 'reviewer', '审核主管-李四'),
            (3, 'archiver01', 'pass123', 'archiver', '复核负责人-王五');
        ",
    )
    .expect("Failed to seed users");

    conn.execute_batch(
        "
        INSERT INTO complaints (id, complaint_no, title, status, assignee_id, creator_id, deadline, batch_no, source, created_at, updated_at) VALUES
            (1, 'CP-2024-001', '某门店食品质量问题', 'archived', 3, 1, '2024-12-31', 'BATCH-001', '线下台账', '2024-01-15 10:00:00', '2024-03-20 14:30:00'),
            (2, 'CP-2024-002', '某门店服务态度投诉', 'under_review', 2, 1, '2024-12-15', 'BATCH-001', '线下台账', '2024-02-10 09:00:00', '2024-02-20 16:00:00'),
            (3, 'CP-2024-003', '某门店卫生问题投诉', 'submitted', 2, 1, '2024-06-01', 'BATCH-002', '批量导入', '2024-03-01 11:30:00', '2024-03-01 11:30:00'),
            (4, 'CP-2024-004', '某门店退款纠纷', 'returned', 1, 1, '2024-12-20', 'BATCH-002', '批量导入', '2024-04-05 08:00:00', '2024-05-10 12:00:00'),
            (5, 'CP-2024-005', '某门店价格欺诈投诉', 'under_review', 2, 1, '2024-12-30', 'BATCH-003', '线下台账', '2024-05-15 10:00:00', '2024-06-01 09:00:00'),
            (6, 'CP-2024-006', '某门店外卖配送超时投诉', 'archived', 3, 1, '2024-09-30', 'BATCH-004', '线下台账', '2024-07-01 09:00:00', '2024-09-15 16:00:00');
        ",
    )
    .expect("Failed to seed complaints");

    conn.execute_batch(
        "
        INSERT INTO complaint_handling (id, complaint_id, complaint_type, complaint_content, occurrence_date, store_name, product_name, customer_name, customer_contact, handling_opinion, created_at, updated_at) VALUES
            (1, 1, '食品安全', '顾客在食品中发现异物，导致身体不适', '2024-01-14', '朝阳区旗舰店', '熟食拼盘', '赵先生', '13800138001', '全额退款并赔偿医药费，对门店进行整改', '2024-01-15 10:00:00', '2024-01-20 15:00:00'),
            (2, 2, '服务质量', '店员态度恶劣，拒绝提供退换货服务', '2024-02-09', '海淀区学院路店', NULL, '钱女士', '13900139002', '加强员工培训，给予顾客补偿', '2024-02-10 09:00:00', '2024-02-15 11:00:00'),
            (3, 3, '环境卫生', '门店卫生条件差，地面油腻，操作台脏乱', '2024-02-28', '西城区西单店', NULL, '孙先生', '13700137003', NULL, '2024-03-01 11:30:00', '2024-03-01 11:30:00'),
            (4, 4, '退款问题', '顾客要求退款但门店拒绝，引发纠纷', '2024-04-04', '东城区王府井店', '外卖套餐', '李先生', '13600136004', '协调退款事宜', '2024-04-05 08:00:00', '2024-04-08 10:00:00'),
            (5, 5, '价格问题', '门店标价与实际收费不一致，存在价格欺诈嫌疑', '2024-05-14', '丰台区方庄店', '套餐A', '周先生', '13500135005', '核实价格差异，按规定赔偿差价', '2024-05-15 10:00:00', '2024-05-15 10:00:00'),
            (6, 6, '配送超时', '外卖订单配送严重超时，导致餐品变凉，顾客不满', '2024-06-30', '朝阳区望京店', '外卖套餐B', '吴女士', '13400134006', '免除配送费并补偿优惠券，优化配送流程', '2024-07-01 09:00:00', '2024-07-05 11:00:00');
        ",
    )
    .expect("Failed to seed complaint_handling");

    conn.execute_batch(
        "
        INSERT INTO compensation_registration (id, complaint_id, compensation_type, compensation_amount, compensation_reason, approval_status, verifier, verified_at, created_at, updated_at) VALUES
            (1, 1, '现金赔偿', 500.00, '食品质量问题赔偿', 'approved', '审核主管-李四', '2024-01-25 10:00:00', '2024-01-15 10:00:00', '2024-01-25 10:00:00'),
            (2, 2, '优惠券', NULL, '服务态度投诉补偿', NULL, NULL, NULL, '2024-02-10 09:00:00', '2024-02-10 09:00:00'),
            (3, 3, '整改通知', 0, '卫生问题需整改', 'pending', NULL, NULL, '2024-03-01 11:30:00', '2024-03-01 11:30:00'),
            (4, 4, '退款', 299.00, '退还顾客购买金额', 'pending', NULL, NULL, '2024-04-05 08:00:00', '2024-04-08 10:00:00'),
            (5, 5, '差价赔偿', 50.00, '价格差异赔偿', 'approved', '审核主管-李四', '2024-05-25 10:00:00', '2024-05-15 10:00:00', '2024-05-25 10:00:00'),
            (6, 6, '优惠券', 100.00, '配送超时补偿顾客', 'approved', '审核主管-李四', '2024-07-20 10:00:00', '2024-07-01 09:00:00', '2024-07-20 10:00:00');
        ",
    )
    .expect("Failed to seed compensation_registration");

    conn.execute_batch(
        "
        INSERT INTO return_visit_closure (id, complaint_id, visit_method, visit_result, customer_satisfaction, closure_evidence, visited_by, visited_at, created_at, updated_at) VALUES
            (1, 1, '电话回访', '顾客表示满意', '满意', '回访录音', '客诉登记员-张三', '2024-02-01 14:00:00', '2024-01-15 10:00:00', '2024-02-01 14:00:00'),
            (2, 5, '电话回访', '顾客要求进一步赔偿', NULL, '回访记录-部分', '客诉登记员-张三', '2024-05-28 14:00:00', '2024-05-15 10:00:00', '2024-05-28 14:00:00'),
            (3, 6, '电话回访', '顾客表示满意', '满意', '回访录音及满意度确认书', '复核负责人-王五', '2024-08-20 14:00:00', '2024-07-01 09:00:00', '2024-08-20 14:00:00');
        ",
    )
    .expect("Failed to seed return_visit_closure");

    conn.execute_batch(
        "
        INSERT INTO audit_trail (complaint_id, operator_id, action, from_status, to_status, opinion, audit_note, created_at) VALUES
            (1, 1, 'submit', 'draft', 'submitted', '提交审核', NULL, '2024-01-16 09:00:00'),
            (1, 2, 'process', 'submitted', 'under_review', '开始处理', NULL, '2024-01-18 10:00:00'),
            (1, 2, 'approve', 'under_review', 'reviewed', '审核通过，赔偿方案合理', NULL, '2024-01-26 11:00:00'),
            (1, 3, 'review', 'reviewed', 'under_archive', '复核通过', NULL, '2024-02-05 09:00:00'),
            (1, 3, 'archive', 'under_archive', 'archived', '归档完成', NULL, '2024-03-20 14:30:00'),
            (2, 1, 'submit', 'draft', 'submitted', '提交审核', NULL, '2024-02-11 09:00:00'),
            (2, 2, 'process', 'submitted', 'under_review', '开始处理服务态度问题', NULL, '2024-02-15 10:00:00'),
            (3, 1, 'submit', 'draft', 'submitted', '提交卫生问题投诉', NULL, '2024-03-01 12:00:00'),
            (4, 1, 'submit', 'draft', 'submitted', '提交退款纠纷', NULL, '2024-04-06 09:00:00'),
            (4, 2, 'process', 'submitted', 'under_review', '开始处理', NULL, '2024-04-10 10:00:00'),
            (4, 2, 'reject', 'under_review', 'returned', '退款金额有争议，需补充材料', '请补充退款凭证', '2024-04-20 15:00:00'),
            (4, 1, 'resubmit', 'returned', 'submitted', '已补充材料重新提交', NULL, '2024-04-25 09:00:00'),
            (4, 2, 'reject', 'submitted', 'returned', '材料仍不充分', '需要原购买凭证', '2024-05-10 12:00:00');
        ",
    )
    .expect("Failed to seed audit_trail");

    conn.execute_batch(
        "
        INSERT INTO audit_trail (complaint_id, operator_id, action, from_status, to_status, opinion, audit_note, created_at) VALUES
            (2, 2, 'approve_blocked', 'under_review', NULL, '补偿登记不完整: compensation_amount', 'Compensation data incomplete, cannot approve', '2024-02-22 10:00:00'),
            (2, 2, 'approve_blocked', 'under_review', NULL, '审批意见为空，无法推进', 'Opinion required for approve but not provided', '2024-02-23 11:00:00'),
            (3, 2, 'overdue_blocked', 'submitted', NULL, '超时拦截: deadline was 2024-06-01', NULL, '2024-06-02 09:00:00'),
            (4, 1, 'update_handling', NULL, NULL, NULL, 'Updated complaint handling data', '2024-04-26 10:00:00'),
            (5, 1, 'submit_blocked', 'draft', NULL, '资料不齐: complaint_type, store_name', 'Handling data incomplete, cannot submit', '2024-05-15 09:30:00'),
            (5, 1, 'submit', 'draft', 'submitted', '提交价格欺诈投诉', NULL, '2024-05-16 09:00:00'),
            (5, 2, 'process', 'submitted', 'under_review', '开始处理价格欺诈问题', NULL, '2024-05-20 10:00:00'),
            (5, 2, 'approve_blocked', 'under_review', NULL, '补偿登记不完整: compensation_amount, compensation_reason', 'Compensation data incomplete, cannot approve', '2024-06-01 08:30:00'),
            (5, 1, 'update_handling', NULL, NULL, NULL, 'Updated complaint handling data during review', '2024-05-22 14:00:00'),
            (5, 3, 'archive_blocked', 'under_archive', NULL, '回访关闭不完整: visit_method, customer_satisfaction', 'Return visit data incomplete, cannot archive', '2024-06-15 10:00:00'),
            (6, 1, 'create', NULL, 'draft', NULL, NULL, '2024-07-01 09:00:00'),
            (6, 1, 'assign', NULL, 'draft', NULL, 'Auto-assigned to reviewer: 审核主管-李四 (ID:2)', '2024-07-01 09:00:01'),
            (6, 1, 'submit', 'draft', 'submitted', '提交配送超时投诉', NULL, '2024-07-02 10:00:00'),
            (6, 1, 'assign', 'submitted', NULL, NULL, 'Auto-assigned to reviewer: 审核主管-李四 (ID:2)', '2024-07-02 10:00:01'),
            (6, 2, 'process', 'submitted', 'under_review', '开始处理配送超时问题', NULL, '2024-07-05 09:00:00'),
            (6, 2, 'update_compensation', NULL, NULL, NULL, 'Updated compensation registration data', '2024-07-20 10:00:00'),
            (6, 2, 'approve', 'under_review', 'reviewed', '审核通过，补偿方案合理', NULL, '2024-07-22 11:00:00'),
            (6, 2, 'assign', 'reviewed', NULL, NULL, 'Auto-assigned to archiver: 复核负责人-王五 (ID:3)', '2024-07-22 11:00:01'),
            (6, 3, 'review', 'reviewed', 'under_archive', '复核通过，可以进行归档', NULL, '2024-08-15 09:00:00'),
            (6, 3, 'update_return_visit', NULL, NULL, NULL, 'Updated return visit closure data', '2024-08-20 14:00:00'),
            (6, 3, 'archive', 'under_archive', 'archived', '归档完成', NULL, '2024-09-15 16:00:00');
        ",
    )
    .expect("Failed to seed additional audit_trail");

    conn.execute_batch(
        "
        INSERT INTO attachments (complaint_id, uploader_id, file_name, file_path, file_type, file_size, category, created_at) VALUES
            (1, 1, '异物照片.jpg', 'data/uploads/异物照片.jpg', 'jpg', 256000, 'handling', '2024-01-15 11:00:00'),
            (1, 2, '赔偿协议.pdf', 'data/uploads/赔偿协议.pdf', 'pdf', 128000, 'compensation', '2024-01-25 10:00:00'),
            (1, 3, '回访录音.mp3', 'data/uploads/回访录音.mp3', 'mp3', 512000, 'visit', '2024-02-01 14:00:00'),
            (1, 1, '医药费收据.jpg', 'data/uploads/医药费收据.jpg', 'jpg', 180000, 'handling', '2024-01-16 09:30:00'),
            (2, 1, '监控截图.png', 'data/uploads/监控截图.png', 'png', 320000, 'handling', '2024-02-10 10:00:00'),
            (2, 2, '培训记录.pdf', 'data/uploads/培训记录.pdf', 'pdf', 96000, 'compensation', '2024-02-18 11:00:00'),
            (3, 1, '卫生检查照片1.jpg', 'data/uploads/卫生检查照片1.jpg', 'jpg', 290000, 'handling', '2024-03-01 12:30:00'),
            (3, 1, '卫生检查照片2.jpg', 'data/uploads/卫生检查照片2.jpg', 'jpg', 310000, 'handling', '2024-03-01 12:30:00'),
            (4, 1, '购买凭证.jpg', 'data/uploads/购买凭证.jpg', 'jpg', 150000, 'handling', '2024-04-05 09:00:00'),
            (4, 2, '退款申请表.pdf', 'data/uploads/退款申请表.pdf', 'pdf', 88000, 'compensation', '2024-04-10 11:00:00'),
            (5, 1, '价格标签照片.jpg', 'data/uploads/价格标签照片.jpg', 'jpg', 220000, 'handling', '2024-05-15 11:00:00'),
            (5, 1, '消费小票.jpg', 'data/uploads/消费小票.jpg', 'jpg', 175000, 'handling', '2024-05-15 11:30:00'),
            (5, 2, '差价赔偿凭证.pdf', 'data/uploads/差价赔偿凭证.pdf', 'pdf', 92000, 'compensation', '2024-05-25 10:30:00'),
            (6, 1, '配送超时截图.jpg', 'data/uploads/配送超时截图.jpg', 'jpg', 195000, 'handling', '2024-07-01 10:00:00'),
            (6, 2, '补偿审批单.pdf', 'data/uploads/补偿审批单.pdf', 'pdf', 110000, 'compensation', '2024-07-20 10:30:00'),
            (6, 3, '回访录音.mp3', 'data/uploads/回访录音_006.mp3', 'mp3', 480000, 'visit', '2024-08-20 14:30:00');
        ",
    )
    .expect("Failed to seed attachments");

    conn.execute_batch(
        "
        INSERT INTO import_batches (id, batch_no, operator_id, total_count, passed_count, failed_count, source_file, status, created_at) VALUES
            (1, 'BATCH-001', 1, 2, 2, 0, '客诉台账批次1.csv', 'confirmed', '2024-01-10 09:00:00'),
            (2, 'BATCH-002', 1, 2, 2, 0, '客诉台账批次2.csv', 'confirmed', '2024-02-28 14:00:00'),
            (3, 'BATCH-003', 1, 1, 1, 0, '客诉台账批次3.csv', 'pending', '2024-05-14 16:00:00'),
            (4, 'BATCH-004', 1, 1, 1, 0, '客诉台账批次4.csv', 'confirmed', '2024-06-30 14:00:00');
        ",
    )
    .expect("Failed to seed import_batches");
}

pub fn query_user_by_username(conn: &Connection, username: &str) -> Option<models::User> {
    let mut stmt = conn
        .prepare("SELECT id, username, password_hash, role, display_name, created_at FROM users WHERE username = ?1")
        .ok()?;
    stmt.query_row([username], |row| {
        Ok(models::User {
            id: row.get(0)?,
            username: row.get(1)?,
            password_hash: row.get(2)?,
            role: row.get(3)?,
            display_name: row.get(4)?,
            created_at: row.get(5)?,
        })
    })
    .ok()
}

pub fn query_user_by_id(conn: &Connection, id: i64) -> Option<models::User> {
    let mut stmt = conn
        .prepare("SELECT id, username, password_hash, role, display_name, created_at FROM users WHERE id = ?1")
        .ok()?;
    stmt.query_row([id], |row| {
        Ok(models::User {
            id: row.get(0)?,
            username: row.get(1)?,
            password_hash: row.get(2)?,
            role: row.get(3)?,
            display_name: row.get(4)?,
            created_at: row.get(5)?,
        })
    })
    .ok()
}

pub fn query_complaint_by_id(conn: &Connection, id: i64) -> Option<models::Complaint> {
    let mut stmt = conn
        .prepare("SELECT id, complaint_no, title, status, assignee_id, creator_id, deadline, batch_no, source, created_at, updated_at, CASE WHEN deadline IS NOT NULL AND deadline < date('now') AND status != 'archived' THEN 1 ELSE 0 END as is_overdue FROM complaints WHERE id = ?1")
        .ok()?;
    stmt.query_row([id], |row| {
        Ok(models::Complaint {
            id: row.get(0)?,
            complaint_no: row.get(1)?,
            title: row.get(2)?,
            status: row.get(3)?,
            assignee_id: row.get(4)?,
            creator_id: row.get(5)?,
            deadline: row.get(6)?,
            batch_no: row.get(7)?,
            source: row.get(8)?,
            created_at: row.get(9)?,
            updated_at: row.get(10)?,
            is_overdue: row.get::<_, i64>(11)? != 0,
        })
    })
    .ok()
}

pub fn query_handling_by_complaint_id(conn: &Connection, complaint_id: i64) -> Option<models::ComplaintHandling> {
    let mut stmt = conn
        .prepare("SELECT id, complaint_id, complaint_type, complaint_content, occurrence_date, store_name, product_name, customer_name, customer_contact, handling_opinion, created_at, updated_at FROM complaint_handling WHERE complaint_id = ?1")
        .ok()?;
    stmt.query_row([complaint_id], |row| {
        Ok(models::ComplaintHandling {
            id: row.get(0)?,
            complaint_id: row.get(1)?,
            complaint_type: row.get(2)?,
            complaint_content: row.get(3)?,
            occurrence_date: row.get(4)?,
            store_name: row.get(5)?,
            product_name: row.get(6)?,
            customer_name: row.get(7)?,
            customer_contact: row.get(8)?,
            handling_opinion: row.get(9)?,
            created_at: row.get(10)?,
            updated_at: row.get(11)?,
        })
    })
    .ok()
}

pub fn query_compensation_by_complaint_id(conn: &Connection, complaint_id: i64) -> Option<models::CompensationRegistration> {
    let mut stmt = conn
        .prepare("SELECT id, complaint_id, compensation_type, compensation_amount, compensation_reason, approval_status, verifier, verified_at, created_at, updated_at FROM compensation_registration WHERE complaint_id = ?1")
        .ok()?;
    stmt.query_row([complaint_id], |row| {
        Ok(models::CompensationRegistration {
            id: row.get(0)?,
            complaint_id: row.get(1)?,
            compensation_type: row.get(2)?,
            compensation_amount: row.get(3)?,
            compensation_reason: row.get(4)?,
            approval_status: row.get(5)?,
            verifier: row.get(6)?,
            verified_at: row.get(7)?,
            created_at: row.get(8)?,
            updated_at: row.get(9)?,
        })
    })
    .ok()
}

pub fn query_return_visit_by_complaint_id(conn: &Connection, complaint_id: i64) -> Option<models::ReturnVisitClosure> {
    let mut stmt = conn
        .prepare("SELECT id, complaint_id, visit_method, visit_result, customer_satisfaction, closure_evidence, visited_by, visited_at, created_at, updated_at FROM return_visit_closure WHERE complaint_id = ?1")
        .ok()?;
    stmt.query_row([complaint_id], |row| {
        Ok(models::ReturnVisitClosure {
            id: row.get(0)?,
            complaint_id: row.get(1)?,
            visit_method: row.get(2)?,
            visit_result: row.get(3)?,
            customer_satisfaction: row.get(4)?,
            closure_evidence: row.get(5)?,
            visited_by: row.get(6)?,
            visited_at: row.get(7)?,
            created_at: row.get(8)?,
            updated_at: row.get(9)?,
        })
    })
    .ok()
}

pub fn query_attachments_by_complaint_id(conn: &Connection, complaint_id: i64) -> Vec<models::Attachment> {
    let mut stmt = conn
        .prepare("SELECT id, complaint_id, uploader_id, file_name, file_path, file_type, file_size, category, created_at FROM attachments WHERE complaint_id = ?1")
        .unwrap();
    let rows = stmt
        .query_map([complaint_id], |row| {
            Ok(models::Attachment {
                id: row.get(0)?,
                complaint_id: row.get(1)?,
                uploader_id: row.get(2)?,
                file_name: row.get(3)?,
                file_path: row.get(4)?,
                file_type: row.get(5)?,
                file_size: row.get(6)?,
                category: row.get(7)?,
                created_at: row.get(8)?,
            })
        })
        .unwrap();
    rows.filter_map(|r| r.ok()).collect()
}

pub fn query_audit_trail_by_complaint_id(conn: &Connection, complaint_id: i64) -> Vec<models::AuditTrail> {
    let mut stmt = conn
        .prepare("SELECT id, complaint_id, operator_id, action, from_status, to_status, opinion, audit_note, created_at FROM audit_trail WHERE complaint_id = ?1 ORDER BY created_at ASC")
        .unwrap();
    let rows = stmt
        .query_map([complaint_id], |row| {
            Ok(models::AuditTrail {
                id: row.get(0)?,
                complaint_id: row.get(1)?,
                operator_id: row.get(2)?,
                action: row.get(3)?,
                from_status: row.get(4)?,
                to_status: row.get(5)?,
                opinion: row.get(6)?,
                audit_note: row.get(7)?,
                created_at: row.get(8)?,
            })
        })
        .unwrap();
    rows.filter_map(|r| r.ok()).collect()
}

pub fn insert_audit_trail(
    conn: &Connection,
    complaint_id: i64,
    operator_id: i64,
    action: &str,
    from_status: Option<&str>,
    to_status: Option<&str>,
    opinion: Option<&str>,
    audit_note: Option<&str>,
) {
    conn.execute(
        "INSERT INTO audit_trail (complaint_id, operator_id, action, from_status, to_status, opinion, audit_note) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        rusqlite::params![complaint_id, operator_id, action, from_status, to_status, opinion, audit_note],
    )
    .expect("Failed to insert audit_trail");
}

pub fn update_complaint_status(conn: &Connection, id: i64, status: &str) {
    conn.execute(
        "UPDATE complaints SET status = ?1, updated_at = datetime('now') WHERE id = ?2",
        rusqlite::params![status, id],
    )
    .expect("Failed to update complaint status");
}

pub fn query_first_user_by_role(conn: &Connection, role: &str) -> Option<models::User> {
    let mut stmt = conn
        .prepare("SELECT id, username, password_hash, role, display_name, created_at FROM users WHERE role = ?1 LIMIT 1")
        .ok()?;
    stmt.query_row([role], |row| {
        Ok(models::User {
            id: row.get(0)?,
            username: row.get(1)?,
            password_hash: row.get(2)?,
            role: row.get(3)?,
            display_name: row.get(4)?,
            created_at: row.get(5)?,
        })
    })
    .ok()
}

pub fn update_complaint_assignee(conn: &Connection, id: i64, assignee_id: i64) {
    conn.execute(
        "UPDATE complaints SET assignee_id = ?1, updated_at = datetime('now') WHERE id = ?2",
        rusqlite::params![assignee_id, id],
    )
    .expect("Failed to update complaint assignee");
}

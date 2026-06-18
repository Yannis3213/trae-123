use rusqlite::Connection;
use std::sync::Mutex;

pub type Db = Mutex<Connection>;

pub fn init_db() -> Db {
    let conn = Connection::open("b2b_arbitration.db").expect("Failed to open database");
    run_migrations(&conn);
    seed_data(&conn);
    Mutex::new(conn)
}

fn run_migrations(conn: &Connection) {
    conn.execute_batch(
        "
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            username TEXT NOT NULL UNIQUE,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL CHECK(role IN ('registrar','supervisor','reviewer')),
            display_name TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS arbitration_work_orders (
            id TEXT PRIMARY KEY,
            order_no TEXT NOT NULL UNIQUE,
            merchant_name TEXT NOT NULL,
            merchant_id TEXT NOT NULL,
            order_amount REAL NOT NULL DEFAULT 0,
            dispute_type TEXT NOT NULL,
            status TEXT NOT NULL CHECK(status IN ('pending_submit','returned','resubmitted')),
            current_handler_id TEXT NOT NULL,
            current_handler_role TEXT NOT NULL,
            stage TEXT NOT NULL CHECK(stage IN ('correction','processing','archiving')),
            after_sale_arbitration TEXT,
            evidence_collection TEXT,
            compensation_confirm TEXT,
            import_source TEXT,
            online_record TEXT,
            has_diff INTEGER NOT NULL DEFAULT 0,
            diff_fields TEXT,
            deadline TEXT,
            is_overdue INTEGER NOT NULL DEFAULT 0,
            missing_evidence INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS status_flow_log (
            id TEXT PRIMARY KEY,
            work_order_id TEXT NOT NULL,
            from_status TEXT NOT NULL,
            to_status TEXT NOT NULL,
            operator_id TEXT NOT NULL,
            operator_name TEXT NOT NULL,
            operator_role TEXT NOT NULL,
            remark TEXT,
            created_at TEXT NOT NULL,
            FOREIGN KEY (work_order_id) REFERENCES arbitration_work_orders(id)
        );

        CREATE TABLE IF NOT EXISTS audit_notes (
            id TEXT PRIMARY KEY,
            work_order_id TEXT NOT NULL,
            note_type TEXT NOT NULL,
            content TEXT NOT NULL,
            operator_id TEXT NOT NULL,
            operator_name TEXT NOT NULL,
            created_at TEXT NOT NULL,
            FOREIGN KEY (work_order_id) REFERENCES arbitration_work_orders(id)
        );

        CREATE TABLE IF NOT EXISTS version_control (
            id TEXT PRIMARY KEY,
            work_order_id TEXT NOT NULL,
            version INTEGER NOT NULL DEFAULT 1,
            snapshot TEXT NOT NULL,
            operator_id TEXT NOT NULL,
            created_at TEXT NOT NULL,
            FOREIGN KEY (work_order_id) REFERENCES arbitration_work_orders(id)
        );
        "
    ).expect("Failed to run migrations");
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
            ('u1', 'registrar1', 'password1', 'registrar', '张登记'),
            ('u2', 'supervisor1', 'password2', 'supervisor', '李审核'),
            ('u3', 'reviewer1', 'password3', 'reviewer', '王复核');

        INSERT INTO arbitration_work_orders (id, order_no, merchant_name, merchant_id, order_amount, dispute_type, status, current_handler_id, current_handler_role, stage, after_sale_arbitration, evidence_collection, compensation_confirm, import_source, online_record, has_diff, diff_fields, deadline, is_overdue, missing_evidence, created_at, updated_at) VALUES
            ('wo1', 'ARB-2026-001', '华东商贸有限公司', 'M1001', 58000.00, '质量纠纷', 'pending_submit', 'u1', 'registrar', 'correction', '退货仲裁申请', '合同+质检报告', '待确认', 'batch_import', 'online', 1, '[{\"field\":\"order_amount\",\"import_value\":58000.0,\"online_value\":55000.0},{\"field\":\"dispute_type\",\"import_value\":\"质量纠纷\",\"online_value\":\"合同纠纷\"}]', '2026-06-25', 0, 1, '2026-06-15T08:00:00Z', '2026-06-15T08:00:00Z'),
            ('wo2', 'ARB-2026-002', '南方供应链集团', 'M1002', 120000.00, '合同违约', 'returned', 'u1', 'registrar', 'correction', '违约仲裁申请', '合同扫描件', '已退回-缺证据', 'batch_import', 'online', 0, '[]', '2026-06-20', 1, 1, '2026-06-10T10:00:00Z', '2026-06-17T09:00:00Z'),
            ('wo3', 'ARB-2026-003', '北方贸易公司', 'M1003', 32000.00, '交付延迟', 'resubmitted', 'u2', 'supervisor', 'processing', '延迟交付仲裁', '物流单据+合同', '待确认', 'manual', 'online', 0, '[]', '2026-07-01', 0, 0, '2026-06-12T14:00:00Z', '2026-06-18T11:00:00Z'),
            ('wo4', 'ARB-2026-004', '西部采购中心', 'M1004', 76500.00, '价格争议', 'pending_submit', 'u1', 'registrar', 'correction', '价格仲裁申请', '报价单+发票', '待确认', 'batch_import', 'online', 1, '[{\"field\":\"merchant_name\",\"import_value\":\"西部采购中心\",\"online_value\":\"西部采购中心(分部)\"}]', '2026-06-28', 0, 0, '2026-06-16T09:00:00Z', '2026-06-16T09:00:00Z'),
            ('wo5', 'ARB-2026-005', '中部物流有限公司', 'M1005', 45000.00, '质量纠纷', 'returned', 'u1', 'registrar', 'correction', '退货仲裁', '质检报告', '已退回-材料不全', 'batch_import', 'online', 0, '[]', '2026-06-18', 1, 1, '2026-06-08T16:00:00Z', '2026-06-17T15:00:00Z'),
            ('wo6', 'ARB-2026-006', '东方电子科技', 'M1006', 200000.00, '合同违约', 'resubmitted', 'u3', 'reviewer', 'archiving', '违约仲裁', '合同+付款凭证+沟通记录', '已确认赔付', 'manual', 'online', 0, '[]', '2026-07-15', 0, 0, '2026-05-20T08:00:00Z', '2026-06-19T10:00:00Z'),
            ('wo7', 'ARB-2026-007', '南方供应链集团', 'M1002', 88000.00, '交付延迟', 'pending_submit', 'u2', 'supervisor', 'processing', '延迟交付仲裁', '物流记录+合同', '待确认', 'batch_import', 'online', 1, '[{\"field\":\"order_amount\",\"import_value\":88000.0,\"online_value\":85000.0}]', '2026-06-30', 0, 0, '2026-06-14T12:00:00Z', '2026-06-14T12:00:00Z');

        INSERT INTO status_flow_log (id, work_order_id, from_status, to_status, operator_id, operator_name, operator_role, remark, created_at) VALUES
            ('fl1', 'wo1', '', 'pending_submit', 'u1', '张登记', 'registrar', '创建仲裁工单', '2026-06-15T08:00:00Z'),
            ('fl2', 'wo2', 'pending_submit', 'returned', 'u2', '李审核', 'supervisor', '证据不足，退回补正', '2026-06-17T09:00:00Z'),
            ('fl3', 'wo3', 'pending_submit', 'returned', 'u2', '李审核', 'supervisor', '材料不完整，退回补正', '2026-06-14T10:00:00Z'),
            ('fl4', 'wo3', 'returned', 'resubmitted', 'u1', '张登记', 'registrar', '补充证据后重新提交', '2026-06-18T11:00:00Z'),
            ('fl5', 'wo5', 'pending_submit', 'returned', 'u2', '李审核', 'supervisor', '逾期未补正，退回', '2026-06-17T15:00:00Z'),
            ('fl6', 'wo6', 'pending_submit', 'returned', 'u2', '李审核', 'supervisor', '初始退回', '2026-05-25T10:00:00Z'),
            ('fl7', 'wo6', 'returned', 'resubmitted', 'u1', '张登记', 'registrar', '补正后重新提交', '2026-05-28T09:00:00Z'),
            ('fl8', 'wo6', 'resubmitted', 'resubmitted', 'u3', '王复核', 'reviewer', '复核通过，进入归档', '2026-06-19T10:00:00Z');

        INSERT INTO audit_notes (id, work_order_id, note_type, content, operator_id, operator_name, created_at) VALUES
            ('an1', 'wo1', 'status_change', '工单创建，状态：待提交', 'u1', '张登记', '2026-06-15T08:00:00Z'),
            ('an2', 'wo2', 'return_note', '退回原因：缺少合同原件扫描件', 'u2', '李审核', '2026-06-17T09:00:00Z'),
            ('an3', 'wo2', 'overdue_warning', '工单已逾期，截止日期2026-06-20', 'system', '系统', '2026-06-21T00:00:00Z'),
            ('an4', 'wo3', 'resubmit_note', '已补充物流单据和合同补充协议', 'u1', '张登记', '2026-06-18T11:00:00Z'),
            ('an5', 'wo5', 'return_note', '退回原因：质检报告不完整，缺少签章', 'u2', '李审核', '2026-06-17T15:00:00Z'),
            ('an6', 'wo5', 'missing_evidence', '缺失证据：质检报告签章页', 'system', '系统', '2026-06-17T15:00:00Z'),
            ('an7', 'wo6', 'resubmit_note', '补充全部材料后重新提交', 'u1', '张登记', '2026-05-28T09:00:00Z'),
            ('an8', 'wo6', 'archive_note', '归档确认，赔付金额200000元', 'u3', '王复核', '2026-06-19T10:00:00Z');

        INSERT INTO version_control (id, work_order_id, version, snapshot, operator_id, created_at) VALUES
            ('vc1', 'wo1', 1, '{\"status\":\"pending_submit\",\"stage\":\"correction\",\"handler\":\"u1\"}', 'u1', '2026-06-15T08:00:00Z'),
            ('vc2', 'wo2', 1, '{\"status\":\"pending_submit\",\"stage\":\"correction\",\"handler\":\"u1\"}', 'u1', '2026-06-10T10:00:00Z'),
            ('vc3', 'wo2', 2, '{\"status\":\"returned\",\"stage\":\"correction\",\"handler\":\"u1\"}', 'u2', '2026-06-17T09:00:00Z'),
            ('vc4', 'wo3', 1, '{\"status\":\"pending_submit\",\"stage\":\"correction\",\"handler\":\"u1\"}', 'u1', '2026-06-12T14:00:00Z'),
            ('vc5', 'wo3', 2, '{\"status\":\"returned\",\"stage\":\"correction\",\"handler\":\"u1\"}', 'u2', '2026-06-14T10:00:00Z'),
            ('vc6', 'wo3', 3, '{\"status\":\"resubmitted\",\"stage\":\"processing\",\"handler\":\"u2\"}', 'u1', '2026-06-18T11:00:00Z'),
            ('vc7', 'wo6', 1, '{\"status\":\"pending_submit\",\"stage\":\"correction\",\"handler\":\"u1\"}', 'u1', '2026-05-20T08:00:00Z'),
            ('vc8', 'wo6', 2, '{\"status\":\"returned\",\"stage\":\"correction\",\"handler\":\"u1\"}', 'u2', '2026-05-25T10:00:00Z'),
            ('vc9', 'wo6', 3, '{\"status\":\"resubmitted\",\"stage\":\"processing\",\"handler\":\"u2\"}', 'u1', '2026-05-28T09:00:00Z'),
            ('vc10','wo6', 4, '{\"status\":\"resubmitted\",\"stage\":\"archiving\",\"handler\":\"u3\"}', 'u3', '2026-06-19T10:00:00Z');
        "
    ).expect("Failed to seed data");
}

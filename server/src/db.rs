use rusqlite::Connection;
use std::sync::Mutex;

pub type Db = Mutex<Connection>;

pub fn init_db() -> Db {
    let conn = Connection::open("b2b_arbitration.db").expect("Failed to open database");
    run_migrations(&conn);
    seed_data(&conn);
    Mutex::new(conn)
}

fn migrate_work_orders_table(conn: &Connection) {
    let table_exists: bool = conn
        .query_row(
            "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='arbitration_work_orders'",
            [],
            |row| row.get::<_, i32>(0).map(|c| c > 0),
        )
        .unwrap_or(false);

    if !table_exists {
        return;
    }

    let sql: Result<String, _> = conn.query_row(
        "SELECT sql FROM sqlite_master WHERE type='table' AND name='arbitration_work_orders'",
        [],
        |row| row.get(0),
    );

    if let Ok(create_sql) = sql {
        if create_sql.contains("'approved'") && create_sql.contains("'archived'") {
            return;
        }
    }

    conn.execute_batch(
        "
        PRAGMA foreign_keys = OFF;

        CREATE TABLE IF NOT EXISTS arbitration_work_orders_new (
            id TEXT PRIMARY KEY,
            order_no TEXT NOT NULL UNIQUE,
            merchant_name TEXT NOT NULL,
            merchant_id TEXT NOT NULL,
            order_amount REAL NOT NULL DEFAULT 0,
            dispute_type TEXT NOT NULL,
            status TEXT NOT NULL CHECK(status IN ('pending_submit','returned','resubmitted','approved','archived')),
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

        INSERT OR IGNORE INTO arbitration_work_orders_new
        SELECT * FROM arbitration_work_orders;

        DROP TABLE IF EXISTS arbitration_work_orders;

        ALTER TABLE arbitration_work_orders_new RENAME TO arbitration_work_orders;

        PRAGMA foreign_keys = ON;
        ",
    )
    .expect("Failed to migrate work orders table");
}

fn run_migrations(conn: &Connection) {
    migrate_work_orders_table(conn);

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
            status TEXT NOT NULL CHECK(status IN ('pending_submit','returned','resubmitted','approved','archived')),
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
    conn.execute_batch(
        "
        INSERT OR IGNORE INTO users (id, username, password_hash, role, display_name) VALUES
            ('u1', 'registrar1', 'password1', 'registrar', '张登记'),
            ('u2', 'supervisor1', 'password2', 'supervisor', '李审核'),
            ('u3', 'reviewer1', 'password3', 'reviewer', '王复核');

        INSERT OR IGNORE INTO arbitration_work_orders (id, order_no, merchant_name, merchant_id, order_amount, dispute_type, status, current_handler_id, current_handler_role, stage, after_sale_arbitration, evidence_collection, compensation_confirm, import_source, online_record, has_diff, diff_fields, deadline, is_overdue, missing_evidence, created_at, updated_at) VALUES
            ('wo1', 'ARB-2026-001', '华东商贸有限公司', 'M1001', 58000.00, '质量纠纷', 'pending_submit', 'u2', 'supervisor', 'processing', '退货仲裁申请', '合同+质检报告', '待确认', 'batch_import', 'online', 1, '[{\"field\":\"order_amount\",\"import_value\":58000.0,\"online_value\":55000.0},{\"field\":\"dispute_type\",\"import_value\":\"质量纠纷\",\"online_value\":\"合同纠纷\"}]', '2026-06-25', 0, 1, '2026-06-15T08:00:00Z', '2026-06-15T08:00:00Z'),
            ('wo2', 'ARB-2026-002', '南方供应链集团', 'M1002', 120000.00, '合同违约', 'returned', 'u1', 'registrar', 'correction', '违约仲裁申请', '合同扫描件', '已退回-缺证据', 'batch_import', 'online', 0, '[]', '2026-06-20', 1, 1, '2026-06-10T10:00:00Z', '2026-06-17T09:00:00Z'),
            ('wo3', 'ARB-2026-003', '北方贸易公司', 'M1003', 32000.00, '交付延迟', 'resubmitted', 'u2', 'supervisor', 'processing', '延迟交付仲裁', '物流单据+合同', '待确认', 'manual', 'online', 0, '[]', '2026-07-01', 0, 0, '2026-06-12T14:00:00Z', '2026-06-18T11:00:00Z'),
            ('wo4', 'ARB-2026-004', '西部采购中心', 'M1004', 76500.00, '价格争议', 'pending_submit', 'u2', 'supervisor', 'processing', '价格仲裁申请', '报价单+发票', '待确认', 'batch_import', 'online', 1, '[{\"field\":\"merchant_name\",\"import_value\":\"西部采购中心\",\"online_value\":\"西部采购中心(分部)\"}]', '2026-06-28', 0, 0, '2026-06-16T09:00:00Z', '2026-06-16T09:00:00Z'),
            ('wo5', 'ARB-2026-005', '中部物流有限公司', 'M1005', 45000.00, '质量纠纷', 'returned', 'u1', 'registrar', 'correction', '退货仲裁', '质检报告', '已退回-材料不全', 'batch_import', 'online', 0, '[]', '2026-06-18', 1, 1, '2026-06-08T16:00:00Z', '2026-06-17T15:00:00Z'),
            ('wo6', 'ARB-2026-006', '东方电子科技', 'M1006', 200000.00, '合同违约', 'approved', 'u3', 'reviewer', 'archiving', '违约仲裁', '合同+付款凭证+沟通记录', '已确认赔付', 'manual', 'online', 0, '[]', '2026-07-15', 0, 0, '2026-05-20T08:00:00Z', '2026-06-19T10:00:00Z'),
            ('wo7', 'ARB-2026-007', '南方供应链集团', 'M1002', 88000.00, '交付延迟', 'pending_submit', 'u2', 'supervisor', 'processing', '延迟交付仲裁', '物流记录+合同', '待确认', 'batch_import', 'online', 1, '[{\"field\":\"order_amount\",\"import_value\":88000.0,\"online_value\":85000.0}]', '2026-06-30', 0, 0, '2026-06-14T12:00:00Z', '2026-06-14T12:00:00Z'),
            ('wo8', 'ARB-2026-008', '北部商贸集团', 'M1008', 156000.00, '质量纠纷', 'approved', 'u3', 'reviewer', 'archiving', '质量问题仲裁书', '质检报告+合同+沟通记录', '已确认赔付156000元', 'manual', 'online', 0, '[]', '2026-07-10', 0, 0, '2026-05-25T09:00:00Z', '2026-06-15T16:00:00Z'),
            ('wo9', 'ARB-2026-009', '海滨水产有限公司', 'M1009', 78000.00, '交付延迟', 'archived', 'u3', 'reviewer', 'archiving', '延迟交付赔付', '物流单据+合同+赔付凭证', '已赔付78000元', 'batch_import', 'online', 0, '[]', '2026-06-15', 0, 0, '2026-05-10T10:00:00Z', '2026-06-10T14:00:00Z');

        INSERT OR IGNORE INTO status_flow_log (id, work_order_id, from_status, to_status, operator_id, operator_name, operator_role, remark, created_at) VALUES
            ('fl1', 'wo1', '', 'pending_submit', 'u1', '张登记', 'registrar', '创建仲裁工单', '2026-06-15T07:30:00Z'),
            ('fl1a', 'wo1', 'pending_submit', 'pending_submit', 'u1', '张登记', 'registrar', '提交主管审核', '2026-06-15T08:00:00Z'),
            ('fl2', 'wo2', 'pending_submit', 'returned', 'u2', '李审核', 'supervisor', '证据不足，退回补正', '2026-06-17T09:00:00Z'),
            ('fl3', 'wo3', 'pending_submit', 'returned', 'u2', '李审核', 'supervisor', '材料不完整，退回补正', '2026-06-14T10:00:00Z'),
            ('fl4', 'wo3', 'returned', 'resubmitted', 'u1', '张登记', 'registrar', '补充证据后重新提交', '2026-06-18T11:00:00Z'),
            ('fl5', 'wo5', 'pending_submit', 'returned', 'u2', '李审核', 'supervisor', '逾期未补正，退回', '2026-06-17T15:00:00Z'),
            ('fl5a', 'wo4', '', 'pending_submit', 'u1', '张登记', 'registrar', '创建仲裁工单', '2026-06-16T08:30:00Z'),
            ('fl5b', 'wo4', 'pending_submit', 'pending_submit', 'u1', '张登记', 'registrar', '提交主管审核', '2026-06-16T09:00:00Z'),
            ('fl6', 'wo6', 'pending_submit', 'returned', 'u2', '李审核', 'supervisor', '初始退回', '2026-05-25T10:00:00Z'),
            ('fl7', 'wo6', 'returned', 'resubmitted', 'u1', '张登记', 'registrar', '补正后重新提交', '2026-05-28T09:00:00Z'),
            ('fl8', 'wo6', 'resubmitted', 'approved', 'u2', '李审核', 'supervisor', '审核通过，证据充分', '2026-06-19T10:00:00Z'),
            ('fl9', 'wo8', 'pending_submit', 'returned', 'u2', '李审核', 'supervisor', '材料需补充', '2026-05-28T10:00:00Z'),
            ('fl10', 'wo8', 'returned', 'resubmitted', 'u1', '张登记', 'registrar', '补充质检报告后提交', '2026-06-05T14:00:00Z'),
            ('fl11', 'wo8', 'resubmitted', 'approved', 'u2', '李审核', 'supervisor', '审核通过，证据充分', '2026-06-10T11:00:00Z'),
            ('fl12', 'wo9', 'pending_submit', 'returned', 'u2', '李审核', 'supervisor', '物流单据不完整', '2026-05-15T10:00:00Z'),
            ('fl13', 'wo9', 'returned', 'resubmitted', 'u1', '张登记', 'registrar', '补充完整物流单据', '2026-05-20T15:00:00Z'),
            ('fl14', 'wo9', 'resubmitted', 'approved', 'u2', '李审核', 'supervisor', '审核通过', '2026-06-01T09:00:00Z'),
            ('fl15', 'wo9', 'approved', 'archived', 'u3', '王复核', 'reviewer', '复核通过，归档完成', '2026-06-10T14:00:00Z'),
            ('fl16', 'wo7', '', 'pending_submit', 'u1', '张登记', 'registrar', '创建仲裁工单', '2026-06-14T11:00:00Z'),
            ('fl17', 'wo7', 'pending_submit', 'pending_submit', 'u1', '张登记', 'registrar', '提交主管审核', '2026-06-14T12:00:00Z');

        INSERT OR IGNORE INTO audit_notes (id, work_order_id, note_type, content, operator_id, operator_name, created_at) VALUES
            ('an1', 'wo1', 'status_change', '工单创建，状态：待提交', 'u1', '张登记', '2026-06-15T07:30:00Z'),
            ('an1a', 'wo1', 'stage_change', '阶段变更：补正 -> 办理，提交主管审核', 'u1', '张登记', '2026-06-15T08:00:00Z'),
            ('an2', 'wo2', 'return_note', '退回原因：缺少合同原件扫描件', 'u2', '李审核', '2026-06-17T09:00:00Z'),
            ('an3', 'wo2', 'overdue_warning', '工单已逾期，截止日期2026-06-20', 'system', '系统', '2026-06-21T00:00:00Z'),
            ('an4', 'wo3', 'resubmit_note', '已补充物流单据和合同补充协议', 'u1', '张登记', '2026-06-18T11:00:00Z'),
            ('an5', 'wo5', 'return_note', '退回原因：质检报告不完整，缺少签章', 'u2', '李审核', '2026-06-17T15:00:00Z'),
            ('an6', 'wo5', 'missing_evidence', '缺失证据：质检报告签章页', 'system', '系统', '2026-06-17T15:00:00Z'),
            ('an7', 'wo6', 'resubmit_note', '补充全部材料后重新提交', 'u1', '张登记', '2026-05-28T09:00:00Z'),
            ('an8', 'wo6', 'approve_note', '审核通过：合同违约事实成立，同意赔付200000元', 'u2', '李审核', '2026-06-19T10:00:00Z'),
            ('an8a', 'wo6', 'stage_change', '阶段变更：办理 -> 归档', 'u2', '李审核', '2026-06-19T10:00:00Z'),
            ('an9', 'wo8', 'approve_note', '审核通过：证据充分，事实清楚，同意赔付156000元', 'u2', '李审核', '2026-06-10T11:00:00Z'),
            ('an10', 'wo8', 'stage_change', '阶段变更：办理 -> 归档', 'u2', '李审核', '2026-06-10T11:00:00Z'),
            ('an11', 'wo9', 'approve_note', '审核通过：延迟交付事实成立，赔付78000元', 'u2', '李审核', '2026-06-01T09:00:00Z'),
            ('an12', 'wo9', 'archive_note', '归档完成：赔付已到账，流程结束', 'u3', '王复核', '2026-06-10T14:00:00Z'),
            ('an13', 'wo4', 'status_change', '工单创建，状态：待提交', 'u1', '张登记', '2026-06-16T08:30:00Z'),
            ('an14', 'wo4', 'stage_change', '阶段变更：补正 -> 办理，提交主管审核', 'u1', '张登记', '2026-06-16T09:00:00Z'),
            ('an15', 'wo7', 'status_change', '工单创建，状态：待提交', 'u1', '张登记', '2026-06-14T11:00:00Z'),
            ('an16', 'wo7', 'stage_change', '阶段变更：补正 -> 办理，提交主管审核', 'u1', '张登记', '2026-06-14T12:00:00Z');

        INSERT OR IGNORE INTO version_control (id, work_order_id, version, snapshot, operator_id, created_at) VALUES
            ('vc1', 'wo1', 1, '{\"status\":\"pending_submit\",\"stage\":\"correction\",\"handler\":\"u1\"}', 'u1', '2026-06-15T07:30:00Z'),
            ('vc1a','wo1', 2, '{\"status\":\"pending_submit\",\"stage\":\"processing\",\"handler\":\"u2\"}', 'u1', '2026-06-15T08:00:00Z'),
            ('vc2', 'wo2', 1, '{\"status\":\"pending_submit\",\"stage\":\"correction\",\"handler\":\"u1\"}', 'u1', '2026-06-10T10:00:00Z'),
            ('vc3', 'wo2', 2, '{\"status\":\"returned\",\"stage\":\"correction\",\"handler\":\"u1\"}', 'u2', '2026-06-17T09:00:00Z'),
            ('vc4', 'wo3', 1, '{\"status\":\"pending_submit\",\"stage\":\"correction\",\"handler\":\"u1\"}', 'u1', '2026-06-12T14:00:00Z'),
            ('vc5', 'wo3', 2, '{\"status\":\"returned\",\"stage\":\"correction\",\"handler\":\"u1\"}', 'u2', '2026-06-14T10:00:00Z'),
            ('vc6', 'wo3', 3, '{\"status\":\"resubmitted\",\"stage\":\"processing\",\"handler\":\"u2\"}', 'u1', '2026-06-18T11:00:00Z'),
            ('vc20','wo4', 1, '{\"status\":\"pending_submit\",\"stage\":\"correction\",\"handler\":\"u1\"}', 'u1', '2026-06-16T08:30:00Z'),
            ('vc21','wo4', 2, '{\"status\":\"pending_submit\",\"stage\":\"processing\",\"handler\":\"u2\"}', 'u1', '2026-06-16T09:00:00Z'),
            ('vc7', 'wo6', 1, '{\"status\":\"pending_submit\",\"stage\":\"correction\",\"handler\":\"u1\"}', 'u1', '2026-05-20T08:00:00Z'),
            ('vc8', 'wo6', 2, '{\"status\":\"returned\",\"stage\":\"correction\",\"handler\":\"u1\"}', 'u2', '2026-05-25T10:00:00Z'),
            ('vc9', 'wo6', 3, '{\"status\":\"resubmitted\",\"stage\":\"processing\",\"handler\":\"u2\"}', 'u1', '2026-05-28T09:00:00Z'),
            ('vc10','wo6', 4, '{\"status\":\"approved\",\"stage\":\"archiving\",\"handler\":\"u3\"}', 'u2', '2026-06-19T10:00:00Z'),
            ('vc11','wo8', 1, '{\"status\":\"pending_submit\",\"stage\":\"correction\",\"handler\":\"u1\"}', 'u1', '2026-05-25T09:00:00Z'),
            ('vc12','wo8', 2, '{\"status\":\"returned\",\"stage\":\"correction\",\"handler\":\"u1\"}', 'u2', '2026-05-28T10:00:00Z'),
            ('vc13','wo8', 3, '{\"status\":\"resubmitted\",\"stage\":\"processing\",\"handler\":\"u2\"}', 'u1', '2026-06-05T14:00:00Z'),
            ('vc14','wo8', 4, '{\"status\":\"approved\",\"stage\":\"archiving\",\"handler\":\"u3\"}', 'u2', '2026-06-10T11:00:00Z'),
            ('vc15','wo9', 1, '{\"status\":\"pending_submit\",\"stage\":\"correction\",\"handler\":\"u1\"}', 'u1', '2026-05-10T10:00:00Z'),
            ('vc16','wo9', 2, '{\"status\":\"returned\",\"stage\":\"correction\",\"handler\":\"u1\"}', 'u2', '2026-05-15T10:00:00Z'),
            ('vc17','wo9', 3, '{\"status\":\"resubmitted\",\"stage\":\"processing\",\"handler\":\"u2\"}', 'u1', '2026-05-20T15:00:00Z'),
            ('vc18','wo9', 4, '{\"status\":\"approved\",\"stage\":\"archiving\",\"handler\":\"u3\"}', 'u2', '2026-06-01T09:00:00Z'),
            ('vc19','wo9', 5, '{\"status\":\"archived\",\"stage\":\"archiving\",\"handler\":\"u3\"}', 'u3', '2026-06-10T14:00:00Z'),
            ('vc22','wo7', 1, '{\"status\":\"pending_submit\",\"stage\":\"correction\",\"handler\":\"u1\"}', 'u1', '2026-06-14T11:00:00Z'),
            ('vc23','wo7', 2, '{\"status\":\"pending_submit\",\"stage\":\"processing\",\"handler\":\"u2\"}', 'u1', '2026-06-14T12:00:00Z');
        "
    ).expect("Failed to seed data");
}

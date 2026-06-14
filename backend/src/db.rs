use rusqlite::{params, Connection, OptionalExtension};
use std::sync::Mutex;
use chrono::{Duration, Local, NaiveDateTime};
use crate::models::*;
use crate::errors::AppError;

pub struct AppState {
    pub db: Mutex<Connection>,
}

impl AppState {
    pub fn new(conn: Connection) -> Self {
        AppState {
            db: Mutex::new(conn),
        }
    }
}

pub fn init_database(db_path: &str) -> Result<Connection, AppError> {
    let conn = Connection::open(db_path)?;
    create_tables(&conn)?;
    migrate_audit_note_id(&conn)?;
    if is_database_empty(&conn)? {
        seed_demo_data(&conn)?;
    }
    Ok(conn)
}

fn is_database_empty(conn: &Connection) -> Result<bool, AppError> {
    let count: i64 = conn.query_row("SELECT COUNT(*) FROM users", [], |row| row.get(0))?;
    Ok(count == 0)
}

fn create_tables(conn: &Connection) -> Result<(), AppError> {
    conn.execute_batch(
        "
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT NOT NULL UNIQUE,
            password TEXT NOT NULL,
            role TEXT NOT NULL,
            name TEXT NOT NULL,
            created_at DATETIME NOT NULL
        );

        CREATE TABLE IF NOT EXISTS return_orders (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            order_no TEXT NOT NULL UNIQUE,
            customer_name TEXT NOT NULL,
            product_name TEXT NOT NULL,
            amount REAL NOT NULL,
            priority TEXT NOT NULL,
            status TEXT NOT NULL,
            current_handler TEXT NOT NULL,
            assignee TEXT,
            due_time DATETIME NOT NULL,
            return_application INTEGER NOT NULL DEFAULT 0,
            quality_inspection INTEGER NOT NULL DEFAULT 0,
            refund_confirmation INTEGER NOT NULL DEFAULT 0,
            return_reason TEXT,
            processing_result TEXT,
            exception_tag TEXT,
            version INTEGER NOT NULL DEFAULT 1,
            created_at DATETIME NOT NULL,
            updated_at DATETIME NOT NULL
        );

        CREATE TABLE IF NOT EXISTS attachments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            order_id INTEGER NOT NULL,
            file_name TEXT NOT NULL,
            file_url TEXT NOT NULL,
            uploaded_by TEXT NOT NULL,
            uploaded_at DATETIME NOT NULL,
            FOREIGN KEY (order_id) REFERENCES return_orders(id)
        );

        CREATE TABLE IF NOT EXISTS processing_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            order_id INTEGER NOT NULL,
            operator TEXT NOT NULL,
            action TEXT NOT NULL,
            from_status TEXT,
            to_status TEXT,
            remark TEXT,
            audit_note_id INTEGER,
            created_at DATETIME NOT NULL,
            FOREIGN KEY (order_id) REFERENCES return_orders(id),
            FOREIGN KEY (audit_note_id) REFERENCES audit_notes(id)
        );

        CREATE TABLE IF NOT EXISTS audit_notes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            order_id INTEGER NOT NULL,
            operator TEXT NOT NULL,
            content TEXT NOT NULL,
            created_at DATETIME NOT NULL,
            FOREIGN KEY (order_id) REFERENCES return_orders(id)
        );

        CREATE TABLE IF NOT EXISTS exception_reasons (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            order_id INTEGER NOT NULL,
            reason_type TEXT NOT NULL,
            description TEXT NOT NULL,
            reported_by TEXT NOT NULL,
            created_at DATETIME NOT NULL,
            FOREIGN KEY (order_id) REFERENCES return_orders(id)
        );
        "
    )?;
    Ok(())
}

fn migrate_audit_note_id(conn: &Connection) -> Result<(), AppError> {
    let col_exists: bool = conn.query_row(
        "SELECT COUNT(*) FROM pragma_table_info('processing_logs') WHERE name = 'audit_note_id'",
        [],
        |row| row.get::<_, i64>(0).map(|c| c > 0),
    ).unwrap_or(false);
    if !col_exists {
        conn.execute_batch(
            "ALTER TABLE processing_logs ADD COLUMN audit_note_id INTEGER;
             CREATE INDEX IF NOT EXISTS idx_logs_audit_note ON processing_logs(audit_note_id);",
        ).ok();
    }
    Ok(())
}

fn seed_demo_data(conn: &Connection) -> Result<(), AppError> {
    let now = Local::now().naive_local();

    let users = [
        ("ops", "123456", "operations", "运营专员-张小明"),
        ("wh", "123456", "warehouse", "仓配主管-李大海"),
        ("shop", "123456", "shop_owner", "店铺负责人-王美丽"),
    ];
    for (username, password, role, name) in &users {
        conn.execute(
            "INSERT INTO users (username, password, role, name, created_at) VALUES (?1, ?2, ?3, ?4, ?5)",
            params![username, password, role, name, now],
        )?;
    }

    let orders = [
        (
            "RT20260601001", "客户A", "蓝牙耳机Pro", 299.0, "high",
            "pending_assign", "operations", None, now + Duration::days(2),
            true, false, false,
            Some("商品有杂音，要求退货"), None, None
        ),
        (
            "RT20260601002", "客户B", "智能手表", 899.0, "high",
            "assigned", "warehouse", Some("李大海"), now + Duration::days(1),
            true, true, false,
            Some("屏幕划痕"), None, None
        ),
        (
            "RT20260601003", "客户C", "无线充电器", 159.0, "medium",
            "visited", "shop_owner", Some("王美丽"), now - Duration::hours(12),
            true, true, true,
            Some("充电速度慢"), Some("已同意退款，原路退回"), None
        ),
        (
            "RT20260601004", "客户D", "充电宝20000mAh", 199.0, "low",
            "pending_assign", "operations", None, now - Duration::days(1),
            false, false, false,
            Some("容量虚标"), None, Some("逾期未处理")
        ),
        (
            "RT20260601005", "客户E", "手机壳套装", 89.0, "medium",
            "assigned", "warehouse", Some("李大海"), now - Duration::hours(6),
            true, false, false,
            Some("尺寸不符"), None, Some("临期警告")
        ),
        (
            "RT20260601006", "客户F", "数据线套装", 49.0, "high",
            "pending_assign", "operations", None, now + Duration::hours(20),
            true, false, false,
            Some("接口接触不良"), None, Some("临期警告")
        ),
        (
            "RT20260601007", "客户G", "平板支架", 129.0, "low",
            "visited", "shop_owner", Some("王美丽"), now + Duration::days(5),
            true, true, true,
            Some("材质与描述不符"), Some("补偿50%货款"), None
        ),
        (
            "RT20260601008", "客户H", "收纳包", 69.0, "medium",
            "assigned", "warehouse", Some("李大海"), now - Duration::days(2),
            true, false, false,
            Some("拉链损坏"), None, Some("严重逾期")
        ),
        (
            "RT20260601009", "客户I", "蓝牙音箱", 459.0, "high",
            "pending_assign", "operations", None, now + Duration::days(3),
            true, false, false,
            Some("音质与描述不符"), None, Some("退回补正")
        ),
        (
            "RT20260601010", "客户J", "无线鼠标", 129.0, "medium",
            "visited", "shop_owner", Some("王美丽"), now + Duration::days(1),
            true, true, false,
            Some("滚轮失灵"), Some("待最终确认退款"), Some("状态冲突")
        ),
    ];

    for (order_no, customer_name, product_name, amount, priority,
         status, current_handler, assignee, due_time,
         return_application, quality_inspection, refund_confirmation,
         return_reason, processing_result, exception_tag) in &orders
    {
        conn.execute(
            "INSERT INTO return_orders (
                order_no, customer_name, product_name, amount, priority,
                status, current_handler, assignee, due_time,
                return_application, quality_inspection, refund_confirmation,
                return_reason, processing_result, exception_tag,
                version, created_at, updated_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, 1, ?16, ?16)",
            params![
                order_no, customer_name, product_name, amount, priority,
                status, current_handler, assignee, due_time,
                if *return_application { 1 } else { 0 },
                if *quality_inspection { 1 } else { 0 },
                if *refund_confirmation { 1 } else { 0 },
                return_reason, processing_result, exception_tag,
                now
            ],
        )?;
    }

    let attachments = [
        (1, "退货申请单.jpg", "/uploads/1/app_form.jpg", "ops"),
        (2, "退货申请单.jpg", "/uploads/2/app_form.jpg", "ops"),
        (2, "质检报告.pdf", "/uploads/2/inspection.pdf", "wh"),
        (3, "退货申请单.jpg", "/uploads/3/app_form.jpg", "ops"),
        (3, "质检报告.pdf", "/uploads/3/inspection.pdf", "wh"),
        (3, "退款确认单.pdf", "/uploads/3/refund.pdf", "shop"),
        (5, "退货申请单.jpg", "/uploads/5/app_form.jpg", "ops"),
        (6, "退货申请单.jpg", "/uploads/6/app_form.jpg", "ops"),
        (7, "退货申请单.jpg", "/uploads/7/app_form.jpg", "ops"),
        (7, "质检报告.pdf", "/uploads/7/inspection.pdf", "wh"),
        (7, "退款确认单.pdf", "/uploads/7/refund.pdf", "shop"),
        (8, "退货申请单.jpg", "/uploads/8/app_form.jpg", "ops"),
        (9, "退货申请单.jpg", "/uploads/9/app_form.jpg", "ops"),
        (10, "退货申请单.jpg", "/uploads/10/app_form.jpg", "ops"),
        (10, "质检报告.pdf", "/uploads/10/inspection.pdf", "wh"),
    ];
    for (order_id, file_name, file_url, uploaded_by) in &attachments {
        conn.execute(
            "INSERT INTO attachments (order_id, file_name, file_url, uploaded_by, uploaded_at) VALUES (?1, ?2, ?3, ?4, ?5)",
            params![order_id, file_name, file_url, uploaded_by, now],
        )?;
    }

    let logs = [
        (1, "张小明", "创建退货单", None, Some("pending_assign"), Some("客户提交退货申请")),
        (2, "张小明", "创建退货单", None, Some("pending_assign"), Some("客户提交退货申请")),
        (2, "张小明", "分派给仓配", Some("pending_assign"), Some("assigned"), Some("转仓配主管处理")),
        (3, "张小明", "创建退货单", None, Some("pending_assign"), Some("客户提交退货申请")),
        (3, "张小明", "分派给仓配", Some("pending_assign"), Some("assigned"), Some("转仓配主管处理")),
        (3, "李大海", "质检完成", Some("assigned"), Some("visited"), Some("质检通过，转交店铺负责人")),
        (3, "王美丽", "处理完成", Some("visited"), Some("visited"), Some("已同意退款")),
        (4, "张小明", "创建退货单", None, Some("pending_assign"), Some("客户提交退货申请，材料不齐")),
        (5, "张小明", "创建退货单", None, Some("pending_assign"), Some("客户提交退货申请")),
        (5, "张小明", "分派给仓配", Some("pending_assign"), Some("assigned"), Some("转仓配主管处理")),
        (6, "张小明", "创建退货单", None, Some("pending_assign"), Some("客户提交退货申请")),
        (7, "张小明", "创建退货单", None, Some("pending_assign"), Some("客户提交退货申请")),
        (7, "张小明", "分派给仓配", Some("pending_assign"), Some("assigned"), Some("转仓配主管处理")),
        (7, "李大海", "质检完成", Some("assigned"), Some("visited"), Some("质检通过")),
        (7, "王美丽", "处理完成", Some("visited"), Some("visited"), Some("已协商补偿方案")),
        (8, "张小明", "创建退货单", None, Some("pending_assign"), Some("客户提交退货申请")),
        (8, "张小明", "分派给仓配", Some("pending_assign"), Some("assigned"), Some("转仓配主管处理")),
        (9, "张小明", "创建退货单", None, Some("pending_assign"), Some("客户提交退货申请")),
        (9, "张小明", "分派给仓配", Some("pending_assign"), Some("assigned"), Some("转仓配主管处理")),
        (9, "李大海", "退回补正", Some("assigned"), Some("pending_assign"), Some("质检发现商品缺少配件，退回运营补证")),
        (10, "张小明", "创建退货单", None, Some("pending_assign"), Some("客户提交退货申请")),
        (10, "张小明", "分派给仓配", Some("pending_assign"), Some("assigned"), Some("转仓配主管处理")),
        (10, "李大海", "质检完成", Some("assigned"), Some("visited"), Some("质检通过，转交店铺负责人")),
        (10, "张小明", "运营复核", Some("visited"), Some("visited"), Some("复核发现：缺少退款确认凭证，请补充相关材料；备注：需店铺确认退款")),
    ];
    for (order_id, operator, action, from_status, to_status, remark) in &logs {
        conn.execute(
            "INSERT INTO processing_logs (order_id, operator, action, from_status, to_status, remark, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![order_id, operator, action, from_status, to_status, remark, now],
        )?;
    }

    let notes = [
        (2, "张小明", "客户要求48小时内处理完毕"),
        (3, "李大海", "商品外观有轻微使用痕迹，但不影响二次销售"),
        (3, "王美丽", "已与客户电话沟通，同意全额退款"),
        (4, "张小明", "客户未上传退货申请单，已联系补充"),
        (5, "李大海", "待质检，仓库较忙可能延迟"),
        (7, "王美丽", "老客户，建议优惠处理提升满意度"),
        (8, "张小明", "严重逾期，需要尽快跟进"),
        (9, "李大海", "质检时发现缺少配件，已退回运营补正"),
        (9, "张小明", "已联系客户补充配件照片，等待中"),
        (10, "张小明", "复核发现缺少退款确认凭证，已通知店铺补充"),
        (10, "王美丽", "退款凭证正在办理中，预计明天完成"),
    ];
    for (order_id, operator, content) in &notes {
        conn.execute(
            "INSERT INTO audit_notes (order_id, operator, content, created_at) VALUES (?1, ?2, ?3, ?4)",
            params![order_id, operator, content, now],
        )?;
    }

    let exceptions = [
        (4, "材料缺失", "客户未上传退货申请单，无法进入下一流程", "张小明"),
        (5, "流程延迟", "仓库人手不足，质检流程积压", "李大海"),
        (8, "严重逾期", "超过处理时限2天，客户已投诉", "张小明"),
        (9, "退回补正", "质检发现商品缺少配件，退回运营补证", "李大海"),
        (10, "状态冲突", "已回访但缺少退款确认凭证，无法完成最终处理", "张小明"),
        (10, "复核拦截-缺材料", "复核发现：缺少退款确认凭证，请补充相关材料", "张小明"),
    ];
    for (order_id, reason_type, description, reported_by) in &exceptions {
        conn.execute(
            "INSERT INTO exception_reasons (order_id, reason_type, description, reported_by, created_at) VALUES (?1, ?2, ?3, ?4, ?5)",
            params![order_id, reason_type, description, reported_by, now],
        )?;
    }

    Ok(())
}

pub fn get_user_by_username(conn: &Connection, username: &str) -> Result<Option<User>, AppError> {
    let user = conn.query_row(
        "SELECT id, username, password, role, name, created_at FROM users WHERE username = ?1",
        params![username],
        |row| {
            Ok(User {
                id: row.get(0)?,
                username: row.get(1)?,
                password: row.get(2)?,
                role: row.get(3)?,
                name: row.get(4)?,
                created_at: row.get(5)?,
            })
        },
    ).optional()?;
    Ok(user)
}

pub fn get_order_by_id(conn: &Connection, id: i64) -> Result<Option<ReturnOrder>, AppError> {
    let order = conn.query_row(
        "SELECT id, order_no, customer_name, product_name, amount, priority, status, current_handler, assignee, due_time, return_application, quality_inspection, refund_confirmation, return_reason, processing_result, exception_tag, version, created_at, updated_at FROM return_orders WHERE id = ?1",
        params![id],
        |row| {
            Ok(ReturnOrder {
                id: row.get(0)?,
                order_no: row.get(1)?,
                customer_name: row.get(2)?,
                product_name: row.get(3)?,
                amount: row.get(4)?,
                priority: row.get(5)?,
                status: row.get(6)?,
                current_handler: row.get(7)?,
                assignee: row.get(8)?,
                due_time: row.get(9)?,
                return_application: row.get::<_, i32>(10)? != 0,
                quality_inspection: row.get::<_, i32>(11)? != 0,
                refund_confirmation: row.get::<_, i32>(12)? != 0,
                return_reason: row.get(13)?,
                processing_result: row.get(14)?,
                exception_tag: row.get(15)?,
                version: row.get(16)?,
                created_at: row.get(17)?,
                updated_at: row.get(18)?,
            })
        },
    ).optional()?;
    Ok(order)
}

pub fn get_order_attachments(conn: &Connection, order_id: i64) -> Result<Vec<Attachment>, AppError> {
    let mut stmt = conn.prepare(
        "SELECT id, order_id, file_name, file_url, uploaded_by, uploaded_at FROM attachments WHERE order_id = ?1 ORDER BY uploaded_at DESC"
    )?;
    let rows = stmt.query_map(params![order_id], |row| {
        Ok(Attachment {
            id: row.get(0)?,
            order_id: row.get(1)?,
            file_name: row.get(2)?,
            file_url: row.get(3)?,
            uploaded_by: row.get(4)?,
            uploaded_at: row.get(5)?,
        })
    })?;
    let mut result = Vec::new();
    for row in rows {
        result.push(row?);
    }
    Ok(result)
}

pub fn get_order_logs(conn: &Connection, order_id: i64) -> Result<Vec<ProcessingLog>, AppError> {
    let mut stmt = conn.prepare(
        "SELECT id, order_id, operator, action, from_status, to_status, remark, audit_note_id, created_at FROM processing_logs WHERE order_id = ?1 ORDER BY created_at DESC"
    )?;
    let rows = stmt.query_map(params![order_id], |row| {
        Ok(ProcessingLog {
            id: row.get(0)?,
            order_id: row.get(1)?,
            operator: row.get(2)?,
            action: row.get(3)?,
            from_status: row.get(4)?,
            to_status: row.get(5)?,
            remark: row.get(6)?,
            audit_note_id: row.get(7)?,
            created_at: row.get(8)?,
        })
    })?;
    let mut result = Vec::new();
    for row in rows {
        result.push(row?);
    }
    Ok(result)
}

pub fn get_order_notes(conn: &Connection, order_id: i64) -> Result<Vec<AuditNote>, AppError> {
    let mut stmt = conn.prepare(
        "SELECT id, order_id, operator, content, created_at FROM audit_notes WHERE order_id = ?1 ORDER BY created_at DESC"
    )?;
    let rows = stmt.query_map(params![order_id], |row| {
        Ok(AuditNote {
            id: row.get(0)?,
            order_id: row.get(1)?,
            operator: row.get(2)?,
            content: row.get(3)?,
            created_at: row.get(4)?,
        })
    })?;
    let mut result = Vec::new();
    for row in rows {
        result.push(row?);
    }
    Ok(result)
}

pub fn get_order_exceptions(conn: &Connection, order_id: i64) -> Result<Vec<ExceptionReason>, AppError> {
    let mut stmt = conn.prepare(
        "SELECT id, order_id, reason_type, description, reported_by, created_at FROM exception_reasons WHERE order_id = ?1 ORDER BY created_at DESC"
    )?;
    let rows = stmt.query_map(params![order_id], |row| {
        Ok(ExceptionReason {
            id: row.get(0)?,
            order_id: row.get(1)?,
            reason_type: row.get(2)?,
            description: row.get(3)?,
            reported_by: row.get(4)?,
            created_at: row.get(5)?,
        })
    })?;
    let mut result = Vec::new();
    for row in rows {
        result.push(row?);
    }
    Ok(result)
}

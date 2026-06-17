use rusqlite::{Connection, params};
use std::sync::Mutex;

pub struct AppState {
    pub db: Mutex<Connection>,
}

pub fn init_db() -> Result<Connection, Box<dyn std::error::Error>> {
    let conn = Connection::open("parts_approval.db")?;
    create_tables(&conn)?;
    seed_data(&conn)?;
    Ok(conn)
}

fn create_tables(conn: &Connection) -> Result<(), Box<dyn std::error::Error>> {
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            role TEXT NOT NULL,
            display_name TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS parts_orders (
            id TEXT PRIMARY KEY,
            order_no TEXT UNIQUE NOT NULL,
            title TEXT NOT NULL,
            description TEXT,
            status TEXT NOT NULL,
            current_handler TEXT NOT NULL,
            owner TEXT NOT NULL,
            version INTEGER NOT NULL DEFAULT 1,
            priority TEXT NOT NULL DEFAULT 'normal',
            warning_level TEXT NOT NULL DEFAULT 'normal',
            deadline TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            customer_name TEXT,
            service_address TEXT,
            device_model TEXT,
            parts_name TEXT,
            parts_quantity INTEGER NOT NULL DEFAULT 1,
            repair_note TEXT
        );

        CREATE TABLE IF NOT EXISTS audit_trail (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            parts_order_id TEXT NOT NULL,
            action TEXT NOT NULL,
            from_status TEXT,
            to_status TEXT,
            operator TEXT NOT NULL,
            operator_role TEXT NOT NULL,
            remark TEXT,
            version INTEGER NOT NULL,
            created_at TEXT NOT NULL,
            FOREIGN KEY (parts_order_id) REFERENCES parts_orders(id)
        );

        CREATE TABLE IF NOT EXISTS evidence (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            parts_order_id TEXT NOT NULL,
            evidence_type TEXT NOT NULL,
            title TEXT NOT NULL,
            description TEXT,
            url TEXT,
            uploaded_by TEXT NOT NULL,
            created_at TEXT NOT NULL,
            FOREIGN KEY (parts_order_id) REFERENCES parts_orders(id)
        );

        CREATE INDEX IF NOT EXISTS idx_audit_order ON audit_trail(parts_order_id);
        CREATE INDEX IF NOT EXISTS idx_evidence_order ON evidence(parts_order_id);
        CREATE INDEX IF NOT EXISTS idx_orders_status ON parts_orders(status);
        CREATE INDEX IF NOT EXISTS idx_orders_handler ON parts_orders(current_handler);
        ",
    )?;
    Ok(())
}

fn seed_data(conn: &Connection) -> Result<(), Box<dyn std::error::Error>> {
    let user_count: i64 = conn.query_row("SELECT COUNT(*) FROM users", [], |row| row.get(0))?;
    if user_count > 0 {
        return Ok(());
    }

    let users = [
        (1, "cs_zhang", "123456", "customer_service", "张客服"),
        (2, "dispatcher_li", "123456", "dispatcher", "李调度"),
        (3, "manager_wang", "123456", "service_manager", "王经理"),
        (4, "reviewer_zhao", "123456", "reviewer", "赵复核"),
    ];
    for (id, username, password, role, display_name) in &users {
        conn.execute(
            "INSERT INTO users (id, username, password, role, display_name) VALUES (?1, ?2, ?3, ?4, ?5)",
            params![id, username, password, role, display_name],
        )?;
    }

    let orders = [
        ("po-001", "BJ-2026-0601", "月底备件申请-北京朝阳区空调维修", "待签收",
         "李调度", "张客服", "urgent", "high",
         "王先生", "北京市朝阳区建国路88号", "格力KFR-35GW", "压缩机", 1,
         "客户报修空调不制冷，检测需更换压缩机", "2026-06-17T09:00:00Z"),
        ("po-002", "BJ-2026-0602", "月底备件申请-上海浦东冰箱维修", "异常回传",
         "王经理", "李调度", "normal", "normal",
         "李女士", "上海市浦东新区陆家嘴环路1000号", "海尔BCD-458", "主控板", 1,
         "冰箱无法启动，疑似主控板故障，需进一步确认", "2026-06-16T14:30:00Z"),
        ("po-003", "BJ-2026-0603", "月底备件申请-广州天河洗衣机维修", "签收完成",
         "王经理", "赵复核", "low", "low",
         "陈先生", "广州市天河区珠江新城", "小天鹅TG100", "排水泵", 2,
         "洗衣机排水异常，已确认更换排水泵", "2026-06-15T10:00:00Z"),
        ("po-004", "BJ-2026-0604", "月底备件申请-深圳南山热水器维修", "待签收",
         "李调度", "张客服", "urgent", "critical",
         "刘女士", "深圳市南山区科技园", "万和JSQ30", "点火器", 1,
         "热水器无法点火，客户急等使用", "2026-06-17T11:00:00Z"),
        ("po-005", "BJ-2026-0605", "月底备件申请-杭州西湖油烟机维修", "异常回传",
         "王经理", "李调度", "normal", "high",
         "周先生", "杭州市西湖区文三路", "方太CXW-200", "电机", 1,
         "油烟机噪音大，振动异常，电机故障需复核确认", "2026-06-17T08:00:00Z"),
        ("po-006", "BJ-2026-0606", "月底备件申请-成都武侯燃气灶维修", "待签收",
         "李调度", "张客服", "normal", "normal",
         "吴女士", "成都市武侯区人民南路", "老板JZT-7B13", "电磁阀", 1,
         "燃气灶打不着火，更换电磁阀", "2026-06-18T09:00:00Z"),
        ("po-007", "BJ-2026-0607", "月底备件申请-武汉江汉微波炉维修", "签收完成",
         "王经理", "赵复核", "low", "low",
         "郑先生", "武汉市江汉区解放大道", "美的M1-L213B", "磁控管", 1,
         "微波炉不加热，已更换磁控管完成", "2026-06-14T15:00:00Z"),
        ("po-008", "BJ-2026-0608", "月底备件申请-南京鼓楼电视机维修", "待签收",
         "李调度", "张客服", "urgent", "high",
         "冯女士", "南京市鼓楼区中山路", "海信HZ55E52A", "电源板", 1,
         "电视机无法开机，急等维修", "2026-06-17T16:00:00Z"),
    ];

    let now = "2026-06-17T08:00:00Z";
    for (id, order_no, title, status, handler, owner, priority, warning_level,
         customer, address, device, parts, qty, note, deadline) in &orders
    {
        conn.execute(
            "INSERT INTO parts_orders (id, order_no, title, description, status,
                current_handler, owner, version, priority, warning_level, deadline,
                created_at, updated_at, customer_name, service_address, device_model,
                parts_name, parts_quantity, repair_note)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 1, ?8, ?9, ?10, ?11, ?11, ?12, ?13, ?14, ?15, ?16, ?17)",
            params![
                id, order_no, title, note, status,
                handler, owner, priority, warning_level, deadline,
                now, customer, address, device, parts, qty, note
            ],
        )?;

        conn.execute(
            "INSERT INTO audit_trail (parts_order_id, action, from_status, to_status,
                operator, operator_role, remark, version, created_at)
             VALUES (?1, '创建', NULL, ?2, ?3, 'customer_service', '客服创建备件申请单', 1, ?4)",
            params![id, status, owner, now],
        )?;
    }

    let evidences = [
        ("po-001", "parts_application", "备件申请单", "客户签字确认的备件申请单扫描件", "/uploads/po001-apply.pdf", "张客服"),
        ("po-001", "warehouse_outbound", "仓库出库单", "仓库备件出库记录", "/uploads/po001-outbound.pdf", "李调度"),
        ("po-002", "parts_application", "备件申请单", "备件申请单原件", "/uploads/po002-apply.pdf", "张客服"),
        ("po-002", "repair_photo", "故障照片", "冰箱主控板故障现场照片", "/uploads/po002-photo.jpg", "李调度"),
        ("po-003", "parts_application", "备件申请单", "洗衣机备件申请单", "/uploads/po003-apply.pdf", "张客服"),
        ("po-003", "warehouse_outbound", "仓库出库单", "排水泵出库记录", "/uploads/po003-outbound.pdf", "李调度"),
        ("po-003", "usage_verification", "使用核销单", "维修完成核销记录，附客户签收单", "/uploads/po003-verify.pdf", "赵复核"),
        ("po-004", "parts_application", "备件申请单", "热水器紧急备件申请", "/uploads/po004-apply.pdf", "张客服"),
        ("po-005", "parts_application", "备件申请单", "油烟机备件申请", "/uploads/po005-apply.pdf", "张客服"),
        ("po-005", "repair_photo", "故障照片", "油烟机电机磨损照片", "/uploads/po005-photo.jpg", "李调度"),
        ("po-006", "parts_application", "备件申请单", "燃气灶备件申请单", "/uploads/po006-apply.pdf", "张客服"),
        ("po-007", "parts_application", "备件申请单", "微波炉备件申请单", "/uploads/po007-apply.pdf", "张客服"),
        ("po-007", "warehouse_outbound", "仓库出库单", "磁控管出库记录", "/uploads/po007-outbound.pdf", "李调度"),
        ("po-007", "usage_verification", "使用核销单", "微波炉维修完成核销", "/uploads/po007-verify.pdf", "赵复核"),
        ("po-008", "parts_application", "备件申请单", "电视机紧急备件申请", "/uploads/po008-apply.pdf", "张客服"),
    ];

    for (order_id, ev_type, title, desc, url, uploader) in &evidences {
        conn.execute(
            "INSERT INTO evidence (parts_order_id, evidence_type, title, description,
                url, uploaded_by, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![order_id, ev_type, title, desc, url, uploader, now],
        )?;
    }

    Ok(())
}

use rusqlite::Connection;
use std::fs;

pub fn init_db(path: &str) -> Connection {
    if let Some(parent) = std::path::Path::new(path).parent() {
        fs::create_dir_all(parent).expect("Failed to create data directory");
    }

    let conn = Connection::open(path).expect("Failed to open database");
    conn.execute_batch("PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;")
        .expect("Failed to set pragmas");

    create_tables(&conn);
    insert_demo_users(&conn);

    conn
}

fn create_tables(conn: &Connection) {
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL,
            display_name TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS spare_part_orders (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            order_no TEXT UNIQUE NOT NULL,
            status TEXT NOT NULL DEFAULT '待派发',
            order_type TEXT NOT NULL DEFAULT '正常',
            customer_name TEXT NOT NULL,
            vehicle_model TEXT NOT NULL,
            plate_number TEXT NOT NULL,
            vin TEXT,
            parts_list TEXT NOT NULL,
            total_amount REAL NOT NULL DEFAULT 0,
            module TEXT NOT NULL DEFAULT '备件订购',
            current_handler_id INTEGER REFERENCES users(id),
            current_handler_role TEXT,
            service_advisor_id INTEGER REFERENCES users(id),
            repair_tech_id INTEGER REFERENCES users(id),
            after_sales_manager_id INTEGER REFERENCES users(id),
            deadline TEXT,
            version INTEGER NOT NULL DEFAULT 1,
            remark TEXT,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            closed_at TEXT
        );

        CREATE TABLE IF NOT EXISTS order_attachments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            order_id INTEGER NOT NULL REFERENCES spare_part_orders(id),
            file_name TEXT NOT NULL,
            file_content BLOB,
            uploaded_by INTEGER REFERENCES users(id),
            uploaded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS order_processing_records (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            order_id INTEGER NOT NULL REFERENCES spare_part_orders(id),
            operator_id INTEGER REFERENCES users(id),
            operator_role TEXT NOT NULL,
            action TEXT NOT NULL,
            from_status TEXT,
            to_status TEXT,
            module TEXT,
            remark TEXT,
            evidence TEXT,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS audit_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            order_id INTEGER REFERENCES spare_part_orders(id),
            operator_id INTEGER REFERENCES users(id),
            operator_role TEXT,
            action TEXT NOT NULL,
            old_status TEXT,
            new_status TEXT,
            old_version INTEGER,
            new_version INTEGER,
            detail TEXT,
            failure_reason TEXT,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS exception_reasons (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            order_id INTEGER NOT NULL REFERENCES spare_part_orders(id),
            record_id INTEGER REFERENCES order_processing_records(id),
            reason_type TEXT NOT NULL,
            reason_detail TEXT NOT NULL,
            resolved INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );",
    )
    .expect("Failed to create tables");
}

fn insert_demo_users(conn: &Connection) {
    let count: i64 = conn
        .query_row("SELECT COUNT(*) FROM users", [], |row| row.get(0))
        .unwrap_or(0);

    if count > 0 {
        return;
    }

    conn.execute(
        "INSERT INTO users (username, password_hash, role, display_name) VALUES (?1, ?2, ?3, ?4)",
        &["guwen1", "123456", "服务顾问", "张顾问"],
    )
    .expect("Failed to insert demo user");

    conn.execute(
        "INSERT INTO users (username, password_hash, role, display_name) VALUES (?1, ?2, ?3, ?4)",
        &["jishi1", "123456", "维修技师", "李技师"],
    )
    .expect("Failed to insert demo user");

    conn.execute(
        "INSERT INTO users (username, password_hash, role, display_name) VALUES (?1, ?2, ?3, ?4)",
        &["jingli1", "123456", "售后经理", "王经理"],
    )
    .expect("Failed to insert demo user");
}

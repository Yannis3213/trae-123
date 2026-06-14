use once_cell::sync::Lazy;
use rusqlite::Connection;
use std::sync::Mutex;
use std::path::Path;

static DB_CONN: Lazy<Mutex<Connection>> = Lazy::new(|| {
    let db_path = Path::new(env!("CARGO_MANIFEST_DIR")).join("seed_records.db");
    let conn = Connection::open(&db_path).expect("Failed to open database");
    conn.execute("PRAGMA foreign_keys = ON", []).expect("Failed to enable foreign keys");
    Mutex::new(conn)
});

pub fn get_conn() -> &'static Mutex<Connection> {
    &DB_CONN
}

pub fn init_db() -> anyhow::Result<()> {
    crate::schema::init_schema()?;
    Ok(())
}

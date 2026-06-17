pub mod init;

use std::sync::Arc;
use tokio::sync::Mutex;
use rusqlite::Connection;

pub type DbPool = Arc<Mutex<Connection>>;

pub fn create_pool(db_path: &str) -> anyhow::Result<DbPool> {
    let conn = Connection::open(db_path)?;
    conn.execute_batch("PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;")?;
    Ok(Arc::new(Mutex::new(conn)))
}

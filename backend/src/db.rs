use rocket::fairing::AdHoc;
use r2d2::Pool;
use r2d2_sqlite::SqliteConnectionManager;
use rusqlite::Connection;
use std::fs;

pub type DbPool = Pool<SqliteConnectionManager>;

const DB_PATH: &str = "kindergarten_pickup.db";
const SCHEMA_PATH: &str = "schema.sql";
const DEMO_DATA_PATH: &str = "demo_data.sql";

pub fn stage() -> AdHoc {
    AdHoc::on_ignite("Database Init", |rocket| async {
        let pool = init_db().expect("Database initialization failed");
        rocket.manage(pool)
    })
}

pub fn init_db() -> anyhow::Result<DbPool> {
    let manager = SqliteConnectionManager::file(DB_PATH);
    let pool = Pool::builder()
        .max_size(10)
        .build(manager)?;

    let mut conn = pool.get()?;
    conn.execute_batch("PRAGMA journal_mode=WAL;")?;
    conn.execute_batch("PRAGMA foreign_keys=ON;")?;

    let schema_sql = fs::read_to_string(SCHEMA_PATH)?;
    conn.execute_batch(&schema_sql)?;

    seed_demo_data_if_empty(&mut conn)?;

    Ok(pool)
}

fn seed_demo_data_if_empty(conn: &mut Connection) -> anyhow::Result<()> {
    let count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM users",
        [],
        |row| row.get(0),
    ).unwrap_or(0);

    if count == 0 {
        let demo_sql = fs::read_to_string(DEMO_DATA_PATH)
            .unwrap_or_else(|_| include_str!("../demo_data.sql").to_string());
        conn.execute_batch(&demo_sql)?;
    }

    Ok(())
}

use anyhow::Result;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::SqlitePool;
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct User {
    pub id: String,
    pub username: String,
    pub password_hash: String,
    pub role: String,
    pub name: String,
    pub department: String,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct BudgetAdjustment {
    pub id: String,
    pub doc_no: String,
    pub title: String,
    pub department: String,
    pub original_budget: f64,
    pub adjusted_amount: f64,
    pub reason: String,
    pub status: String,
    pub adjuster_id: Option<String>,
    pub confirmer_id: Option<String>,
    pub registrar_id: Option<String>,
    pub adjust_opinion: Option<String>,
    pub adjust_evidence: Option<String>,
    pub adjust_exception: Option<String>,
    pub dept_opinion: Option<String>,
    pub dept_evidence: Option<String>,
    pub dept_exception: Option<String>,
    pub register_opinion: Option<String>,
    pub register_evidence: Option<String>,
    pub register_exception: Option<String>,
    pub due_date: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct AuditTrail {
    pub id: String,
    pub doc_id: String,
    pub action: String,
    pub from_status: Option<String>,
    pub to_status: Option<String>,
    pub operator_id: String,
    pub operator_name: String,
    pub role: String,
    pub remark: Option<String>,
    pub evidence_url: Option<String>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct Attachment {
    pub id: String,
    pub doc_id: String,
    pub uploaded_by: String,
    pub filename: String,
    pub file_url: String,
    pub file_type: String,
    pub created_at: DateTime<Utc>,
}

pub async fn create_tables(pool: &SqlitePool) -> Result<()> {
    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            username TEXT NOT NULL UNIQUE,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL,
            name TEXT NOT NULL,
            department TEXT NOT NULL,
            created_at TEXT NOT NULL
        )
        "#,
    )
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS budget_adjustments (
            id TEXT PRIMARY KEY,
            doc_no TEXT NOT NULL UNIQUE,
            title TEXT NOT NULL,
            department TEXT NOT NULL,
            original_budget REAL NOT NULL,
            adjusted_amount REAL NOT NULL,
            reason TEXT NOT NULL,
            status TEXT NOT NULL,
            adjuster_id TEXT,
            confirmer_id TEXT,
            registrar_id TEXT,
            adjust_opinion TEXT,
            adjust_evidence TEXT,
            adjust_exception TEXT,
            dept_opinion TEXT,
            dept_evidence TEXT,
            dept_exception TEXT,
            register_opinion TEXT,
            register_evidence TEXT,
            register_exception TEXT,
            due_date TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            FOREIGN KEY (adjuster_id) REFERENCES users(id),
            FOREIGN KEY (confirmer_id) REFERENCES users(id),
            FOREIGN KEY (registrar_id) REFERENCES users(id)
        )
        "#,
    )
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS audit_trails (
            id TEXT PRIMARY KEY,
            doc_id TEXT NOT NULL,
            action TEXT NOT NULL,
            from_status TEXT,
            to_status TEXT,
            operator_id TEXT NOT NULL,
            operator_name TEXT NOT NULL,
            role TEXT NOT NULL,
            remark TEXT,
            evidence_url TEXT,
            created_at TEXT NOT NULL,
            FOREIGN KEY (doc_id) REFERENCES budget_adjustments(id)
        )
        "#,
    )
    .execute(pool)
    .await?;

    sqlx::query(
        r#"
        CREATE TABLE IF NOT EXISTS attachments (
            id TEXT PRIMARY KEY,
            doc_id TEXT NOT NULL,
            uploaded_by TEXT NOT NULL,
            filename TEXT NOT NULL,
            file_url TEXT NOT NULL,
            file_type TEXT NOT NULL,
            created_at TEXT NOT NULL,
            FOREIGN KEY (doc_id) REFERENCES budget_adjustments(id)
        )
        "#,
    )
    .execute(pool)
    .await?;

    Ok(())
}

pub fn new_uuid() -> String {
    Uuid::new_v4().to_string()
}

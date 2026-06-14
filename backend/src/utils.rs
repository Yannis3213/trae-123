use crate::error::AppError;
use crate::models::SeedRecord;
use chrono::Utc;
use rusqlite::{params, Connection};

pub(crate) fn get_user_name(conn: &Connection, user_id: i64) -> Option<String> {
    conn.query_row(
        "SELECT name FROM users WHERE id = ?1",
        [user_id],
        |row| row.get(0),
    ).ok()
}

pub(crate) fn check_required_evidence(
    conn: &Connection,
    seed_record_id: i64,
    for_archive: bool,
) -> Result<Vec<String>, AppError> {
    let required_types = if for_archive {
        vec!["SEED_INPUT", "SURVIVAL_OBSERVATION", "BATCH_ARCHIVE"]
    } else {
        vec!["SEED_INPUT", "SURVIVAL_OBSERVATION"]
    };

    let mut missing = Vec::new();
    for evidence_type in required_types {
        let count: i64 = conn.query_row(
            "SELECT COUNT(*) FROM attachments WHERE seed_record_id = ?1 AND evidence_type = ?2",
            params![seed_record_id, evidence_type],
            |row| row.get(0),
        ).unwrap_or(0);
        if count == 0 {
            missing.push(match evidence_type {
                "SEED_INPUT" => "缺少苗种入塘证据 - 需苗种登记员补充".to_string(),
                "SURVIVAL_OBSERVATION" => "缺少成活观察证据 - 需水质工程师补充".to_string(),
                "BATCH_ARCHIVE" => "缺少批次归档证据 - 需苗种登记员补充".to_string(),
                _ => format!("缺少{}证据", evidence_type),
            });
        }
    }

    Ok(missing)
}

pub(crate) fn check_water_engineer_processed(
    conn: &Connection,
    seed_record_id: i64,
) -> Result<bool, AppError> {
    let count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM processing_records WHERE seed_record_id = ?1 AND operator_role = 'WATER_ENGINEER'",
        [seed_record_id],
        |row| row.get(0),
    ).unwrap_or(0);
    Ok(count > 0)
}

pub(crate) fn record_processing(
    tx: &Connection,
    seed_record_id: i64,
    action: &str,
    from_status: Option<&str>,
    to_status: Option<&str>,
    operator_id: i64,
    operator_role: &str,
    comment: Option<&str>,
) -> Result<(), AppError> {
    tx.execute(
        "INSERT INTO processing_records (seed_record_id, action, from_status, to_status, operator_id, operator_role, comment)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![seed_record_id, action, from_status, to_status, operator_id, operator_role, comment],
    )?;
    Ok(())
}

pub(crate) fn record_audit(
    tx: &Connection,
    user_id: i64,
    user_role: &str,
    action: &str,
    resource_type: Option<&str>,
    resource_id: Option<i64>,
    old_value: Option<&str>,
    new_value: Option<&str>,
) -> Result<(), AppError> {
    tx.execute(
        "INSERT INTO audit_logs (user_id, user_role, action, resource_type, resource_id, old_value, new_value)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![user_id, user_role, action, resource_type, resource_id, old_value, new_value],
    )?;
    Ok(())
}

pub(crate) fn record_exception(
    tx: &Connection,
    seed_record_id: i64,
    reason_type: &str,
    description: &str,
    required_action: Option<&str>,
    responsible_role: Option<&str>,
) -> Result<(), AppError> {
    tx.execute(
        "INSERT INTO exception_reasons (seed_record_id, reason_type, description, required_action, responsible_role)
         VALUES (?1, ?2, ?3, ?4, ?5)",
        params![seed_record_id, reason_type, description, required_action, responsible_role],
    )?;
    Ok(())
}

pub(crate) fn get_seed_record(
    conn: &Connection,
    id: i64,
) -> Result<SeedRecord, AppError> {
    let record: SeedRecord = conn.query_row(
        "SELECT id, record_no, pond_no, species, quantity, unit, seed_date, status, version,
                created_by, created_at, updated_by, updated_at, auditor_id, auditor_comment,
                reviewed_by, review_comment, archived_by, archived_at, exception_reason, reception_confirm_status
         FROM seed_records WHERE id = ?1",
        [id],
        |row| {
            Ok(SeedRecord {
                id: row.get(0)?,
                record_no: row.get(1)?,
                pond_no: row.get(2)?,
                species: row.get(3)?,
                quantity: row.get(4)?,
                unit: row.get(5)?,
                seed_date: row.get(6)?,
                status: row.get(7)?,
                version: row.get(8)?,
                created_by: row.get(9)?,
                created_by_name: None,
                created_at: row.get(10)?,
                updated_by: row.get(11)?,
                updated_by_name: None,
                updated_at: row.get(12)?,
                auditor_id: row.get(13)?,
                auditor_name: None,
                auditor_comment: row.get(14)?,
                reviewed_by: row.get(15)?,
                reviewer_name: None,
                review_comment: row.get(16)?,
                archived_by: row.get(17)?,
                archived_by_name: None,
                archived_at: row.get(18)?,
                exception_reason: row.get(19)?,
                reception_confirm_status: row.get(20)?,
                attachments: None,
                processing_records: None,
                exception_reasons: None,
                evidence_summary: None,
            })
        },
    ).map_err(|e| match e {
        rusqlite::Error::QueryReturnedNoRows => AppError::NotFound(format!("Seed record {} not found", id)),
        _ => AppError::Database(e),
    })?;
    Ok(record)
}

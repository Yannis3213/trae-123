use crate::database::get_connection;
use crate::middleware::*;
use crate::models::*;
use rocket::http::Status;
use rocket::serde::json::Json;
use rusqlite::params;
use uuid::Uuid;

#[get("/stats/summary")]
pub fn get_stats_summary(
    auth: AuthGuard,
) -> Result<(Status, Json<ApiResponse<StatsSummary>>), (Status, Json<ApiResponse<()>>)> {
    let conn = get_connection().map_err(|e| bad_request_response(&e.to_string()))?;

    let total: i64 = conn
        .query_row("SELECT COUNT(*) FROM followup_tasks", [], |row| row.get(0))
        .unwrap_or(0);

    let pending: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM followup_tasks WHERE status = 'pending_verification'",
            [],
            |row| row.get(0),
        )
        .unwrap_or(0);

    let failed: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM followup_tasks WHERE status = 'verification_failed'",
            [],
            |row| row.get(0),
        )
        .unwrap_or(0);

    let completed: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM followup_tasks WHERE status = 'verification_completed'",
            [],
            |row| row.get(0),
        )
        .unwrap_or(0);

    let overdue: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM followup_tasks WHERE sub_status = 'overdue'",
            [],
            |row| row.get(0),
        )
        .unwrap_or(0);

    let missing: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM followup_tasks WHERE sub_status = 'missing_materials'",
            [],
            |row| row.get(0),
        )
        .unwrap_or(0);

    let summary = StatsSummary {
        total_tasks: total,
        pending_verification: pending,
        verification_failed: failed,
        verification_completed: completed,
        overdue_count: overdue,
        missing_materials_count: missing,
    };

    Ok((Status::Ok, Json(ApiResponse::success(summary))))
}

#[get("/summaries/preoperative")]
pub fn get_preoperative_summaries(
    auth: AuthGuard,
) -> Result<(Status, Json<ApiResponse<Vec<SummaryCard>>>), (Status, Json<ApiResponse<()>>)> {
    let conn = get_connection().map_err(|e| bad_request_response(&e.to_string()))?;

    let mut stmt = conn
        .prepare(
            "SELECT pa.id, pa.task_id, ft.task_no, ft.patient_name,
                    pa.assessment_result, ft.status, pa.assessed_at
             FROM preoperative_assessments pa
             JOIN followup_tasks ft ON pa.task_id = ft.id
             ORDER BY pa.assessed_at DESC
             LIMIT 5",
        )
        .map_err(|e| bad_request_response(&e.to_string()))?;

    let summaries = stmt
        .query_map([], |row| {
            Ok(SummaryCard {
                id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
                task_id: Uuid::parse_str(&row.get::<_, String>(1)?).unwrap(),
                task_no: row.get(2)?,
                patient_name: row.get(3)?,
                summary: row.get(4)?,
                status: row.get(5)?,
                date: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(6)?)
                    .unwrap()
                    .with_timezone(&chrono::Utc),
            })
        })
        .map_err(|e| bad_request_response(&e.to_string()))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| bad_request_response(&e.to_string()))?;

    Ok((Status::Ok, Json(ApiResponse::success(summaries))))
}

#[get("/summaries/surgery")]
pub fn get_surgery_summaries(
    auth: AuthGuard,
) -> Result<(Status, Json<ApiResponse<Vec<SummaryCard>>>), (Status, Json<ApiResponse<()>>)> {
    let conn = get_connection().map_err(|e| bad_request_response(&e.to_string()))?;

    let mut stmt = conn
        .prepare(
            "SELECT ss.id, ss.task_id, ft.task_no, ft.patient_name,
                    ss.operating_room || ' - ' || ss.chief_surgeon as summary,
                    ft.status, ss.scheduled_date
             FROM surgery_schedules ss
             JOIN followup_tasks ft ON ss.task_id = ft.id
             ORDER BY ss.scheduled_date DESC
             LIMIT 5",
        )
        .map_err(|e| bad_request_response(&e.to_string()))?;

    let summaries = stmt
        .query_map([], |row| {
            Ok(SummaryCard {
                id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
                task_id: Uuid::parse_str(&row.get::<_, String>(1)?).unwrap(),
                task_no: row.get(2)?,
                patient_name: row.get(3)?,
                summary: row.get(4)?,
                status: row.get(5)?,
                date: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(6)?)
                    .unwrap()
                    .with_timezone(&chrono::Utc),
            })
        })
        .map_err(|e| bad_request_response(&e.to_string()))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| bad_request_response(&e.to_string()))?;

    Ok((Status::Ok, Json(ApiResponse::success(summaries))))
}

#[get("/summaries/postoperative")]
pub fn get_postoperative_summaries(
    auth: AuthGuard,
) -> Result<(Status, Json<ApiResponse<Vec<SummaryCard>>>), (Status, Json<ApiResponse<()>>)> {
    let conn = get_connection().map_err(|e| bad_request_response(&e.to_string()))?;

    let mut stmt = conn
        .prepare(
            "SELECT pf.id, pf.task_id, ft.task_no, ft.patient_name,
                    pf.visual_acuity_postop || ' - ' || pf.wound_healing as summary,
                    ft.status, pf.followup_date
             FROM postoperative_followups pf
             JOIN followup_tasks ft ON pf.task_id = ft.id
             ORDER BY pf.followup_date DESC
             LIMIT 5",
        )
        .map_err(|e| bad_request_response(&e.to_string()))?;

    let summaries = stmt
        .query_map([], |row| {
            Ok(SummaryCard {
                id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
                task_id: Uuid::parse_str(&row.get::<_, String>(1)?).unwrap(),
                task_no: row.get(2)?,
                patient_name: row.get(3)?,
                summary: row.get(4)?,
                status: row.get(5)?,
                date: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(6)?)
                    .unwrap()
                    .with_timezone(&chrono::Utc),
            })
        })
        .map_err(|e| bad_request_response(&e.to_string()))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| bad_request_response(&e.to_string()))?;

    Ok((Status::Ok, Json(ApiResponse::success(summaries))))
}

#[get("/preoperative/<id>")]
pub fn get_preoperative_detail(
    auth: AuthGuard,
    id: &str,
) -> Result<(Status, Json<ApiResponse<PreoperativeAssessment>>), (Status, Json<ApiResponse<()>>)> {
    let preop_id = parse_uuid(id)?;
    let conn = get_connection().map_err(|e| bad_request_response(&e.to_string()))?;

    let mut stmt = conn
        .prepare(
            "SELECT pa.id, pa.task_id, ft.task_no, ft.patient_name,
                    pa.visual_acuity, pa.intraocular_pressure, pa.corneal_thickness,
                    pa.fundus_examination, pa.assessment_result, pa.assessed_by, pa.assessed_at
             FROM preoperative_assessments pa
             JOIN followup_tasks ft ON pa.task_id = ft.id
             WHERE pa.id = ?1",
        )
        .map_err(|e| bad_request_response(&e.to_string()))?;

    let result = stmt.query_row(params![preop_id.to_string()], |row| {
        Ok(PreoperativeAssessment {
            id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
            task_id: Uuid::parse_str(&row.get::<_, String>(1)?).unwrap(),
            task_no: Some(row.get(2)?),
            patient_name: Some(row.get(3)?),
            visual_acuity: row.get(4)?,
            intraocular_pressure: row.get(5)?,
            corneal_thickness: row.get(6)?,
            fundus_examination: row.get(7)?,
            assessment_result: row.get(8)?,
            assessed_by: Uuid::parse_str(&row.get::<_, String>(9)?).unwrap(),
            assessed_at: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(10)?)
                .unwrap()
                .with_timezone(&chrono::Utc),
        })
    });

    match result {
        Ok(detail) => Ok((Status::Ok, Json(ApiResponse::success(detail)))),
        Err(_) => Err(not_found_response("术前评估不存在")),
    }
}

#[get("/surgery/<id>")]
pub fn get_surgery_detail(
    auth: AuthGuard,
    id: &str,
) -> Result<(Status, Json<ApiResponse<SurgerySchedule>>), (Status, Json<ApiResponse<()>>)> {
    let schedule_id = parse_uuid(id)?;
    let conn = get_connection().map_err(|e| bad_request_response(&e.to_string()))?;

    let mut stmt = conn
        .prepare(
            "SELECT ss.id, ss.task_id, ft.task_no, ft.patient_name,
                    ss.scheduled_date, ss.operating_room, ss.chief_surgeon,
                    ss.assistant, ss.anesthesia_type, ss.instruments_prepared, ss.created_at
             FROM surgery_schedules ss
             JOIN followup_tasks ft ON ss.task_id = ft.id
             WHERE ss.id = ?1",
        )
        .map_err(|e| bad_request_response(&e.to_string()))?;

    let result = stmt.query_row(params![schedule_id.to_string()], |row| {
        Ok(SurgerySchedule {
            id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
            task_id: Uuid::parse_str(&row.get::<_, String>(1)?).unwrap(),
            task_no: Some(row.get(2)?),
            patient_name: Some(row.get(3)?),
            scheduled_date: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(4)?)
                .unwrap()
                .with_timezone(&chrono::Utc),
            operating_room: row.get(5)?,
            chief_surgeon: row.get(6)?,
            assistant: row.get(7)?,
            anesthesia_type: row.get(8)?,
            instruments_prepared: row.get::<_, i32>(9)? != 0,
            created_at: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(10)?)
                .unwrap()
                .with_timezone(&chrono::Utc),
        })
    });

    match result {
        Ok(detail) => Ok((Status::Ok, Json(ApiResponse::success(detail)))),
        Err(_) => Err(not_found_response("手术排程不存在")),
    }
}

#[get("/postoperative/<id>")]
pub fn get_postoperative_detail(
    auth: AuthGuard,
    id: &str,
) -> Result<(Status, Json<ApiResponse<PostoperativeFollowup>>), (Status, Json<ApiResponse<()>>)> {
    let postop_id = parse_uuid(id)?;
    let conn = get_connection().map_err(|e| bad_request_response(&e.to_string()))?;

    let mut stmt = conn
        .prepare(
            "SELECT pf.id, pf.task_id, ft.task_no, ft.patient_name,
                    pf.followup_date, pf.visual_acuity_postop, pf.intraocular_pressure_postop,
                    pf.wound_healing, pf.complications, pf.medication, pf.next_followup,
                    pf.followup_by, pf.created_at
             FROM postoperative_followups pf
             JOIN followup_tasks ft ON pf.task_id = ft.id
             WHERE pf.id = ?1",
        )
        .map_err(|e| bad_request_response(&e.to_string()))?;

    let result = stmt.query_row(params![postop_id.to_string()], |row| {
        Ok(PostoperativeFollowup {
            id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
            task_id: Uuid::parse_str(&row.get::<_, String>(1)?).unwrap(),
            task_no: Some(row.get(2)?),
            patient_name: Some(row.get(3)?),
            followup_date: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(4)?)
                .unwrap()
                .with_timezone(&chrono::Utc),
            visual_acuity_postop: row.get(5)?,
            intraocular_pressure_postop: row.get(6)?,
            wound_healing: row.get(7)?,
            complications: row.get(8)?,
            medication: row.get(9)?,
            next_followup: row.get::<_, Option<String>>(10)?.map(|s| {
                chrono::DateTime::parse_from_rfc3339(&s).unwrap().with_timezone(&chrono::Utc)
            }),
            followup_by: Uuid::parse_str(&row.get::<_, String>(11)?).unwrap(),
            created_at: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(12)?)
                .unwrap()
                .with_timezone(&chrono::Utc),
        })
    });

    match result {
        Ok(detail) => Ok((Status::Ok, Json(ApiResponse::success(detail)))),
        Err(_) => Err(not_found_response("术后随访不存在")),
    }
}

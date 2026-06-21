use crate::{
    db::DbPool,
    middleware::auth::get_current_user,
    models::{CreatePlanRequest, ImmunizationPlan},
    ApiResponse,
};
use chrono::NaiveDate;
use poem::{
    Result, Request, handler, http::StatusCode, web::{Data, Json, Path},
};
use sqlx::{query, query_as};

#[derive(serde::Serialize)]
pub struct PlanListResponse {
    pub total: i64,
    pub list: Vec<ImmunizationPlan>,
}

#[handler]
pub async fn list_plans(
    pool: Data<&DbPool>,
    req: &Request,
) -> Result<Json<ApiResponse<PlanListResponse>>> {
    let _ = get_current_user(req)?;

    let plans = query_as::<_, ImmunizationPlan>(
        "SELECT * FROM immunization_plans ORDER BY created_at DESC"
    )
    .fetch_all(pool.0)
    .await
    .map_err(|e| poem::Error::from_string(
        format!("查询失败: {}", e),
        StatusCode::INTERNAL_SERVER_ERROR,
    ))?;

    let total = plans.len() as i64;

    Ok(Json(ApiResponse::success(PlanListResponse {
        total,
        list: plans,
    })))
}

#[handler]
pub async fn get_plan(
    pool: Data<&DbPool>,
    req: &Request,
    id: Path<i64>,
) -> Result<Json<ApiResponse<ImmunizationPlan>>> {
    let _ = get_current_user(req)?;

    let plan = query_as::<_, ImmunizationPlan>(
        "SELECT * FROM immunization_plans WHERE id = ?"
    )
    .bind(id.0)
    .fetch_optional(pool.0)
    .await
    .map_err(|e| poem::Error::from_string(
        format!("查询失败: {}", e),
        StatusCode::INTERNAL_SERVER_ERROR,
    ))?;

    match plan {
        Some(p) => Ok(Json(ApiResponse::success(p))),
        None => Ok(Json(ApiResponse::error(404, "计划不存在"))),
    }
}

#[handler]
pub async fn create_plan(
    pool: Data<&DbPool>,
    req: &Request,
    body: Json<CreatePlanRequest>,
) -> Result<Json<ApiResponse<ImmunizationPlan>>> {
    let claims = get_current_user(req)?;

    let plan_date = match NaiveDate::parse_from_str(&body.plan_date, "%Y-%m-%d") {
        Ok(d) => d,
        Err(_) => {
            return Ok(Json(ApiResponse::error(400, "计划日期格式错误，应为 YYYY-MM-DD")));
        }
    };

    let existing = query_as::<_, ImmunizationPlan>(
        "SELECT * FROM immunization_plans WHERE plan_no = ?"
    )
    .bind(&body.plan_no)
    .fetch_optional(pool.0)
    .await
    .map_err(|e| poem::Error::from_string(
        format!("查询失败: {}", e),
        StatusCode::INTERNAL_SERVER_ERROR,
    ))?;

    if existing.is_some() {
        return Ok(Json(ApiResponse::error(400, "计划编号已存在")));
    }

    query(
        "INSERT INTO immunization_plans (
            plan_no, plan_name, vaccine_type, target_animal, 
            plan_date, dosage, operator, status, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)"
    )
    .bind(&body.plan_no)
    .bind(&body.plan_name)
    .bind(&body.vaccine_type)
    .bind(&body.target_animal)
    .bind(plan_date)
    .bind(&body.dosage)
    .bind(&body.operator)
    .bind(claims.sub)
    .execute(pool.0)
    .await
    .map_err(|e| poem::Error::from_string(
        format!("创建失败: {}", e),
        StatusCode::INTERNAL_SERVER_ERROR,
    ))?;

    let plan = query_as::<_, ImmunizationPlan>(
        "SELECT * FROM immunization_plans WHERE plan_no = ?"
    )
    .bind(&body.plan_no)
    .fetch_one(pool.0)
    .await
    .map_err(|e| poem::Error::from_string(
        format!("查询失败: {}", e),
        StatusCode::INTERNAL_SERVER_ERROR,
    ))?;

    Ok(Json(ApiResponse::success(plan)))
}

#[handler]
pub async fn update_plan(
    pool: Data<&DbPool>,
    req: &Request,
    id: Path<i64>,
    body: Json<CreatePlanRequest>,
) -> Result<Json<ApiResponse<ImmunizationPlan>>> {
    let _ = get_current_user(req)?;

    let existing = query_as::<_, ImmunizationPlan>(
        "SELECT * FROM immunization_plans WHERE id = ?"
    )
    .bind(id.0)
    .fetch_optional(pool.0)
    .await
    .map_err(|e| poem::Error::from_string(
        format!("查询失败: {}", e),
        StatusCode::INTERNAL_SERVER_ERROR,
    ))?;

    if existing.is_none() {
        return Ok(Json(ApiResponse::error(404, "计划不存在")));
    }

    let plan_date = match NaiveDate::parse_from_str(&body.plan_date, "%Y-%m-%d") {
        Ok(d) => d,
        Err(_) => {
            return Ok(Json(ApiResponse::error(400, "计划日期格式错误，应为 YYYY-MM-DD")));
        }
    };

    query(
        "UPDATE immunization_plans SET 
            plan_no = ?, plan_name = ?, vaccine_type = ?, 
            target_animal = ?, plan_date = ?, dosage = ?, operator = ?
        WHERE id = ?"
    )
    .bind(&body.plan_no)
    .bind(&body.plan_name)
    .bind(&body.vaccine_type)
    .bind(&body.target_animal)
    .bind(plan_date)
    .bind(&body.dosage)
    .bind(&body.operator)
    .bind(id.0)
    .execute(pool.0)
    .await
    .map_err(|e| poem::Error::from_string(
        format!("更新失败: {}", e),
        StatusCode::INTERNAL_SERVER_ERROR,
    ))?;

    let plan = query_as::<_, ImmunizationPlan>(
        "SELECT * FROM immunization_plans WHERE id = ?"
    )
    .bind(id.0)
    .fetch_one(pool.0)
    .await
    .map_err(|e| poem::Error::from_string(
        format!("查询失败: {}", e),
        StatusCode::INTERNAL_SERVER_ERROR,
    ))?;

    Ok(Json(ApiResponse::success(plan)))
}

#[handler]
pub async fn delete_plan(
    pool: Data<&DbPool>,
    req: &Request,
    id: Path<i64>,
) -> Result<Json<ApiResponse<()>>> {
    let _ = get_current_user(req)?;

    let existing = query_as::<_, ImmunizationPlan>(
        "SELECT * FROM immunization_plans WHERE id = ?"
    )
    .bind(id.0)
    .fetch_optional(pool.0)
    .await
    .map_err(|e| poem::Error::from_string(
        format!("查询失败: {}", e),
        StatusCode::INTERNAL_SERVER_ERROR,
    ))?;

    if existing.is_none() {
        return Ok(Json(ApiResponse::error(404, "计划不存在")));
    }

    let has_records = query_as::<_, (i64,)>(
        "SELECT COUNT(*) FROM immunization_records WHERE plan_id = ?"
    )
    .bind(id.0)
    .fetch_one(pool.0)
    .await
    .map_err(|e| poem::Error::from_string(
        format!("查询失败: {}", e),
        StatusCode::INTERNAL_SERVER_ERROR,
    ))?;

    if has_records.0 > 0 {
        return Ok(Json(ApiResponse::error(400, "该计划下存在免疫记录，无法删除")));
    }

    query("DELETE FROM immunization_plans WHERE id = ?")
        .bind(id.0)
        .execute(pool.0)
        .await
        .map_err(|e| poem::Error::from_string(
            format!("删除失败: {}", e),
            StatusCode::INTERNAL_SERVER_ERROR,
        ))?;

    Ok(Json(ApiResponse::success_msg("删除成功")))
}

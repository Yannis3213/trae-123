use actix_web::{web, HttpResponse, HttpRequest, Responder, HttpMessage};
use crate::models::*;
use crate::services::StatisticsService;
use crate::utils::{AppResult, Claims, DbPool};

async fn extract_claims(req: &HttpRequest) -> AppResult<Claims> {
    req.extensions()
        .get::<Claims>()
        .cloned()
        .ok_or_else(|| crate::utils::AppError::AuthenticationError("未授权访问".to_string()))
}

pub async fn get_dashboard_stats(
    pool: web::Data<DbPool>,
    req: HttpRequest,
) -> AppResult<impl Responder> {
    let claims = extract_claims(&req).await?;
    let result = StatisticsService::get_dashboard_stats(pool.get_ref(), &claims).await?;
    Ok(HttpResponse::Ok().json(ApiResponse::success(result)))
}

pub fn statistics_routes(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/statistics")
            .route("/dashboard", web::get().to(get_dashboard_stats))
    );
}

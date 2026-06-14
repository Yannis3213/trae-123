use actix_web::{web, HttpResponse, Responder};
use serde_json::json;
use uuid::Uuid;

use crate::AppData;
use crate::models::*;
use crate::middleware::UserContext;

async fn get_current_user(db: &AppData, user_id: &str) -> Option<User> {
    let id = match Uuid::parse_str(user_id) {
        Ok(id) => id,
        Err(_) => return None,
    };
    let db = db.lock().await;
    db.get_user_by_id(id).ok().flatten()
}

pub async fn login(
    db: web::Data<AppData>,
    req: web::Json<LoginRequest>,
) -> impl Responder {
    let db = db.lock().await;
    match db.get_user_by_username(&req.username) {
        Ok(Some(user)) => {
            let token = user.id.to_string();
            HttpResponse::Ok().json(ApiResponse {
                success: true,
                data: Some(LoginResponse { user, token }),
                message: "登录成功".to_string(),
            })
        }
        Ok(None) => HttpResponse::Unauthorized().json(ApiResponse::<()> {
            success: false,
            data: None,
            message: "用户不存在".to_string(),
        }),
        Err(e) => HttpResponse::InternalServerError().json(ApiResponse::<()> {
            success: false,
            data: None,
            message: format!("登录失败: {}", e),
        }),
    }
}

pub async fn list_inspections(
    db: web::Data<AppData>,
    query: web::Query<ListQueryParams>,
    user_ctx: UserContext,
) -> impl Responder {
    let user = match get_current_user(&db, &user_ctx.user_id).await {
        Some(u) => u,
        None => {
            return HttpResponse::Unauthorized().json(ApiResponse::<()> {
                success: false,
                data: None,
                message: "未授权".to_string(),
            });
        }
    };

    let db = db.lock().await;
    match db.list_inspections(&query, &user) {
        Ok(data) => HttpResponse::Ok().json(ApiResponse {
            success: true,
            data: Some(data),
            message: "查询成功".to_string(),
        }),
        Err(e) => HttpResponse::InternalServerError().json(ApiResponse::<()> {
            success: false,
            data: None,
            message: format!("查询失败: {}", e),
        }),
    }
}

pub async fn get_inspection(
    db: web::Data<AppData>,
    path: web::Path<Uuid>,
    user_ctx: UserContext,
) -> impl Responder {
    let user = match get_current_user(&db, &user_ctx.user_id).await {
        Some(u) => u,
        None => {
            return HttpResponse::Unauthorized().json(ApiResponse::<()> {
                success: false,
                data: None,
                message: "未授权".to_string(),
            });
        }
    };

    let id = path.into_inner();
    let db = db.lock().await;
    match db.get_inspection_detail(id) {
        Ok(Some(detail)) => {
            let can_view = match user.role {
                Role::Registrar => {
                    detail.inspection.created_by == user.id
                        || detail.inspection.current_handler_id == Some(user.id)
                }
                Role::Supervisor => {
                    detail.inspection.current_handler_id == Some(user.id)
                        || detail.inspection.status == InspectionStatus::PendingSupervisor
                        || detail.inspection.status == InspectionStatus::ReturnedForCorrection
                }
                Role::Reviewer => {
                    detail.inspection.current_handler_id == Some(user.id)
                        || detail.inspection.status == InspectionStatus::PendingReview
                        || detail.inspection.status == InspectionStatus::Archived
                }
            };

            if !can_view {
                return HttpResponse::Forbidden().json(ApiResponse::<()> {
                    success: false,
                    data: None,
                    message: "无权查看该报验单".to_string(),
                });
            }

            HttpResponse::Ok().json(ApiResponse {
                success: true,
                data: Some(detail),
                message: "查询成功".to_string(),
            })
        }
        Ok(None) => HttpResponse::NotFound().json(ApiResponse::<()> {
            success: false,
            data: None,
            message: "材料报验单不存在".to_string(),
        }),
        Err(e) => HttpResponse::InternalServerError().json(ApiResponse::<()> {
            success: false,
            data: None,
            message: format!("查询失败: {}", e),
        }),
    }
}

pub async fn create_inspection(
    db: web::Data<AppData>,
    req: web::Json<CreateInspectionRequest>,
    user_ctx: UserContext,
) -> impl Responder {
    let user = match get_current_user(&db, &user_ctx.user_id).await {
        Some(u) => u,
        None => {
            return HttpResponse::Unauthorized().json(ApiResponse::<()> {
                success: false,
                data: None,
                message: "未授权".to_string(),
            });
        }
    };

    if user.role != Role::Registrar {
        return HttpResponse::Forbidden().json(ApiResponse::<()> {
            success: false,
            data: None,
            message: "只有材料报验登记员可以创建报验单".to_string(),
        });
    }

    let mut db = db.lock().await;
    match db.create_inspection(&req, &user) {
        Ok(inspection) => HttpResponse::Ok().json(ApiResponse {
            success: true,
            data: Some(inspection),
            message: "创建成功".to_string(),
        }),
        Err(e) => HttpResponse::BadRequest().json(ApiResponse::<()> {
            success: false,
            data: None,
            message: format!("创建失败: {}", e),
        }),
    }
}

pub async fn update_inspection(
    db: web::Data<AppData>,
    path: web::Path<Uuid>,
    req: web::Json<UpdateInspectionRequest>,
    user_ctx: UserContext,
) -> impl Responder {
    let user = match get_current_user(&db, &user_ctx.user_id).await {
        Some(u) => u,
        None => {
            return HttpResponse::Unauthorized().json(ApiResponse::<()> {
                success: false,
                data: None,
                message: "未授权".to_string(),
            });
        }
    };

    let id = path.into_inner();
    let mut db = db.lock().await;
    match db.update_inspection(id, &req, &user) {
        Ok(inspection) => HttpResponse::Ok().json(ApiResponse {
            success: true,
            data: Some(inspection),
            message: "更新成功".to_string(),
        }),
        Err(e) => HttpResponse::BadRequest().json(ApiResponse::<()> {
            success: false,
            data: None,
            message: e.to_string(),
        }),
    }
}

pub async fn submit_for_supervisor(
    db: web::Data<AppData>,
    path: web::Path<Uuid>,
    req: web::Json<SubmitForReviewRequest>,
    user_ctx: UserContext,
) -> impl Responder {
    let user = match get_current_user(&db, &user_ctx.user_id).await {
        Some(u) => u,
        None => {
            return HttpResponse::Unauthorized().json(ApiResponse::<()> {
                success: false,
                data: None,
                message: "未授权".to_string(),
            });
        }
    };

    let id = path.into_inner();
    let mut db = db.lock().await;
    match db.submit_for_supervisor(id, &req, &user) {
        Ok(inspection) => HttpResponse::Ok().json(ApiResponse {
            success: true,
            data: Some(inspection),
            message: "提交成功".to_string(),
        }),
        Err(e) => HttpResponse::BadRequest().json(ApiResponse::<()> {
            success: false,
            data: None,
            message: e.to_string(),
        }),
    }
}

pub async fn supervisor_review(
    db: web::Data<AppData>,
    path: web::Path<Uuid>,
    req: web::Json<ReviewRequest>,
    user_ctx: UserContext,
) -> impl Responder {
    let user = match get_current_user(&db, &user_ctx.user_id).await {
        Some(u) => u,
        None => {
            return HttpResponse::Unauthorized().json(ApiResponse::<()> {
                success: false,
                data: None,
                message: "未授权".to_string(),
            });
        }
    };

    let id = path.into_inner();
    let mut db = db.lock().await;
    match db.supervisor_review(id, &req, &user) {
        Ok(inspection) => HttpResponse::Ok().json(ApiResponse {
            success: true,
            data: Some(inspection),
            message: "审核完成".to_string(),
        }),
        Err(e) => HttpResponse::BadRequest().json(ApiResponse::<()> {
            success: false,
            data: None,
            message: e.to_string(),
        }),
    }
}

pub async fn reviewer_archive(
    db: web::Data<AppData>,
    path: web::Path<Uuid>,
    req: web::Json<ReviewRequest>,
    user_ctx: UserContext,
) -> impl Responder {
    let user = match get_current_user(&db, &user_ctx.user_id).await {
        Some(u) => u,
        None => {
            return HttpResponse::Unauthorized().json(ApiResponse::<()> {
                success: false,
                data: None,
                message: "未授权".to_string(),
            });
        }
    };

    let id = path.into_inner();
    let mut db = db.lock().await;
    match db.reviewer_archive(id, &req, &user) {
        Ok(inspection) => HttpResponse::Ok().json(ApiResponse {
            success: true,
            data: Some(inspection),
            message: "归档完成".to_string(),
        }),
        Err(e) => HttpResponse::BadRequest().json(ApiResponse::<()> {
            success: false,
            data: None,
            message: e.to_string(),
        }),
    }
}

pub async fn batch_action(
    db: web::Data<AppData>,
    req: web::Json<BatchActionRequest>,
    user_ctx: UserContext,
) -> impl Responder {
    let user = match get_current_user(&db, &user_ctx.user_id).await {
        Some(u) => u,
        None => {
            return HttpResponse::Unauthorized().json(ApiResponse::<()> {
                success: false,
                data: None,
                message: "未授权".to_string(),
            });
        }
    };

    let mut db = db.lock().await;
    let result = match req.action.as_str() {
        "submit" => match user.role {
            Role::Registrar => db.batch_submit(&req.ids, req.opinion.as_deref(), &user),
            _ => {
                return HttpResponse::Forbidden().json(ApiResponse::<()> {
                    success: false,
                    data: None,
                    message: "只有材料报验登记员可以批量提交".to_string(),
                });
            }
        },
        "approve" => match user.role {
            Role::Supervisor => db.batch_supervisor_review(
                &req.ids,
                true,
                req.opinion.as_deref().unwrap_or("审核通过"),
                &user,
            ),
            _ => {
                return HttpResponse::Forbidden().json(ApiResponse::<()> {
                    success: false,
                    data: None,
                    message: "只有审核主管可以批量审核通过".to_string(),
                });
            }
        },
        "return" => match user.role {
            Role::Supervisor => db.batch_supervisor_review(
                &req.ids,
                false,
                req.opinion.as_deref().unwrap_or("退回补正"),
                &user,
            ),
            _ => {
                return HttpResponse::Forbidden().json(ApiResponse::<()> {
                    success: false,
                    data: None,
                    message: "只有审核主管可以批量退回".to_string(),
                });
            }
        },
        _ => {
            return HttpResponse::BadRequest().json(ApiResponse::<()> {
                success: false,
                data: None,
                message: "不支持的批量操作".to_string(),
            });
        }
    };

    match result {
        Ok(data) => HttpResponse::Ok().json(ApiResponse {
            success: true,
            data: Some(data),
            message: "批量操作完成".to_string(),
        }),
        Err(e) => HttpResponse::InternalServerError().json(ApiResponse::<()> {
            success: false,
            data: None,
            message: format!("批量操作失败: {}", e),
        }),
    }
}

pub async fn add_attachment(
    db: web::Data<AppData>,
    path: web::Path<Uuid>,
    req: web::Json<AddAttachmentRequest>,
    user_ctx: UserContext,
) -> impl Responder {
    let user = match get_current_user(&db, &user_ctx.user_id).await {
        Some(u) => u,
        None => {
            return HttpResponse::Unauthorized().json(ApiResponse::<()> {
                success: false,
                data: None,
                message: "未授权".to_string(),
            });
        }
    };

    let id = path.into_inner();
    let mut db = db.lock().await;

    let inspection = match db.get_inspection_by_id(id) {
        Ok(Some(i)) => i,
        Ok(None) => {
            return HttpResponse::NotFound().json(ApiResponse::<()> {
                success: false,
                data: None,
                message: "材料报验单不存在".to_string(),
            });
        }
        Err(e) => {
            return HttpResponse::InternalServerError().json(ApiResponse::<()> {
                success: false,
                data: None,
                message: format!("查询失败: {}", e),
            });
        }
    };

    let can_add = match user.role {
        Role::Registrar => {
            inspection.status == InspectionStatus::Draft
                || inspection.status == InspectionStatus::ReturnedForCorrection
        }
        Role::Supervisor => inspection.status == InspectionStatus::PendingSupervisor,
        Role::Reviewer => false,
    };

    if !can_add {
        return HttpResponse::Forbidden().json(ApiResponse::<()> {
            success: false,
            data: None,
            message: "当前状态下不能添加附件".to_string(),
        });
    }

    match db.add_attachment(id, &req, &user) {
        Ok(attachment) => HttpResponse::Ok().json(ApiResponse {
            success: true,
            data: Some(attachment),
            message: "附件添加成功".to_string(),
        }),
        Err(e) => HttpResponse::BadRequest().json(ApiResponse::<()> {
            success: false,
            data: None,
            message: format!("附件添加失败: {}", e),
        }),
    }
}

pub async fn add_audit_note(
    db: web::Data<AppData>,
    path: web::Path<Uuid>,
    req: web::Json<AddAuditNoteRequest>,
    user_ctx: UserContext,
) -> impl Responder {
    let user = match get_current_user(&db, &user_ctx.user_id).await {
        Some(u) => u,
        None => {
            return HttpResponse::Unauthorized().json(ApiResponse::<()> {
                success: false,
                data: None,
                message: "未授权".to_string(),
            });
        }
    };

    let id = path.into_inner();
    let mut db = db.lock().await;

    match db.add_audit_note(id, &req.note_type, &req.content, &user, None) {
        Ok(_) => HttpResponse::Ok().json(ApiResponse {
            success: true,
            data: Some(json!({ "status": "ok" })),
            message: "备注添加成功".to_string(),
        }),
        Err(e) => HttpResponse::BadRequest().json(ApiResponse::<()> {
            success: false,
            data: None,
            message: format!("备注添加失败: {}", e),
        }),
    }
}

pub async fn get_warning_stats(
    db: web::Data<AppData>,
    user_ctx: UserContext,
) -> impl Responder {
    let user = match get_current_user(&db, &user_ctx.user_id).await {
        Some(u) => u,
        None => {
            return HttpResponse::Unauthorized().json(ApiResponse::<()> {
                success: false,
                data: None,
                message: "未授权".to_string(),
            });
        }
    };

    let db = db.lock().await;
    match db.get_warning_stats(&user) {
        Ok(stats) => HttpResponse::Ok().json(ApiResponse {
            success: true,
            data: Some(stats),
            message: "查询成功".to_string(),
        }),
        Err(e) => HttpResponse::InternalServerError().json(ApiResponse::<()> {
            success: false,
            data: None,
            message: format!("查询失败: {}", e),
        }),
    }
}

pub async fn get_current_user_info(
    db: web::Data<AppData>,
    user_ctx: UserContext,
) -> impl Responder {
    match get_current_user(&db, &user_ctx.user_id).await {
        Some(user) => HttpResponse::Ok().json(ApiResponse {
            success: true,
            data: Some(user),
            message: "查询成功".to_string(),
        }),
        None => HttpResponse::Unauthorized().json(ApiResponse::<()> {
            success: false,
            data: None,
            message: "未授权".to_string(),
        }),
    }
}

pub fn config(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/api")
            .route("/login", web::post().to(login))
            .route("/me", web::get().to(get_current_user_info))
            .route("/inspections", web::get().to(list_inspections))
            .route("/inspections", web::post().to(create_inspection))
            .route("/inspections/batch", web::post().to(batch_action))
            .route("/inspections/{id}", web::get().to(get_inspection))
            .route("/inspections/{id}", web::put().to(update_inspection))
            .route(
                "/inspections/{id}/submit",
                web::post().to(submit_for_supervisor),
            )
            .route(
                "/inspections/{id}/supervisor-review",
                web::post().to(supervisor_review),
            )
            .route(
                "/inspections/{id}/archive",
                web::post().to(reviewer_archive),
            )
            .route(
                "/inspections/{id}/attachments",
                web::post().to(add_attachment),
            )
            .route(
                "/inspections/{id}/audit-notes",
                web::post().to(add_audit_note),
            )
            .route("/warning-stats", web::get().to(get_warning_stats)),
    );
}

#[macro_use]
extern crate rocket;

mod database;
mod handlers;
pub mod middleware;
pub mod models;

use database::init_database;
use handlers::auth::*;
use handlers::stats::*;
use handlers::tasks::*;
use middleware::*;
use rocket::http::Status;
use rocket::serde::json::Json;
use std::path::PathBuf;

use crate::models::ApiResponse;

#[get("/")]
fn index() -> (Status, Json<ApiResponse<serde_json::Value>>) {
    (
        Status::Ok,
        Json(ApiResponse::success(serde_json::json!({
            "name": "眼科诊所-月底集中处理随访任务系统 API",
            "version": "1.0.0",
            "status": "running",
            "docs": "访问 /api 查看 API 文档"
        }))),
    )
}

#[get("/api")]
fn api_root() -> (Status, Json<ApiResponse<serde_json::Value>>) {
    (
        Status::Ok,
        Json(ApiResponse::success(serde_json::json!({
            "endpoints": {
                "auth": {
                    "POST /api/auth/login": "登录",
                    "GET /api/auth/me": "获取当前用户信息",
                    "GET /api/auth/users": "获取用户列表",
                },
                "tasks": {
                    "GET /api/tasks": "获取随访任务列表",
                    "GET /api/tasks/queue": "获取月底队列",
                    "GET /api/tasks/:id": "获取随访任务详情",
                    "POST /api/tasks": "创建随访任务",
                    "PUT /api/tasks/:id/evidence": "补正材料",
                    "POST /api/tasks/:id/process": "眼科医生办理核验",
                    "POST /api/tasks/:id/verify": "运营主管复核收口",
                    "POST /api/tasks/:id/reject": "退回补正",
                    "POST /api/tasks/batch": "月底批量处理",
                    "GET /api/tasks/:id/attachments": "获取附件列表",
                    "POST /api/tasks/:id/attachments": "上传附件",
                    "GET /api/tasks/:id/logs": "获取处理日志",
                    "GET /api/tasks/:id/anomaly-causes": "获取异常原因",
                },
                "stats": {
                    "GET /api/stats/summary": "获取统计摘要",
                },
                "summaries": {
                    "GET /api/summaries/preoperative": "获取术前评估摘要",
                    "GET /api/summaries/surgery": "获取手术排程摘要",
                    "GET /api/summaries/postoperative": "获取术后随访摘要",
                    "GET /api/preoperative/:id": "获取术前评估详情",
                    "GET /api/surgery/:id": "获取手术排程详情",
                    "GET /api/postoperative/:id": "获取术后随访详情",
                }
            }
        }))),
    )
}

#[launch]
fn rocket() -> _ {
    println!("============================================================");
    println!("眼科诊所-月底集中处理随访任务系统 API Server");
    println!("============================================================");

    match init_database("data/app.db") {
        Ok(_) => println!("数据库已初始化: backend/data/app.db"),
        Err(e) => {
            eprintln!("数据库初始化失败: {}", e);
            std::process::exit(1);
        }
    }

    println!("服务地址: http://localhost:8007");
    println!("前端地址: http://localhost:3007");
    println!("============================================================");

    rocket::build()
        .attach(CORS)
        .mount("/", routes![index, api_root, options_handler])
        .mount(
            "/api",
            routes![
                login,
                get_me,
                get_users,
                get_tasks,
                get_task_queue,
                get_task_detail,
                create_task,
                update_evidence,
                process_task,
                verify_task,
                reject_task,
                batch_process,
                get_attachments,
                add_attachment,
                get_logs,
                get_anomaly_causes,
                get_stats_summary,
                get_preoperative_summaries,
                get_surgery_summaries,
                get_postoperative_summaries,
                get_preoperative_detail,
                get_surgery_detail,
                get_postoperative_detail,
            ],
        )
}

#[options("/<_path..>")]
fn options_handler(_path: PathBuf) -> Status {
    Status::NoContent
}

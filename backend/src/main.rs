#[macro_use]
extern crate rocket;

mod db;
mod models;

use db::Database;
use models::*;
use rocket::http::{ContentType, Status};
use rocket::serde::json::Json;
use rocket::{Build, Rocket, State};
use std::sync::Arc;
use chrono::Utc;

type Db = Arc<Database>;

#[get("/users")]
fn list_users(db: &State<Db>) -> Json<Vec<User>> {
    match db.list_users() {
        Ok(users) => Json(users),
        Err(_) => Json(vec![]),
    }
}

#[get("/users/<id>")]
fn get_user(db: &State<Db>, id: String) -> Option<Json<User>> {
    match db.get_user(&id) {
        Ok(Some(user)) => Some(Json(user)),
        _ => None,
    }
}

#[get("/users/username/<username>")]
fn get_user_by_username(db: &State<Db>, username: String) -> Option<Json<User>> {
    match db.get_user_by_username(&username) {
        Ok(Some(user)) => Some(Json(user)),
        _ => None,
    }
}

#[get("/reservations?<status>&<date_from>&<date_to>&<keyword>")]
fn list_reservations(
    db: &State<Db>,
    status: Option<String>,
    date_from: Option<String>,
    date_to: Option<String>,
    keyword: Option<String>,
) -> Json<Vec<ExperimentReservation>> {
    match db.list_reservations(
        status.as_deref(),
        date_from.as_deref(),
        date_to.as_deref(),
        keyword.as_deref(),
    ) {
        Ok(list) => Json(list),
        Err(_) => Json(vec![]),
    }
}

#[get("/reservations/<id>")]
fn get_reservation(db: &State<Db>, id: String) -> Option<Json<ExperimentReservation>> {
    match db.get_reservation(&id) {
        Ok(Some(r)) => Some(Json(r)),
        _ => None,
    }
}

#[post("/reservations", format = "json", data = "<req>")]
fn create_reservation(
    db: &State<Db>,
    req: Json<CreateReservationRequest>,
) -> Result<Json<ExperimentReservation>, (Status, Json<String>)> {
    match db.create_reservation(&req.into_inner()) {
        Ok(Ok(r)) => Ok(Json(r)),
        Ok(Err(e)) => Err((Status::BadRequest, Json(e))),
        Err(_) => Err((Status::InternalServerError, Json("数据库错误".to_string()))),
    }
}

#[put("/reservations", format = "json", data = "<req>")]
fn update_reservation(
    db: &State<Db>,
    req: Json<UpdateReservationRequest>,
) -> Result<Json<ExperimentReservation>, (Status, Json<String>)> {
    match db.update_reservation(&req.into_inner()) {
        Ok(Ok(r)) => Ok(Json(r)),
        Ok(Err(e)) => Err((Status::BadRequest, Json(e))),
        Err(_) => Err((Status::InternalServerError, Json("数据库错误".to_string()))),
    }
}

#[post("/reservations/transition", format = "json", data = "<req>")]
fn transition_status(
    db: &State<Db>,
    req: Json<StatusTransitionRequest>,
) -> Result<Json<ExperimentReservation>, (Status, Json<String>)> {
    match db.transition_status(&req.into_inner()) {
        Ok(Ok(r)) => Ok(Json(r)),
        Ok(Err(e)) => Err((Status::BadRequest, Json(e))),
        Err(_) => Err((Status::InternalServerError, Json("数据库错误".to_string()))),
    }
}

#[post("/reservations/bulk-transition", format = "json", data = "<req>")]
fn bulk_transition_status(
    db: &State<Db>,
    req: Json<BulkStatusTransitionRequest>,
) -> Result<Json<BulkResult>, Status> {
    match db.bulk_transition_status(&req.into_inner()) {
        Ok(r) => Ok(Json(r)),
        Err(_) => Err(Status::InternalServerError),
    }
}

#[post("/reservations/supplement", format = "json", data = "<req>")]
fn add_supplemental_record(
    db: &State<Db>,
    req: Json<SupplementalRecordRequest>,
) -> Result<Json<ReservationRecord>, (Status, Json<String>)> {
    match db.add_supplemental_record(&req.into_inner()) {
        Ok(Ok(r)) => Ok(Json(r)),
        Ok(Err(e)) => Err((Status::BadRequest, Json(e))),
        Err(_) => Err((Status::InternalServerError, Json("数据库错误".to_string()))),
    }
}

#[get("/reservations/<id>/records")]
fn list_records(db: &State<Db>, id: String) -> Json<Vec<ReservationRecord>> {
    match db.list_records(&id) {
        Ok(list) => Json(list),
        Err(_) => Json(vec![]),
    }
}

#[get("/reservations/<id>/audit")]
fn list_audit_logs(db: &State<Db>, id: String) -> Json<Vec<AuditLog>> {
    match db.list_audit_logs(&id) {
        Ok(list) => Json(list),
        Err(_) => Json(vec![]),
    }
}

#[post("/export", format = "json", data = "<req>")]
fn export_reservations(
    db: &State<Db>,
    req: Json<ExportRequest>,
) -> Result<(ContentType, String), Status> {
    let list = match db.list_reservations(
        req.status_filter.as_deref(),
        req.date_from.as_deref(),
        req.date_to.as_deref(),
        req.keyword.as_deref(),
    ) {
        Ok(l) => l,
        Err(_) => return Err(Status::InternalServerError),
    };

    let export_time = Utc::now().format("%Y-%m-%d %H:%M:%S").to_string();
    let mut wtr = csv::Writer::from_writer(vec![]);

    wtr.write_record(&[
        "实验预约单号",
        "课程名称",
        "实验项目",
        "实验室",
        "班级",
        "学生人数",
        "实验助教",
        "预约日期",
        "时间节次",
        "当前状态",
        "处理人",
        "版本",
        "实验目的",
        "创建时间",
        "更新时间",
        "导出时间",
    ]).map_err(|_| Status::InternalServerError)?;

    for r in &list {
        wtr.write_record(&[
            r.reservation_no.clone(),
            r.course_name.clone(),
            r.experiment_name.clone(),
            r.lab_room.clone(),
            r.class_name.clone(),
            r.student_count.to_string(),
            r.ta_name.clone(),
            r.scheduled_date.clone(),
            r.scheduled_time_slot.clone(),
            r.status.as_str().to_string(),
            r.handler_name.clone().unwrap_or_default(),
            r.version.to_string(),
            r.experiment_purpose.clone(),
            r.created_at.format("%Y-%m-%d %H:%M:%S").to_string(),
            r.updated_at.format("%Y-%m-%d %H:%M:%S").to_string(),
            export_time.clone(),
        ]).map_err(|_| Status::InternalServerError)?;
    }

    let data = String::from_utf8(wtr.into_inner().map_err(|_| Status::InternalServerError)?)
        .map_err(|_| Status::InternalServerError)?;

    Ok((ContentType::CSV, data))
}

#[get("/health")]
fn health() -> &'static str {
    "OK"
}

fn rocket() -> Rocket<Build> {
    let db = Arc::new(Database::new("lab_reservation.db").expect("Failed to open database"));
    db.init_schema().expect("Failed to init schema");
    db.seed_data().expect("Failed to seed data");
    db.seed_demo_reservations().expect("Failed to seed demo reservations");

    let cors = rocket_cors::CorsOptions {
        allowed_origins: rocket_cors::AllowedOrigins::some_exact(&[
            "http://localhost:3001",
            "http://127.0.0.1:3001",
        ]),
        allowed_methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"]
            .iter()
            .map(|s| s.parse().unwrap())
            .collect(),
        allowed_headers: rocket_cors::AllowedHeaders::some(&["Content-Type", "Authorization", "Accept"]),
        allow_credentials: true,
        ..Default::default()
    }
    .to_cors()
    .expect("CORS configuration failed");

    rocket::build()
        .attach(cors)
        .manage(db)
        .mount(
            "/api",
            routes![
                health,
                list_users,
                get_user,
                get_user_by_username,
                list_reservations,
                get_reservation,
                create_reservation,
                update_reservation,
                transition_status,
                bulk_transition_status,
                add_supplemental_record,
                list_records,
                list_audit_logs,
                export_reservations,
            ],
        )
}

#[launch]
fn launch_rocket() -> Rocket<Build> {
    let config = rocket::Config {
        port: 8001,
        address: std::net::IpAddr::V4(std::net::Ipv4Addr::new(0, 0, 0, 0)),
        ..rocket::Config::debug_default()
    };
    rocket().configure(config)
}

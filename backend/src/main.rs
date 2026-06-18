#[macro_use] extern crate rocket;

mod db;
mod models;
mod routes;

use rocket::fairing::{Fairing, Info, Kind};
use rocket::http::{Header, Method, Status};
use rocket::serde::json::Json;
use rocket::{Request, Response};
use std::path::PathBuf;

use models::*;
use routes::tickets::DbState;

pub struct CORS;

#[rocket::async_trait]
impl Fairing for CORS {
    fn info(&self) -> Info {
        Info {
            name: "CORS",
            kind: Kind::Response,
        }
    }

    async fn on_response<'r>(&self, _request: &'r Request<'_>, response: &mut Response<'r>) {
        response.set_header(Header::new("Access-Control-Allow-Origin", "http://localhost:3005"));
        response.set_header(Header::new("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS"));
        response.set_header(Header::new("Access-Control-Allow-Headers", "Content-Type, Authorization"));
        response.set_header(Header::new("Access-Control-Allow-Credentials", "true"));
    }
}

#[options("/<_path..>")]
fn options(_path: PathBuf) -> Status {
    Status::Ok
}

#[get("/health")]
fn health() -> &'static str {
    "OK"
}

#[post("/login", data = "<req>")]
fn login(req: Json<LoginRequest>) -> Json<UserInfo> {
    let role_display = match req.role.as_str() {
        "material_clerk" => "物料员",
        "quality_engineer" => "品质工程师",
        "production_manager" => "生产经理",
        _ => "未知角色",
    };

    Json(UserInfo {
        username: req.username.clone(),
        role: req.role.clone(),
        role_display: role_display.to_string(),
    })
}

#[launch]
fn rocket() -> _ {
    let db_path = std::env::var("DB_PATH").unwrap_or_else(|_| "data/factory.db".to_string());

    db::init_db(&db_path).expect("Failed to initialize database");
    db::seed_data(&db_path).expect("Failed to seed data");

    println!("Database initialized at: {}", db_path);
    println!("Server starting on port 8005");

    rocket::build()
        .attach(CORS)
        .manage(DbState { db_path })
        .mount("/", routes![options])
        .mount("/api", routes![health, login])
        .mount("/api", routes![
            routes::tickets::get_tickets,
            routes::tickets::get_ticket_detail,
            routes::tickets::update_ticket,
            routes::tickets::batch_update_tickets,
            routes::tickets::export_tickets,
            routes::audit::get_audit_logs,
            routes::audit::get_ticket_audit_logs,
        ])
}

#[macro_use]
extern crate rocket;

mod db;
mod handlers;
mod models;

use rocket::http::Header;
use rocket::{Request, Response};
use rocket::fairing::{Fairing, Info, Kind};

pub struct Cors;

#[rocket::async_trait]
impl Fairing for Cors {
    fn info(&self) -> Info {
        Info {
            name: "CORS Fairing",
            kind: Kind::Response,
        }
    }

    async fn on_response<'r>(&self, _request: &'r Request<'_>, response: &mut Response<'r>) {
        response.set_header(Header::new("Access-Control-Allow-Origin", "http://localhost:3010"));
        response.set_header(Header::new("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS"));
        response.set_header(Header::new("Access-Control-Allow-Headers", "Content-Type, Authorization"));
        response.set_header(Header::new("Access-Control-Allow-Credentials", "true"));
    }
}

#[rocket::main]
async fn main() {
    let db = db::Db::init().expect("数据库初始化失败");
    db.create_tables().expect("数据表创建失败");
    db.seed_data().expect("种子数据初始化失败");

    let config = rocket::Config {
        port: 8010,
        ..rocket::Config::default()
    };

    let _ = rocket::custom(config)
        .manage(db)
        .attach(Cors)
        .mount("/api", routes![
            handlers::login,
            handlers::get_users,
            handlers::list_requisitions,
            handlers::get_requisition,
            handlers::create_requisition,
            handlers::update_requisition,
            handlers::change_status,
            handlers::batch_action,
            handlers::get_operation_logs,
            handlers::get_stats,
            handlers::reset_seed,
        ])
        .launch()
        .await;
}

mod db;
mod handlers;
mod middleware;
mod models;

use actix_cors::Cors;
use actix_web::{web, App, HttpServer};
use tokio::sync::Mutex;

use db::Database;
use db::schema::init_db;
use db::seed::seed_demo_data;

const PORT: u16 = 8006;
const DB_PATH: &str = "data/app.db";

pub type AppData = Mutex<Database>;

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    env_logger::init_from_env(env_logger::Env::new().default_filter_or("info"));

    let conn = init_db(DB_PATH).expect("数据库初始化失败");
    seed_demo_data(&conn).expect("演示数据初始化失败");

    let db = Database::new(conn);
    let app_data = web::Data::new(Mutex::new(db));

    log::info!("材料报验系统后端启动，端口: {}", PORT);
    log::info!("API 地址: http://localhost:{}/api", PORT);
    log::info!("数据库路径: {}", DB_PATH);

    HttpServer::new(move || {
        let cors = Cors::default()
            .allowed_origin("http://localhost:3006")
            .allowed_methods(vec!["GET", "POST", "PUT", "DELETE", "OPTIONS"])
            .allowed_headers(vec![
                actix_web::http::header::CONTENT_TYPE,
                actix_web::http::header::HeaderName::from_static("x-user-id"),
            ])
            .max_age(3600);

        App::new()
            .wrap(cors)
            .app_data(app_data.clone())
            .configure(handlers::config)
    })
    .bind(("0.0.0.0", PORT))?
    .run()
    .await
}

use actix_cors::Cors;
use actix_web::{web, App, HttpServer};
use dotenv::dotenv;
use std::env;

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    dotenv().ok();
    env_logger::init();

    let database_url = env::var("DATABASE_URL").expect("DATABASE_URL must be set");
    let pool = budget_backend::db::init_pool(&database_url).await
        .expect("Failed to create database pool");

    budget_backend::db::schema::create_tables(&pool).await
        .expect("Failed to create tables");

    budget_backend::db::seed::seed(&pool).await
        .expect("Failed to seed database");

    println!("Starting server at http://0.0.0.0:8002");

    HttpServer::new(move || {
        let cors = Cors::default()
            .allowed_origin("http://localhost:3002")
            .allowed_methods(vec!["GET", "POST", "PUT", "DELETE", "OPTIONS"])
            .allowed_headers(vec!["Content-Type", "Authorization"])
            .max_age(3600);

        App::new()
            .wrap(cors)
            .app_data(web::Data::new(pool.clone()))
            .route("/health", web::get().to(|| async { "OK" }))
            .configure(budget_backend::handlers::config)
    })
    .bind("0.0.0.0:8002")?
    .run()
    .await
}

use actix_cors::Cors;
use actix_web::{web, App, HttpServer, middleware::Logger};
use dotenv::dotenv;
use std::env;

use replenishment_backend::*;

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    dotenv().ok();
    env_logger::init_from_env(env_logger::Env::new().default_filter_or("info"));

    let host = env::var("SERVER_HOST").unwrap_or_else(|_| "127.0.0.1".to_string());
    let port: u16 = env::var("SERVER_PORT")
        .unwrap_or_else(|_| "8009".to_string())
        .parse()
        .unwrap_or(8009);
    let frontend_url = env::var("FRONTEND_URL").unwrap_or_else(|_| "http://127.0.0.1:3009".to_string());

    let pool = init_pool().await.expect("Failed to initialize database pool");

    println!("Starting server at http://{}:{}", host, port);
    println!("Frontend URL: {}", frontend_url);

    HttpServer::new(move || {
        let cors = Cors::default()
            .allowed_origin(&frontend_url)
            .allowed_origin("http://localhost:3009")
            .allowed_origin("http://127.0.0.1:3009")
            .allowed_methods(vec!["GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"])
            .allowed_headers(vec!["Content-Type", "Authorization", "Accept"])
            .expose_headers(vec!["Content-Type", "Authorization"])
            .supports_credentials()
            .max_age(3600);

        App::new()
            .app_data(web::Data::new(pool.clone()))
            .wrap(Logger::default())
            .wrap(cors)
            .service(
                web::scope("/api/v1")
                    .configure(auth_routes)
                    .service(
                        web::scope("")
                            .wrap(AuthMiddleware::new())
                            .configure(statistics_routes)
                            .configure(order_routes)
                            .configure(import_routes)
                    )
            )
            .route("/health", web::get().to(|| async { "OK" }))
    })
    .bind((host.as_str(), port))?
    .run()
    .await?;

    Ok(())
}

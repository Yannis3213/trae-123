use axum::{
    extract::Request,
    middleware::Next,
    response::Response,
};

pub async fn logging_middleware(request: Request, next: Next) -> Response {
    let method = request.method().clone();
    let uri = request.uri().clone();
    println!("[{}] {}", method, uri);

    let response = next.run(request).await;

    let status = response.status();
    println!("[{}] {} -> {}", method, uri, status);

    response
}

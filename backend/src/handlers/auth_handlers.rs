use actix_web::{web, HttpResponse, Responder, get, post, put};
use crate::AppState;
use crate::models::*;
use crate::auth;
use argon2::{Argon2, PasswordHash, PasswordVerifier};
use rusqlite::params;
use uuid::Uuid;

#[post("/login")]
pub async fn login(
    state: web::Data<AppState>,
    req: web::Json<LoginRequest>,
) -> impl Responder {
    let db = state.db.lock().unwrap();
    
    let result = db.query_row(
        "SELECT id, username, password_hash, real_name, role, created_at FROM users WHERE username = ?1",
        params![req.username],
        |row| {
            Ok(User {
                id: row.get(0)?,
                username: row.get(1)?,
                password_hash: row.get(2)?,
                real_name: row.get(3)?,
                role: row.get(4)?,
                created_at: row.get(5)?,
            })
        },
    );

    let user = match result {
        Ok(u) => u,
        Err(_) => {
            return HttpResponse::Unauthorized().json(ApiResponse::<()> {
                success: false,
                message: "用户名或密码错误".to_string(),
                data: None,
                exception_type: None,
            });
        }
    };

    let parsed_hash = match PasswordHash::new(&user.password_hash) {
        Ok(h) => h,
        Err(_) => {
            return HttpResponse::InternalServerError().json(ApiResponse::<()> {
                success: false,
                message: "密码验证失败".to_string(),
                data: None,
                exception_type: None,
            });
        }
    };

    let argon2 = Argon2::default();
    if argon2.verify_password(req.password.as_bytes(), &parsed_hash).is_err() {
        return HttpResponse::Unauthorized().json(ApiResponse::<()> {
            success: false,
            message: "用户名或密码错误".to_string(),
            data: None,
            exception_type: None,
        });
    }

    let token = match auth::create_token(&user.id, &user.username, &user.role, &user.real_name, &state.jwt_secret) {
        Ok(t) => t,
        Err(_) => {
            return HttpResponse::InternalServerError().json(ApiResponse::<()> {
                success: false,
                message: "生成令牌失败".to_string(),
                data: None,
                exception_type: None,
            });
        }
    };

    HttpResponse::Ok().json(ApiResponse {
        success: true,
        message: "登录成功".to_string(),
        data: Some(LoginResponse { token, user }),
        exception_type: None,
    })
}

#[get("/users")]
pub async fn get_users(state: web::Data<AppState>) -> impl Responder {
    let db = state.db.lock().unwrap();
    
    let mut stmt = db.prepare(
        "SELECT id, username, password_hash, real_name, role, created_at FROM users ORDER BY role, username"
    ).unwrap();
    
    let users: Vec<User> = stmt.query_map([], |row| {
        Ok(User {
            id: row.get(0)?,
            username: row.get(1)?,
            password_hash: row.get(2)?,
            real_name: row.get(3)?,
            role: row.get(4)?,
            created_at: row.get(5)?,
        })
    }).unwrap().filter_map(Result::ok).collect();

    HttpResponse::Ok().json(ApiResponse {
        success: true,
        message: "获取成功".to_string(),
        data: Some(users),
        exception_type: None,
    })
}

use axum::{
    extract::State,
    Json,
};
use serde::{Deserialize, Serialize};
use crate::db::DbPool;
use crate::models::User;
use crate::utils::{ApiResponse, hash_password};

#[derive(Debug, Deserialize)]
pub struct LoginRequest {
    pub username: String,
    pub password: String,
}

#[derive(Debug, Serialize)]
pub struct UserInfo {
    pub id: String,
    pub username: String,
    pub role: String,
    pub created_at: String,
}

impl From<User> for UserInfo {
    fn from(user: User) -> Self {
        Self {
            id: user.id,
            username: user.username,
            role: user.role,
            created_at: user.created_at,
        }
    }
}

pub async fn login(
    State(pool): State<DbPool>,
    Json(req): Json<LoginRequest>,
) -> Json<ApiResponse<UserInfo>> {
    let conn = pool.lock().await;
    let expected_hash = hash_password(&req.password);

    let user_result = conn.query_row(
        "SELECT id, username, password_hash, role, created_at FROM users WHERE username = ?1",
        [&req.username],
        |row| {
            Ok(User {
                id: row.get(0)?,
                username: row.get(1)?,
                password_hash: row.get(2)?,
                role: row.get(3)?,
                created_at: row.get(4)?,
            })
        },
    );

    match user_result {
        Ok(user) => {
            if user.password_hash == expected_hash {
                Json(ApiResponse::success(user.into()))
            } else {
                Json(ApiResponse::error(401, "用户名或密码错误"))
            }
        }
        Err(_) => Json(ApiResponse::error(401, "用户名或密码错误")),
    }
}

pub async fn list_users(
    State(pool): State<DbPool>,
) -> Json<ApiResponse<Vec<UserInfo>>> {
    let conn = pool.lock().await;
    let mut stmt = match conn.prepare(
        "SELECT id, username, password_hash, role, created_at FROM users ORDER BY created_at ASC"
    ) {
        Ok(s) => s,
        Err(e) => return Json(ApiResponse::error(500, &format!("数据库错误: {}", e))),
    };

    let users_iter = match stmt.query_map([], |row| {
        Ok(User {
            id: row.get(0)?,
            username: row.get(1)?,
            password_hash: row.get(2)?,
            role: row.get(3)?,
            created_at: row.get(4)?,
        })
    }) {
        Ok(iter) => iter,
        Err(e) => return Json(ApiResponse::error(500, &format!("数据库错误: {}", e))),
    };

    let mut users = Vec::new();
    for user in users_iter {
        match user {
            Ok(u) => users.push(u.into()),
            Err(e) => return Json(ApiResponse::error(500, &format!("数据库错误: {}", e))),
        }
    }

    Json(ApiResponse::success(users))
}

use crate::database::get_connection;
use crate::middleware::*;
use crate::models::*;
use bcrypt::verify;
use rocket::http::Status;
use rocket::serde::json::Json;
use rusqlite::params;

#[post("/auth/login", data = "<req>")]
pub fn login(
    req: Json<LoginRequest>,
) -> Result<(Status, Json<ApiResponse<LoginResponse>>), (Status, Json<ApiResponse<()>>)> {
    let conn = get_connection().map_err(|e| bad_request_response(&e.to_string()))?;

    let mut stmt = conn
        .prepare("SELECT id, username, password_hash, real_name, role, created_at FROM users WHERE username = ?1")
        .map_err(|e| bad_request_response(&e.to_string()))?;

    let user_result = stmt.query_row(params![req.username], |row| {
        let role_str: String = row.get(4)?;
        let role = match role_str.as_str() {
            "optometrist" => UserRole::Optometrist,
            "ophthalmologist" => UserRole::Ophthalmologist,
            "operations_manager" => UserRole::OperationsManager,
            _ => return Err(rusqlite::Error::InvalidColumnName(role_str)),
        };

        Ok(User {
            id: uuid::Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
            username: row.get(1)?,
            password_hash: row.get(2)?,
            real_name: row.get(3)?,
            role,
            created_at: chrono::DateTime::parse_from_rfc3339(&row.get::<_, String>(5)?)
                .unwrap()
                .with_timezone(&chrono::Utc),
        })
    });

    match user_result {
        Ok(user) => {
            match verify(&req.password, &user.password_hash) {
                Ok(true) => {
                    let user_info = UserInfo {
                        id: user.id,
                        username: user.username.clone(),
                        real_name: user.real_name.clone(),
                        role: user.role,
                    };

                    match create_jwt(&user_info) {
                        Ok(token) => {
                            let response = LoginResponse { token, user: user_info };
                            Ok((Status::Ok, Json(ApiResponse::success(response))))
                        }
                        Err(e) => Err(bad_request_response(&format!(
                            "Token generation failed: {}",
                            e
                        ))),
                    }
                }
                Ok(false) => Err(forbidden_response("用户名或密码错误")),
                Err(e) => Err(bad_request_response(&e.to_string())),
            }
        }
        Err(_) => Err(forbidden_response("用户名或密码错误")),
    }
}

#[get("/auth/me")]
pub fn get_me(
    auth: AuthGuard,
) -> Result<(Status, Json<ApiResponse<UserInfo>>), (Status, Json<ApiResponse<()>>)> {
    let conn = get_connection().map_err(|e| bad_request_response(&e.to_string()))?;

    let mut stmt = conn
        .prepare("SELECT id, username, real_name, role FROM users WHERE id = ?1")
        .map_err(|e| bad_request_response(&e.to_string()))?;

    let user_result = stmt.query_row(params![auth.user.id.to_string()], |row| {
        let role_str: String = row.get(3)?;
        let role = match role_str.as_str() {
            "optometrist" => UserRole::Optometrist,
            "ophthalmologist" => UserRole::Ophthalmologist,
            "operations_manager" => UserRole::OperationsManager,
            _ => return Err(rusqlite::Error::InvalidColumnName(role_str)),
        };

        Ok(UserInfo {
            id: uuid::Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
            username: row.get(1)?,
            real_name: row.get(2)?,
            role,
        })
    });

    match user_result {
        Ok(user) => Ok((Status::Ok, Json(ApiResponse::success(user)))),
        Err(_) => Err(not_found_response("用户不存在")),
    }
}

#[get("/auth/users")]
pub fn get_users(
    auth: AuthGuard,
) -> Result<(Status, Json<ApiResponse<Vec<UserInfo>>>), (Status, Json<ApiResponse<()>>)> {
    let conn = get_connection().map_err(|e| bad_request_response(&e.to_string()))?;

    let mut stmt = conn
        .prepare("SELECT id, username, real_name, role FROM users ORDER BY role")
        .map_err(|e| bad_request_response(&e.to_string()))?;

    let user_iter = stmt
        .query_map([], |row| {
            let role_str: String = row.get(3)?;
            let role = match role_str.as_str() {
                "optometrist" => UserRole::Optometrist,
                "ophthalmologist" => UserRole::Ophthalmologist,
                "operations_manager" => UserRole::OperationsManager,
                _ => return Err(rusqlite::Error::InvalidColumnName(role_str)),
            };

            Ok(UserInfo {
                id: uuid::Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
                username: row.get(1)?,
                real_name: row.get(2)?,
                role,
            })
        })
        .map_err(|e| bad_request_response(&e.to_string()))?;

    let mut users = Vec::new();
    for user in user_iter {
        users.push(user.map_err(|e| bad_request_response(&e.to_string()))?);
    }

    Ok((Status::Ok, Json(ApiResponse::success(users))))
}

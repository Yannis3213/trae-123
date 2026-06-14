use crate::auth::{generate_token, AppState, AuthUser};
use crate::error::AppError;
use crate::models::{LoginRequest, LoginResponse, SwitchRoleRequest, UserInfo};
use axum::extract::State;
use axum::Json;

pub async fn login(
    State(state): State<AppState>,
    Json(req): Json<LoginRequest>,
) -> Result<Json<LoginResponse>, AppError> {
    let conn = state.db.lock().unwrap();

    let user = conn
        .query_row(
            "SELECT id, username, password_hash, role, display_name FROM users WHERE username = ?1",
            [&req.username],
            |row| {
                Ok((
                    row.get::<_, i32>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, String>(2)?,
                    row.get::<_, String>(3)?,
                    row.get::<_, String>(4)?,
                ))
            },
        )
        .map_err(|_| AppError::Validation("用户名或密码错误".to_string()))?;

    let (id, username, password_hash, role, display_name) = user;

    if password_hash != req.password {
        return Err(AppError::Validation("用户名或密码错误".to_string()));
    }

    let token = generate_token();
    state
        .tokens
        .lock()
        .unwrap()
        .insert(token.clone(), id);

    Ok(Json(LoginResponse {
        token,
        user: UserInfo {
            id,
            username,
            role,
            display_name,
        },
    }))
}

pub async fn switch_role(
    State(state): State<AppState>,
    Json(req): Json<SwitchRoleRequest>,
) -> Result<Json<LoginResponse>, AppError> {
    let role_username = match req.role.as_str() {
        "服务顾问" => "guwen1",
        "维修技师" => "jishi1",
        "售后经理" => "jingli1",
        _ => return Err(AppError::Validation("无效的角色".to_string())),
    };

    let conn = state.db.lock().unwrap();

    let user = conn
        .query_row(
            "SELECT id, username, role, display_name FROM users WHERE username = ?1",
            [role_username],
            |row| {
                Ok((
                    row.get::<_, i32>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, String>(2)?,
                    row.get::<_, String>(3)?,
                ))
            },
        )
        .map_err(|_| AppError::Validation("演示账号不存在".to_string()))?;

    let (id, username, role, display_name) = user;

    let token = generate_token();
    state
        .tokens
        .lock()
        .unwrap()
        .insert(token.clone(), id);

    Ok(Json(LoginResponse {
        token,
        user: UserInfo {
            id,
            username,
            role,
            display_name,
        },
    }))
}

pub async fn me(auth: AuthUser) -> Result<Json<UserInfo>, AppError> {
    Ok(Json(auth.user_info))
}

use rocket::serde::json::Json;
use rocket::State;
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tokio::sync::Mutex;
use crate::services::auth::AuthService;

#[derive(Serialize, Deserialize)]
pub struct ApiResponse<T> {
    pub success: bool,
    pub data: Option<T>,
    pub error: Option<String>,
}

#[derive(Serialize, Deserialize)]
pub struct UserInfo {
    pub username: String,
    pub display_name: String,
    pub role: String,
    pub role_display: String,
}

#[get("/api/auth/users")]
pub async fn list_users(
    auth: &State<Arc<Mutex<AuthService>>>,
) -> Json<ApiResponse<Vec<UserInfo>>> {
    let auth = auth.lock().await;
    let users: Vec<UserInfo> = auth.list_users().iter().map(|u| UserInfo {
        username: u.username.clone(),
        display_name: u.display_name.clone(),
        role: u.role.as_str().to_string(),
        role_display: u.role.display_name().to_string(),
    }).collect();

    Json(ApiResponse {
        success: true,
        data: Some(users),
        error: None,
    })
}

#[derive(Deserialize)]
pub struct SwitchRoleRequest {
    pub username: String,
}

#[post("/api/auth/switch", data = "<req>")]
pub async fn switch_role(
    auth: &State<Arc<Mutex<AuthService>>>,
    req: Json<SwitchRoleRequest>,
) -> Json<ApiResponse<UserInfo>> {
    let auth = auth.lock().await;
    match auth.get_user(&req.username) {
        Some(u) => Json(ApiResponse {
            success: true,
            data: Some(UserInfo {
                username: u.username.clone(),
                display_name: u.display_name.clone(),
                role: u.role.as_str().to_string(),
                role_display: u.role.display_name().to_string(),
            }),
            error: None,
        }),
        None => Json(ApiResponse {
            success: false,
            data: None,
            error: Some("用户不存在".to_string()),
        }),
    }
}

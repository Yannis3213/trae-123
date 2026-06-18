use actix_web::{dev::Payload, Error, FromRequest, HttpRequest, error::ErrorUnauthorized, error::ErrorForbidden};
use futures::future::{Ready, ready};
use std::collections::HashSet;

#[derive(Debug, Clone)]
pub struct AuthenticatedUser {
    pub user_id: String,
    pub username: String,
    pub role: String,
    pub real_name: String,
}

impl FromRequest for AuthenticatedUser {
    type Error = Error;
    type Future = Ready<Result<Self, Self::Error>>;

    fn from_request(req: &HttpRequest, _payload: &mut Payload) -> Self::Future {
        let auth_header = req.headers().get("Authorization");
        
        let token = match auth_header {
            Some(header) => {
                let header_str = header.to_str().unwrap_or("");
                if header_str.starts_with("Bearer ") {
                    Some(&header_str[7..])
                } else {
                    None
                }
            }
            None => None,
        };

        let jwt_secret = match req.app_data::<actix_web::web::Data<crate::AppState>>() {
            Some(state) => state.jwt_secret.clone(),
            None => return ready(Err(ErrorUnauthorized("Server configuration error"))),
        };

        match token {
            Some(t) => {
                match crate::auth::verify_token(t, &jwt_secret) {
                    Ok(claims) => {
                        ready(Ok(AuthenticatedUser {
                            user_id: claims.user_id,
                            username: claims.username,
                            role: claims.role,
                            real_name: claims.real_name,
                        }))
                    }
                    Err(_) => ready(Err(ErrorUnauthorized("Invalid or expired token"))),
                }
            }
            None => ready(Err(ErrorUnauthorized("Missing authorization header"))),
        }
    }
}

pub fn require_roles(user: &AuthenticatedUser, allowed_roles: &[&str]) -> Result<(), Error> {
    if allowed_roles.contains(&user.role.as_str()) {
        Ok(())
    } else {
        Err(ErrorForbidden("权限不足，该角色无法执行此操作"))
    }
}

pub fn get_permission_denied_error(role: &str, action: &str) -> Error {
    let role_text = match role {
        "admin" => "管理员",
        "customer_service" => "客服专员",
        "construction" => "施工主管",
        "inspector" => "验收员",
        "operations" => "运营管理员",
        _ => "当前角色",
    };
    ErrorForbidden(format!(
        "权限问题：{}无权限执行「{}」操作",
        role_text, action
    ))
}

pub fn get_allowed_roles_for_action(action: &str) -> HashSet<&'static str> {
    let mut roles = HashSet::new();
    match action {
        "accept" | "batch_accept" => {
            roles.insert("admin");
            roles.insert("customer_service");
            roles.insert("operations");
        }
        "dispatch" | "batch_dispatch" => {
            roles.insert("admin");
            roles.insert("construction");
            roles.insert("operations");
        }
        "start_construction" | "finish_construction" | "batch_finish_construction" => {
            roles.insert("admin");
            roles.insert("construction");
        }
        "inspect" => {
            roles.insert("admin");
            roles.insert("inspector");
        }
        "correction" => {
            roles.insert("admin");
            roles.insert("customer_service");
            roles.insert("construction");
            roles.insert("inspector");
            roles.insert("operations");
        }
        "exception" => {
            roles.insert("admin");
            roles.insert("customer_service");
            roles.insert("construction");
            roles.insert("inspector");
            roles.insert("operations");
        }
        "export" => {
            roles.insert("admin");
            roles.insert("customer_service");
            roles.insert("operations");
        }
        _ => {}
    }
    roles
}

pub fn check_permission(user: &AuthenticatedUser, action: &str) -> Result<(), String> {
    let allowed = get_allowed_roles_for_action(action);
    if allowed.contains(user.role.as_str()) {
        Ok(())
    } else {
        let role_text = match user.role.as_str() {
            "admin" => "管理员",
            "customer_service" => "客服专员",
            "construction" => "施工主管",
            "inspector" => "验收员",
            "operations" => "运营管理员",
            _ => "当前角色",
        };
        Err(format!("权限问题：{}无权限执行「{}」操作", role_text, action))
    }
}

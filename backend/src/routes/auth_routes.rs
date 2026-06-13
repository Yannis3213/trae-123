use crate::auth::authenticate_user;
use crate::db::DbPool;
use crate::errors::{ApiResponse, AppError};
use crate::models::LoginRequest;
use rocket::{response::content::RawJson, Route, serde::json::Json, State};

#[get("/auth/users")]
fn list_users(pool: &State<DbPool>) -> Result<RawJson<String>, AppError> {
    let conn = pool.get()?;
    let mut stmt = conn.prepare(
        "SELECT u.id, u.username, u.real_name, u.role, u.kindergarten_id, k.name
         FROM users u LEFT JOIN kindergartens k ON u.kindergarten_id = k.id
         ORDER BY u.created_at",
    )?;
    let rows = stmt.query_map([], |row| {
        Ok(serde_json::json!({
            "id": row.get::<_, String>(0)?,
            "username": row.get::<_, String>(1)?,
            "real_name": row.get::<_, String>(2)?,
            "role": row.get::<_, String>(3)?,
            "role_name": crate::auth::role_name(&row.get::<_, String>(3)?),
            "kindergarten_id": row.get::<_, Option<String>>(4)?,
            "kindergarten_name": row.get::<_, Option<String>>(5)?,
        }))
    })?;
    let users: Vec<serde_json::Value> = rows.filter_map(|r| r.ok()).collect();
    let resp = ApiResponse::ok(serde_json::json!({ "users": users }));
    Ok(RawJson(serde_json::to_string(&resp).unwrap()))
}

#[post("/auth/login", format = "application/json", data = "<req>")]
fn login(pool: &State<DbPool>, req: Json<LoginRequest>) -> Result<RawJson<String>, AppError> {
    let user_info = authenticate_user(pool, &req.username, &req.password)?;
    let resp = ApiResponse::ok(user_info);
    Ok(RawJson(serde_json::to_string(&resp).unwrap()))
}

#[get("/auth/current")]
fn current_user(user: crate::auth::CurrentUser, pool: &State<DbPool>) -> Result<RawJson<String>, AppError> {
    let user_info = crate::auth::get_user_info(pool, &user.id)?;
    let resp = ApiResponse::ok(user_info);
    Ok(RawJson(serde_json::to_string(&resp).unwrap()))
}

#[get("/auth/kindergartens")]
fn list_kindergartens(_user: crate::auth::CurrentUser, pool: &State<DbPool>) -> Result<RawJson<String>, AppError> {
    let conn = pool.get()?;
    let mut stmt = conn.prepare("SELECT id, name, address, phone FROM kindergartens ORDER BY created_at")?;
    let rows = stmt.query_map([], |row| {
        Ok(serde_json::json!({
            "id": row.get::<_, String>(0)?,
            "name": row.get::<_, String>(1)?,
            "address": row.get::<_, Option<String>>(2)?,
            "phone": row.get::<_, Option<String>>(3)?,
        }))
    })?;
    let items: Vec<serde_json::Value> = rows.filter_map(|r| r.ok()).collect();
    let resp = ApiResponse::ok(serde_json::json!({ "kindergartens": items }));
    Ok(RawJson(serde_json::to_string(&resp).unwrap()))
}

#[get("/auth/children?<kindergarten_id>")]
fn list_children(_user: crate::auth::CurrentUser, pool: &State<DbPool>, kindergarten_id: Option<String>) -> Result<RawJson<String>, AppError> {
    let conn = pool.get()?;
    let (sql, params_list): (String, Vec<String>) = match kindergarten_id {
        Some(kid) => (
            "SELECT id, name, gender, birthday, class, kindergarten_id, head_teacher, health_teacher FROM children WHERE kindergarten_id = ?1 ORDER BY class, name".to_string(),
            vec![kid],
        ),
        None => (
            "SELECT id, name, gender, birthday, class, kindergarten_id, head_teacher, health_teacher FROM children ORDER BY class, name".to_string(),
            vec![],
        ),
    };
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(rusqlite::params_from_iter(params_list.iter()), |row| {
        Ok(serde_json::json!({
            "id": row.get::<_, String>(0)?,
            "name": row.get::<_, String>(1)?,
            "gender": row.get::<_, Option<String>>(2)?,
            "birthday": row.get::<_, Option<String>>(3)?,
            "class": row.get::<_, String>(4)?,
            "kindergarten_id": row.get::<_, String>(5)?,
            "head_teacher": row.get::<_, Option<String>>(6)?,
            "health_teacher": row.get::<_, Option<String>>(7)?,
        }))
    })?;
    let items: Vec<serde_json::Value> = rows.filter_map(|r| r.ok()).collect();
    let resp = ApiResponse::ok(serde_json::json!({ "children": items }));
    Ok(RawJson(serde_json::to_string(&resp).unwrap()))
}

#[get("/auth/authorized-persons?<child_id>")]
fn list_authorized_persons(_user: crate::auth::CurrentUser, pool: &State<DbPool>, child_id: String) -> Result<RawJson<String>, AppError> {
    let conn = pool.get()?;
    let mut stmt = conn.prepare(
        "SELECT id, name, relationship, phone, id_card, photo_url, child_id, is_primary
         FROM authorized_persons WHERE child_id = ?1 ORDER BY is_primary DESC, name",
    )?;
    let rows = stmt.query_map([&child_id], |row| {
        Ok(serde_json::json!({
            "id": row.get::<_, String>(0)?,
            "name": row.get::<_, String>(1)?,
            "relationship": row.get::<_, String>(2)?,
            "phone": row.get::<_, String>(3)?,
            "id_card": row.get::<_, Option<String>>(4)?,
            "photo_url": row.get::<_, Option<String>>(5)?,
            "child_id": row.get::<_, String>(6)?,
            "is_primary": row.get::<_, i32>(7)? != 0,
        }))
    })?;
    let items: Vec<serde_json::Value> = rows.filter_map(|r| r.ok()).collect();
    let resp = ApiResponse::ok(serde_json::json!({ "persons": items }));
    Ok(RawJson(serde_json::to_string(&resp).unwrap()))
}

pub fn routes() -> Vec<Route> {
    rocket::routes![
        login,
        current_user,
        list_users,
        list_kindergartens,
        list_children,
        list_authorized_persons,
    ]
}

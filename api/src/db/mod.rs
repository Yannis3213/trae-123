use chrono::{DateTime, Duration, Utc};
use rusqlite::{params, Connection, OptionalExtension};
use uuid::Uuid;

use crate::models::*;

pub mod schema;
pub mod seed;

fn parse_datetime(s: &str) -> DateTime<Utc> {
    DateTime::parse_from_rfc3339(s)
        .map(|dt| dt.with_timezone(&Utc))
        .unwrap_or_else(|_| Utc::now())
}

fn parse_opt_datetime(s: Option<String>) -> Option<DateTime<Utc>> {
    s.and_then(|v| DateTime::parse_from_rfc3339(&v).ok().map(|dt| dt.with_timezone(&Utc)))
}

pub struct Database {
    pub conn: Connection,
}

impl Database {
    pub fn new(conn: Connection) -> Self {
        Database { conn }
    }

    pub fn get_user_by_username(&self, username: &str) -> anyhow::Result<Option<User>> {
        let mut stmt = self
            .conn
            .prepare("SELECT id, username, name, role, created_at FROM users WHERE username = ?1")?;
        let user = stmt
            .query_row(params![username], |row| {
                Ok(User {
                    id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
                    username: row.get(1)?,
                    name: row.get(2)?,
                    role: Role::from_str(&row.get::<_, String>(3)?).unwrap_or(Role::Registrar),
                    created_at: DateTime::parse_from_rfc3339(&row.get::<_, String>(4)?)
                        .map(|dt| dt.with_timezone(&Utc))
                        .unwrap_or_else(|_| Utc::now()),
                })
            })
            .optional()?;
        Ok(user)
    }

    pub fn get_user_by_id(&self, id: Uuid) -> anyhow::Result<Option<User>> {
        let mut stmt = self
            .conn
            .prepare("SELECT id, username, name, role, created_at FROM users WHERE id = ?1")?;
        let user = stmt
            .query_row(params![id.to_string()], |row| {
                Ok(User {
                    id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
                    username: row.get(1)?,
                    name: row.get(2)?,
                    role: Role::from_str(&row.get::<_, String>(3)?).unwrap_or(Role::Registrar),
                    created_at: DateTime::parse_from_rfc3339(&row.get::<_, String>(4)?)
                        .map(|dt| dt.with_timezone(&Utc))
                        .unwrap_or_else(|_| Utc::now()),
                })
            })
            .optional()?;
        Ok(user)
    }

    pub fn create_inspection(
        &self,
        req: &CreateInspectionRequest,
        user: &User,
    ) -> anyhow::Result<MaterialInspection> {
        let id = Uuid::new_v4();
        let now = Utc::now();

        let count: i64 = self
            .conn
            .query_row("SELECT COUNT(*) FROM material_inspections", [], |row| row.get(0))?;
        let inspection_no = format!("MI-{}-{:04}", now.format("%Y"), count + 1);

        self.conn.execute(
            r#"INSERT INTO material_inspections
               (id, inspection_no, material_name, material_spec, quantity, supplier,
                project_name, status, version, current_handler_id, current_handler_name,
                deadline, created_by, created_by_name, remarks, created_at, updated_at)
               VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17)"#,
            params![
                id.to_string(),
                inspection_no,
                req.material_name,
                req.material_spec,
                req.quantity,
                req.supplier,
                req.project_name,
                InspectionStatus::Draft.as_str(),
                1_i64,
                Some(user.id.to_string()),
                Some(&user.name),
                req.deadline.map(|d| d.to_rfc3339()),
                user.id.to_string(),
                user.name,
                req.remarks,
                now.to_rfc3339(),
                now.to_rfc3339()
            ],
        )?;

        let record_id = Uuid::new_v4();
        self.conn.execute(
            r#"INSERT INTO processing_records
               (id, inspection_id, action, from_status, to_status,
                handler_id, handler_name, handler_role, opinion, step_order)
               VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)"#,
            params![
                record_id.to_string(),
                id.to_string(),
                "创建报验单",
                InspectionStatus::Draft.as_str(),
                InspectionStatus::Draft.as_str(),
                user.id.to_string(),
                user.name,
                user.role.as_str(),
                Some("材料报验单初始创建"),
                0_i64
            ],
        )?;

        self.add_audit_note(
            id,
            "status_change",
            "报验单创建，状态为草稿",
            user,
            Some(record_id),
        )?;

        let inspection = self.get_inspection_by_id(id)?.unwrap();
        Ok(inspection)
    }

    pub fn get_inspection_by_id(&self, id: Uuid) -> anyhow::Result<Option<MaterialInspection>> {
        let mut stmt = self.conn.prepare(
            r#"SELECT id, inspection_no, material_name, material_spec, quantity, supplier,
               project_name, status, version, current_handler_id, current_handler_name,
               deadline, created_by, created_by_name, created_at, updated_at, remarks
               FROM material_inspections WHERE id = ?1"#,
        )?;

        let inspection = stmt
            .query_row(params![id.to_string()], |row| {
                Ok(MaterialInspection {
                    id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
                    inspection_no: row.get(1)?,
                    material_name: row.get(2)?,
                    material_spec: row.get(3)?,
                    quantity: row.get(4)?,
                    supplier: row.get(5)?,
                    project_name: row.get(6)?,
                    status: InspectionStatus::from_str(&row.get::<_, String>(7)?)
                        .unwrap_or(InspectionStatus::Draft),
                    version: row.get(8)?,
                    current_handler_id: row
                        .get::<_, Option<String>>(9)?
                        .and_then(|s| Uuid::parse_str(&s).ok()),
                    current_handler_name: row.get(10)?,
                    deadline: row
                        .get::<_, Option<String>>(11)?
                        .and_then(|s| DateTime::parse_from_rfc3339(&s).ok().map(|dt| dt.with_timezone(&Utc))),
                    created_by: Uuid::parse_str(&row.get::<_, String>(12)?).unwrap(),
                    created_by_name: row.get(13)?,
                    created_at: DateTime::parse_from_rfc3339(&row.get::<_, String>(14)?)
                        .map(|dt| dt.with_timezone(&Utc)).unwrap_or_else(|_| Utc::now()),
                    updated_at: DateTime::parse_from_rfc3339(&row.get::<_, String>(15)?)
                        .map(|dt| dt.with_timezone(&Utc)).unwrap_or_else(|_| Utc::now()),
                    remarks: row.get(16)?,
                })
            })
            .optional()?;

        Ok(inspection)
    }

    pub fn list_inspections(
        &self,
        params: &ListQueryParams,
        user: &User,
    ) -> anyhow::Result<PaginatedResponse<MaterialInspection>> {
        let page = params.page.unwrap_or(1);
        let page_size = params.page_size.unwrap_or(20);
        let offset = (page - 1) * page_size;

        let mut where_clauses = Vec::new();
        let mut sql_params: Vec<String> = Vec::new();

        if let Some(status) = &params.status {
            where_clauses.push("status = ?".to_string());
            sql_params.push(status.clone());
        }

        if let Some(keyword) = &params.keyword {
            where_clauses.push(
                "(inspection_no LIKE ? OR material_name LIKE ? OR supplier LIKE ? OR project_name LIKE ?)"
                    .to_string(),
            );
            let kw = format!("%{}%", keyword);
            sql_params.push(kw.clone());
            sql_params.push(kw.clone());
            sql_params.push(kw.clone());
            sql_params.push(kw);
        }

        if let Some(warning_type) = &params.warning_type {
            let now = Utc::now();
            match warning_type.as_str() {
                "approaching" => {
                    where_clauses.push("deadline IS NOT NULL AND deadline > ? AND deadline <= ?".to_string());
                    sql_params.push(now.to_rfc3339());
                    sql_params.push((now + Duration::days(1)).to_rfc3339());
                }
                "overdue" => {
                    where_clauses.push("deadline IS NOT NULL AND deadline < ?".to_string());
                    sql_params.push(now.to_rfc3339());
                }
                "normal" => {
                    where_clauses.push("(deadline IS NULL OR deadline > ?)".to_string());
                    sql_params.push((now + Duration::days(1)).to_rfc3339());
                }
                _ => {}
            }
        }

        let role = params
            .role
            .as_deref()
            .and_then(Role::from_str)
            .unwrap_or_else(|| user.role.clone());

        match role {
            Role::Registrar => {
                where_clauses.push("(created_by = ? OR current_handler_id = ?)".to_string());
                sql_params.push(user.id.to_string());
                sql_params.push(user.id.to_string());
            }
            Role::Supervisor => {
                where_clauses.push(
                    "(status IN ('pending_supervisor', 'returned_for_correction') OR current_handler_id = ?)"
                        .to_string(),
                );
                sql_params.push(user.id.to_string());
            }
            Role::Reviewer => {
                where_clauses.push(
                    "(status IN ('pending_review', 'archived') OR current_handler_id = ?)".to_string(),
                );
                sql_params.push(user.id.to_string());
            }
        }

        let where_sql = if where_clauses.is_empty() {
            String::new()
        } else {
            format!("WHERE {}", where_clauses.join(" AND "))
        };

        let count_sql = format!(
            "SELECT COUNT(*) FROM material_inspections {}",
            where_sql
        );
        let total: i64 = self.conn.query_row(&count_sql, rusqlite::params_from_iter(sql_params.iter()), |row| {
            row.get(0)
        })?;

        let list_sql = format!(
            r#"SELECT id, inspection_no, material_name, material_spec, quantity, supplier,
               project_name, status, version, current_handler_id, current_handler_name,
               deadline, created_by, created_by_name, created_at, updated_at, remarks
               FROM material_inspections
               {}
               ORDER BY created_at DESC
               LIMIT ? OFFSET ?"#,
            where_sql
        );

        let mut stmt = self.conn.prepare(&list_sql)?;
        let mut params_iter = sql_params.clone();
        params_iter.push(page_size.to_string());
        params_iter.push(offset.to_string());

        let items = stmt
            .query_map(rusqlite::params_from_iter(params_iter.iter()), |row| {
                Ok(MaterialInspection {
                    id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
                    inspection_no: row.get(1)?,
                    material_name: row.get(2)?,
                    material_spec: row.get(3)?,
                    quantity: row.get(4)?,
                    supplier: row.get(5)?,
                    project_name: row.get(6)?,
                    status: InspectionStatus::from_str(&row.get::<_, String>(7)?)
                        .unwrap_or(InspectionStatus::Draft),
                    version: row.get(8)?,
                    current_handler_id: row
                        .get::<_, Option<String>>(9)?
                        .and_then(|s| Uuid::parse_str(&s).ok()),
                    current_handler_name: row.get(10)?,
                    deadline: row
                        .get::<_, Option<String>>(11)?
                        .and_then(|s| DateTime::parse_from_rfc3339(&s).ok().map(|dt| dt.with_timezone(&Utc))),
                    created_by: Uuid::parse_str(&row.get::<_, String>(12)?).unwrap(),
                    created_by_name: row.get(13)?,
                    created_at: DateTime::parse_from_rfc3339(&row.get::<_, String>(14)?)
                        .map(|dt| dt.with_timezone(&Utc)).unwrap_or_else(|_| Utc::now()),
                    updated_at: DateTime::parse_from_rfc3339(&row.get::<_, String>(15)?)
                        .map(|dt| dt.with_timezone(&Utc)).unwrap_or_else(|_| Utc::now()),
                    remarks: row.get(16)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;

        Ok(PaginatedResponse {
            items,
            total,
            page,
            page_size,
        })
    }

    pub fn submit_for_supervisor(
        &self,
        id: Uuid,
        req: &SubmitForReviewRequest,
        user: &User,
    ) -> anyhow::Result<MaterialInspection> {
        let inspection = self
            .get_inspection_by_id(id)?
            .ok_or_else(|| anyhow::anyhow!("材料报验单不存在"))?;

        if inspection.version != req.version {
            let _ = self.add_exception_with_audit(
                id,
                "version_conflict",
                &format!(
                    "版本冲突提交被拦截：当前版本 {}，提交版本 {}",
                    inspection.version, req.version
                ),
                "version",
                user,
            );
            return Err(anyhow::anyhow!(
                "版本冲突：当前版本为 {}，您的版本为 {}，请刷新后重试",
                inspection.version,
                req.version
            ));
        }

        if inspection.status != InspectionStatus::Draft
            && inspection.status != InspectionStatus::ReturnedForCorrection
        {
            let _ = self.add_exception_with_audit(
                id,
                "status_conflict",
                &format!(
                    "状态冲突提交被拦截：当前状态 {}，不能提交审核",
                    inspection.status.display_name()
                ),
                "status",
                user,
            );
            return Err(anyhow::anyhow!(
                "状态冲突：只有草稿或退回补正状态才能提交审核，当前状态为 {}",
                inspection.status.display_name()
            ));
        }

        if user.role != Role::Registrar {
            let _ = self.add_exception_with_audit(
                id,
                "permission_denied",
                &format!("越权提交被拦截：用户 {} 不是材料报验登记员", user.name),
                "role",
                user,
            );
            return Err(anyhow::anyhow!("权限不足：只有材料报验登记员可以提交审核"));
        }

        if inspection.created_by != user.id
            && inspection.current_handler_id != Some(user.id)
        {
            let _ = self.add_exception_with_audit(
                id,
                "permission_denied",
                &format!("越权提交被拦截：用户 {} 不是创建人或当前处理人", user.name),
                "handler",
                user,
            );
            return Err(anyhow::anyhow!("权限不足：您不是该报验单的创建人或当前处理人"));
        }

        if self.is_overdue(&inspection) {
            let _ = self.add_exception_with_audit(
                id,
                "overdue_submit",
                "逾期报验单提交被拦截，需先处理逾期异常",
                "deadline",
                user,
            );
            return Err(anyhow::anyhow!(
                "逾期拦截：该报验单已逾期，不能直接提交，请先处理逾期问题"
            ));
        }

        if !self.has_required_evidence(id) {
            let _ = self.add_exception_with_audit(
                id,
                "missing_evidence",
                "缺证据提交被拦截：缺少出厂合格证、质量检验报告或进场验收单等必填证据",
                "attachments",
                user,
            );
            return Err(anyhow::anyhow!(
                "缺证据：提交审核前请上传出厂质量合格证明文件等必填证据"
            ));
        }

        let is_correction = inspection.status == InspectionStatus::ReturnedForCorrection;
        if is_correction {
            self.clear_returned_exceptions(id)?;
        }

        let supervisor = self
            .conn
            .query_row(
                "SELECT id, name FROM users WHERE role = ?1 LIMIT 1",
                params![Role::Supervisor.as_str()],
                |row| {
                    Ok((
                        Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
                        row.get::<_, String>(1)?,
                    ))
                },
            )
            .optional()?;

        let (supervisor_id, supervisor_name) =
            supervisor.ok_or_else(|| anyhow::anyhow!("系统中没有审核主管"))?;

        let new_version = inspection.version + 1;
        let now = Utc::now();
        let from_status = inspection.status.clone();

        self.conn.execute(
            r#"UPDATE material_inspections
               SET status = ?1, version = ?2, current_handler_id = ?3,
                   current_handler_name = ?4, updated_at = ?5
               WHERE id = ?6 AND version = ?7"#,
            params![
                InspectionStatus::PendingSupervisor.as_str(),
                new_version,
                supervisor_id.to_string(),
                supervisor_name,
                now.to_rfc3339(),
                id.to_string(),
                req.version
            ],
        )?;

        let step_count: i64 = self.conn.query_row(
            "SELECT COUNT(*) FROM processing_records WHERE inspection_id = ?1",
            params![id.to_string()],
            |row| row.get(0),
        )?;

        let record_id = Uuid::new_v4();
        self.conn.execute(
            r#"INSERT INTO processing_records
               (id, inspection_id, action, from_status, to_status,
                handler_id, handler_name, handler_role, opinion, step_order)
               VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)"#,
            params![
                record_id.to_string(),
                id.to_string(),
                "提交审核",
                from_status.as_str(),
                InspectionStatus::PendingSupervisor.as_str(),
                user.id.to_string(),
                user.name,
                user.role.as_str(),
                req.opinion.as_deref().unwrap_or("提交材料报验单，请审核"),
                step_count
            ],
        )?;

        self.add_audit_note(
            id,
            "status_change",
            &format!(
                "提交审核，状态从 {} 变更为待审核",
                from_status.display_name()
            ),
            user,
            Some(record_id),
        )?;

        let updated = self.get_inspection_by_id(id)?.unwrap();
        Ok(updated)
    }

    pub fn supervisor_review(
        &self,
        id: Uuid,
        req: &ReviewRequest,
        user: &User,
    ) -> anyhow::Result<MaterialInspection> {
        let inspection = self
            .get_inspection_by_id(id)?
            .ok_or_else(|| anyhow::anyhow!("材料报验单不存在"))?;

        if inspection.version != req.version {
            let _ = self.add_exception_with_audit(
                id,
                "version_conflict",
                &format!(
                    "审核版本冲突被拦截：当前版本 {}，提交版本 {}",
                    inspection.version, req.version
                ),
                "version",
                user,
            );
            return Err(anyhow::anyhow!(
                "版本冲突：当前版本为 {}，您的版本为 {}，请刷新后重试",
                inspection.version,
                req.version
            ));
        }

        if inspection.status != InspectionStatus::PendingSupervisor {
            let _ = self.add_exception_with_audit(
                id,
                "status_conflict",
                &format!(
                    "审核状态冲突被拦截：当前状态 {}，不能审核",
                    inspection.status.display_name()
                ),
                "status",
                user,
            );
            return Err(anyhow::anyhow!(
                "状态冲突：只有待审核状态才能审核，当前状态为 {}",
                inspection.status.display_name()
            ));
        }

        if user.role != Role::Supervisor {
            let _ = self.add_exception_with_audit(
                id,
                "permission_denied",
                &format!("越权审核被拦截：用户 {} 不是审核主管", user.name),
                "role",
                user,
            );
            return Err(anyhow::anyhow!("权限不足：只有审核主管可以审核"));
        }

        if inspection.current_handler_id != Some(user.id) {
            let _ = self.add_exception_with_audit(
                id,
                "permission_denied",
                &format!("越权审核被拦截：用户 {} 不是当前处理人", user.name),
                "handler",
                user,
            );
            return Err(anyhow::anyhow!("权限不足：您不是该报验单的当前处理人"));
        }

        if req.opinion.trim().is_empty() {
            let _ = self.add_exception_with_audit(
                id,
                "missing_opinion",
                "审核意见为空被拦截",
                "opinion",
                user,
            );
            return Err(anyhow::anyhow!("请填写审核意见"));
        }

        let is_overdue = self.is_overdue(&inspection);

        let new_version = inspection.version + 1;
        let now = Utc::now();

        let (to_status, action, next_handler_id, next_handler_name) = if req.approved {
            let reviewer = self
                .conn
                .query_row(
                    "SELECT id, name FROM users WHERE role = ?1 LIMIT 1",
                    params![Role::Reviewer.as_str()],
                    |row| {
                        Ok((
                            Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
                            row.get::<_, String>(1)?,
                        ))
                    },
                )
                .optional()?;
            let (rid, rname) = reviewer.ok_or_else(|| anyhow::anyhow!("系统中没有复核负责人"))?;
            (
                InspectionStatus::PendingReview,
                "审核通过",
                Some(rid),
                Some(rname),
            )
        } else {
            (
                InspectionStatus::ReturnedForCorrection,
                "退回补正",
                Some(inspection.created_by),
                Some(inspection.created_by_name.clone()),
            )
        };

        self.conn.execute(
            r#"UPDATE material_inspections
               SET status = ?1, version = ?2, current_handler_id = ?3,
                   current_handler_name = ?4, updated_at = ?5
               WHERE id = ?6 AND version = ?7"#,
            params![
                to_status.as_str(),
                new_version,
                next_handler_id.map(|h| h.to_string()),
                next_handler_name,
                now.to_rfc3339(),
                id.to_string(),
                req.version
            ],
        )?;

        let step_count: i64 = self.conn.query_row(
            "SELECT COUNT(*) FROM processing_records WHERE inspection_id = ?1",
            params![id.to_string()],
            |row| row.get(0),
        )?;

        let record_id = Uuid::new_v4();
        self.conn.execute(
            r#"INSERT INTO processing_records
               (id, inspection_id, action, from_status, to_status,
                handler_id, handler_name, handler_role, opinion, step_order)
               VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)"#,
            params![
                record_id.to_string(),
                id.to_string(),
                action,
                InspectionStatus::PendingSupervisor.as_str(),
                to_status.as_str(),
                user.id.to_string(),
                user.name,
                user.role.as_str(),
                &req.opinion,
                step_count
            ],
        )?;

        self.add_audit_note(
            id,
            "status_change",
            &format!(
                "{}，状态从待审核变更为 {}",
                action,
                to_status.display_name()
            ),
            user,
            Some(record_id),
        )?;

        if !req.approved {
            let ex_id = Uuid::new_v4();
            self.conn.execute(
                r#"INSERT INTO exception_reasons
                   (id, inspection_id, exception_type, description, related_field,
                    reported_by, reported_by_name)
                   VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)"#,
                params![
                    ex_id.to_string(),
                    id.to_string(),
                    "returned",
                    &req.opinion,
                    Option::<String>::None,
                    user.id.to_string(),
                    user.name
                ],
            )?;
        }

        if is_overdue {
            self.add_audit_note(
                id,
                "overdue_processed",
                &format!("逾期报验单已{}，已记录逾期处理痕迹", action),
                user,
                None,
            )?;
        }

        let updated = self.get_inspection_by_id(id)?.unwrap();
        Ok(updated)
    }

    pub fn reviewer_archive(
        &self,
        id: Uuid,
        req: &ReviewRequest,
        user: &User,
    ) -> anyhow::Result<MaterialInspection> {
        let inspection = self
            .get_inspection_by_id(id)?
            .ok_or_else(|| anyhow::anyhow!("材料报验单不存在"))?;

        if inspection.version != req.version {
            let _ = self.add_exception_with_audit(
                id,
                "version_conflict",
                &format!(
                    "归档版本冲突被拦截：当前版本 {}，提交版本 {}",
                    inspection.version, req.version
                ),
                "version",
                user,
            );
            return Err(anyhow::anyhow!(
                "版本冲突：当前版本为 {}，您的版本为 {}，请刷新后重试",
                inspection.version,
                req.version
            ));
        }

        if inspection.status != InspectionStatus::PendingReview {
            let _ = self.add_exception_with_audit(
                id,
                "status_conflict",
                &format!(
                    "归档状态冲突被拦截：当前状态 {}，不能直接归档",
                    inspection.status.display_name()
                ),
                "status",
                user,
            );
            return Err(anyhow::anyhow!(
                "状态冲突：只有待复核状态才能复核归档，当前状态为 {}",
                inspection.status.display_name()
            ));
        }

        if user.role != Role::Reviewer {
            let _ = self.add_exception_with_audit(
                id,
                "permission_denied",
                &format!("越权归档被拦截：用户 {} 不是复核负责人", user.name),
                "role",
                user,
            );
            return Err(anyhow::anyhow!("权限不足：只有复核负责人可以归档"));
        }

        if inspection.current_handler_id != Some(user.id) {
            let _ = self.add_exception_with_audit(
                id,
                "permission_denied",
                &format!("越权归档被拦截：用户 {} 不是当前处理人", user.name),
                "handler",
                user,
            );
            return Err(anyhow::anyhow!("权限不足：您不是该报验单的当前处理人"));
        }

        if !req.approved {
            let _ = self.add_exception_with_audit(
                id,
                "invalid_action",
                "复核不通过被拦截：归档只能通过，不能不通过",
                "approved",
                user,
            );
            return Err(anyhow::anyhow!("复核不通过需退回审核，不能直接不通过归档"));
        }

        if req.opinion.trim().is_empty() {
            let _ = self.add_exception_with_audit(
                id,
                "missing_opinion",
                "复核意见为空被拦截",
                "opinion",
                user,
            );
            return Err(anyhow::anyhow!("请填写复核意见"));
        }

        if self.is_overdue(&inspection) {
            let _ = self.add_exception_with_audit(
                id,
                "overdue_archive",
                "逾期报验单归档，已记录逾期异常",
                "deadline",
                user,
            );
        }

        let new_version = inspection.version + 1;
        let now = Utc::now();

        self.conn.execute(
            r#"UPDATE material_inspections
               SET status = ?1, version = ?2, current_handler_id = NULL,
                   current_handler_name = NULL, updated_at = ?3
               WHERE id = ?4 AND version = ?5"#,
            params![
                InspectionStatus::Archived.as_str(),
                new_version,
                now.to_rfc3339(),
                id.to_string(),
                req.version
            ],
        )?;

        let step_count: i64 = self.conn.query_row(
            "SELECT COUNT(*) FROM processing_records WHERE inspection_id = ?1",
            params![id.to_string()],
            |row| row.get(0),
        )?;

        let record_id = Uuid::new_v4();
        self.conn.execute(
            r#"INSERT INTO processing_records
               (id, inspection_id, action, from_status, to_status,
                handler_id, handler_name, handler_role, opinion, step_order)
               VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)"#,
            params![
                record_id.to_string(),
                id.to_string(),
                "复核归档",
                InspectionStatus::PendingReview.as_str(),
                InspectionStatus::Archived.as_str(),
                user.id.to_string(),
                user.name,
                user.role.as_str(),
                &req.opinion,
                step_count
            ],
        )?;

        self.add_audit_note(
            id,
            "status_change",
            "复核通过，状态从待复核变更为已归档",
            user,
            Some(record_id),
        )?;

        let updated = self.get_inspection_by_id(id)?.unwrap();
        Ok(updated)
    }

    pub fn batch_submit(
        &self,
        ids: &[Uuid],
        opinion: Option<&str>,
        user: &User,
    ) -> anyhow::Result<BatchActionResponse> {
        let mut results = Vec::new();
        let mut success_count = 0;
        let mut failure_count = 0;

        for &id in ids {
            match self.get_inspection_by_id(id)? {
                Some(inspection) => {
                    let submit_req = SubmitForReviewRequest {
                        version: inspection.version,
                        opinion: opinion.map(|s| s.to_string()),
                    };
                    let inspection_no = Some(inspection.inspection_no.clone());
                    match self.submit_for_supervisor(id, &submit_req, user) {
                        Ok(updated) => {
                            success_count += 1;
                            results.push(BatchResultItem {
                                id,
                                inspection_no: Some(updated.inspection_no.clone()),
                                status: Some(updated.status.as_str().to_string()),
                                version: Some(updated.version),
                                exception_reason: None,
                                success: true,
                                message: "提交成功".to_string(),
                            });
                        }
                        Err(e) => {
                            failure_count += 1;
                            let exceptions = self.get_exceptions(id).unwrap_or_default();
                            let exception_reason = exceptions
                                .first()
                                .map(|ex| ex.description.clone());
                            results.push(BatchResultItem {
                                id,
                                inspection_no,
                                status: Some(inspection.status.as_str().to_string()),
                                version: Some(inspection.version),
                                exception_reason,
                                success: false,
                                message: e.to_string(),
                            });
                        }
                    }
                }
                None => {
                    failure_count += 1;
                    results.push(BatchResultItem {
                        id,
                        inspection_no: None,
                        status: None,
                        version: None,
                        exception_reason: None,
                        success: false,
                        message: "报验单不存在".to_string(),
                    });
                }
            }
        }

        Ok(BatchActionResponse {
            results,
            total: ids.len(),
            success_count,
            failure_count,
        })
    }

    pub fn batch_supervisor_review(
        &self,
        ids: &[Uuid],
        approved: bool,
        opinion: &str,
        user: &User,
    ) -> anyhow::Result<BatchActionResponse> {
        let mut results = Vec::new();
        let mut success_count = 0;
        let mut failure_count = 0;

        for &id in ids {
            match self.get_inspection_by_id(id)? {
                Some(inspection) => {
                    let review_req = ReviewRequest {
                        version: inspection.version,
                        approved,
                        opinion: opinion.to_string(),
                    };
                    let inspection_no = Some(inspection.inspection_no.clone());
                    match self.supervisor_review(id, &review_req, user) {
                        Ok(updated) => {
                            success_count += 1;
                            results.push(BatchResultItem {
                                id,
                                inspection_no: Some(updated.inspection_no.clone()),
                                status: Some(updated.status.as_str().to_string()),
                                version: Some(updated.version),
                                exception_reason: None,
                                success: true,
                                message: if approved {
                                    "审核通过".to_string()
                                } else {
                                    "退回补正".to_string()
                                },
                            });
                        }
                        Err(e) => {
                            failure_count += 1;
                            let exceptions = self.get_exceptions(id).unwrap_or_default();
                            let exception_reason = exceptions
                                .first()
                                .map(|ex| ex.description.clone());
                            results.push(BatchResultItem {
                                id,
                                inspection_no,
                                status: Some(inspection.status.as_str().to_string()),
                                version: Some(inspection.version),
                                exception_reason,
                                success: false,
                                message: e.to_string(),
                            });
                        }
                    }
                }
                None => {
                    failure_count += 1;
                    results.push(BatchResultItem {
                        id,
                        inspection_no: None,
                        status: None,
                        version: None,
                        exception_reason: None,
                        success: false,
                        message: "报验单不存在".to_string(),
                    });
                }
            }
        }

        Ok(BatchActionResponse {
            results,
            total: ids.len(),
            success_count,
            failure_count,
        })
    }

    pub fn get_inspection_detail(&self, id: Uuid) -> anyhow::Result<Option<InspectionDetail>> {
        let inspection = match self.get_inspection_by_id(id)? {
            Some(i) => i,
            None => return Ok(None),
        };

        let attachments = self.get_attachments(id)?;
        let processing_records = self.get_processing_records(id)?;
        let audit_notes = self.get_audit_notes(id)?;
        let exceptions = self.get_exceptions(id)?;

        let last_opinion = processing_records
            .iter()
            .rev()
            .find(|r| r.opinion.is_some())
            .and_then(|r| r.opinion.clone());

        let last_record = processing_records.last();
        let last_attachments: Vec<Attachment> = if let Some(record) = last_record {
            attachments
                .iter()
                .filter(|att| att.uploaded_by == record.handler_id)
                .cloned()
                .collect()
        } else {
            Vec::new()
        };

        let last_audit_note = if let Some(record) = last_record {
            audit_notes
                .iter()
                .filter(|n| n.operator_id == record.handler_id)
                .last()
                .map(|n| n.content.clone())
        } else {
            None
        };

        Ok(Some(InspectionDetail {
            inspection,
            attachments,
            processing_records,
            audit_notes,
            exceptions,
            last_opinion,
            last_attachments,
            last_audit_note,
        }))
    }

    pub fn get_attachments(&self, inspection_id: Uuid) -> anyhow::Result<Vec<Attachment>> {
        let mut stmt = self.conn.prepare(
            r#"SELECT id, inspection_id, file_name, file_type, file_size,
               uploaded_by, uploaded_by_name, uploaded_at, evidence_type
               FROM attachments WHERE inspection_id = ?1 ORDER BY uploaded_at DESC"#,
        )?;

        let items = stmt
            .query_map(params![inspection_id.to_string()], |row| {
                Ok(Attachment {
                    id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
                    inspection_id: Uuid::parse_str(&row.get::<_, String>(1)?).unwrap(),
                    file_name: row.get(2)?,
                    file_type: row.get(3)?,
                    file_size: row.get(4)?,
                    uploaded_by: Uuid::parse_str(&row.get::<_, String>(5)?).unwrap(),
                    uploaded_by_name: row.get(6)?,
                    uploaded_at: DateTime::parse_from_rfc3339(&row.get::<_, String>(7)?)
                        .map(|dt| dt.with_timezone(&Utc)).unwrap_or_else(|_| Utc::now()),
                    evidence_type: row.get(8)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;

        Ok(items)
    }

    pub fn get_processing_records(
        &self,
        inspection_id: Uuid,
    ) -> anyhow::Result<Vec<ProcessingRecord>> {
        let mut stmt = self.conn.prepare(
            r#"SELECT id, inspection_id, action, from_status, to_status,
               handler_id, handler_name, handler_role, opinion, created_at, step_order
               FROM processing_records WHERE inspection_id = ?1 ORDER BY step_order ASC, created_at ASC"#,
        )?;

        let items = stmt
            .query_map(params![inspection_id.to_string()], |row| {
                Ok(ProcessingRecord {
                    id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
                    inspection_id: Uuid::parse_str(&row.get::<_, String>(1)?).unwrap(),
                    action: row.get(2)?,
                    from_status: InspectionStatus::from_str(&row.get::<_, String>(3)?)
                        .unwrap_or(InspectionStatus::Draft),
                    to_status: InspectionStatus::from_str(&row.get::<_, String>(4)?)
                        .unwrap_or(InspectionStatus::Draft),
                    handler_id: Uuid::parse_str(&row.get::<_, String>(5)?).unwrap(),
                    handler_name: row.get(6)?,
                    handler_role: Role::from_str(&row.get::<_, String>(7)?)
                        .unwrap_or(Role::Registrar),
                    opinion: row.get(8)?,
                    created_at: DateTime::parse_from_rfc3339(&row.get::<_, String>(9)?)
                        .map(|dt| dt.with_timezone(&Utc)).unwrap_or_else(|_| Utc::now()),
                    step_order: row.get(10)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;

        Ok(items)
    }

    pub fn get_audit_notes(&self, inspection_id: Uuid) -> anyhow::Result<Vec<AuditNote>> {
        let mut stmt = self.conn.prepare(
            r#"SELECT id, inspection_id, note_type, content,
               operator_id, operator_name, operator_role, created_at, related_record_id
               FROM audit_notes WHERE inspection_id = ?1 ORDER BY created_at DESC"#,
        )?;

        let items = stmt
            .query_map(params![inspection_id.to_string()], |row| {
                Ok(AuditNote {
                    id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
                    inspection_id: Uuid::parse_str(&row.get::<_, String>(1)?).unwrap(),
                    note_type: row.get(2)?,
                    content: row.get(3)?,
                    operator_id: Uuid::parse_str(&row.get::<_, String>(4)?).unwrap(),
                    operator_name: row.get(5)?,
                    operator_role: Role::from_str(&row.get::<_, String>(6)?)
                        .unwrap_or(Role::Registrar),
                    created_at: DateTime::parse_from_rfc3339(&row.get::<_, String>(7)?)
                        .map(|dt| dt.with_timezone(&Utc)).unwrap_or_else(|_| Utc::now()),
                    related_record_id: row
                        .get::<_, Option<String>>(8)?
                        .and_then(|s| Uuid::parse_str(&s).ok()),
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;

        Ok(items)
    }

    pub fn get_exceptions(&self, inspection_id: Uuid) -> anyhow::Result<Vec<ExceptionReason>> {
        let mut stmt = self.conn.prepare(
            r#"SELECT id, inspection_id, exception_type, description, related_field,
               reported_by, reported_by_name, created_at, resolved, resolved_at
               FROM exception_reasons WHERE inspection_id = ?1 ORDER BY created_at DESC"#,
        )?;

        let items = stmt
            .query_map(params![inspection_id.to_string()], |row| {
                Ok(ExceptionReason {
                    id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
                    inspection_id: Uuid::parse_str(&row.get::<_, String>(1)?).unwrap(),
                    exception_type: row.get(2)?,
                    description: row.get(3)?,
                    related_field: row.get(4)?,
                    reported_by: Uuid::parse_str(&row.get::<_, String>(5)?).unwrap(),
                    reported_by_name: row.get(6)?,
                    created_at: DateTime::parse_from_rfc3339(&row.get::<_, String>(7)?)
                        .map(|dt| dt.with_timezone(&Utc)).unwrap_or_else(|_| Utc::now()),
                    resolved: row.get::<_, i64>(8)? != 0,
                    resolved_at: row
                        .get::<_, Option<String>>(9)?
                        .and_then(|s| DateTime::parse_from_rfc3339(&s).ok().map(|dt| dt.with_timezone(&Utc))),
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;

        Ok(items)
    }

    pub fn add_audit_note(
        &self,
        inspection_id: Uuid,
        note_type: &str,
        content: &str,
        user: &User,
        related_record_id: Option<Uuid>,
    ) -> anyhow::Result<()> {
        let id = Uuid::new_v4();
        self.conn.execute(
            r#"INSERT INTO audit_notes
               (id, inspection_id, note_type, content,
                operator_id, operator_name, operator_role, related_record_id)
               VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)"#,
            params![
                id.to_string(),
                inspection_id.to_string(),
                note_type,
                content,
                user.id.to_string(),
                user.name,
                user.role.as_str(),
                related_record_id.map(|r| r.to_string())
            ],
        )?;
        Ok(())
    }

    fn is_overdue(&self, inspection: &MaterialInspection) -> bool {
        match &inspection.deadline {
            Some(deadline) => deadline < &Utc::now(),
            None => false,
        }
    }

    fn has_required_evidence(&self, inspection_id: Uuid) -> bool {
        match self.conn.query_row(
            r#"SELECT COUNT(*) FROM attachments 
               WHERE inspection_id = ?1 AND evidence_type IN ('certificate', 'quality_report', 'inspection_report')"#,
            params![inspection_id.to_string()],
            |row| row.get::<_, i64>(0),
        ) {
            Ok(count) => count > 0,
            Err(_) => false,
        }
    }

    fn add_exception_reason(
        &self,
        inspection_id: Uuid,
        exception_type: &str,
        description: &str,
        related_field: &str,
        user: &User,
    ) -> anyhow::Result<()> {
        let id = Uuid::new_v4();
        self.conn.execute(
            r#"INSERT INTO exception_reasons
               (id, inspection_id, exception_type, description, related_field,
                reported_by, reported_by_name)
               VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)"#,
            params![
                id.to_string(),
                inspection_id.to_string(),
                exception_type,
                description,
                Some(related_field),
                user.id.to_string(),
                user.name
            ],
        )?;
        Ok(())
    }

    fn add_exception_with_audit(
        &self,
        inspection_id: Uuid,
        exception_type: &str,
        description: &str,
        related_field: &str,
        user: &User,
    ) -> anyhow::Result<()> {
        self.add_exception_reason(
            inspection_id,
            exception_type,
            description,
            related_field,
            user,
        )?;
        self.add_audit_note(
            inspection_id,
            "exception",
            description,
            user,
            None,
        )?;
        Ok(())
    }

    fn clear_returned_exceptions(&self, inspection_id: Uuid) -> anyhow::Result<()> {
        let now = Utc::now();
        self.conn.execute(
            r#"UPDATE exception_reasons 
               SET resolved = 1, resolved_at = ?1 
               WHERE inspection_id = ?2 AND exception_type IN ('returned', 'missing_evidence') AND resolved = 0"#,
            params![now.to_rfc3339(), inspection_id.to_string()],
        )?;
        Ok(())
    }

    pub fn add_attachment(
        &self,
        inspection_id: Uuid,
        req: &AddAttachmentRequest,
        user: &User,
    ) -> anyhow::Result<Attachment> {
        let inspection = self
            .get_inspection_by_id(inspection_id)?
            .ok_or_else(|| anyhow::anyhow!("材料报验单不存在"))?;

        let can_upload = match inspection.status {
            InspectionStatus::Draft | InspectionStatus::ReturnedForCorrection => {
                user.role == Role::Registrar
                    && (inspection.created_by == user.id
                        || inspection.current_handler_id == Some(user.id))
            }
            InspectionStatus::PendingSupervisor => {
                user.role == Role::Supervisor
                    && inspection.current_handler_id == Some(user.id)
            }
            _ => false,
        };

        if !can_upload {
            let _ = self.add_exception_with_audit(
                inspection_id,
                "permission_denied",
                &format!(
                    "越权上传附件被拦截：用户 {} 在状态 {} 下不能上传附件",
                    user.name,
                    inspection.status.display_name()
                ),
                "attachments",
                user,
            );
            return Err(anyhow::anyhow!("权限不足：当前状态下您不能上传附件"));
        }

        let id = Uuid::new_v4();
        let now = Utc::now();
        let is_correction = inspection.status == InspectionStatus::ReturnedForCorrection;

        self.conn.execute(
            r#"INSERT INTO attachments
               (id, inspection_id, file_name, file_type, file_size,
                uploaded_by, uploaded_by_name, uploaded_at, evidence_type)
               VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)"#,
            params![
                id.to_string(),
                inspection_id.to_string(),
                req.file_name,
                req.file_type,
                req.file_size,
                user.id.to_string(),
                user.name,
                now.to_rfc3339(),
                req.evidence_type.as_deref()
            ],
        )?;

        let att_type = if is_correction { "correction_attachment" } else { "attachment" };
        let att_content = if is_correction {
            format!("补正上传附件：{}（退回补正中）", req.file_name)
        } else {
            format!("上传附件：{}", req.file_name)
        };
        self.add_audit_note(inspection_id, att_type, &att_content, user, None)?;

        let attachment = Attachment {
            id,
            inspection_id,
            file_name: req.file_name.clone(),
            file_type: req.file_type.clone(),
            file_size: req.file_size,
            uploaded_by: user.id,
            uploaded_by_name: user.name.clone(),
            uploaded_at: now,
            evidence_type: req.evidence_type.clone(),
        };

        Ok(attachment)
    }

    pub fn get_warning_stats(&self, user: &User) -> anyhow::Result<WarningStats> {
        let now = Utc::now();
        let approaching_threshold = now + Duration::days(1);

        let mut sql = r#"
            SELECT
                SUM(CASE WHEN deadline IS NULL OR deadline > ?1 THEN 1 ELSE 0 END) as normal,
                SUM(CASE WHEN deadline > ?2 AND deadline <= ?1 THEN 1 ELSE 0 END) as approaching,
                SUM(CASE WHEN deadline <= ?2 THEN 1 ELSE 0 END) as overdue
            FROM material_inspections
            WHERE status NOT IN ('archived', 'draft')
        "#
        .to_string();

        match user.role {
            Role::Registrar => {
                sql.push_str(" AND (created_by = ?3 OR current_handler_id = ?3)");
            }
            Role::Supervisor => {
                sql.push_str(" AND current_handler_id = ?3");
            }
            Role::Reviewer => {
                sql.push_str(" AND current_handler_id = ?3");
            }
        }

        let mut stmt = self.conn.prepare(&sql)?;
        let row = stmt.query_row(
            params![
                approaching_threshold.to_rfc3339(),
                now.to_rfc3339(),
                user.id.to_string()
            ],
            |row| {
                Ok(WarningStats {
                    normal: row.get::<_, Option<i64>>(0)?.unwrap_or(0),
                    approaching: row.get::<_, Option<i64>>(1)?.unwrap_or(0),
                    overdue: row.get::<_, Option<i64>>(2)?.unwrap_or(0),
                })
            },
        )?;

        Ok(row)
    }

    pub fn update_inspection(
        &self,
        id: Uuid,
        req: &UpdateInspectionRequest,
        user: &User,
    ) -> anyhow::Result<MaterialInspection> {
        let inspection = self
            .get_inspection_by_id(id)?
            .ok_or_else(|| anyhow::anyhow!("材料报验单不存在"))?;

        if inspection.version != req.version {
            let _ = self.add_exception_with_audit(
                id,
                "version_conflict",
                &format!(
                    "编辑版本冲突被拦截：当前版本 {}，提交版本 {}",
                    inspection.version, req.version
                ),
                "version",
                user,
            );
            return Err(anyhow::anyhow!(
                "版本冲突：当前版本为 {}，您的版本为 {}，请刷新后重试",
                inspection.version,
                req.version
            ));
        }

        if inspection.status != InspectionStatus::Draft
            && inspection.status != InspectionStatus::ReturnedForCorrection
        {
            let _ = self.add_exception_with_audit(
                id,
                "status_conflict",
                &format!(
                    "编辑状态冲突被拦截：当前状态 {}，不能编辑",
                    inspection.status.display_name()
                ),
                "status",
                user,
            );
            return Err(anyhow::anyhow!(
                "状态冲突：只有草稿或退回补正状态才能编辑，当前状态为 {}",
                inspection.status.display_name()
            ));
        }

        if user.role != Role::Registrar {
            let _ = self.add_exception_with_audit(
                id,
                "permission_denied",
                &format!("越权编辑被拦截：用户 {} 不是材料报验登记员", user.name),
                "role",
                user,
            );
            return Err(anyhow::anyhow!("权限不足：只有材料报验登记员可以编辑"));
        }

        if inspection.created_by != user.id
            && inspection.current_handler_id != Some(user.id)
        {
            let _ = self.add_exception_with_audit(
                id,
                "permission_denied",
                &format!("越权编辑被拦截：用户 {} 不是创建人或当前处理人", user.name),
                "handler",
                user,
            );
            return Err(anyhow::anyhow!("权限不足：您不是该报验单的创建人或当前处理人"));
        }

        let new_version = inspection.version + 1;
        let now = Utc::now();
        let is_correction = inspection.status == InspectionStatus::ReturnedForCorrection;

        self.conn.execute(
            r#"UPDATE material_inspections
               SET material_name = COALESCE(?1, material_name),
                   material_spec = COALESCE(?2, material_spec),
                   quantity = COALESCE(?3, quantity),
                   supplier = COALESCE(?4, supplier),
                   project_name = COALESCE(?5, project_name),
                   remarks = COALESCE(?6, remarks),
                   deadline = COALESCE(?7, deadline),
                   version = ?8,
                   updated_at = ?9
               WHERE id = ?10 AND version = ?11"#,
            params![
                req.material_name.as_deref(),
                req.material_spec.as_deref(),
                req.quantity,
                req.supplier.as_deref(),
                req.project_name.as_deref(),
                req.remarks.as_deref(),
                req.deadline.map(|d| d.to_rfc3339()),
                new_version,
                now.to_rfc3339(),
                id.to_string(),
                req.version
            ],
        )?;

        let edit_type = if is_correction { "correction" } else { "edit" };
        let edit_content = if is_correction {
            "补正编辑材料报验单信息（退回补正中）"
        } else {
            "编辑材料报验单信息"
        };
        self.add_audit_note(id, edit_type, edit_content, user, None)?;

        let updated = self.get_inspection_by_id(id)?.unwrap();
        Ok(updated)
    }
}

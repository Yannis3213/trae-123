use rusqlite::{params, Connection, Result};
use std::sync::Mutex;
use chrono::{DateTime, Utc};
use uuid::Uuid;
use crate::models::*;

pub struct Database {
    pub conn: Mutex<Connection>,
}

impl Database {
    pub fn new(path: &str) -> Result<Self> {
        let conn = Connection::open(path)?;
        Ok(Database {
            conn: Mutex::new(conn),
        })
    }

    pub fn init_schema(&self) -> Result<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute_batch(
            r#"
            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                username TEXT NOT NULL UNIQUE,
                name TEXT NOT NULL,
                role TEXT NOT NULL,
                college TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS experiment_reservations (
                id TEXT PRIMARY KEY,
                reservation_no TEXT NOT NULL UNIQUE,
                course_name TEXT NOT NULL,
                experiment_name TEXT NOT NULL,
                lab_room TEXT NOT NULL,
                class_name TEXT NOT NULL,
                student_count INTEGER NOT NULL,
                ta_name TEXT NOT NULL,
                ta_id TEXT NOT NULL,
                scheduled_date TEXT NOT NULL,
                scheduled_time_slot TEXT NOT NULL,
                status TEXT NOT NULL,
                handler_id TEXT,
                handler_name TEXT,
                version INTEGER NOT NULL DEFAULT 1,
                audit_remark TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                materials TEXT NOT NULL,
                safety TEXT NOT NULL,
                experiment_purpose TEXT NOT NULL,
                experiment_content TEXT NOT NULL,
                dean_opinion TEXT,
                close_reason TEXT
            );

            CREATE TABLE IF NOT EXISTS reservation_records (
                id TEXT PRIMARY KEY,
                reservation_id TEXT NOT NULL,
                source TEXT NOT NULL,
                submitted_by TEXT NOT NULL,
                submitted_by_id TEXT NOT NULL,
                submitted_at TEXT NOT NULL,
                record_data TEXT NOT NULL,
                remark TEXT,
                FOREIGN KEY (reservation_id) REFERENCES experiment_reservations(id)
            );

            CREATE TABLE IF NOT EXISTS audit_logs (
                id TEXT PRIMARY KEY,
                reservation_id TEXT NOT NULL,
                operator_id TEXT NOT NULL,
                operator_name TEXT NOT NULL,
                operator_role TEXT NOT NULL,
                action TEXT NOT NULL,
                previous_status TEXT NOT NULL,
                new_status TEXT NOT NULL,
                failure_reason TEXT,
                remark TEXT,
                created_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_reservations_status ON experiment_reservations(status);
            CREATE INDEX IF NOT EXISTS idx_reservations_date ON experiment_reservations(scheduled_date);
            CREATE INDEX IF NOT EXISTS idx_audit_reservation ON audit_logs(reservation_id);
            CREATE INDEX IF NOT EXISTS idx_records_reservation ON reservation_records(reservation_id);
            "#,
        )?;
        Ok(())
    }

    pub fn seed_data(&self) -> Result<()> {
        let conn = self.conn.lock().unwrap();

        let users = [
            ("ta001", "zhujiao1", "张助教", "实验助教", "化学学院"),
            ("ta002", "zhujiao2", "李助教", "实验助教", "物理学院"),
            ("admin001", "guanliyuan1", "王管理员", "实验室管理员", "化学学院"),
            ("admin002", "guanliyuan2", "赵管理员", "实验室管理员", "物理学院"),
            ("dean001", "fuzeren1", "刘院长", "学院负责人", "化学学院"),
            ("dean002", "fuzeren2", "陈院长", "学院负责人", "物理学院"),
        ];

        for (id, username, name, role, college) in &users {
            conn.execute(
                "INSERT OR IGNORE INTO users (id, username, name, role, college) VALUES (?1, ?2, ?3, ?4, ?5)",
                params![id, username, name, role, college],
            )?;
        }

        Ok(())
    }

    pub fn get_user(&self, id: &str) -> Result<Option<User>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare("SELECT id, username, name, role, college FROM users WHERE id = ?1")?;
        let mut rows = stmt.query(params![id])?;
        if let Some(row) = rows.next()? {
            Ok(Some(User {
                id: row.get(0)?,
                username: row.get(1)?,
                name: row.get(2)?,
                role: UserRole::from_str(&row.get::<_, String>(3)?),
                college: row.get(4)?,
            }))
        } else {
            Ok(None)
        }
    }

    pub fn get_user_by_username(&self, username: &str) -> Result<Option<User>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare("SELECT id, username, name, role, college FROM users WHERE username = ?1")?;
        let mut rows = stmt.query(params![username])?;
        if let Some(row) = rows.next()? {
            Ok(Some(User {
                id: row.get(0)?,
                username: row.get(1)?,
                name: row.get(2)?,
                role: UserRole::from_str(&row.get::<_, String>(3)?),
                college: row.get(4)?,
            }))
        } else {
            Ok(None)
        }
    }

    pub fn list_users(&self) -> Result<Vec<User>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare("SELECT id, username, name, role, college FROM users")?;
        let rows = stmt.query_map(params![], |row| {
            Ok(User {
                id: row.get(0)?,
                username: row.get(1)?,
                name: row.get(2)?,
                role: UserRole::from_str(&row.get::<_, String>(3)?),
                college: row.get(4)?,
            })
        })?;
        let mut users = Vec::new();
        for user in rows {
            users.push(user?);
        }
        Ok(users)
    }

    pub fn create_reservation(&self, req: &CreateReservationRequest) -> Result<Result<ExperimentReservation, String>> {
        let conn = self.conn.lock().unwrap();
        let now = Utc::now();

        let operator = match self.get_user_unchecked(&conn, &req.operator_id)? {
            Some(u) => u,
            None => {
                return Ok(Err("操作人不存在，越权操作".to_string()));
            }
        };

        if operator.role.as_str() != "实验助教" {
            return Ok(Err(format!("越权操作：只有'实验助教'可以创建实验预约单，当前角色为'{}'", operator.role.as_str())));
        }

        if req.ta_id != operator.id {
            return Ok(Err("实验助教ID必须与当前登录人一致".to_string()));
        }

        if req.course_name.trim().is_empty()
            || req.experiment_name.trim().is_empty()
            || req.lab_room.trim().is_empty()
            || req.class_name.trim().is_empty()
            || req.student_count <= 0
            || req.scheduled_date.trim().is_empty()
            || req.scheduled_time_slot.trim().is_empty()
            || req.experiment_purpose.trim().is_empty()
            || req.experiment_content.trim().is_empty()
        {
            return Ok(Err("缺证据：必填字段不能为空，学生人数必须大于0".to_string()));
        }

        let id = Uuid::new_v4().to_string();
        let reservation_no = format!("RES-{}-{:04}", now.format("%Y%m%d%H%M%S"), rand::random::<u16>() % 10000);

        let reservation = ExperimentReservation {
            id: id.clone(),
            reservation_no: reservation_no.clone(),
            course_name: req.course_name.clone(),
            experiment_name: req.experiment_name.clone(),
            lab_room: req.lab_room.clone(),
            class_name: req.class_name.clone(),
            student_count: req.student_count,
            ta_name: req.ta_name.clone(),
            ta_id: req.ta_id.clone(),
            scheduled_date: req.scheduled_date.clone(),
            scheduled_time_slot: req.scheduled_time_slot.clone(),
            status: ReservationStatus::PendingDispatch,
            handler_id: None,
            handler_name: None,
            version: 1,
            audit_remark: None,
            created_at: now,
            updated_at: now,
            materials: req.materials.clone(),
            safety: req.safety.clone(),
            experiment_purpose: req.experiment_purpose.clone(),
            experiment_content: req.experiment_content.clone(),
            dean_opinion: None,
            close_reason: None,
        };

        conn.execute(
            "INSERT INTO experiment_reservations (
                id, reservation_no, course_name, experiment_name, lab_room, class_name,
                student_count, ta_name, ta_id, scheduled_date, scheduled_time_slot,
                status, handler_id, handler_name, version, audit_remark, created_at, updated_at,
                materials, safety, experiment_purpose, experiment_content, dean_opinion, close_reason
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22, ?23, ?24)",
            params![
                reservation.id,
                reservation.reservation_no,
                reservation.course_name,
                reservation.experiment_name,
                reservation.lab_room,
                reservation.class_name,
                reservation.student_count,
                reservation.ta_name,
                reservation.ta_id,
                reservation.scheduled_date,
                reservation.scheduled_time_slot,
                reservation.status.as_str(),
                reservation.handler_id,
                reservation.handler_name,
                reservation.version,
                reservation.audit_remark,
                reservation.created_at.to_rfc3339(),
                reservation.updated_at.to_rfc3339(),
                serde_json::to_string(&reservation.materials).unwrap(),
                serde_json::to_string(&reservation.safety).unwrap(),
                reservation.experiment_purpose,
                reservation.experiment_content,
                reservation.dean_opinion,
                reservation.close_reason,
            ],
        )?;

        let record_id = Uuid::new_v4().to_string();
        let record_data = serde_json::json!({
            "course_name": reservation.course_name,
            "experiment_name": reservation.experiment_name,
            "lab_room": reservation.lab_room,
            "class_name": reservation.class_name,
            "student_count": reservation.student_count,
            "scheduled_date": reservation.scheduled_date,
            "scheduled_time_slot": reservation.scheduled_time_slot,
            "materials": reservation.materials,
            "safety": reservation.safety,
            "experiment_purpose": reservation.experiment_purpose,
            "experiment_content": reservation.experiment_content,
        });

        conn.execute(
            "INSERT INTO reservation_records (id, reservation_id, source, submitted_by, submitted_by_id, submitted_at, record_data, remark) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                record_id,
                reservation.id,
                RecordSource::Original.as_str(),
                reservation.ta_name,
                reservation.ta_id,
                now.to_rfc3339(),
                serde_json::to_string(&record_data).unwrap(),
                Option::<String>::None,
            ],
        )?;

        self.add_audit_log_unchecked(
            &conn,
            &reservation.id,
            &reservation.ta_id,
            &reservation.ta_name,
            "实验助教",
            "创建预约单",
            "",
            reservation.status.as_str(),
            None,
            Some("实验助教创建实验预约单".to_string()),
            now,
        )?;

        drop(conn);
        Ok(Ok(self.get_reservation(&reservation.id)?.unwrap()))
    }

    fn add_audit_log_unchecked(
        &self,
        conn: &Connection,
        reservation_id: &str,
        operator_id: &str,
        operator_name: &str,
        operator_role: &str,
        action: &str,
        previous_status: &str,
        new_status: &str,
        failure_reason: Option<String>,
        remark: Option<String>,
        now: chrono::DateTime<Utc>,
    ) -> Result<()> {
        let audit_id = Uuid::new_v4().to_string();
        conn.execute(
            "INSERT INTO audit_logs (id, reservation_id, operator_id, operator_name, operator_role, action, previous_status, new_status, failure_reason, remark, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
            params![
                audit_id,
                reservation_id,
                operator_id,
                operator_name,
                operator_role,
                action,
                previous_status,
                new_status,
                failure_reason,
                remark,
                now.to_rfc3339(),
            ],
        )?;
        Ok(())
    }

    pub fn get_reservation(&self, id: &str) -> Result<Option<ExperimentReservation>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT id, reservation_no, course_name, experiment_name, lab_room, class_name,
                    student_count, ta_name, ta_id, scheduled_date, scheduled_time_slot,
                    status, handler_id, handler_name, version, audit_remark, created_at, updated_at,
                    materials, safety, experiment_purpose, experiment_content, dean_opinion, close_reason
             FROM experiment_reservations WHERE id = ?1"
        )?;
        let mut rows = stmt.query(params![id])?;
        if let Some(row) = rows.next()? {
            let materials_str: String = row.get(18)?;
            let safety_str: String = row.get(19)?;
            let created_at_str: String = row.get(16)?;
            let updated_at_str: String = row.get(17)?;
            Ok(Some(ExperimentReservation {
                id: row.get(0)?,
                reservation_no: row.get(1)?,
                course_name: row.get(2)?,
                experiment_name: row.get(3)?,
                lab_room: row.get(4)?,
                class_name: row.get(5)?,
                student_count: row.get(6)?,
                ta_name: row.get(7)?,
                ta_id: row.get(8)?,
                scheduled_date: row.get(9)?,
                scheduled_time_slot: row.get(10)?,
                status: ReservationStatus::from_str(&row.get::<_, String>(11)?),
                handler_id: row.get(12)?,
                handler_name: row.get(13)?,
                version: row.get(14)?,
                audit_remark: row.get(15)?,
                created_at: DateTime::parse_from_rfc3339(&created_at_str).unwrap().with_timezone(&Utc),
                updated_at: DateTime::parse_from_rfc3339(&updated_at_str).unwrap().with_timezone(&Utc),
                materials: serde_json::from_str(&materials_str).unwrap_or_default(),
                safety: serde_json::from_str(&safety_str).unwrap_or_else(|_| SafetyConfirmation {
                    safety_briefing: false,
                    equipment_check: false,
                    emergency_kit_check: false,
                    operator_name: String::new(),
                    operator_id: String::new(),
                    confirmed_at: None,
                }),
                experiment_purpose: row.get(20)?,
                experiment_content: row.get(21)?,
                dean_opinion: row.get(22)?,
                close_reason: row.get(23)?,
            }))
        } else {
            Ok(None)
        }
    }

    pub fn list_reservations(
        &self,
        status_filter: Option<&str>,
        date_from: Option<&str>,
        date_to: Option<&str>,
        keyword: Option<&str>,
    ) -> Result<Vec<ExperimentReservation>> {
        let conn = self.conn.lock().unwrap();
        let mut query = String::from(
            "SELECT id, reservation_no, course_name, experiment_name, lab_room, class_name,
                    student_count, ta_name, ta_id, scheduled_date, scheduled_time_slot,
                    status, handler_id, handler_name, version, audit_remark, created_at, updated_at,
                    materials, safety, experiment_purpose, experiment_content, dean_opinion, close_reason
             FROM experiment_reservations WHERE 1=1"
        );
        let mut params_list: Vec<Box<dyn rusqlite::ToSql>> = Vec::new();
        let mut param_idx = 1;

        if let Some(status) = status_filter {
            if !status.is_empty() {
                query.push_str(&format!(" AND status = ?{}", param_idx));
                params_list.push(Box::new(status.to_string()));
                param_idx += 1;
            }
        }

        if let Some(from) = date_from {
            if !from.is_empty() {
                query.push_str(&format!(" AND scheduled_date >= ?{}", param_idx));
                params_list.push(Box::new(from.to_string()));
                param_idx += 1;
            }
        }

        if let Some(to) = date_to {
            if !to.is_empty() {
                query.push_str(&format!(" AND scheduled_date <= ?{}", param_idx));
                params_list.push(Box::new(to.to_string()));
                param_idx += 1;
            }
        }

        if let Some(kw) = keyword {
            if !kw.is_empty() {
                query.push_str(&format!(" AND (course_name LIKE ?{} OR experiment_name LIKE ?{} OR reservation_no LIKE ?{} OR class_name LIKE ?{})",
                    param_idx, param_idx + 1, param_idx + 2, param_idx + 3));
                let like = format!("%{}%", kw);
                params_list.push(Box::new(like.clone()));
                params_list.push(Box::new(like.clone()));
                params_list.push(Box::new(like.clone()));
                params_list.push(Box::new(like));
            }
        }

        query.push_str(" ORDER BY created_at DESC");

        let mut stmt = conn.prepare(&query)?;
        let param_refs: Vec<&dyn rusqlite::ToSql> = params_list.iter().map(|p| p.as_ref()).collect();
        let rows = stmt.query_map(param_refs.as_slice(), |row| {
            let materials_str: String = row.get(18)?;
            let safety_str: String = row.get(19)?;
            let created_at_str: String = row.get(16)?;
            let updated_at_str: String = row.get(17)?;
            Ok(ExperimentReservation {
                id: row.get(0)?,
                reservation_no: row.get(1)?,
                course_name: row.get(2)?,
                experiment_name: row.get(3)?,
                lab_room: row.get(4)?,
                class_name: row.get(5)?,
                student_count: row.get(6)?,
                ta_name: row.get(7)?,
                ta_id: row.get(8)?,
                scheduled_date: row.get(9)?,
                scheduled_time_slot: row.get(10)?,
                status: ReservationStatus::from_str(&row.get::<_, String>(11)?),
                handler_id: row.get(12)?,
                handler_name: row.get(13)?,
                version: row.get(14)?,
                audit_remark: row.get(15)?,
                created_at: DateTime::parse_from_rfc3339(&created_at_str).unwrap().with_timezone(&Utc),
                updated_at: DateTime::parse_from_rfc3339(&updated_at_str).unwrap().with_timezone(&Utc),
                materials: serde_json::from_str(&materials_str).unwrap_or_default(),
                safety: serde_json::from_str(&safety_str).unwrap_or_else(|_| SafetyConfirmation {
                    safety_briefing: false,
                    equipment_check: false,
                    emergency_kit_check: false,
                    operator_name: String::new(),
                    operator_id: String::new(),
                    confirmed_at: None,
                }),
                experiment_purpose: row.get(20)?,
                experiment_content: row.get(21)?,
                dean_opinion: row.get(22)?,
                close_reason: row.get(23)?,
            })
        })?;

        let mut result = Vec::new();
        for row in rows {
            result.push(row?);
        }
        Ok(result)
    }

    pub fn transition_status(
        &self,
        req: &StatusTransitionRequest,
    ) -> Result<Result<ExperimentReservation, String>> {
        let conn = self.conn.lock().unwrap();
        let now = Utc::now();

        let operator = match self.get_user_unchecked(&conn, &req.operator_id)? {
            Some(u) => u,
            None => {
                self.add_audit_log_unchecked(
                    &conn,
                    &req.reservation_id,
                    &req.operator_id,
                    "未知",
                    "未知",
                    "状态流转",
                    "",
                    &req.new_status,
                    Some("操作人不存在".to_string()),
                    req.remark.clone(),
                    now,
                )?;
                return Ok(Err("操作人不存在，越权操作".to_string()));
            }
        };

        let reservation = match self.get_reservation_unchecked(&conn, &req.reservation_id)? {
            Some(r) => r,
            None => {
                self.add_audit_log_unchecked(
                    &conn,
                    &req.reservation_id,
                    &req.operator_id,
                    &operator.name,
                    operator.role.as_str(),
                    "状态流转",
                    "",
                    &req.new_status,
                    Some("实验预约单不存在".to_string()),
                    req.remark.clone(),
                    now,
                )?;
                return Ok(Err("实验预约单不存在".to_string()));
            }
        };

        if reservation.version != req.version {
            self.add_audit_log_unchecked(
                &conn,
                &req.reservation_id,
                &req.operator_id,
                &operator.name,
                operator.role.as_str(),
                "状态流转",
                reservation.status.as_str(),
                &req.new_status,
                Some(format!("版本冲突：当前版本{}，提交版本{}", reservation.version, req.version)),
                req.remark.clone(),
                now,
            )?;
            return Ok(Err(format!("版本冲突：当前版本{}，提交版本{}，请刷新后重试", reservation.version, req.version)));
        }

        let current_status = reservation.status.as_str();
        let new_status = &req.new_status;
        let operator_role = operator.role.as_str();

        let valid = match (operator_role, current_status, new_status.as_str()) {
            ("实验室管理员", "待派发", "处理中") => true,
            ("学院负责人", "处理中", "已关闭") => true,
            _ => false,
        };

        if !valid {
            self.add_audit_log_unchecked(
                &conn,
                &req.reservation_id,
                &req.operator_id,
                &operator.name,
                operator_role,
                "状态流转",
                current_status,
                new_status,
                Some(format!("越权或非法流转：{} 不能将状态从 '{}' 变更为 '{}'", operator_role, current_status, new_status)),
                req.remark.clone(),
                now,
            )?;
            return Ok(Err(format!("越权或非法流转：{} 不能将状态从 '{}' 变更为 '{}'", operator_role, current_status, new_status)));
        }

        let new_version = reservation.version + 1;

        let handler_id: Option<String>;
        let handler_name: Option<String>;
        match operator_role {
            "实验室管理员" => {
                handler_id = Some(operator.id.clone());
                handler_name = Some(operator.name.clone());
            }
            _ => {
                handler_id = reservation.handler_id.clone();
                handler_name = reservation.handler_name.clone();
            }
        }

        conn.execute(
            "UPDATE experiment_reservations SET status = ?1, handler_id = ?2, handler_name = ?3, version = ?4, audit_remark = ?5, updated_at = ?6, dean_opinion = ?7, close_reason = ?8 WHERE id = ?9",
            params![
                new_status,
                handler_id,
                handler_name,
                new_version,
                req.remark.clone(),
                now.to_rfc3339(),
                req.dean_opinion.clone(),
                req.close_reason.clone(),
                req.reservation_id,
            ],
        )?;

        self.add_audit_log_unchecked(
            &conn,
            &req.reservation_id,
            &req.operator_id,
            &operator.name,
            operator_role,
            "状态流转",
            current_status,
            new_status,
            None,
            req.remark.clone(),
            now,
        )?;

        drop(conn);
        Ok(Ok(self.get_reservation(&req.reservation_id)?.unwrap()))
    }

    pub fn bulk_transition_status(
        &self,
        req: &BulkStatusTransitionRequest,
    ) -> Result<BulkResult> {
        let mut results = Vec::new();
        let mut success_count = 0;
        let mut failure_count = 0;

        for (i, rid) in req.reservation_ids.iter().enumerate() {
            let version = req.versions.get(i).copied().unwrap_or(1);
            let single_req = StatusTransitionRequest {
                reservation_id: rid.clone(),
                version,
                operator_id: req.operator_id.clone(),
                new_status: req.new_status.clone(),
                remark: req.remark.clone(),
                dean_opinion: None,
                close_reason: None,
            };

            let reservation_no = self.get_reservation(rid)
                .ok()
                .flatten()
                .map(|r| r.reservation_no.clone())
                .unwrap_or_else(|| "未知编号".to_string());

            match self.transition_status(&single_req)? {
                Ok(_) => {
                    success_count += 1;
                    results.push(BulkResultItem {
                        reservation_id: rid.clone(),
                        reservation_no,
                        success: true,
                        message: "操作成功".to_string(),
                    });
                }
                Err(e) => {
                    failure_count += 1;
                    results.push(BulkResultItem {
                        reservation_id: rid.clone(),
                        reservation_no,
                        success: false,
                        message: e,
                    });
                }
            }
        }

        Ok(BulkResult {
            total: results.len() as i32,
            success_count,
            failure_count,
            results,
        })
    }

    pub fn add_supplemental_record(
        &self,
        req: &SupplementalRecordRequest,
    ) -> Result<Result<ReservationRecord, String>> {
        let conn = self.conn.lock().unwrap();
        let now = Utc::now();

        let operator = match self.get_user_unchecked(&conn, &req.operator_id)? {
            Some(u) => u,
            None => {
                self.add_audit_log_unchecked(
                    &conn, &req.reservation_id, &req.operator_id, "未知", "未知",
                    "补录记录", "", "", Some("操作人不存在，越权操作".to_string()),
                    req.remark.clone(), now,
                )?;
                return Ok(Err("操作人不存在，越权操作".to_string()));
            }
        };

        let reservation = match self.get_reservation_unchecked(&conn, &req.reservation_id)? {
            Some(r) => r,
            None => {
                self.add_audit_log_unchecked(
                    &conn, &req.reservation_id, &req.operator_id, &operator.name,
                    operator.role.as_str(), "补录记录", "", "",
                    Some("实验预约单不存在".to_string()),
                    req.remark.clone(), now,
                )?;
                return Ok(Err("实验预约单不存在".to_string()));
            }
        };

        if operator.id != reservation.ta_id {
            self.add_audit_log_unchecked(
                &conn, &req.reservation_id, &req.operator_id, &operator.name,
                operator.role.as_str(), "补录记录",
                reservation.status.as_str(), reservation.status.as_str(),
                Some(format!("越权操作：只有原提交助教可以补录，当前操作人'{}'不是原提交助教", operator.name)),
                req.remark.clone(), now,
            )?;
            return Ok(Err(format!("越权操作：只有原提交助教可以补录，当前操作人'{}'不是原提交助教", operator.name)));
        }

        if operator.role.as_str() != "实验助教" {
            self.add_audit_log_unchecked(
                &conn, &req.reservation_id, &req.operator_id, &operator.name,
                operator.role.as_str(), "补录记录",
                reservation.status.as_str(), reservation.status.as_str(),
                Some(format!("越权操作：只有'实验助教'可以补录，当前角色为'{}'", operator.role.as_str())),
                req.remark.clone(), now,
            )?;
            return Ok(Err(format!("越权操作：只有'实验助教'可以补录，当前角色为'{}'", operator.role.as_str())));
        }

        if reservation.status.as_str() == "已关闭" {
            self.add_audit_log_unchecked(
                &conn, &req.reservation_id, &req.operator_id, &operator.name,
                operator.role.as_str(), "补录记录",
                reservation.status.as_str(), reservation.status.as_str(),
                Some("状态冲突：已关闭的预约单不可补录".to_string()),
                req.remark.clone(), now,
            )?;
            return Ok(Err("状态冲突：已关闭的预约单不可补录".to_string()));
        }

        let record_id = Uuid::new_v4().to_string();
        let record = ReservationRecord {
            id: record_id.clone(),
            reservation_id: reservation.id.clone(),
            source: RecordSource::Supplemental,
            submitted_by: operator.name.clone(),
            submitted_by_id: operator.id.clone(),
            submitted_at: now,
            record_data: req.record_data.clone(),
            remark: req.remark.clone(),
        };

        conn.execute(
            "INSERT INTO reservation_records (id, reservation_id, source, submitted_by, submitted_by_id, submitted_at, record_data, remark) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                record.id,
                record.reservation_id,
                record.source.as_str(),
                record.submitted_by,
                record.submitted_by_id,
                record.submitted_at.to_rfc3339(),
                serde_json::to_string(&record.record_data).unwrap(),
                record.remark,
            ],
        )?;

        let new_version = reservation.version + 1;
        conn.execute(
            "UPDATE experiment_reservations SET version = ?1, updated_at = ?2 WHERE id = ?3",
            params![new_version, now.to_rfc3339(), reservation.id],
        )?;

        self.add_audit_log_unchecked(
            &conn,
            &req.reservation_id,
            &req.operator_id,
            &operator.name,
            operator.role.as_str(),
            "补录记录",
            reservation.status.as_str(),
            reservation.status.as_str(),
            None,
            req.remark.clone().or(Some("提交补录记录".to_string())),
            now,
        )?;

        Ok(Ok(record))
    }

    pub fn list_records(&self, reservation_id: &str) -> Result<Vec<ReservationRecord>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT id, reservation_id, source, submitted_by, submitted_by_id, submitted_at, record_data, remark
             FROM reservation_records WHERE reservation_id = ?1 ORDER BY submitted_at ASC"
        )?;
        let rows = stmt.query_map(params![reservation_id], |row| {
            let data_str: String = row.get(6)?;
            let submitted_at_str: String = row.get(5)?;
            Ok(ReservationRecord {
                id: row.get(0)?,
                reservation_id: row.get(1)?,
                source: RecordSource::from_str(&row.get::<_, String>(2)?),
                submitted_by: row.get(3)?,
                submitted_by_id: row.get(4)?,
                submitted_at: DateTime::parse_from_rfc3339(&submitted_at_str).unwrap().with_timezone(&Utc),
                record_data: serde_json::from_str(&data_str).unwrap_or(serde_json::json!({})),
                remark: row.get(7)?,
            })
        })?;

        let mut result = Vec::new();
        for row in rows {
            result.push(row?);
        }
        Ok(result)
    }

    pub fn list_audit_logs(&self, reservation_id: &str) -> Result<Vec<AuditLog>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT id, reservation_id, operator_id, operator_name, operator_role, action,
                    previous_status, new_status, failure_reason, remark, created_at
             FROM audit_logs WHERE reservation_id = ?1 ORDER BY created_at DESC"
        )?;
        let rows = stmt.query_map(params![reservation_id], |row| {
            let created_at_str: String = row.get(10)?;
            Ok(AuditLog {
                id: row.get(0)?,
                reservation_id: row.get(1)?,
                operator_id: row.get(2)?,
                operator_name: row.get(3)?,
                operator_role: row.get(4)?,
                action: row.get(5)?,
                previous_status: row.get(6)?,
                new_status: row.get(7)?,
                failure_reason: row.get(8)?,
                remark: row.get(9)?,
                created_at: DateTime::parse_from_rfc3339(&created_at_str).unwrap().with_timezone(&Utc),
            })
        })?;

        let mut result = Vec::new();
        for row in rows {
            result.push(row?);
        }
        Ok(result)
    }

    pub fn update_reservation(
        &self,
        req: &UpdateReservationRequest,
    ) -> Result<Result<ExperimentReservation, String>> {
        let conn = self.conn.lock().unwrap();
        let now = Utc::now();

        let operator = match self.get_user_unchecked(&conn, &req.operator_id)? {
            Some(u) => u,
            None => {
                self.add_audit_log_unchecked(
                    &conn, &req.reservation_id, &req.operator_id, "未知", "未知",
                    "补正编辑", "", "", Some("操作人不存在，越权操作".to_string()),
                    req.remark.clone(), now,
                )?;
                return Ok(Err("操作人不存在，越权操作".to_string()));
            }
        };

        let reservation = match self.get_reservation_unchecked(&conn, &req.reservation_id)? {
            Some(r) => r,
            None => {
                self.add_audit_log_unchecked(
                    &conn, &req.reservation_id, &req.operator_id, &operator.name,
                    operator.role.as_str(), "补正编辑", "", "",
                    Some("实验预约单不存在".to_string()),
                    req.remark.clone(), now,
                )?;
                return Ok(Err("实验预约单不存在".to_string()));
            }
        };

        if reservation.version != req.version {
            self.add_audit_log_unchecked(
                &conn, &req.reservation_id, &req.operator_id, &operator.name,
                operator.role.as_str(), "补正编辑",
                reservation.status.as_str(), reservation.status.as_str(),
                Some(format!("版本冲突：当前版本{}，提交版本{}", reservation.version, req.version)),
                req.remark.clone(), now,
            )?;
            return Ok(Err(format!("版本冲突：当前版本{}，提交版本{}，请刷新后重试", reservation.version, req.version)));
        }

        if operator.id != reservation.ta_id {
            self.add_audit_log_unchecked(
                &conn, &req.reservation_id, &req.operator_id, &operator.name,
                operator.role.as_str(), "补正编辑",
                reservation.status.as_str(), reservation.status.as_str(),
                Some(format!("越权操作：只有原提交助教可以补正，当前操作人'{}'不是原提交助教", operator.name)),
                req.remark.clone(), now,
            )?;
            return Ok(Err(format!("越权操作：只有原提交助教可以补正，当前操作人'{}'不是原提交助教", operator.name)));
        }

        if operator.role.as_str() != "实验助教" {
            self.add_audit_log_unchecked(
                &conn, &req.reservation_id, &req.operator_id, &operator.name,
                operator.role.as_str(), "补正编辑",
                reservation.status.as_str(), reservation.status.as_str(),
                Some(format!("越权操作：只有'实验助教'可以补正，当前角色为'{}'", operator.role.as_str())),
                req.remark.clone(), now,
            )?;
            return Ok(Err(format!("越权操作：只有'实验助教'可以补正，当前角色为'{}'", operator.role.as_str())));
        }

        if reservation.status.as_str() == "已关闭" {
            self.add_audit_log_unchecked(
                &conn, &req.reservation_id, &req.operator_id, &operator.name,
                operator.role.as_str(), "补正编辑",
                reservation.status.as_str(), reservation.status.as_str(),
                Some("状态冲突：已关闭的预约单不可补正".to_string()),
                req.remark.clone(), now,
            )?;
            return Ok(Err("状态冲突：已关闭的预约单不可补正".to_string()));
        }

        let new_version = reservation.version + 1;
        let course_name = req.course_name.clone().unwrap_or(reservation.course_name);
        let experiment_name = req.experiment_name.clone().unwrap_or(reservation.experiment_name);
        let lab_room = req.lab_room.clone().unwrap_or(reservation.lab_room);
        let class_name = req.class_name.clone().unwrap_or(reservation.class_name);
        let student_count = req.student_count.unwrap_or(reservation.student_count);
        let scheduled_date = req.scheduled_date.clone().unwrap_or(reservation.scheduled_date);
        let scheduled_time_slot = req.scheduled_time_slot.clone().unwrap_or(reservation.scheduled_time_slot);
        let materials = req.materials.clone().unwrap_or(reservation.materials);
        let safety = req.safety.clone().unwrap_or(reservation.safety);
        let experiment_purpose = req.experiment_purpose.clone().unwrap_or(reservation.experiment_purpose);
        let experiment_content = req.experiment_content.clone().unwrap_or(reservation.experiment_content);

        conn.execute(
            "UPDATE experiment_reservations SET
                course_name = ?1, experiment_name = ?2, lab_room = ?3, class_name = ?4,
                student_count = ?5, scheduled_date = ?6, scheduled_time_slot = ?7,
                materials = ?8, safety = ?9, experiment_purpose = ?10, experiment_content = ?11,
                version = ?12, audit_remark = ?13, updated_at = ?14
             WHERE id = ?15",
            params![
                course_name,
                experiment_name,
                lab_room,
                class_name,
                student_count,
                scheduled_date,
                scheduled_time_slot,
                serde_json::to_string(&materials).unwrap(),
                serde_json::to_string(&safety).unwrap(),
                experiment_purpose,
                experiment_content,
                new_version,
                req.remark.clone(),
                now.to_rfc3339(),
                req.reservation_id,
            ],
        )?;

        let record_data = serde_json::json!({
            "course_name": course_name,
            "experiment_name": experiment_name,
            "lab_room": lab_room,
            "class_name": class_name,
            "student_count": student_count,
            "scheduled_date": scheduled_date,
            "scheduled_time_slot": scheduled_time_slot,
            "materials": materials,
            "safety": safety,
            "experiment_purpose": experiment_purpose,
            "experiment_content": experiment_content,
        });

        let record_id = Uuid::new_v4().to_string();
        conn.execute(
            "INSERT INTO reservation_records (id, reservation_id, source, submitted_by, submitted_by_id, submitted_at, record_data, remark) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                record_id,
                req.reservation_id,
                RecordSource::Supplemental.as_str(),
                operator.name,
                operator.id,
                now.to_rfc3339(),
                serde_json::to_string(&record_data).unwrap(),
                req.remark.clone().or(Some("补正编辑自动生成".to_string())),
            ],
        )?;

        self.add_audit_log_unchecked(
            &conn, &req.reservation_id, &req.operator_id, &operator.name,
            operator.role.as_str(), "补正编辑",
            reservation.status.as_str(), reservation.status.as_str(),
            None,
            req.remark.clone().or(Some("实验助教补正预约单信息".to_string())),
            now,
        )?;

        drop(conn);
        Ok(Ok(self.get_reservation(&req.reservation_id)?.unwrap()))
    }

    fn get_reservation_unchecked(&self, conn: &Connection, id: &str) -> Result<Option<ExperimentReservation>> {
        let mut stmt = conn.prepare(
            "SELECT id, reservation_no, course_name, experiment_name, lab_room, class_name,
                    student_count, ta_name, ta_id, scheduled_date, scheduled_time_slot,
                    status, handler_id, handler_name, version, audit_remark, created_at, updated_at,
                    materials, safety, experiment_purpose, experiment_content, dean_opinion, close_reason
             FROM experiment_reservations WHERE id = ?1"
        )?;
        let mut rows = stmt.query(params![id])?;
        if let Some(row) = rows.next()? {
            let materials_str: String = row.get(18)?;
            let safety_str: String = row.get(19)?;
            let created_at_str: String = row.get(16)?;
            let updated_at_str: String = row.get(17)?;
            Ok(Some(ExperimentReservation {
                id: row.get(0)?,
                reservation_no: row.get(1)?,
                course_name: row.get(2)?,
                experiment_name: row.get(3)?,
                lab_room: row.get(4)?,
                class_name: row.get(5)?,
                student_count: row.get(6)?,
                ta_name: row.get(7)?,
                ta_id: row.get(8)?,
                scheduled_date: row.get(9)?,
                scheduled_time_slot: row.get(10)?,
                status: ReservationStatus::from_str(&row.get::<_, String>(11)?),
                handler_id: row.get(12)?,
                handler_name: row.get(13)?,
                version: row.get(14)?,
                audit_remark: row.get(15)?,
                created_at: DateTime::parse_from_rfc3339(&created_at_str).unwrap().with_timezone(&Utc),
                updated_at: DateTime::parse_from_rfc3339(&updated_at_str).unwrap().with_timezone(&Utc),
                materials: serde_json::from_str(&materials_str).unwrap_or_default(),
                safety: serde_json::from_str(&safety_str).unwrap_or_else(|_| SafetyConfirmation {
                    safety_briefing: false,
                    equipment_check: false,
                    emergency_kit_check: false,
                    operator_name: String::new(),
                    operator_id: String::new(),
                    confirmed_at: None,
                }),
                experiment_purpose: row.get(20)?,
                experiment_content: row.get(21)?,
                dean_opinion: row.get(22)?,
                close_reason: row.get(23)?,
            }))
        } else {
            Ok(None)
        }
    }

    fn get_user_unchecked(&self, conn: &Connection, id: &str) -> Result<Option<User>> {
        let mut stmt = conn.prepare("SELECT id, username, name, role, college FROM users WHERE id = ?1")?;
        let mut rows = stmt.query(params![id])?;
        if let Some(row) = rows.next()? {
            Ok(Some(User {
                id: row.get(0)?,
                username: row.get(1)?,
                name: row.get(2)?,
                role: UserRole::from_str(&row.get::<_, String>(3)?),
                college: row.get(4)?,
            }))
        } else {
            Ok(None)
        }
    }

    pub fn seed_demo_reservations(&self) -> Result<()> {
        let ta1 = self.get_user("ta001")?;
        let ta2 = self.get_user("ta002")?;

        if let Some(ta) = ta1.clone() {
            let req = CreateReservationRequest {
                operator_id: ta.id.clone(),
                course_name: "有机化学实验".to_string(),
                experiment_name: "乙酸乙酯的制备".to_string(),
                lab_room: "化学实验楼A301".to_string(),
                class_name: "化学2023级1班".to_string(),
                student_count: 30,
                ta_name: ta.name.clone(),
                ta_id: ta.id.clone(),
                scheduled_date: "2026-06-25".to_string(),
                scheduled_time_slot: "第3-4节 (10:00-11:40)".to_string(),
                materials: vec![
                    MaterialItem { name: "冰醋酸".to_string(), spec: "分析纯 500mL".to_string(), quantity: 2, unit: "瓶".to_string() },
                    MaterialItem { name: "无水乙醇".to_string(), spec: "分析纯 500mL".to_string(), quantity: 2, unit: "瓶".to_string() },
                    MaterialItem { name: "浓硫酸".to_string(), spec: "分析纯 500mL".to_string(), quantity: 1, unit: "瓶".to_string() },
                ],
                safety: SafetyConfirmation {
                    safety_briefing: true,
                    equipment_check: true,
                    emergency_kit_check: true,
                    operator_name: ta.name.clone(),
                    operator_id: ta.id.clone(),
                    confirmed_at: Some(Utc::now()),
                },
                experiment_purpose: "掌握酯化反应原理及分馏操作技术".to_string(),
                experiment_content: "冰醋酸与无水乙醇在浓硫酸催化下加热回流制备乙酸乙酯，经饱和碳酸钠、饱和食盐水、饱和氯化钙洗涤，无水硫酸镁干燥后蒸馏收集产物。".to_string(),
            };
            let _ = self.create_reservation(&req)?.map_err(|e| rusqlite::Error::InvalidQuery)?;
        }

        if let Some(ta) = ta1.clone() {
            let req = CreateReservationRequest {
                operator_id: ta.id.clone(),
                course_name: "分析化学实验".to_string(),
                experiment_name: "酸碱滴定法".to_string(),
                lab_room: "化学实验楼B205".to_string(),
                class_name: "化学2023级2班".to_string(),
                student_count: 28,
                ta_name: ta.name.clone(),
                ta_id: ta.id.clone(),
                scheduled_date: "2026-06-26".to_string(),
                scheduled_time_slot: "第5-6节 (14:00-15:40)".to_string(),
                materials: vec![
                    MaterialItem { name: "NaOH标准溶液".to_string(), spec: "0.1mol/L".to_string(), quantity: 5, unit: "瓶".to_string() },
                    MaterialItem { name: "邻苯二甲酸氢钾".to_string(), spec: "基准试剂".to_string(), quantity: 1, unit: "瓶".to_string() },
                    MaterialItem { name: "酚酞指示剂".to_string(), spec: "0.2%乙醇溶液".to_string(), quantity: 1, unit: "瓶".to_string() },
                ],
                safety: SafetyConfirmation {
                    safety_briefing: true,
                    equipment_check: true,
                    emergency_kit_check: true,
                    operator_name: ta.name.clone(),
                    operator_id: ta.id.clone(),
                    confirmed_at: Some(Utc::now()),
                },
                experiment_purpose: "学习滴定分析基本操作，掌握酸碱滴定原理".to_string(),
                experiment_content: "用邻苯二甲酸氢钾标定NaOH溶液，然后用标定后的NaOH溶液滴定未知浓度的HCl溶液。".to_string(),
            };
            let mut r = self.create_reservation(&req)?.map_err(|e| rusqlite::Error::InvalidQuery)?;

            let admin001 = self.get_user("admin001")?.unwrap();
            let _ = self.transition_status(&StatusTransitionRequest {
                reservation_id: r.id.clone(),
                version: r.version,
                operator_id: admin001.id.clone(),
                new_status: "处理中".to_string(),
                remark: Some("实验室已安排，耗材正在准备".to_string()),
                dean_opinion: None,
                close_reason: None,
            })?.map_err(|e| rusqlite::Error::InvalidQuery)?;
            r = self.get_reservation(&r.id)?.unwrap();

            let dean001 = self.get_user("dean001")?.unwrap();
            let _ = self.transition_status(&StatusTransitionRequest {
                reservation_id: r.id.clone(),
                version: r.version,
                operator_id: dean001.id.clone(),
                new_status: "已关闭".to_string(),
                remark: Some("实验方案合理，安全措施到位".to_string()),
                dean_opinion: Some("同意通过，实验按计划开展。请做好课后实验器材回收和废液处理。".to_string()),
                close_reason: Some("复核通过，预约完成".to_string()),
            })?.map_err(|e| rusqlite::Error::InvalidQuery)?;
        }

        if let Some(ta) = ta2.clone() {
            let req = CreateReservationRequest {
                operator_id: ta.id.clone(),
                course_name: "大学物理实验".to_string(),
                experiment_name: "牛顿第二定律验证".to_string(),
                lab_room: "物理实验楼C102".to_string(),
                class_name: "物理2023级1班".to_string(),
                student_count: 32,
                ta_name: ta.name.clone(),
                ta_id: ta.id.clone(),
                scheduled_date: "2026-06-27".to_string(),
                scheduled_time_slot: "第1-2节 (08:00-09:40)".to_string(),
                materials: vec![
                    MaterialItem { name: "气垫导轨".to_string(), spec: "1.5m".to_string(), quantity: 10, unit: "套".to_string() },
                    MaterialItem { name: "光电计时器".to_string(), spec: "数字式".to_string(), quantity: 10, unit: "台".to_string() },
                    MaterialItem { name: "砝码组".to_string(), spec: "10g-100g".to_string(), quantity: 10, unit: "套".to_string() },
                ],
                safety: SafetyConfirmation {
                    safety_briefing: true,
                    equipment_check: true,
                    emergency_kit_check: false,
                    operator_name: ta.name.clone(),
                    operator_id: ta.id.clone(),
                    confirmed_at: None,
                },
                experiment_purpose: "验证牛顿第二定律F=ma".to_string(),
                experiment_content: "使用气垫导轨和光电计时器，测量不同外力下滑块的加速度，验证力与加速度的线性关系。".to_string(),
            };
            let r = self.create_reservation(&req)?.map_err(|e| rusqlite::Error::InvalidQuery)?;

            let admin002 = self.get_user("admin002")?.unwrap();
            let _ = self.transition_status(&StatusTransitionRequest {
                reservation_id: r.id.clone(),
                version: r.version,
                operator_id: admin002.id.clone(),
                new_status: "处理中".to_string(),
                remark: Some("实验室安排中".to_string()),
                dean_opinion: None,
                close_reason: None,
            })?.map_err(|e| rusqlite::Error::InvalidQuery)?;

            let _ = self.add_supplemental_record(&SupplementalRecordRequest {
                reservation_id: r.id.clone(),
                operator_id: ta.id.clone(),
                record_data: serde_json::json!({
                    "supplement": "应急药箱已补充，含创可贴、消毒棉片、烫伤膏等",
                    "emergency_kit_check": true,
                }),
                remark: Some("补正：应急药箱已检查完毕".to_string()),
            })?.map_err(|e| rusqlite::Error::InvalidQuery)?;
        }

        if let Some(ta) = ta2.clone() {
            let req = CreateReservationRequest {
                operator_id: ta.id.clone(),
                course_name: "光学实验".to_string(),
                experiment_name: "迈克尔逊干涉仪".to_string(),
                lab_room: "物理实验楼D401".to_string(),
                class_name: "物理2022级3班".to_string(),
                student_count: 25,
                ta_name: ta.name.clone(),
                ta_id: ta.id.clone(),
                scheduled_date: "2026-06-28".to_string(),
                scheduled_time_slot: "第7-8节 (16:00-17:40)".to_string(),
                materials: vec![
                    MaterialItem { name: "迈克尔逊干涉仪".to_string(), spec: "WSM-200".to_string(), quantity: 12, unit: "台".to_string() },
                    MaterialItem { name: "He-Ne激光器".to_string(), spec: "0.5mW".to_string(), quantity: 12, unit: "台".to_string() },
                    MaterialItem { name: "扩束镜".to_string(), spec: "40x".to_string(), quantity: 12, unit: "个".to_string() },
                ],
                safety: SafetyConfirmation {
                    safety_briefing: false,
                    equipment_check: false,
                    emergency_kit_check: false,
                    operator_name: ta.name.clone(),
                    operator_id: ta.id.clone(),
                    confirmed_at: None,
                },
                experiment_purpose: "观察等倾干涉条纹，测量氦氖激光波长".to_string(),
                experiment_content: "调节迈克尔逊干涉仪，观察等倾干涉和等厚干涉条纹，通过计数移动反射镜过程中涌出或陷入的条纹数计算激光波长。".to_string(),
            };
            let _ = self.create_reservation(&req)?.map_err(|e| rusqlite::Error::InvalidQuery)?;
        }

        // ===== 失败审计演示数据：旧版本、越权、已关闭 三类 =====
        // 获取 ta001 的"已关闭"预约单（酸碱滴定）用于演示"已关闭后补正失败"和"已关闭后补录失败"
        let closed_r = self.list_reservations(None, None, None, None)?.into_iter()
            .find(|r| r.status.as_str() == "已关闭" && r.ta_id == "ta001");
        if let Some(ref r) = closed_r {
            // 1. 已关闭后补正失败
            let _ = self.update_reservation(&UpdateReservationRequest {
                reservation_id: r.id.clone(),
                version: r.version,
                operator_id: "ta001".to_string(),
                course_name: Some("尝试修改已关闭单".to_string()),
                student_count: None,
                experiment_name: None,
                lab_room: None,
                class_name: None,
                scheduled_date: None,
                scheduled_time_slot: None,
                materials: None,
                safety: None,
                experiment_purpose: None,
                experiment_content: None,
                remark: Some("尝试补正已关闭的预约单（演示数据）".to_string()),
            })?;
            // 2. 已关闭后补录失败
            let _ = self.add_supplemental_record(&SupplementalRecordRequest {
                reservation_id: r.id.clone(),
                operator_id: "ta001".to_string(),
                record_data: serde_json::json!({"supplement": "已关闭后尝试补录"}),
                remark: Some("尝试补录已关闭的预约单（演示数据）".to_string()),
            })?;
        }

        // 获取 ta002 的"待派发"预约单用于演示"越权补正/补录失败"和"管理员越权流转失败"
        let pending_r = self.list_reservations(None, None, None, None)?.into_iter()
            .find(|r| r.status.as_str() == "待派发" && r.ta_id == "ta002");
        if let Some(ref r) = pending_r {
            // 3. TA1 越权补正 TA2 的预约单
            let _ = self.update_reservation(&UpdateReservationRequest {
                reservation_id: r.id.clone(),
                version: r.version,
                operator_id: "ta001".to_string(),
                course_name: Some("TA1越权修改".to_string()),
                student_count: None,
                experiment_name: None,
                lab_room: None,
                class_name: None,
                scheduled_date: None,
                scheduled_time_slot: None,
                materials: None,
                safety: None,
                experiment_purpose: None,
                experiment_content: None,
                remark: Some("张助教越权补正李助教的预约单（演示数据）".to_string()),
            })?;
            // 4. TA1 越权补录 TA2 的预约单
            let _ = self.add_supplemental_record(&SupplementalRecordRequest {
                reservation_id: r.id.clone(),
                operator_id: "ta001".to_string(),
                record_data: serde_json::json!({"supplement": "越权补录尝试"}),
                remark: Some("张助教越权补录李助教的预约单（演示数据）".to_string()),
            })?;
            // 5. 学院负责人越权直接从"待派发"流转为"已关闭"（跳过处理中）
            let _ = self.transition_status(&StatusTransitionRequest {
                reservation_id: r.id.clone(),
                version: r.version,
                operator_id: "dean001".to_string(),
                new_status: "已关闭".to_string(),
                remark: Some("院长越权尝试直接关闭待派发预约单（演示数据）".to_string()),
                dean_opinion: None,
                close_reason: None,
            })?;
            // 6. 版本冲突：用旧版本号补正
            let old_version = if r.version > 1 { r.version - 1 } else { 0 };
            let _ = self.update_reservation(&UpdateReservationRequest {
                reservation_id: r.id.clone(),
                version: old_version,
                operator_id: "ta002".to_string(),
                course_name: Some("用旧版本号尝试修改".to_string()),
                student_count: None,
                experiment_name: None,
                lab_room: None,
                class_name: None,
                scheduled_date: None,
                scheduled_time_slot: None,
                materials: None,
                safety: None,
                experiment_purpose: None,
                experiment_content: None,
                remark: Some("用旧版本号提交补正（演示数据）".to_string()),
            })?;
        }

        Ok(())
    }
}

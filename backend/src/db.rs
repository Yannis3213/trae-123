use anyhow::{Context, Result, anyhow};
use rusqlite::{params, Connection};
use uuid::Uuid;
use chrono::{Duration, Utc};

use crate::models::*;

pub struct Database {
    pub conn: Connection,
}

impl Database {
    pub fn new(path: &str) -> Result<Self> {
        let conn = Connection::open(path)?;
        let db = Database { conn };
        db.init_schema()?;
        Ok(db)
    }

    pub fn init_schema(&self) -> Result<()> {
        self.conn.execute_batch(
            "CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                username TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL,
                display_name TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS auth_tokens (
                token TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                username TEXT NOT NULL,
                role TEXT NOT NULL,
                display_name TEXT NOT NULL,
                created_at TEXT NOT NULL,
                expires_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS special_service_orders (
                id TEXT PRIMARY KEY,
                order_no TEXT UNIQUE NOT NULL,
                passenger_name TEXT NOT NULL,
                passenger_id TEXT NOT NULL,
                flight_no TEXT NOT NULL,
                flight_date TEXT NOT NULL,
                service_type TEXT NOT NULL,
                priority TEXT NOT NULL,
                deadline TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'pending_verification',
                current_handler TEXT NOT NULL,
                current_handler_role TEXT NOT NULL DEFAULT 'check_in_agent',
                responsible_person TEXT NOT NULL,
                abnormal_tags TEXT NOT NULL DEFAULT '[]',
                import_source TEXT NOT NULL,
                online_data TEXT NOT NULL DEFAULT '{}',
                import_data TEXT NOT NULL DEFAULT '{}',
                difference_fields TEXT NOT NULL DEFAULT '[]',
                result TEXT,
                reject_reason TEXT,
                audit_remark TEXT,
                last_action_phase TEXT,
                last_action_by TEXT,
                last_action_at TEXT,
                version INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS order_attachments (
                id TEXT PRIMARY KEY,
                order_id TEXT NOT NULL,
                file_name TEXT NOT NULL,
                file_type TEXT NOT NULL,
                file_size INTEGER NOT NULL DEFAULT 0,
                uploaded_by TEXT NOT NULL,
                uploaded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (order_id) REFERENCES special_service_orders(id)
            );

            CREATE TABLE IF NOT EXISTS audit_logs (
                id TEXT PRIMARY KEY,
                order_id TEXT NOT NULL,
                operator TEXT NOT NULL,
                operator_role TEXT NOT NULL,
                operator_id TEXT NOT NULL,
                action TEXT NOT NULL,
                action_phase TEXT,
                old_status TEXT,
                new_status TEXT,
                old_handler TEXT,
                new_handler TEXT,
                remark TEXT,
                reject_reason TEXT,
                process_result TEXT,
                difference_fields_snapshot TEXT,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (order_id) REFERENCES special_service_orders(id)
            );

            CREATE TABLE IF NOT EXISTS batch_operations (
                id TEXT PRIMARY KEY,
                batch_no TEXT UNIQUE NOT NULL,
                operator TEXT NOT NULL,
                operator_role TEXT NOT NULL,
                action_phase TEXT NOT NULL,
                new_status TEXT NOT NULL,
                total_count INTEGER NOT NULL DEFAULT 0,
                success_count INTEGER NOT NULL DEFAULT 0,
                failed_count INTEGER NOT NULL DEFAULT 0,
                remark TEXT,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS batch_operation_items (
                id TEXT PRIMARY KEY,
                batch_id TEXT NOT NULL,
                order_id TEXT NOT NULL,
                order_no TEXT NOT NULL,
                status TEXT NOT NULL,
                message TEXT NOT NULL,
                reject_reason TEXT,
                process_result TEXT,
                difference_fields TEXT,
                operator TEXT NOT NULL,
                operator_role TEXT NOT NULL,
                action_phase TEXT,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (batch_id) REFERENCES batch_operations(id)
            );

            CREATE INDEX IF NOT EXISTS idx_orders_status ON special_service_orders(status);
            CREATE INDEX IF NOT EXISTS idx_orders_service_type ON special_service_orders(service_type);
            CREATE INDEX IF NOT EXISTS idx_audit_order_id ON audit_logs(order_id);
            CREATE INDEX IF NOT EXISTS idx_attachments_order_id ON order_attachments(order_id);
            CREATE INDEX IF NOT EXISTS idx_batch_items_batch_id ON batch_operation_items(batch_id);"
        )?;
        Ok(())
    }

    fn parse_datetime(s: &str) -> chrono::DateTime<chrono::Utc> {
        chrono::DateTime::parse_from_rfc3339(s)
            .map(|dt| dt.with_timezone(&chrono::Utc))
            .unwrap_or_else(|_| chrono::Utc::now())
    }

    fn parse_diff_fields(raw: &Option<String>) -> Vec<String> {
        match raw {
            Some(s) => {
                let parsed: serde_json::Value = serde_json::from_str(s).unwrap_or(serde_json::Value::Null);
                if parsed.is_array() {
                    serde_json::from_value(parsed).unwrap_or_default()
                } else if parsed.is_object() {
                    parsed.get("difference_fields")
                        .and_then(|v| serde_json::from_value(v.clone()).ok())
                        .unwrap_or_default()
                } else {
                    vec![]
                }
            }
            None => vec![],
        }
    }

    fn normalize_diff_snapshot(raw: &Option<String>) -> Option<serde_json::Value> {
        let fields = Self::parse_diff_fields(raw);
        if fields.is_empty() {
            // Try extracting full object data first
            if let Some(s) = raw {
                let parsed: serde_json::Value = serde_json::from_str(s).unwrap_or(serde_json::Value::Null);
                if parsed.is_object() {
                    return Some(parsed);
                }
            }
            return None;
        }
        // Build normalized object
        let mut obj = serde_json::Map::new();
        obj.insert("difference_fields".to_string(), serde_json::json!(fields));
        // If input is full object, preserve other keys too
        if let Some(s) = raw {
            let parsed: serde_json::Value = serde_json::from_str(s).unwrap_or(serde_json::Value::Null);
            if let Some(map) = parsed.as_object() {
                for (k, v) in map {
                    if k != "difference_fields" {
                        obj.insert(k.clone(), v.clone());
                    }
                }
            }
        }
        Some(serde_json::Value::Object(obj))
    }

    pub fn create_token(&self, user: &User) -> Result<AuthToken> {
        let token = format!("token-{}-{}", user.id, Uuid::new_v4().to_string().replace("-", ""));
        let now = Utc::now();
        let expires_at = now + Duration::hours(24);

        self.conn.execute(
            "INSERT INTO auth_tokens (token, user_id, username, role, display_name, created_at, expires_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![
                token,
                user.id.to_string(),
                user.username,
                user.role.as_str(),
                user.display_name,
                now.to_rfc3339(),
                expires_at.to_rfc3339(),
            ],
        )?;

        Ok(AuthToken {
            token,
            user_id: user.id,
            username: user.username.clone(),
            role: user.role.clone(),
            display_name: user.display_name.clone(),
            created_at: now,
            expires_at,
        })
    }

    pub fn validate_token(&self, token: &str) -> Result<Option<User>> {
        let mut stmt = self.conn.prepare(
            "SELECT user_id, username, role, display_name, expires_at FROM auth_tokens WHERE token = ?1"
        )?;
        let mut rows = stmt.query(params![token])?;
        if let Some(row) = rows.next()? {
            let expires_at_str: String = row.get(4)?;
            let expires_at = Self::parse_datetime(&expires_at_str);
            if expires_at < Utc::now() {
                self.conn.execute("DELETE FROM auth_tokens WHERE token = ?1", params![token])?;
                return Ok(None);
            }
            Ok(Some(User {
                id: Uuid::parse_str(row.get::<_, String>(0)?.as_str())?,
                username: row.get(1)?,
                role: UserRole::from_str(row.get::<_, String>(2)?.as_str())
                    .unwrap_or(UserRole::CheckInAgent),
                display_name: row.get(3)?,
            }))
        } else {
            Ok(None)
        }
    }

    pub fn get_user_by_username(&self, username: &str) -> Result<Option<User>> {
        let mut stmt = self.conn.prepare(
            "SELECT id, username, role, display_name FROM users WHERE username = ?1"
        )?;
        let mut rows = stmt.query(params![username])?;
        if let Some(row) = rows.next()? {
            Ok(Some(User {
                id: Uuid::parse_str(row.get::<_, String>(0)?.as_str())?,
                username: row.get(1)?,
                role: UserRole::from_str(row.get::<_, String>(2)?.as_str())
                    .unwrap_or(UserRole::CheckInAgent),
                display_name: row.get(3)?,
            }))
        } else {
            Ok(None)
        }
    }

    pub fn verify_password(&self, username: &str, password: &str) -> Result<Option<User>> {
        let mut stmt = self.conn.prepare(
            "SELECT id, username, password_hash, role, display_name FROM users WHERE username = ?1"
        )?;
        let mut rows = stmt.query(params![username])?;
        if let Some(row) = rows.next()? {
            let hash: String = row.get(2)?;
            if bcrypt::verify(password, &hash).unwrap_or(false) {
                Ok(Some(User {
                    id: Uuid::parse_str(row.get::<_, String>(0)?.as_str())?,
                    username: row.get(1)?,
                    role: UserRole::from_str(row.get::<_, String>(3)?.as_str())
                        .unwrap_or(UserRole::CheckInAgent),
                    display_name: row.get(4)?,
                }))
            } else {
                Ok(None)
            }
        } else {
            Ok(None)
        }
    }

    pub fn create_user(&self, user: &User, password: &str) -> Result<()> {
        let password_hash = bcrypt::hash(password, bcrypt::DEFAULT_COST)?;
        self.conn.execute(
            "INSERT OR REPLACE INTO users (id, username, password_hash, role, display_name)
             VALUES (?1, ?2, ?3, ?4, ?5)",
            params![
                user.id.to_string(),
                user.username,
                password_hash,
                user.role.as_str(),
                user.display_name,
            ],
        )?;
        Ok(())
    }

    fn row_to_order(&self, row: &rusqlite::Row<'_>) -> Result<SpecialServiceOrder> {
        let abnormal_tags_str: String = row.get(13)?;
        let abnormal_tags: Vec<String> = serde_json::from_str(&abnormal_tags_str)
            .unwrap_or_default();
        let online_data_str: String = row.get(15)?;
        let online_data: serde_json::Value = serde_json::from_str(&online_data_str)
            .unwrap_or(serde_json::json!({}));
        let import_data_str: String = row.get(16)?;
        let import_data: serde_json::Value = serde_json::from_str(&import_data_str)
            .unwrap_or(serde_json::json!({}));
        let diff_fields_str: String = row.get(17)?;
        let difference_fields: Vec<String> = serde_json::from_str(&diff_fields_str)
            .unwrap_or_default();

        let deadline_str: String = row.get(8)?;
        let created_at_str: String = row.get(25)?;
        let updated_at_str: String = row.get(26)?;

        Ok(SpecialServiceOrder {
            id: Uuid::parse_str(row.get::<_, String>(0)?.as_str())?,
            order_no: row.get(1)?,
            passenger_name: row.get(2)?,
            passenger_id: row.get(3)?,
            flight_no: row.get(4)?,
            flight_date: row.get(5)?,
            service_type: ServiceType::from_str(row.get::<_, String>(6)?.as_str())
                .unwrap_or(ServiceType::SpecialPassenger),
            priority: Priority::from_str(row.get::<_, String>(7)?.as_str())
                .unwrap_or(Priority::Medium),
            deadline: Self::parse_datetime(&deadline_str),
            status: OrderStatus::from_str(row.get::<_, String>(9)?.as_str())
                .unwrap_or(OrderStatus::PendingVerification),
            current_handler: row.get(10)?,
            current_handler_role: row.get(11)?,
            responsible_person: row.get(12)?,
            abnormal_tags,
            import_source: row.get(14)?,
            online_data,
            import_data,
            difference_fields,
            result: row.get(18)?,
            reject_reason: row.get(19)?,
            audit_remark: row.get(20)?,
            last_action_phase: row.get(21)?,
            last_action_by: row.get(22)?,
            last_action_at: row.get(23)?,
            version: row.get(24)?,
            created_at: Self::parse_datetime(&created_at_str),
            updated_at: Self::parse_datetime(&updated_at_str),
        })
    }

    pub fn list_orders(&self, query: &OrderListQuery) -> Result<Vec<SpecialServiceOrder>> {
        let mut sql = String::from("SELECT id, order_no, passenger_name, passenger_id,
            flight_no, flight_date, service_type, priority, deadline, status,
            current_handler, current_handler_role, responsible_person, abnormal_tags, import_source,
            online_data, import_data, difference_fields, result, reject_reason,
            audit_remark, last_action_phase, last_action_by, last_action_at, version, created_at, updated_at
            FROM special_service_orders WHERE 1=1");

        let mut params: Vec<String> = Vec::new();

        if let Some(status) = &query.status {
            sql.push_str(" AND status = ?");
            params.push(status.clone());
        }
        if let Some(service_type) = &query.service_type {
            sql.push_str(" AND service_type = ?");
            params.push(service_type.clone());
        }
        if let Some(priority) = &query.priority {
            sql.push_str(" AND priority = ?");
            params.push(priority.clone());
        }
        if let Some(keyword) = &query.keyword {
            sql.push_str(" AND (order_no LIKE ? OR passenger_name LIKE ? OR flight_no LIKE ?)");
            let kw = format!("%{}%", keyword);
            params.push(kw.clone());
            params.push(kw.clone());
            params.push(kw);
        }

        sql.push_str(" ORDER BY created_at DESC");

        let page = query.page.unwrap_or(1);
        let page_size = query.page_size.unwrap_or(20);
        let offset = (page - 1) * page_size;
        sql.push_str(&format!(" LIMIT {} OFFSET {}", page_size, offset));

        let mut stmt = self.conn.prepare(&sql)?;
        let param_refs: Vec<&dyn rusqlite::ToSql> = params.iter()
            .map(|s| s as &dyn rusqlite::ToSql)
            .collect();
        let mut rows = stmt.query(rusqlite::params_from_iter(param_refs))?;

        let mut orders = Vec::new();
        while let Some(row) = rows.next()? {
            orders.push(self.row_to_order(row)?);
        }

        Ok(orders)
    }

    pub fn get_order(&self, id: &Uuid) -> Result<Option<SpecialServiceOrder>> {
        let mut stmt = self.conn.prepare(
            "SELECT id, order_no, passenger_name, passenger_id,
            flight_no, flight_date, service_type, priority, deadline, status,
            current_handler, current_handler_role, responsible_person, abnormal_tags, import_source,
            online_data, import_data, difference_fields, result, reject_reason,
            audit_remark, last_action_phase, last_action_by, last_action_at, version, created_at, updated_at
            FROM special_service_orders WHERE id = ?1"
        )?;
        let mut rows = stmt.query(params![id.to_string()])?;
        if let Some(row) = rows.next()? {
            Ok(Some(self.row_to_order(row)?))
        } else {
            Ok(None)
        }
    }

    pub fn check_action_permission(&self, order: &SpecialServiceOrder, operator: &User, action_type: &str) -> Result<bool> {
        let action = ActionPhase::from_str(action_type);
        if action.is_none() {
            return Err(anyhow!("无效的动作类型"));
        }
        let action = action.unwrap();
        let operator_role_str = operator.role.as_str();
        let handler_match = order.current_handler_role == operator_role_str
            || order.current_handler_role.is_empty();

        let allowed = match (&operator.role, &action) {
            (UserRole::CheckInAgent, ActionPhase::Correction) => {
                handler_match && (
                    order.status == OrderStatus::VerificationFailed
                    || order.status == OrderStatus::PendingVerification
                )
            }
            (UserRole::BaggageSupervisor, ActionPhase::Processing) => {
                handler_match && order.status == OrderStatus::PendingVerification
            }
            (UserRole::BaggageSupervisor, ActionPhase::Reject) => {
                handler_match && order.status == OrderStatus::PendingVerification
            }
            (UserRole::StationManager, ActionPhase::Review) => {
                handler_match && order.status == OrderStatus::PendingVerification
            }
            (UserRole::StationManager, ActionPhase::Reject) => {
                handler_match && order.status == OrderStatus::PendingVerification
            }
            _ => false,
        };

        Ok(allowed)
    }

    pub fn get_next_handler(&self, action_type: &str, _operator: &User) -> (String, String) {
        let action = ActionPhase::from_str(action_type);
        match action {
            Some(ActionPhase::Correction) => (
                "行李主管-待办理".to_string(),
                UserRole::BaggageSupervisor.as_str().to_string()
            ),
            Some(ActionPhase::Processing) => (
                "站点经理-待复核".to_string(),
                UserRole::StationManager.as_str().to_string()
            ),
            Some(ActionPhase::Review) => (
                "已完成".to_string(),
                "station_manager".to_string()
            ),
            Some(ActionPhase::Reject) => (
                "值机员-待补正".to_string(),
                UserRole::CheckInAgent.as_str().to_string()
            ),
            None => ("值机员-李明".to_string(), UserRole::CheckInAgent.as_str().to_string()),
        }
    }

    pub fn get_target_status(&self, action_type: &str) -> OrderStatus {
        match ActionPhase::from_str(action_type) {
            Some(ActionPhase::Correction) => OrderStatus::PendingVerification,
            Some(ActionPhase::Processing) => OrderStatus::PendingVerification,
            Some(ActionPhase::Review) => OrderStatus::VerificationCompleted,
            Some(ActionPhase::Reject) => OrderStatus::VerificationFailed,
            None => OrderStatus::PendingVerification,
        }
    }

    pub fn execute_action(&self, order_id: &Uuid, action_type: &str,
        remark: Option<&str>, reject_reason: Option<&str>, result: Option<&str>,
        operator: &User) -> Result<SpecialServiceOrder>
    {
        let order = self.get_order(order_id)?
            .context("订单不存在")?;

        if !self.check_action_permission(&order, operator, action_type)? {
            return Err(anyhow!(
                "当前用户({})无权限执行该动作({})，或订单状态({})不允许",
                operator.display_name,
                action_type,
                order.status.display_name()
            ));
        }

        let target_status = self.get_target_status(action_type);
        let (next_handler, next_handler_role) = self.get_next_handler(action_type, operator);
        let new_version = order.version + 1;
        let now = Utc::now();
        let now_str = now.to_rfc3339();
        let snapshot_obj = serde_json::json!({
            "difference_fields": order.difference_fields,
            "online_data": order.online_data,
            "import_data": order.import_data,
            "action_at": now_str,
        });
        let diff_fields_snapshot = serde_json::to_string(&snapshot_obj)?;

        let new_reject_reason = if ActionPhase::from_str(action_type) == Some(ActionPhase::Reject) {
            reject_reason
        } else if !reject_reason.is_none() {
            reject_reason
        } else {
            order.reject_reason.as_deref()
        };

        let new_result = if ActionPhase::from_str(action_type) == Some(ActionPhase::Review) {
            result
        } else if !result.is_none() {
            result
        } else {
            order.result.as_deref()
        };

        let new_audit_remark = if !remark.is_none() {
            remark
        } else {
            order.audit_remark.as_deref()
        };

        self.conn.execute(
            "UPDATE special_service_orders
             SET status = ?1, current_handler = ?2, current_handler_role = ?3,
                 version = ?4, updated_at = ?5,
                 reject_reason = COALESCE(?6, reject_reason),
                 result = COALESCE(?7, result),
                 audit_remark = COALESCE(?8, audit_remark),
                 last_action_phase = ?9,
                 last_action_by = ?10,
                 last_action_at = ?11
             WHERE id = ?12",
            params![
                target_status.as_str(),
                next_handler,
                next_handler_role,
                new_version,
                now_str,
                new_reject_reason,
                new_result,
                new_audit_remark,
                action_type,
                operator.display_name,
                now_str,
                order_id.to_string(),
            ],
        )?;

        self.conn.execute(
            "INSERT INTO audit_logs
             (id, order_id, operator, operator_role, operator_id, action, action_phase,
              old_status, new_status, old_handler, new_handler,
              remark, reject_reason, process_result, difference_fields_snapshot, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16)",
            params![
                Uuid::new_v4().to_string(),
                order_id.to_string(),
                operator.display_name,
                operator.role.as_str(),
                operator.id.to_string(),
                "status_change",
                action_type,
                order.status.as_str(),
                target_status.as_str(),
                order.current_handler,
                next_handler,
                remark,
                new_reject_reason,
                new_result,
                diff_fields_snapshot,
                now_str,
            ],
        )?;

        Ok(self.get_order(order_id)?.unwrap())
    }

    pub fn list_audit_logs(&self, order_id: &Uuid) -> Result<Vec<AuditLog>> {
        let mut stmt = self.conn.prepare(
            "SELECT id, order_id, operator, operator_role, operator_id, action, action_phase,
             old_status, new_status, old_handler, new_handler, remark, reject_reason,
             process_result, difference_fields_snapshot, created_at
             FROM audit_logs WHERE order_id = ?1 ORDER BY created_at DESC"
        )?;
        let mut rows = stmt.query(params![order_id.to_string()])?;

        let mut logs = Vec::new();
        while let Some(row) = rows.next()? {
            let created_at_str: String = row.get(15)?;
            logs.push(AuditLog {
                id: Uuid::parse_str(row.get::<_, String>(0)?.as_str())?,
                order_id: Uuid::parse_str(row.get::<_, String>(1)?.as_str())?,
                operator: row.get(2)?,
                operator_role: row.get(3)?,
                operator_id: row.get(4)?,
                action: row.get(5)?,
                action_phase: row.get(6)?,
                old_status: row.get(7)?,
                new_status: row.get(8)?,
                old_handler: row.get(9)?,
                new_handler: row.get(10)?,
                remark: row.get(11)?,
                reject_reason: row.get(12)?,
                process_result: row.get(13)?,
                difference_fields_snapshot: Self::normalize_diff_snapshot(&row.get(14)?),
                created_at: Self::parse_datetime(&created_at_str),
            });
        }
        Ok(logs)
    }

    pub fn list_attachments(&self, order_id: &Uuid) -> Result<Vec<OrderAttachment>> {
        let mut stmt = self.conn.prepare(
            "SELECT id, order_id, file_name, file_type, file_size, uploaded_by, uploaded_at
             FROM order_attachments WHERE order_id = ?1 ORDER BY uploaded_at DESC"
        )?;
        let mut rows = stmt.query(params![order_id.to_string()])?;

        let mut attachments = Vec::new();
        while let Some(row) = rows.next()? {
            let uploaded_at_str: String = row.get(6)?;
            attachments.push(OrderAttachment {
                id: Uuid::parse_str(row.get::<_, String>(0)?.as_str())?,
                order_id: Uuid::parse_str(row.get::<_, String>(1)?.as_str())?,
                file_name: row.get(2)?,
                file_type: row.get(3)?,
                file_size: row.get(4)?,
                uploaded_by: row.get(5)?,
                uploaded_at: Self::parse_datetime(&uploaded_at_str),
            });
        }
        Ok(attachments)
    }

    pub fn create_order(&self, order: &SpecialServiceOrder) -> Result<()> {
        let abnormal_tags = serde_json::to_string(&order.abnormal_tags)?;
        let online_data = serde_json::to_string(&order.online_data)?;
        let import_data = serde_json::to_string(&order.import_data)?;
        let difference_fields = serde_json::to_string(&order.difference_fields)?;

        self.conn.execute(
            "INSERT INTO special_service_orders
             (id, order_no, passenger_name, passenger_id, flight_no, flight_date,
              service_type, priority, deadline, status, current_handler, current_handler_role,
              responsible_person, abnormal_tags, import_source, online_data, import_data, difference_fields,
              result, reject_reason, audit_remark, last_action_phase, last_action_by, last_action_at,
              version, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12,
                     ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22, ?23, ?24, ?25, ?26, ?27)",
            params![
                order.id.to_string(),
                order.order_no,
                order.passenger_name,
                order.passenger_id,
                order.flight_no,
                order.flight_date,
                order.service_type.as_str(),
                order.priority.as_str(),
                order.deadline.to_rfc3339(),
                order.status.as_str(),
                order.current_handler,
                order.current_handler_role,
                order.responsible_person,
                abnormal_tags,
                order.import_source,
                online_data,
                import_data,
                difference_fields,
                order.result,
                order.reject_reason,
                order.audit_remark,
                order.last_action_phase,
                order.last_action_by,
                order.last_action_at,
                order.version,
                order.created_at.to_rfc3339(),
                order.updated_at.to_rfc3339(),
            ],
        )?;
        Ok(())
    }

    pub fn create_attachment(&self, attachment: &OrderAttachment) -> Result<()> {
        self.conn.execute(
            "INSERT INTO order_attachments (id, order_id, file_name, file_type, file_size, uploaded_by, uploaded_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![
                attachment.id.to_string(),
                attachment.order_id.to_string(),
                attachment.file_name,
                attachment.file_type,
                attachment.file_size,
                attachment.uploaded_by,
                attachment.uploaded_at.to_rfc3339(),
            ],
        )?;
        Ok(())
    }

    pub fn count_orders(&self, query: &OrderListQuery) -> Result<i32> {
        let mut sql = String::from("SELECT COUNT(*) FROM special_service_orders WHERE 1=1");
        let mut params: Vec<String> = Vec::new();

        if let Some(status) = &query.status {
            sql.push_str(" AND status = ?");
            params.push(status.clone());
        }
        if let Some(service_type) = &query.service_type {
            sql.push_str(" AND service_type = ?");
            params.push(service_type.clone());
        }
        if let Some(priority) = &query.priority {
            sql.push_str(" AND priority = ?");
            params.push(priority.clone());
        }
        if let Some(keyword) = &query.keyword {
            sql.push_str(" AND (order_no LIKE ? OR passenger_name LIKE ? OR flight_no LIKE ?)");
            let kw = format!("%{}%", keyword);
            params.push(kw.clone());
            params.push(kw.clone());
            params.push(kw);
        }

        let mut stmt = self.conn.prepare(&sql)?;
        let param_refs: Vec<&dyn rusqlite::ToSql> = params.iter()
            .map(|s| s as &dyn rusqlite::ToSql)
            .collect();
        let count: i64 = stmt.query_row(rusqlite::params_from_iter(param_refs), |row| row.get(0))?;

        Ok(count as i32)
    }

    pub fn batch_execute_action(&self, order_ids: &[Uuid], action_type: &str,
        remark: Option<&str>, reject_reason: Option<&str>, result: Option<&str>,
        operator: &User) -> Result<BatchResult>
    {
        let batch_id = Uuid::new_v4();
        let batch_no = format!("BATCH-{}-{}", Utc::now().format("%Y%m%d%H%M%S"), 
            Uuid::new_v4().to_string().split('-').next().unwrap());
        let target_status = self.get_target_status(action_type);
        let now = Utc::now();
        let now_str = now.to_rfc3339();

        let mut success = 0i32;
        let mut failed = 0i32;
        let mut items = Vec::new();

        enum ItemOutcome {
            Success {
                order_no: String,
                reject_reason: Option<String>,
                process_result: Option<String>,
                difference_fields: Vec<String>,
            },
            Failed {
                order_no: String,
                error_msg: String,
            },
        }

        let mut outcomes: Vec<(Uuid, ItemOutcome)> = Vec::new();

        for order_id in order_ids {
            let order_opt = self.get_order(order_id)?;
            let order_no = order_opt.as_ref().map(|o| o.order_no.clone()).unwrap_or_default();

            match self.execute_action(order_id, action_type, remark, reject_reason, result, operator) {
                Ok(updated_order) => {
                    success += 1;
                    outcomes.push((*order_id, ItemOutcome::Success {
                        order_no: order_no.clone(),
                        reject_reason: updated_order.reject_reason.clone(),
                        process_result: updated_order.result.clone(),
                        difference_fields: updated_order.difference_fields.clone(),
                    }));
                    items.push(BatchResultItem {
                        order_id: *order_id,
                        order_no,
                        status: "success".to_string(),
                        message: format!("{}操作成功", ActionPhase::from_str(action_type)
                            .map(|a| a.display_name().to_string())
                            .unwrap_or_default()),
                        reject_reason: updated_order.reject_reason,
                        process_result: updated_order.result,
                        difference_fields: updated_order.difference_fields,
                        operator: operator.display_name.clone(),
                        operator_role: operator.role.as_str().to_string(),
                        action_phase: action_type.to_string(),
                    });
                }
                Err(e) => {
                    failed += 1;
                    let err_msg = e.to_string();
                    outcomes.push((*order_id, ItemOutcome::Failed {
                        order_no: order_no.clone(),
                        error_msg: err_msg.clone(),
                    }));
                    items.push(BatchResultItem {
                        order_id: *order_id,
                        order_no,
                        status: "failed".to_string(),
                        message: err_msg,
                        reject_reason: None,
                        process_result: None,
                        difference_fields: vec![],
                        operator: operator.display_name.clone(),
                        operator_role: operator.role.as_str().to_string(),
                        action_phase: action_type.to_string(),
                    });
                }
            }
        }

        self.conn.execute(
            "INSERT INTO batch_operations
             (id, batch_no, operator, operator_role, action_phase, new_status,
              total_count, success_count, failed_count, remark, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
            params![
                batch_id.to_string(),
                batch_no.clone(),
                operator.display_name,
                operator.role.as_str(),
                action_type,
                target_status.as_str(),
                success + failed,
                success,
                failed,
                remark,
                now_str,
            ],
        )?;

        for (order_id, outcome) in &outcomes {
            match outcome {
                ItemOutcome::Success { order_no, reject_reason, process_result, difference_fields } => {
                    let diff_str = serde_json::to_string(difference_fields).unwrap_or_default();
                    self.conn.execute(
                        "INSERT INTO batch_operation_items
                         (id, batch_id, order_id, order_no, status, message, reject_reason, process_result,
                          difference_fields, operator, operator_role, action_phase, created_at)
                         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)",
                        params![
                            Uuid::new_v4().to_string(),
                            batch_id.to_string(),
                            order_id.to_string(),
                            order_no,
                            "success",
                            format!("{}操作成功", ActionPhase::from_str(action_type)
                                .map(|a| a.display_name().to_string())
                                .unwrap_or_default()),
                            reject_reason,
                            process_result,
                            diff_str,
                            operator.display_name,
                            operator.role.as_str(),
                            action_type,
                            now_str,
                        ],
                    )?;
                }
                ItemOutcome::Failed { order_no, error_msg } => {
                    self.conn.execute(
                        "INSERT INTO batch_operation_items
                         (id, batch_id, order_id, order_no, status, message, reject_reason, process_result,
                          difference_fields, operator, operator_role, action_phase, created_at)
                         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)",
                        params![
                            Uuid::new_v4().to_string(),
                            batch_id.to_string(),
                            order_id.to_string(),
                            order_no,
                            "failed",
                            error_msg,
                            Option::<String>::None,
                            Option::<String>::None,
                            Option::<String>::None,
                            operator.display_name,
                            operator.role.as_str(),
                            action_type,
                            now_str,
                        ],
                    )?;
                }
            }
        }

        Ok(BatchResult {
            batch_id: batch_id.to_string(),
            batch_no,
            total: success + failed,
            success,
            failed,
            operator: operator.display_name.clone(),
            operator_role: operator.role.as_str().to_string(),
            action_phase: action_type.to_string(),
            created_at: now_str,
            items,
        })
    }

    pub fn list_batch_operations(&self, page: i32, page_size: i32) -> Result<Vec<BatchOperationRecord>> {
        let offset = (page - 1) * page_size;
        let mut stmt = self.conn.prepare(
            "SELECT id, batch_no, operator, operator_role, action_phase, new_status,
                    total_count, success_count, failed_count, remark, created_at
             FROM batch_operations ORDER BY created_at DESC LIMIT ?1 OFFSET ?2"
        )?;
        let rows = stmt.query_map(params![page_size, offset], |row| {
            let created_str: String = row.get(10)?;
            Ok(BatchOperationRecord {
                id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap_or_default(),
                batch_no: row.get(1)?,
                operator: row.get(2)?,
                operator_role: row.get(3)?,
                action_phase: row.get(4)?,
                new_status: row.get(5)?,
                total_count: row.get(6)?,
                success_count: row.get(7)?,
                failed_count: row.get(8)?,
                remark: row.get(9)?,
                created_at: Self::parse_datetime(&created_str),
                items: vec![],
            })
        })?;
        Ok(rows.filter_map(|r| r.ok()).collect())
    }

    pub fn get_batch_operation(&self, id: &Uuid) -> Result<Option<BatchOperationRecord>> {
        let mut stmt = self.conn.prepare(
            "SELECT id, batch_no, operator, operator_role, action_phase, new_status,
                    total_count, success_count, failed_count, remark, created_at
             FROM batch_operations WHERE id = ?1"
        )?;
        let mut rows = stmt.query(params![id.to_string()])?;
        let record = if let Some(row) = rows.next()? {
            let created_str: String = row.get(10)?;
            Some(BatchOperationRecord {
                id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap_or_default(),
                batch_no: row.get(1)?,
                operator: row.get(2)?,
                operator_role: row.get(3)?,
                action_phase: row.get(4)?,
                new_status: row.get(5)?,
                total_count: row.get(6)?,
                success_count: row.get(7)?,
                failed_count: row.get(8)?,
                remark: row.get(9)?,
                created_at: Self::parse_datetime(&created_str),
                items: vec![],
            })
        } else { None };
        drop(rows);
        drop(stmt);

        if let Some(mut rec) = record {
            let mut stmt_items = self.conn.prepare(
                "SELECT id, batch_id, order_id, order_no, status, message,
                        reject_reason, process_result, difference_fields,
                        operator, operator_role, action_phase, created_at
                 FROM batch_operation_items WHERE batch_id = ?1 ORDER BY created_at DESC"
            )?;
            let item_rows = stmt_items.query_map(params![rec.id.to_string()], |row| {
                let diff_raw: Option<String> = row.get(8)?;
                let parsed_fields = Self::parse_diff_fields(&diff_raw);
                let created_str: String = row.get(12)?;
                Ok(BatchOperationItem {
                    id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap_or_default(),
                    batch_id: Uuid::parse_str(&row.get::<_, String>(1)?).unwrap_or_default(),
                    order_id: Uuid::parse_str(&row.get::<_, String>(2)?).unwrap_or_default(),
                    order_no: row.get(3)?,
                    status: row.get(4)?,
                    message: row.get(5)?,
                    reject_reason: row.get(6)?,
                    process_result: row.get(7)?,
                    difference_fields: if parsed_fields.is_empty() { None } else { Some(parsed_fields) },
                    operator: row.get(9)?,
                    operator_role: row.get(10)?,
                    action_phase: row.get(11)?,
                    created_at: Self::parse_datetime(&created_str),
                })
            })?;
            rec.items = item_rows.filter_map(|r| r.ok()).collect();
            Ok(Some(rec))
        } else {
            Ok(None)
        }
    }

    pub fn get_order_diff_snapshot(&self, order_id: &Uuid) -> Result<Option<serde_json::Value>> {
        let mut stmt = self.conn.prepare(
            "SELECT difference_fields_snapshot, online_data, import_data, difference_fields
             FROM special_service_orders LEFT JOIN audit_logs ON audit_logs.order_id = special_service_orders.id
             WHERE special_service_orders.id = ?1 ORDER BY audit_logs.created_at DESC LIMIT 1"
        )?;
        let mut rows = stmt.query(params![order_id.to_string()])?;
        if let Some(row) = rows.next()? {
            let snapshot_raw: Option<String> = row.get(0)?;
            let online_data_raw: String = row.get(1)?;
            let import_data_raw: String = row.get(2)?;
            let diff_fields_raw: String = row.get(3)?;
            let snapshot = if let Some(s) = snapshot_raw {
                let parsed: serde_json::Value = serde_json::from_str(&s).unwrap_or(serde_json::Value::Null);
                if parsed.is_object() {
                    parsed
                } else if parsed.is_array() {
                    let fields: Vec<String> = serde_json::from_value(parsed).unwrap_or_default();
                    let online: serde_json::Value = serde_json::from_str(&online_data_raw).unwrap_or(serde_json::Value::Null);
                    let import: serde_json::Value = serde_json::from_str(&import_data_raw).unwrap_or(serde_json::Value::Null);
                    serde_json::json!({
                        "difference_fields": fields,
                        "online_data": online,
                        "import_data": import,
                    })
                } else {
                    let online: serde_json::Value = serde_json::from_str(&online_data_raw).unwrap_or(serde_json::Value::Null);
                    let import: serde_json::Value = serde_json::from_str(&import_data_raw).unwrap_or(serde_json::Value::Null);
                    let fields: Vec<String> = serde_json::from_str(&diff_fields_raw).unwrap_or_default();
                    serde_json::json!({
                        "difference_fields": fields,
                        "online_data": online,
                        "import_data": import,
                    })
                }
            } else {
                let online: serde_json::Value = serde_json::from_str(&online_data_raw).unwrap_or(serde_json::Value::Null);
                let import: serde_json::Value = serde_json::from_str(&import_data_raw).unwrap_or(serde_json::Value::Null);
                let fields: Vec<String> = serde_json::from_str(&diff_fields_raw).unwrap_or_default();
                serde_json::json!({
                    "difference_fields": fields,
                    "online_data": online,
                    "import_data": import,
                })
            };
            Ok(Some(snapshot))
        } else {
            Ok(None)
        }
    }
}

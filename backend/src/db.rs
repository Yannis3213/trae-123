use anyhow::{Context, Result};
use rusqlite::{params, Connection};
use uuid::Uuid;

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
                responsible_person TEXT NOT NULL,
                abnormal_tags TEXT NOT NULL DEFAULT '[]',
                import_source TEXT NOT NULL,
                online_data TEXT NOT NULL DEFAULT '{}',
                import_data TEXT NOT NULL DEFAULT '{}',
                difference_fields TEXT NOT NULL DEFAULT '[]',
                result TEXT,
                reject_reason TEXT,
                audit_remark TEXT,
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
                action TEXT NOT NULL,
                old_status TEXT,
                new_status TEXT,
                remark TEXT,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (order_id) REFERENCES special_service_orders(id)
            );

            CREATE INDEX IF NOT EXISTS idx_orders_status ON special_service_orders(status);
            CREATE INDEX IF NOT EXISTS idx_orders_service_type ON special_service_orders(service_type);
            CREATE INDEX IF NOT EXISTS idx_audit_order_id ON audit_logs(order_id);
            CREATE INDEX IF NOT EXISTS idx_attachments_order_id ON order_attachments(order_id);"
        )?;
        Ok(())
    }

    fn parse_datetime(s: &str) -> chrono::DateTime<chrono::Utc> {
        chrono::DateTime::parse_from_rfc3339(s)
            .map(|dt| dt.with_timezone(&chrono::Utc))
            .unwrap_or_else(|_| chrono::Utc::now())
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
        let abnormal_tags_str: String = row.get(12)?;
        let abnormal_tags: Vec<String> = serde_json::from_str(&abnormal_tags_str)
            .unwrap_or_default();
        let online_data_str: String = row.get(14)?;
        let online_data: serde_json::Value = serde_json::from_str(&online_data_str)
            .unwrap_or(serde_json::json!({}));
        let import_data_str: String = row.get(15)?;
        let import_data: serde_json::Value = serde_json::from_str(&import_data_str)
            .unwrap_or(serde_json::json!({}));
        let diff_fields_str: String = row.get(16)?;
        let difference_fields: Vec<String> = serde_json::from_str(&diff_fields_str)
            .unwrap_or_default();

        let deadline_str: String = row.get(8)?;
        let created_at_str: String = row.get(21)?;
        let updated_at_str: String = row.get(22)?;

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
            responsible_person: row.get(11)?,
            abnormal_tags,
            import_source: row.get(13)?,
            online_data,
            import_data,
            difference_fields,
            result: row.get(17)?,
            reject_reason: row.get(18)?,
            audit_remark: row.get(19)?,
            version: row.get(20)?,
            created_at: Self::parse_datetime(&created_at_str),
            updated_at: Self::parse_datetime(&updated_at_str),
        })
    }

    pub fn list_orders(&self, query: &OrderListQuery) -> Result<Vec<SpecialServiceOrder>> {
        let mut sql = String::from("SELECT id, order_no, passenger_name, passenger_id,
            flight_no, flight_date, service_type, priority, deadline, status,
            current_handler, responsible_person, abnormal_tags, import_source,
            online_data, import_data, difference_fields, result, reject_reason,
            audit_remark, version, created_at, updated_at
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
            current_handler, responsible_person, abnormal_tags, import_source,
            online_data, import_data, difference_fields, result, reject_reason,
            audit_remark, version, created_at, updated_at
            FROM special_service_orders WHERE id = ?1"
        )?;
        let mut rows = stmt.query(params![id.to_string()])?;
        if let Some(row) = rows.next()? {
            Ok(Some(self.row_to_order(row)?))
        } else {
            Ok(None)
        }
    }

    pub fn update_order_status(&self, order_id: &Uuid, new_status: &OrderStatus,
        remark: Option<&str>, reject_reason: Option<&str>, result: Option<&str>,
        operator: &User) -> Result<()>
    {
        let order = self.get_order(order_id)?
            .context("Order not found")?;

        let new_version = order.version + 1;
        let now = chrono::Utc::now().to_rfc3339();

        self.conn.execute(
            "UPDATE special_service_orders
             SET status = ?1, current_handler = ?2, version = ?3, updated_at = ?4,
                 reject_reason = COALESCE(?5, reject_reason),
                 result = COALESCE(?6, result),
                 audit_remark = COALESCE(?7, audit_remark)
             WHERE id = ?8",
            params![
                new_status.as_str(),
                operator.display_name,
                new_version,
                now,
                reject_reason,
                result,
                remark,
                order_id.to_string(),
            ],
        )?;

        self.add_audit_log(
            order_id,
            operator,
            "status_change",
            Some(order.status.as_str()),
            Some(new_status.as_str()),
            remark,
        )?;

        Ok(())
    }

    pub fn add_audit_log(&self, order_id: &Uuid, operator: &User, action: &str,
        old_status: Option<&str>, new_status: Option<&str>, remark: Option<&str>) -> Result<()>
    {
        let id = Uuid::new_v4();
        self.conn.execute(
            "INSERT INTO audit_logs (id, order_id, operator, operator_role, action, old_status, new_status, remark)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                id.to_string(),
                order_id.to_string(),
                operator.display_name,
                operator.role.as_str(),
                action,
                old_status,
                new_status,
                remark,
            ],
        )?;
        Ok(())
    }

    pub fn list_audit_logs(&self, order_id: &Uuid) -> Result<Vec<AuditLog>> {
        let mut stmt = self.conn.prepare(
            "SELECT id, order_id, operator, operator_role, action, old_status, new_status, remark, created_at
             FROM audit_logs WHERE order_id = ?1 ORDER BY created_at DESC"
        )?;
        let mut rows = stmt.query(params![order_id.to_string()])?;

        let mut logs = Vec::new();
        while let Some(row) = rows.next()? {
            let created_at_str: String = row.get(8)?;
            logs.push(AuditLog {
                id: Uuid::parse_str(row.get::<_, String>(0)?.as_str())?,
                order_id: Uuid::parse_str(row.get::<_, String>(1)?.as_str())?,
                operator: row.get(2)?,
                operator_role: row.get(3)?,
                action: row.get(4)?,
                old_status: row.get(5)?,
                new_status: row.get(6)?,
                remark: row.get(7)?,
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
              service_type, priority, deadline, status, current_handler, responsible_person,
              abnormal_tags, import_source, online_data, import_data, difference_fields,
              result, reject_reason, audit_remark, version, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12,
                     ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22, ?23)",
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
                order.responsible_person,
                abnormal_tags,
                order.import_source,
                online_data,
                import_data,
                difference_fields,
                order.result,
                order.reject_reason,
                order.audit_remark,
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

    pub fn batch_update_status(&self, order_ids: &[Uuid], new_status: &OrderStatus,
        remark: Option<&str>, operator: &User) -> Result<BatchResult> {
        let mut success = 0;
        let mut failed = 0;
        let mut items = Vec::new();

        for order_id in order_ids {
            match self.update_order_status(order_id, new_status, remark, None, None, operator) {
                Ok(_) => {
                    success += 1;
                    let order_no = self.get_order(order_id)
                        .ok()
                        .flatten()
                        .map(|o| o.order_no)
                        .unwrap_or_default();
                    items.push(BatchResultItem {
                        order_id: *order_id,
                        order_no,
                        status: "success".to_string(),
                        message: "操作成功".to_string(),
                    });
                }
                Err(e) => {
                    failed += 1;
                    items.push(BatchResultItem {
                        order_id: *order_id,
                        order_no: "".to_string(),
                        status: "failed".to_string(),
                        message: e.to_string(),
                    });
                }
            }
        }

        Ok(BatchResult {
            total: (success + failed),
            success,
            failed,
            items,
        })
    }

    pub fn update_order_data(&self, order_id: &Uuid, online_data: &serde_json::Value,
        import_data: &serde_json::Value, difference_fields: &[String],
        operator: &User) -> Result<()>
    {
        let order = self.get_order(order_id)?
            .context("Order not found")?;
        let new_version = order.version + 1;
        let now = chrono::Utc::now().to_rfc3339();
        let online_str = serde_json::to_string(online_data)?;
        let import_str = serde_json::to_string(import_data)?;
        let diff_str = serde_json::to_string(difference_fields)?;

        self.conn.execute(
            "UPDATE special_service_orders
             SET online_data = ?1, import_data = ?2, difference_fields = ?3,
                 version = ?4, updated_at = ?5
             WHERE id = ?6",
            params![
                online_str,
                import_str,
                diff_str,
                new_version,
                now,
                order_id.to_string(),
            ],
        )?;

        self.add_audit_log(
            order_id,
            operator,
            "data_update",
            None,
            None,
            Some("更新了单据数据"),
        )?;

        Ok(())
    }
}

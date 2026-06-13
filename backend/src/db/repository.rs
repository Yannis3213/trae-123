use argon2::{Argon2, PasswordHasher};
use argon2::password_hash::{rand_core::OsRng, SaltString};
use sqlx::SqlitePool;
use crate::models::audit::{AuditLog, AuditLogInfo};
use crate::models::attachment::{Attachment, AttachmentInfo};
use crate::models::document::{DocDetail, DocListResponse, DocQueryParams, DocumentInspection};
use crate::models::ledger::OfflineLedger;
use crate::models::response::{DashboardSummary, EvidenceSummary};
use crate::models::user::{User, UserInfo};
use anyhow::Result;

pub struct Repository {
    pub pool: SqlitePool,
}

impl Repository {
    pub fn new(pool: SqlitePool) -> Self {
        Self { pool }
    }

    pub async fn hash_password(password: &str) -> Result<String> {
        let salt = SaltString::generate(&mut OsRng);
        let argon2 = Argon2::default();
        let password_hash = argon2
            .hash_password(password.as_bytes(), &salt)
            .map_err(|e| anyhow::anyhow!(e.to_string()))?
            .to_string();
        Ok(password_hash)
    }

    pub async fn verify_password(password: &str, hash: &str) -> Result<bool> {
        use argon2::PasswordVerifier;
        use argon2::PasswordHash;
        let parsed_hash = PasswordHash::new(hash)
            .map_err(|e| anyhow::anyhow!(e.to_string()))?;
        let argon2 = Argon2::default();
        Ok(argon2.verify_password(password.as_bytes(), &parsed_hash).is_ok())
    }

    pub async fn create_user(&self, user: &User) -> Result<()> {
        sqlx::query(
            "INSERT INTO users (id, username, password_hash, real_name, role, branch, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
        )
        .bind(&user.id)
        .bind(&user.username)
        .bind(&user.password_hash)
        .bind(&user.real_name)
        .bind(&user.role)
        .bind(&user.branch)
        .bind(&user.created_at)
        .execute(&self.pool)
        .await?;
        Ok(())
    }

    pub async fn get_user_by_username(&self, username: &str) -> Result<Option<User>> {
        let user = sqlx::query_as::<_, User>(
            "SELECT id, username, password_hash, real_name, role, branch, created_at FROM users WHERE username = ?"
        )
        .bind(username)
        .fetch_optional(&self.pool)
        .await?;
        Ok(user)
    }

    pub async fn get_user_by_id(&self, id: &str) -> Result<Option<UserInfo>> {
        let user = sqlx::query_as::<_, UserInfo>(
            "SELECT id, username, real_name, role, branch FROM users WHERE id = ?"
        )
        .bind(id)
        .fetch_optional(&self.pool)
        .await?;
        Ok(user)
    }

    pub async fn list_users(&self) -> Result<Vec<UserInfo>> {
        let users = sqlx::query_as::<_, UserInfo>(
            "SELECT id, username, real_name, role, branch FROM users"
        )
        .fetch_all(&self.pool)
        .await?;
        Ok(users)
    }

    pub async fn create_document(&self, doc: &DocumentInspection) -> Result<()> {
        sqlx::query(
            "INSERT INTO document_inspections (
                id, doc_no, customer_name, customer_no, doc_type, doc_year,
                status, current_handler, created_by, handler_role,
                exception_reason, next_action, overdue_flag, missing_docs,
                evidence_ids, remark, version, deadline, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
        )
        .bind(&doc.id)
        .bind(&doc.doc_no)
        .bind(&doc.customer_name)
        .bind(&doc.customer_no)
        .bind(&doc.doc_type)
        .bind(doc.doc_year)
        .bind(&doc.status)
        .bind(&doc.current_handler)
        .bind(&doc.created_by)
        .bind(&doc.handler_role)
        .bind(&doc.exception_reason)
        .bind(&doc.next_action)
        .bind(doc.overdue_flag)
        .bind(&doc.missing_docs)
        .bind(&doc.evidence_ids)
        .bind(&doc.remark)
        .bind(doc.version)
        .bind(&doc.deadline)
        .bind(&doc.created_at)
        .bind(&doc.updated_at)
        .execute(&self.pool)
        .await?;
        Ok(())
    }

    pub async fn get_document(&self, id: &str) -> Result<Option<DocumentInspection>> {
        let doc = sqlx::query_as::<_, DocumentInspection>(
            "SELECT * FROM document_inspections WHERE id = ?"
        )
        .bind(id)
        .fetch_optional(&self.pool)
        .await?;
        Ok(doc)
    }

    pub async fn get_document_by_no(&self, doc_no: &str) -> Result<Option<DocumentInspection>> {
        let doc = sqlx::query_as::<_, DocumentInspection>(
            "SELECT * FROM document_inspections WHERE doc_no = ?"
        )
        .bind(doc_no)
        .fetch_optional(&self.pool)
        .await?;
        Ok(doc)
    }

    pub async fn update_document_version_checked(&self, doc: &DocumentInspection, old_version: i32) -> Result<bool> {
        let result = sqlx::query(
            "UPDATE document_inspections SET
                status = ?, current_handler = ?, handler_role = ?,
                exception_reason = ?, next_action = ?, overdue_flag = ?,
                missing_docs = ?, evidence_ids = ?, remark = ?, version = ?,
                deadline = ?, updated_at = ?
            WHERE id = ? AND version = ?"
        )
        .bind(&doc.status)
        .bind(&doc.current_handler)
        .bind(&doc.handler_role)
        .bind(&doc.exception_reason)
        .bind(&doc.next_action)
        .bind(doc.overdue_flag)
        .bind(&doc.missing_docs)
        .bind(&doc.evidence_ids)
        .bind(&doc.remark)
        .bind(doc.version)
        .bind(&doc.deadline)
        .bind(chrono::Utc::now().naive_utc())
        .bind(&doc.id)
        .bind(old_version)
        .execute(&self.pool)
        .await?;
        Ok(result.rows_affected() > 0)
    }

    pub async fn list_documents(&self, params: &DocQueryParams, _role: &str, _user_id: &str) -> Result<DocListResponse> {
        let mut where_parts: Vec<String> = Vec::new();

        if let Some(status) = &params.status {
            where_parts.push(format!("status = '{}'", status.replace("'", "''")));
        }
        if let Some(keyword) = &params.keyword {
            let kw = keyword.replace("'", "''");
            where_parts.push(format!(
                "(customer_name LIKE '%{}%' OR doc_no LIKE '%{}%' OR customer_no LIKE '%{}%')",
                kw, kw, kw
            ));
        }

        let where_clause = if where_parts.is_empty() {
            String::new()
        } else {
            format!("WHERE {}", where_parts.join(" AND "))
        };

        let page = params.page.unwrap_or(1).max(1);
        let page_size = params.page_size.unwrap_or(20).min(100);
        let offset = (page - 1) * page_size;

        let count_sql = format!(
            "SELECT COUNT(*) FROM document_inspections {}",
            where_clause
        );
        let total: i64 = sqlx::query_scalar(&count_sql)
            .fetch_one(&self.pool)
            .await?;

        let list_sql = format!(
            "SELECT * FROM document_inspections {} ORDER BY updated_at DESC LIMIT {} OFFSET {}",
            where_clause, page_size, offset
        );

        let docs: Vec<DocumentInspection> = sqlx::query_as::<_, DocumentInspection>(&list_sql)
            .fetch_all(&self.pool)
            .await?;

        let mut list = Vec::new();
        for doc in docs {
            let detail = self.get_doc_detail(doc).await?;
            list.push(detail);
        }

        Ok(DocListResponse { total, list })
    }

    pub async fn get_doc_detail(&self, doc: DocumentInspection) -> Result<DocDetail> {
        let creator = self.get_user_by_id(&doc.created_by).await?;
        let handler_name = if let Some(ref h) = doc.current_handler {
            self.get_user_by_id(h).await?.map(|u| u.real_name)
        } else {
            None
        };

        let attachments = self.get_attachments(&doc.id).await?;
        let audit_logs = self.get_audit_logs(Some(&doc.id)).await?;

        Ok(DocDetail {
            id: doc.id,
            doc_no: doc.doc_no,
            customer_name: doc.customer_name,
            customer_no: doc.customer_no,
            doc_type: doc.doc_type,
            doc_year: doc.doc_year,
            status: doc.status,
            current_handler: doc.current_handler,
            current_handler_name: handler_name,
            created_by: doc.created_by,
            creator_name: creator.map(|u| u.real_name).unwrap_or_default(),
            handler_role: doc.handler_role,
            exception_reason: doc.exception_reason,
            next_action: doc.next_action,
            overdue_flag: doc.overdue_flag,
            missing_docs: doc.missing_docs,
            evidence_ids: doc.evidence_ids,
            remark: doc.remark,
            version: doc.version,
            deadline: doc.deadline,
            created_at: doc.created_at,
            updated_at: doc.updated_at,
            attachments,
            audit_logs,
        })
    }

    pub async fn create_attachment(&self, att: &Attachment) -> Result<()> {
        sqlx::query(
            "INSERT INTO attachments (id, doc_id, file_name, file_type, evidence_type, uploader_id, uploaded_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
        )
        .bind(&att.id)
        .bind(&att.doc_id)
        .bind(&att.file_name)
        .bind(&att.file_type)
        .bind(&att.evidence_type)
        .bind(&att.uploader_id)
        .bind(&att.uploaded_at)
        .execute(&self.pool)
        .await?;
        Ok(())
    }

    pub async fn get_attachments(&self, doc_id: &str) -> Result<Vec<AttachmentInfo>> {
        let atts: Vec<Attachment> = sqlx::query_as::<_, Attachment>(
            "SELECT * FROM attachments WHERE doc_id = ? ORDER BY uploaded_at DESC"
        )
        .bind(doc_id)
        .fetch_all(&self.pool)
        .await?;

        let mut result = Vec::new();
        for a in atts {
            let uploader = self.get_user_by_id(&a.uploader_id).await?;
            result.push(AttachmentInfo {
                id: a.id,
                doc_id: a.doc_id,
                file_name: a.file_name,
                file_type: a.file_type,
                evidence_type: a.evidence_type,
                uploader_id: a.uploader_id,
                uploader_name: uploader.map(|u| u.real_name),
                uploaded_at: a.uploaded_at,
            });
        }
        Ok(result)
    }

    pub async fn create_audit_log(&self, log: &AuditLog) -> Result<()> {
        sqlx::query(
            "INSERT INTO audit_logs (id, doc_id, operator_id, action, from_status, to_status, remark, exception_reason, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
        )
        .bind(&log.id)
        .bind(&log.doc_id)
        .bind(&log.operator_id)
        .bind(&log.action)
        .bind(&log.from_status)
        .bind(&log.to_status)
        .bind(&log.remark)
        .bind(&log.exception_reason)
        .bind(&log.created_at)
        .execute(&self.pool)
        .await?;
        Ok(())
    }

    pub async fn get_audit_logs(&self, doc_id: Option<&str>) -> Result<Vec<AuditLogInfo>> {
        let logs: Vec<AuditLog> = match doc_id {
            Some(id) => {
                sqlx::query_as::<_, AuditLog>(
                    "SELECT * FROM audit_logs WHERE doc_id = ? ORDER BY created_at DESC"
                )
                .bind(id)
                .fetch_all(&self.pool)
                .await?
            }
            None => {
                sqlx::query_as::<_, AuditLog>(
                    "SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 100"
                )
                .fetch_all(&self.pool)
                .await?
            }
        };

        let mut result = Vec::new();
        for log in logs {
            let op = self.get_user_by_id(&log.operator_id).await?;
            result.push(AuditLogInfo {
                id: log.id,
                doc_id: log.doc_id,
                operator_id: log.operator_id,
                operator_name: op.map(|u| u.real_name),
                action: log.action,
                from_status: log.from_status,
                to_status: log.to_status,
                remark: log.remark,
                exception_reason: log.exception_reason,
                created_at: log.created_at,
            });
        }
        Ok(result)
    }

    pub async fn create_ledger(&self, ledger: &OfflineLedger) -> Result<()> {
        sqlx::query(
            "INSERT INTO offline_ledgers (id, doc_id, batch_no, source, content, diff_info, operator_id, imported_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
        )
        .bind(&ledger.id)
        .bind(&ledger.doc_id)
        .bind(&ledger.batch_no)
        .bind(&ledger.source)
        .bind(&ledger.content)
        .bind(&ledger.diff_info)
        .bind(&ledger.operator_id)
        .bind(&ledger.imported_at)
        .execute(&self.pool)
        .await?;
        Ok(())
    }

    pub async fn check_duplicate_ledger(&self, batch_no: &str, doc_id: Option<&str>) -> Result<bool> {
        let count: i64 = if let Some(did) = doc_id {
            sqlx::query_scalar(
                "SELECT COUNT(*) FROM offline_ledgers WHERE batch_no = ? AND doc_id = ?"
            )
            .bind(batch_no)
            .bind(did)
            .fetch_one(&self.pool)
            .await?
        } else {
            sqlx::query_scalar(
                "SELECT COUNT(*) FROM offline_ledgers WHERE batch_no = ? AND doc_id IS NULL"
            )
            .bind(batch_no)
            .fetch_one(&self.pool)
            .await?
        };
        Ok(count > 0)
    }

    pub async fn get_dashboard_summary(&self, _role: &str, _user_id: &str) -> Result<DashboardSummary> {
        let pending_confirm: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM document_inspections WHERE status = '待确认'"
        )
        .fetch_one(&self.pool)
        .await?;

        let exception: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM document_inspections WHERE status = '异常'"
        )
        .fetch_one(&self.pool)
        .await?;

        let reviewed: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM document_inspections WHERE status = '已复查'"
        )
        .fetch_one(&self.pool)
        .await?;

        let overdue: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM document_inspections WHERE overdue_flag = 1 AND status != '已复查'"
        )
        .fetch_one(&self.pool)
        .await?;

        let missing_docs: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM document_inspections WHERE missing_docs IS NOT NULL AND missing_docs != '' AND status != '已复查'"
        )
        .fetch_one(&self.pool)
        .await?;

        Ok(DashboardSummary {
            pending_confirm,
            exception,
            reviewed,
            overdue,
            missing_docs,
        })
    }

    pub async fn get_evidence_summary(&self) -> Result<EvidenceSummary> {
        let corporate_docs: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM attachments WHERE evidence_type = '对公资料'"
        )
        .fetch_one(&self.pool)
        .await?;

        let annual_reminders: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM attachments WHERE evidence_type = '年检提醒'"
        )
        .fetch_one(&self.pool)
        .await?;

        let correction_archives: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM attachments WHERE evidence_type = '补正归档'"
        )
        .fetch_one(&self.pool)
        .await?;

        Ok(EvidenceSummary {
            corporate_docs,
            annual_reminders,
            correction_archives,
        })
    }
}

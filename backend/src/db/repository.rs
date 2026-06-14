use argon2::{Argon2, PasswordHasher};
use argon2::password_hash::{rand_core::OsRng, SaltString};
use sqlx::SqlitePool;
use crate::models::audit::{AuditLog, AuditLogInfo};
use crate::models::attachment::{Attachment, AttachmentInfo};
use crate::models::batch_process::{BatchProcessItem, BatchProcessRecord};
use crate::models::document::{DocDetail, DocListResponse, DocQueryParams, DocumentInspection, internal_to_display_status};
use crate::models::ledger::OfflineLedger;
use crate::models::response::{DashboardSummary, EvidenceDocRef, EvidenceSummary};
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

    pub async fn list_documents(&self, params: &DocQueryParams, role: &str, user_id: &str) -> Result<DocListResponse> {
        let mut where_parts: Vec<String> = Vec::new();

        match role {
            "客户经理" => {
                where_parts.push(format!("(created_by = '{}' OR (status = '待补录' AND current_handler = '{}'))", user_id.replace("'", "''"), user_id.replace("'", "''")));
                where_parts.push("status != '已复查'".to_string());
            }
            "运营主管" => {
                where_parts.push("handler_role = '运营主管'".to_string());
                where_parts.push("status IN ('待确认', '异常', '待补录')".to_string());
            }
            "支行行长" => {
                where_parts.push("handler_role = '支行行长'".to_string());
                where_parts.push("status IN ('待复核', '已复查')".to_string());
            }
            _ => {}
        }

        if let Some(status) = &params.status {
            if status == "待确认" {
                where_parts.push("status IN ('待确认', '待补录', '待复核')".to_string());
            } else {
                where_parts.push(format!("status = '{}'", status.replace("'", "''")));
            }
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
            let detail = self.get_doc_detail(doc, role, user_id).await?;
            list.push(detail);
        }

        Ok(DocListResponse { total, list })
    }

    pub async fn get_doc_detail(&self, doc: DocumentInspection, role: &str, user_id: &str) -> Result<DocDetail> {
        use crate::models::document::{compute_allowed_actions, internal_to_display_status};
        let creator = self.get_user_by_id(&doc.created_by).await?;
        let handler_name = if let Some(ref h) = doc.current_handler {
            self.get_user_by_id(h).await?.map(|u| u.real_name)
        } else {
            None
        };

        let attachments = self.get_attachments(&doc.id).await?;
        let audit_logs = self.get_audit_logs(Some(&doc.id)).await?;

        let display_status = internal_to_display_status(&doc.status);
        let allowed_actions = compute_allowed_actions(role, &doc.status, user_id, &doc);

        Ok(DocDetail {
            id: doc.id,
            doc_no: doc.doc_no,
            customer_name: doc.customer_name,
            customer_no: doc.customer_no,
            doc_type: doc.doc_type,
            doc_year: doc.doc_year,
            status: doc.status,
            display_status,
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
            allowed_actions,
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

    pub async fn get_dashboard_summary(&self, role: &str, user_id: &str) -> Result<DashboardSummary> {
        let base_filter = match role {
            "客户经理" => format!("((created_by = '{}' OR (status = '待补录' AND current_handler = '{}')) AND status != '已复查')", user_id.replace("'", "''"), user_id.replace("'", "''")),
            "运营主管" => "handler_role = '运营主管' AND status IN ('待确认', '异常', '待补录')".to_string(),
            "支行行长" => "handler_role = '支行行长' AND status IN ('待复核', '已复查')".to_string(),
            _ => "1=1".to_string(),
        };

        let pending_confirm: i64 = sqlx::query_scalar(&format!(
            "SELECT COUNT(*) FROM document_inspections WHERE {} AND status IN ('待确认', '待补录', '待复核')",
            base_filter
        ))
        .fetch_one(&self.pool)
        .await?;

        let exception: i64 = sqlx::query_scalar(&format!(
            "SELECT COUNT(*) FROM document_inspections WHERE {} AND status = '异常'",
            base_filter
        ))
        .fetch_one(&self.pool)
        .await?;

        let reviewed: i64 = sqlx::query_scalar(&format!(
            "SELECT COUNT(*) FROM document_inspections WHERE {} AND status = '已复查'",
            base_filter
        ))
        .fetch_one(&self.pool)
        .await?;

        let overdue: i64 = sqlx::query_scalar(&format!(
            "SELECT COUNT(*) FROM document_inspections WHERE {} AND overdue_flag = 1 AND status != '已复查'",
            base_filter
        ))
        .fetch_one(&self.pool)
        .await?;

        let missing_docs: i64 = sqlx::query_scalar(&format!(
            "SELECT COUNT(*) FROM document_inspections WHERE {} AND missing_docs IS NOT NULL AND missing_docs != '' AND status != '已复查'",
            base_filter
        ))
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

    async fn get_evidence_docs_by_type(&self, evidence_type: &str) -> Result<Vec<EvidenceDocRef>> {
        let rows: Vec<(String, String, String, String)> = sqlx::query_as(
            "SELECT DISTINCT d.id, d.doc_no, d.customer_name, d.status
             FROM document_inspections d
             INNER JOIN attachments a ON a.doc_id = d.id
             WHERE a.evidence_type = ?
             ORDER BY d.updated_at DESC
             LIMIT 20"
        )
        .bind(evidence_type)
        .fetch_all(&self.pool)
        .await?;

        Ok(rows.into_iter().map(|(id, doc_no, customer_name, status)| EvidenceDocRef {
            doc_id: id,
            doc_no,
            customer_name,
            display_status: internal_to_display_status(&status),
            status,
        }).collect())
    }

    pub async fn get_evidence_summary(&self) -> Result<EvidenceSummary> {
        let corporate_docs: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM attachments WHERE evidence_type = '对公资料'"
        )
        .fetch_one(&self.pool)
        .await?;
        let corporate_doc_list = self.get_evidence_docs_by_type("对公资料").await?;

        let annual_reminders: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM attachments WHERE evidence_type = '年检提醒'"
        )
        .fetch_one(&self.pool)
        .await?;
        let annual_reminder_list = self.get_evidence_docs_by_type("年检提醒").await?;

        let correction_archives: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM attachments WHERE evidence_type = '补正归档'"
        )
        .fetch_one(&self.pool)
        .await?;
        let correction_archive_list = self.get_evidence_docs_by_type("补正归档").await?;

        Ok(EvidenceSummary {
            corporate_docs,
            corporate_doc_list,
            annual_reminders,
            annual_reminder_list,
            correction_archives,
            correction_archive_list,
        })
    }

    pub async fn find_user_by_role(&self, role: &str) -> Result<Option<String>> {
        let user_id: Option<String> = sqlx::query_scalar(
            "SELECT id FROM users WHERE role = ? LIMIT 1"
        )
        .bind(role)
        .fetch_optional(&self.pool)
        .await?;
        Ok(user_id)
    }

    pub async fn create_batch_process_record(&self, record: &BatchProcessRecord) -> Result<()> {
        sqlx::query(
            "INSERT INTO batch_process_records (
                id, batch_no, action, total_count, success_count, fail_count,
                operator_id, remark, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
        )
        .bind(&record.id)
        .bind(&record.batch_no)
        .bind(&record.action)
        .bind(record.total_count)
        .bind(record.success_count)
        .bind(record.fail_count)
        .bind(&record.operator_id)
        .bind(&record.remark)
        .bind(&record.created_at)
        .execute(&self.pool)
        .await?;
        Ok(())
    }

    pub async fn create_batch_process_item(&self, item: &BatchProcessItem) -> Result<()> {
        sqlx::query(
            "INSERT INTO batch_process_items (
                id, batch_id, doc_id, doc_no, action, target_status, target_display_status,
                version, evidence_ids, audit_remark, retry_of_item_id, retry_seq,
                success, reason, retry_count, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
        )
        .bind(&item.id)
        .bind(&item.batch_id)
        .bind(&item.doc_id)
        .bind(&item.doc_no)
        .bind(&item.action)
        .bind(&item.target_status)
        .bind(&item.target_display_status)
        .bind(item.version)
        .bind(&item.evidence_ids)
        .bind(&item.audit_remark)
        .bind(&item.retry_of_item_id)
        .bind(item.retry_seq)
        .bind(item.success)
        .bind(&item.reason)
        .bind(item.retry_count)
        .bind(&item.created_at)
        .execute(&self.pool)
        .await?;
        Ok(())
    }

    pub async fn get_ledgers_by_doc(&self, doc_id: &str) -> Result<Vec<OfflineLedger>> {
        let ledgers: Vec<OfflineLedger> = sqlx::query_as(
            "SELECT * FROM offline_ledgers WHERE doc_id = ? ORDER BY imported_at DESC"
        )
        .bind(doc_id)
        .fetch_all(&self.pool)
        .await?;
        Ok(ledgers)
    }

    pub async fn get_ledger_by_batch_and_doc(&self, batch_no: &str, doc_id: Option<&str>) -> Result<Option<OfflineLedger>> {
        let ledger = match doc_id {
            Some(did) => sqlx::query_as::<_, OfflineLedger>(
                "SELECT * FROM offline_ledgers WHERE batch_no = ? AND doc_id = ?"
            )
            .bind(batch_no)
            .bind(did)
            .fetch_optional(&self.pool)
            .await?,
            None => sqlx::query_as::<_, OfflineLedger>(
                "SELECT * FROM offline_ledgers WHERE batch_no = ? AND doc_id IS NULL"
            )
            .bind(batch_no)
            .fetch_optional(&self.pool)
            .await?,
        };
        Ok(ledger)
    }

    pub async fn list_failed_batch_items(&self, batch_id: &str) -> Result<Vec<BatchProcessItem>> {
        let items: Vec<BatchProcessItem> = sqlx::query_as(
            "SELECT * FROM batch_process_items WHERE batch_id = ? AND success = 0 AND retry_seq = 0"
        )
        .bind(batch_id)
        .fetch_all(&self.pool)
        .await?;
        Ok(items)
    }

    pub async fn get_retry_count_for_item(&self, retry_of_item_id: &str) -> Result<i32> {
        let cnt: Option<i64> = sqlx::query_scalar(
            "SELECT COUNT(*) FROM batch_process_items WHERE retry_of_item_id = ?"
        )
        .bind(retry_of_item_id)
        .fetch_one(&self.pool)
        .await?;
        Ok(cnt.unwrap_or(0) as i32)
    }

    pub async fn increment_batch_item_retry(&self, item_id: &str) -> Result<()> {
        sqlx::query(
            "UPDATE batch_process_items SET retry_count = retry_count + 1 WHERE id = ?"
        )
        .bind(item_id)
        .execute(&self.pool)
        .await?;
        Ok(())
    }
}

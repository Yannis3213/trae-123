use rusqlite::{params, Connection, Result};
use chrono::{DateTime, Utc, Duration};
use crate::models::*;

pub struct Database {
    conn: Connection,
}

impl Database {
    pub fn init(path: &str) -> Result<Self> {
        let conn = Connection::open(path)?;
        Ok(Database { conn })
    }

    pub fn run_migrations(&self) -> Result<()> {
        let schema = include_str!("../schema.sql");
        self.conn.execute_batch(schema)?;
        Ok(())
    }

    pub fn seed_data(&self) -> Result<()> {
        let count: i64 = self.conn.query_row(
            "SELECT COUNT(*) FROM process_change_orders",
            [],
            |row| row.get(0),
        )?;

        if count > 0 {
            return Ok(());
        }

        let now = Utc::now();

        let batch_id_1 = new_id();
        let batch_id_2 = new_id();
        let batch_id_3 = new_id();

        let batch_data = vec![
            (&batch_id_1, "BATCH-2025-001", "ERP系统导入", now - Duration::days(3), "admin", "第一批批量导入"),
            (&batch_id_2, "BATCH-2025-002", "MES系统导入", now - Duration::days(1), "admin", "第二批批量导入"),
            (&batch_id_3, "BATCH-2025-003", "手工导入", now - Duration::hours(2), "operator_zhang", "第三批导入"),
        ];

        for (id, no, source, time, op, remark) in &batch_data {
            self.conn.execute(
                "INSERT INTO batches (id, batch_no, import_source, import_time, operator, total_count, success_count, fail_count, status, remark)
                 VALUES (?1, ?2, ?3, ?4, ?5, 0, 0, 0, 'completed', ?6)",
                params![id, no, source, time, op, remark],
            )?;
        }

        let orders = vec![
            (
                "PCO-2025-0001", Some(batch_id_1.clone()), STATUS_REVIEW_PASSED,
                "ERP系统导入", "电机组件A型", "MOT-A-001", "工艺优化",
                "提升生产效率15%", "engineer_wang", now - Duration::days(10),
                Some(now - Duration::days(1)), false, false, false, false,
                Some("auditor_li"), Some("engineer_wang"),
                Some("工艺方案合理，数据完整，同意通过"),
                Some("优化焊接工艺参数，调整流水线节拍"),
                Some("工艺变更说明书v2.pdf"), "completed",
                Some("试产100台，合格率98.5%"),
                Some("试产报告.pdf"), "completed",
                Some("已登记入工艺手册第3.2节"),
                Some("登记确认单.pdf"), "completed",
            ),
            (
                "PCO-2025-0002", Some(batch_id_1.clone()), STATUS_PENDING_REVIEW,
                "ERP系统导入", "控制板B型", "PCB-B-002", "材料替换",
                "环保法规要求替换阻燃材料", "engineer_chen", now - Duration::days(5),
                Some(now + Duration::days(3)), false, true, false, false,
                Some("auditor_li"), None, None,
                Some("替换PCB基材为FR-4环保型"),
                None, "completed",
                Some("试产50台，待验证"),
                None, "pending",
                None, None, "pending",
            ),
            (
                "PCO-2025-0003", Some(batch_id_1.clone()), STATUS_PENDING_REVIEW,
                "ERP系统导入", "机壳组件C型", "CASE-C-003", "结构变更",
                "客户要求调整安装孔位", "engineer_zhao", now - Duration::days(8),
                Some(now - Duration::days(2)), true, false, false, false,
                Some("auditor_li"), None, None,
                Some("调整安装孔距由100mm至120mm"),
                Some("结构变更图纸.pdf"), "completed",
                Some("试产30台，尺寸符合要求"),
                Some("尺寸检验报告.pdf"), "completed",
                None, None, "pending",
            ),
            (
                "PCO-2025-0004", Some(batch_id_2.clone()), STATUS_PENDING_REVIEW,
                "MES系统导入", "电源模块D型", "PWR-D-004", "参数调整",
                "优化输出电压稳定性", "engineer_sun", now - Duration::days(4),
                Some(now + Duration::days(7)), false, false, true, true,
                Some("engineer_sun"), Some("auditor_li"),
                Some("试产验证数据不足，请补充3批以上量产数据"),
                Some("调整反馈环路参数"),
                Some("参数计算书.pdf"), "completed",
                Some("试产20台数据"),
                Some("初步测试数据.xlsx"), "returned",
                None, None, "pending",
            ),
            (
                "PCO-2025-0005", Some(batch_id_2.clone()), STATUS_SYNCED,
                "MES系统导入", "散热片E型", "HS-E-005", "工艺优化",
                "降低热阻，提升散热效率", "engineer_zhou", now - Duration::days(15),
                Some(now - Duration::days(5)), false, false, false, false,
                None, Some("auditor_li"),
                Some("数据完整，已同步至生产系统"),
                Some("更改散热鳍片间距和厚度"),
                Some("热仿真报告.pdf"), "completed",
                Some("试产200台，热阻降低12%"),
                Some("试产验证报告.pdf"), "completed",
                Some("已同步到SAP和MES系统"),
                Some("同步确认单.pdf"), "completed",
            ),
            (
                "PCO-2025-0006", Some(batch_id_2.clone()), STATUS_PENDING_REVIEW,
                "MES系统导入", "连接器F型", "CON-F-006", "供应商变更",
                "供应商产能不足，新增备选供应商", "engineer_wu", now - Duration::days(2),
                Some(now + Duration::days(10)), false, false, false, false,
                Some("auditor_li"), None, None,
                None, None, "pending",
                None, None, "pending",
                None, None, "pending",
            ),
            (
                "PCO-2025-0007", Some(batch_id_3.clone()), STATUS_PENDING_REVIEW,
                "手工导入", "传感器G型", "SEN-G-007", "校准方法变更",
                "采用新的校准设备，提高精度", "engineer_huang", now - Duration::hours(5),
                Some(now + Duration::days(14)), false, false, false, false,
                Some("auditor_li"), None, None,
                Some("改用全自动校准设备"),
                Some("校准设备规格书.pdf"), "completed",
                None, None, "pending",
                None, None, "pending",
            ),
        ];

        for (idx, order) in orders.iter().enumerate() {
            let id = format!("order-{}", idx + 1);
            let created = now - Duration::days((idx as i64) * 2);
            self.conn.execute(
                "INSERT INTO process_change_orders (
                    id, order_no, batch_id, status, import_source,
                    product_name, product_code, change_type, change_reason,
                    applicant, apply_time, due_time, is_overdue, has_missing_materials,
                    has_status_conflict, has_returned_correction, current_handler, previous_handler, previous_opinion,
                    process_change_content, process_change_evidence, process_change_status,
                    trial_verification_content, trial_verification_evidence, trial_verification_status,
                    registration_content, registration_evidence, registration_status,
                    created_at, updated_at
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22, ?23, ?24, ?25, ?26, ?27, ?28, ?29, ?30)",
                params![
                    id, order.0, order.1, order.2, order.3,
                    order.4, order.5, order.6, order.7,
                    order.8, order.9, order.10, order.11 as i32, order.12 as i32,
                    order.13 as i32, order.14 as i32, order.15, order.16, order.17,
                    order.18, order.19, order.20,
                    order.21, order.22, order.23,
                    order.24, order.25, order.26,
                    created, now
                ],
            )?;

            self.insert_attachments_for_order(&id, &order.0, &order.2, order.14, now)?;
            self.insert_audit_trails_for_order(&id, &order.0, &order.2, order.14, order.8, now, idx)?;
        }

        self.insert_field_differences(now)?;
        self.insert_failure_reasons(now, &batch_id_1, &batch_id_2, &batch_id_3)?;
        self.insert_correction_records(now)?;

        Ok(())
    }

    fn insert_attachments_for_order(&self, order_id: &str, _order_no: &str, status: &str, _has_returned: bool, now: DateTime<Utc>) -> Result<()> {
        let attachments = match status {
            s if s == STATUS_REVIEW_PASSED => vec![
                ("工艺变更说明书.pdf", "application/pdf", 1024000, "process_change"),
                ("试产报告.pdf", "application/pdf", 2048000, "trial_verification"),
                ("登记确认单.pdf", "application/pdf", 512000, "registration"),
            ],
            s if s == STATUS_PENDING_REVIEW => vec![
                ("申请单.pdf", "application/pdf", 256000, "process_change"),
            ],
            s if s == STATUS_SYNCED => vec![
                ("热仿真报告.pdf", "application/pdf", 1536000, "process_change"),
                ("试产验证报告.pdf", "application/pdf", 2560000, "trial_verification"),
                ("同步确认单.pdf", "application/pdf", 384000, "registration"),
            ],
            _ => vec![],
        };

        for (idx, (name, ftype, size, stage)) in attachments.iter().enumerate() {
            self.conn.execute(
                "INSERT INTO attachments (id, order_id, file_name, file_type, file_size, upload_time, uploader, stage)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
                params![
                    format!("{}-att-{}", order_id, idx),
                    order_id, name, ftype, size,
                    now - Duration::hours((idx as i64) * 2),
                    "engineer_wang", stage
                ],
            )?;
        }

        Ok(())
    }

    fn insert_audit_trails_for_order(&self, order_id: &str, _order_no: &str, status: &str, has_returned: bool, applicant: &str, now: DateTime<Utc>, _idx: usize) -> Result<()> {
        let mut trails = vec![
            ("create", applicant, None, Some(STATUS_PENDING_REVIEW.to_string()), Some("提交工艺变更申请".to_string()), Some("process_change".to_string())),
        ];

        if has_returned {
            trails.push(("submit_trial", "engineer_sun", Some(STATUS_PENDING_REVIEW.to_string()), Some(STATUS_PENDING_REVIEW.to_string()), Some("提交试产验证数据".to_string()), Some("trial_verification".to_string())));
            trails.push(("return", "auditor_li", Some(STATUS_PENDING_REVIEW.to_string()), Some(STATUS_PENDING_REVIEW.to_string()), Some("数据不足，退回补正：请补充试产验证数据".to_string()), Some("trial_verification".to_string())));
        } else if status == STATUS_REVIEW_PASSED {
            trails.push(("submit_trial", "engineer_wang", Some(STATUS_PENDING_REVIEW.to_string()), Some(STATUS_PENDING_REVIEW.to_string()), Some("提交试产验证数据".to_string()), Some("trial_verification".to_string())));
            trails.push(("review_pass", "auditor_li", Some(STATUS_PENDING_REVIEW.to_string()), Some(STATUS_REVIEW_PASSED.to_string()), Some("审核通过".to_string()), None));
        } else if status == STATUS_SYNCED {
            trails.push(("submit_trial", "engineer_zhou", Some(STATUS_PENDING_REVIEW.to_string()), Some(STATUS_PENDING_REVIEW.to_string()), Some("提交试产验证数据".to_string()), Some("trial_verification".to_string())));
            trails.push(("review_pass", "auditor_li", Some(STATUS_PENDING_REVIEW.to_string()), Some(STATUS_REVIEW_PASSED.to_string()), Some("审核通过".to_string()), None));
            trails.push(("register", "engineer_zhou", Some(STATUS_REVIEW_PASSED.to_string()), Some(STATUS_REVIEW_PASSED.to_string()), Some("完成工艺手册登记".to_string()), Some("registration".to_string())));
            trails.push(("sync", "system", Some(STATUS_REVIEW_PASSED.to_string()), Some(STATUS_SYNCED.to_string()), Some("已同步至SAP和MES系统".to_string()), None));
        }

        for (i, (action, operator, from, to, remark, stage)) in trails.iter().enumerate() {
            self.conn.execute(
                "INSERT INTO audit_trails (id, order_id, action, operator, operate_time, from_status, to_status, remark, stage)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
                params![
                    format!("{}-audit-{}", order_id, i),
                    order_id, action, operator,
                    now - Duration::hours((trails.len() as i64) - (i as i64)),
                    from, to, remark, stage
                ],
            )?;
        }

        Ok(())
    }

    fn insert_field_differences(&self, now: DateTime<Utc>) -> Result<()> {
        let diffs = vec![
            ("order-4", "process_change_content", "调整反馈环路参数", "调整反馈环路参数及补偿网络", "process_change"),
            ("order-4", "trial_verification_evidence", "试产报告.pdf", "初步测试数据.xlsx", "trial_verification"),
        ];

        for (idx, (order_id, field, online, import, _stage)) in diffs.iter().enumerate() {
            self.conn.execute(
                "INSERT INTO field_differences (id, order_id, field_name, online_value, import_value, detected_time)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                params![
                    format!("diff-{}", idx),
                    order_id, field, online, import, now - Duration::hours(1)
                ],
            )?;
        }

        Ok(())
    }

    fn insert_failure_reasons(&self, now: DateTime<Utc>, batch1: &str, batch2: &str, _batch3: &str) -> Result<()> {
        let failures = vec![
            ("order-2", Some(batch1.to_string()), "缺少试产验证附件", "试产验证阶段未上传检验报告和测试数据", "trial_verification"),
            ("order-3", Some(batch1.to_string()), "已逾期", "超过审核截止日期2天，尚未完成登记", "registration"),
            ("order-4", Some(batch2.to_string()), "状态冲突", "线上记录与导入来源的工艺变更内容不一致", "process_change"),
            ("order-4", Some(batch2.to_string()), "退回补正", "试产验证数据不足，请补充3批以上量产数据", "trial_verification"),
        ];

        for (idx, (order_id, batch_id, reason, detail, stage)) in failures.iter().enumerate() {
            self.conn.execute(
                "INSERT INTO failure_reasons (id, order_id, batch_id, reason, detail, stage, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                params![
                    format!("fail-{}", idx),
                    order_id, batch_id, reason, detail, stage,
                    now - Duration::hours((idx as i64) * 3)
                ],
            )?;
        }

        Ok(())
    }

    fn insert_correction_records(&self, now: DateTime<Utc>) -> Result<()> {
        let corrections = vec![
            ("order-4", "trial_verification", "补充50台试产数据及可靠性测试报告", "engineer_sun", "已补充三批试产数据"),
        ];

        for (idx, (order_id, stage, content, corrector, remark)) in corrections.iter().enumerate() {
            self.conn.execute(
                "INSERT INTO correction_records (id, order_id, stage, correction_content, corrector, correct_time, remark)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                params![
                    format!("corr-{}", idx),
                    order_id, stage, content, corrector,
                    now - Duration::hours((idx as i64) * 5),
                    remark
                ],
            )?;
        }

        Ok(())
    }

    pub fn list_orders(&self, query: &OrderListQuery) -> Result<Vec<ProcessChangeOrder>> {
        let mut sql = String::from("SELECT * FROM process_change_orders WHERE 1=1");
        let mut params_owned: Vec<String> = Vec::new();

        if let Some(status) = &query.status {
            sql.push_str(" AND status = ?");
            params_owned.push(status.clone());
        }

        if let Some(batch_id) = &query.batch_id {
            sql.push_str(" AND batch_id = ?");
            params_owned.push(batch_id.clone());
        }

        if let Some(keyword) = &query.keyword {
            sql.push_str(" AND (order_no LIKE ? OR product_name LIKE ? OR product_code LIKE ?)");
            let kw = format!("%{}%", keyword);
            params_owned.push(kw.clone());
            params_owned.push(kw.clone());
            params_owned.push(kw);
        }

        sql.push_str(" ORDER BY updated_at DESC LIMIT ? OFFSET ?");

        let offset = (query.page - 1) * query.page_size;
        let ps = query.page_size;
        params_owned.push(ps.to_string());
        params_owned.push(offset.to_string());

        let mut stmt = self.conn.prepare(&sql)?;
        let params_refs: Vec<&dyn rusqlite::ToSql> = params_owned.iter().map(|s| s as &dyn rusqlite::ToSql).collect();

        let rows = stmt.query_map(rusqlite::params_from_iter(params_refs), |row| {
            self.row_to_order(row)
        })?;

        let mut orders = Vec::new();
        for row in rows {
            orders.push(row?);
        }

        Ok(orders)
    }

    pub fn count_orders(&self, query: &OrderListQuery) -> Result<i64> {
        let mut sql = String::from("SELECT COUNT(*) FROM process_change_orders WHERE 1=1");
        let mut params_vec: Vec<String> = Vec::new();

        if let Some(status) = &query.status {
            sql.push_str(" AND status = ?");
            params_vec.push(status.clone());
        }

        if let Some(batch_id) = &query.batch_id {
            sql.push_str(" AND batch_id = ?");
            params_vec.push(batch_id.clone());
        }

        if let Some(keyword) = &query.keyword {
            sql.push_str(" AND (order_no LIKE ? OR product_name LIKE ? OR product_code LIKE ?)");
            let kw = format!("%{}%", keyword);
            params_vec.push(kw.clone());
            params_vec.push(kw.clone());
            params_vec.push(kw);
        }

        let count: i64 = self.conn.query_row(&sql, rusqlite::params_from_iter(params_vec), |row| row.get(0))?;
        Ok(count)
    }

    fn row_to_order(&self, row: &rusqlite::Row) -> Result<ProcessChangeOrder> {
        Ok(ProcessChangeOrder {
            id: row.get("id")?,
            order_no: row.get("order_no")?,
            batch_id: row.get("batch_id")?,
            status: row.get("status")?,
            import_source: row.get("import_source")?,
            product_name: row.get("product_name")?,
            product_code: row.get("product_code")?,
            change_type: row.get("change_type")?,
            change_reason: row.get("change_reason")?,
            applicant: row.get("applicant")?,
            apply_time: row.get::<_, DateTime<Utc>>("apply_time")?,
            due_time: row.get::<_, Option<DateTime<Utc>>>("due_time")?,
            is_overdue: row.get::<_, i32>("is_overdue")? != 0,
            has_missing_materials: row.get::<_, i32>("has_missing_materials")? != 0,
            has_status_conflict: row.get::<_, i32>("has_status_conflict")? != 0,
            has_returned_correction: row.get::<_, i32>("has_returned_correction")? != 0,
            current_handler: row.get("current_handler")?,
            previous_handler: row.get("previous_handler")?,
            previous_opinion: row.get("previous_opinion")?,
            process_change_content: row.get("process_change_content")?,
            process_change_evidence: row.get("process_change_evidence")?,
            process_change_status: row.get("process_change_status")?,
            trial_verification_content: row.get("trial_verification_content")?,
            trial_verification_evidence: row.get("trial_verification_evidence")?,
            trial_verification_status: row.get("trial_verification_status")?,
            registration_content: row.get("registration_content")?,
            registration_evidence: row.get("registration_evidence")?,
            registration_status: row.get("registration_status")?,
            created_at: row.get::<_, DateTime<Utc>>("created_at")?,
            updated_at: row.get::<_, DateTime<Utc>>("updated_at")?,
        })
    }

    pub fn get_order_detail(&self, id: &str) -> Result<Option<OrderDetail>> {
        let order = self.get_order(id)?;
        match order {
            None => Ok(None),
            Some(order) => {
                let attachments = self.list_attachments(id)?;
                let audit_trails = self.list_audit_trails(id)?;
                let field_differences = self.list_field_differences(id)?;
                let failure_reasons = self.list_failure_reasons_by_order(id)?;
                let correction_records = self.list_correction_records(id)?;

                Ok(Some(OrderDetail {
                    order,
                    attachments,
                    audit_trails,
                    field_differences,
                    failure_reasons,
                    correction_records,
                }))
            }
        }
    }

    pub fn get_order(&self, id: &str) -> Result<Option<ProcessChangeOrder>> {
        let mut stmt = self.conn.prepare("SELECT * FROM process_change_orders WHERE id = ?")?;
        let mut rows = stmt.query(params![id])?;
        match rows.next()? {
            Some(row) => Ok(Some(self.row_to_order(row)?)),
            None => Ok(None),
        }
    }

    pub fn list_attachments(&self, order_id: &str) -> Result<Vec<Attachment>> {
        let mut stmt = self.conn.prepare("SELECT * FROM attachments WHERE order_id = ? ORDER BY upload_time DESC")?;
        let rows = stmt.query_map(params![order_id], |row| {
            Ok(Attachment {
                id: row.get("id")?,
                order_id: row.get("order_id")?,
                file_name: row.get("file_name")?,
                file_type: row.get("file_type")?,
                file_size: row.get("file_size")?,
                upload_time: row.get::<_, DateTime<Utc>>("upload_time")?,
                uploader: row.get("uploader")?,
                stage: row.get("stage")?,
            })
        })?;
        Ok(rows.collect::<Result<Vec<_>, _>>()?)
    }

    pub fn list_audit_trails(&self, order_id: &str) -> Result<Vec<AuditTrail>> {
        let mut stmt = self.conn.prepare("SELECT * FROM audit_trails WHERE order_id = ? ORDER BY operate_time DESC")?;
        let rows = stmt.query_map(params![order_id], |row| {
            Ok(AuditTrail {
                id: row.get("id")?,
                order_id: row.get("order_id")?,
                action: row.get("action")?,
                operator: row.get("operator")?,
                operate_time: row.get::<_, DateTime<Utc>>("operate_time")?,
                from_status: row.get("from_status")?,
                to_status: row.get("to_status")?,
                remark: row.get("remark")?,
                stage: row.get("stage")?,
            })
        })?;
        Ok(rows.collect::<Result<Vec<_>, _>>()?)
    }

    pub fn list_field_differences(&self, order_id: &str) -> Result<Vec<FieldDifference>> {
        let mut stmt = self.conn.prepare("SELECT * FROM field_differences WHERE order_id = ? ORDER BY detected_time DESC")?;
        let rows = stmt.query_map(params![order_id], |row| {
            Ok(FieldDifference {
                id: row.get("id")?,
                order_id: row.get("order_id")?,
                field_name: row.get("field_name")?,
                online_value: row.get("online_value")?,
                import_value: row.get("import_value")?,
                detected_time: row.get::<_, DateTime<Utc>>("detected_time")?,
            })
        })?;
        Ok(rows.collect::<Result<Vec<_>, _>>()?)
    }

    pub fn list_failure_reasons_by_order(&self, order_id: &str) -> Result<Vec<FailureReason>> {
        let mut stmt = self.conn.prepare("SELECT * FROM failure_reasons WHERE order_id = ? ORDER BY created_at DESC")?;
        let rows = stmt.query_map(params![order_id], |row| {
            Ok(FailureReason {
                id: row.get("id")?,
                order_id: row.get("order_id")?,
                batch_id: row.get("batch_id")?,
                reason: row.get("reason")?,
                detail: row.get("detail")?,
                stage: row.get("stage")?,
                created_at: row.get::<_, DateTime<Utc>>("created_at")?,
            })
        })?;
        Ok(rows.collect::<Result<Vec<_>, _>>()?)
    }

    pub fn list_correction_records(&self, order_id: &str) -> Result<Vec<CorrectionRecord>> {
        let mut stmt = self.conn.prepare("SELECT * FROM correction_records WHERE order_id = ? ORDER BY correct_time DESC")?;
        let rows = stmt.query_map(params![order_id], |row| {
            Ok(CorrectionRecord {
                id: row.get("id")?,
                order_id: row.get("order_id")?,
                stage: row.get("stage")?,
                correction_content: row.get("correction_content")?,
                corrector: row.get("corrector")?,
                correct_time: row.get::<_, DateTime<Utc>>("correct_time")?,
                remark: row.get("remark")?,
            })
        })?;
        Ok(rows.collect::<Result<Vec<_>, _>>()?)
    }

    pub fn update_status(&self, id: &str, req: &StatusUpdateRequest) -> Result<Option<ProcessChangeOrder>> {
        if !is_valid_status(&req.status) {
            return Err(rusqlite::Error::InvalidParameterName(format!(
                "Invalid status: {}. Valid statuses are: {:?}",
                req.status, VALID_STATUSES
            )));
        }

        let order = self.get_order(id)?;
        if order.is_none() {
            return Ok(None);
        }
        let order = order.unwrap();

        self.conn.execute(
            "UPDATE process_change_orders SET status = ?, previous_handler = current_handler, current_handler = ?, updated_at = ? WHERE id = ?",
            params![req.status, req.operator, Utc::now(), id],
        )?;

        let audit_id = format!("audit-{}", new_id());
        self.conn.execute(
            "INSERT INTO audit_trails (id, order_id, action, operator, operate_time, from_status, to_status, remark, stage)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![
                audit_id, id, "status_change", req.operator, Utc::now(),
                order.status, req.status, req.remark, req.stage
            ],
        )?;

        self.get_order(id)
    }

    pub fn submit_correction(&self, id: &str, req: &CorrectionRequest) -> Result<Option<OrderDetail>> {
        let order = self.get_order(id)?;
        if order.is_none() {
            return Ok(None);
        }
        let order = order.unwrap();

        let content_field = match req.stage.as_str() {
            "process_change" => "process_change_content",
            "trial_verification" => "trial_verification_content",
            "registration" => "registration_content",
            _ => return Ok(None),
        };

        let evidence_field = match req.stage.as_str() {
            "process_change" => "process_change_evidence",
            "trial_verification" => "trial_verification_evidence",
            "registration" => "registration_evidence",
            _ => return Ok(None),
        };

        let status_field = match req.stage.as_str() {
            "process_change" => "process_change_status",
            "trial_verification" => "trial_verification_status",
            "registration" => "registration_status",
            _ => return Ok(None),
        };

        let (clear_missing, clear_returned, clear_conflict, clear_overdue) = match req.stage.as_str() {
            "process_change" => (true, false, true, false),
            "trial_verification" => (true, true, false, false),
            "registration" => (false, false, false, true),
            _ => (false, false, false, false),
        };

        let mut updates: Vec<String> = Vec::new();
        updates.push(format!("{} = ?", content_field));
        updates.push(format!("{} = ?", evidence_field));
        updates.push(format!("{} = 'completed'", status_field));
        updates.push("status = 'pending_review'".to_string());
        updates.push("previous_opinion = ?".to_string());
        updates.push("previous_handler = current_handler".to_string());
        updates.push("current_handler = ?".to_string());
        updates.push("updated_at = ?".to_string());
        if clear_missing {
            updates.push("has_missing_materials = 0".to_string());
        }
        if clear_returned {
            updates.push("has_returned_correction = 0".to_string());
        }
        if clear_conflict {
            updates.push("has_status_conflict = 0".to_string());
        }
        if clear_overdue {
            updates.push("is_overdue = 0".to_string());
        }

        let sql = format!(
            "UPDATE process_change_orders SET {} WHERE id = ?",
            updates.join(", ")
        );

        let stage_label = match req.stage.as_str() {
            "process_change" => "工艺变更",
            "trial_verification" => "试产验证",
            "registration" => "工艺变更单登记",
            _ => &req.stage,
        };
        let audit_remark = format!(
            "{}阶段补正完成{}",
            stage_label,
            req.remark.as_ref().map(|r| format!("：{}", r)).unwrap_or_default()
        );

        let tx = self.conn.unchecked_transaction()?;

        tx.execute(
            &sql,
            rusqlite::params![
                req.content,
                req.evidence,
                req.remark.clone().unwrap_or_default(),
                req.corrector,
                Utc::now(),
                id
            ],
        )?;

        if clear_conflict {
            tx.execute(
                "DELETE FROM field_differences WHERE order_id = ?",
                params![id],
            )?;
        }

        if let Some(attachments) = &req.attachments {
            for att in attachments.iter() {
                let trimmed_name = att.file_name.trim();
                if trimmed_name.is_empty() {
                    continue;
                }
                let safe_name = if trimmed_name.len() > 255 {
                    trimmed_name[..255].to_string()
                } else {
                    trimmed_name.to_string()
                };
                let safe_type = att.file_type
                    .as_ref()
                    .filter(|t| !t.trim().is_empty())
                    .cloned()
                    .or_else(|| Some("application/octet-stream".to_string()));
                let safe_size = att.file_size
                    .filter(|&s| s > 0 && s <= 10 * 1024 * 1024 * 1024);
                let safe_uploader = if att.uploader.trim().is_empty() {
                    req.corrector.clone()
                } else {
                    att.uploader.clone()
                };

                let att_id = format!("{}-att-corr-{}", id, new_id());
                tx.execute(
                    "INSERT INTO attachments (id, order_id, file_name, file_type, file_size, upload_time, uploader, stage)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
                    params![
                        att_id, id, safe_name, safe_type, safe_size,
                        Utc::now(), safe_uploader, req.stage
                    ],
                )?;
            }
        }

        tx.execute(
            "DELETE FROM failure_reasons WHERE order_id = ? AND stage = ?",
            params![id, req.stage],
        )?;

        let corr_id = format!("corr-{}", new_id());
        tx.execute(
            "INSERT INTO correction_records (id, order_id, stage, correction_content, corrector, correct_time, remark)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![corr_id, id, req.stage, req.content, req.corrector, Utc::now(), req.remark],
        )?;

        let audit_id = format!("audit-{}", new_id());
        tx.execute(
            "INSERT INTO audit_trails (id, order_id, action, operator, operate_time, from_status, to_status, remark, stage)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![
                audit_id, id, "correction", req.corrector, Utc::now(),
                order.status, STATUS_PENDING_REVIEW,
                Some(audit_remark),
                Some(req.stage.clone())
            ],
        )?;

        tx.commit()?;

        self.get_order_detail(id)
    }

    pub fn list_batches(&self) -> Result<Vec<Batch>> {
        let mut stmt = self.conn.prepare(
            "SELECT b.id, b.batch_no, b.import_source, b.import_time, b.operator, b.status, b.remark,
                    (SELECT COUNT(*) FROM process_change_orders WHERE batch_id = b.id) AS total_count,
                    (SELECT COUNT(*) FROM process_change_orders WHERE batch_id = b.id AND status = ?) AS success_count,
                    (SELECT COUNT(*) FROM process_change_orders WHERE batch_id = b.id AND (has_missing_materials = 1 OR has_status_conflict = 1 OR is_overdue = 1 OR has_returned_correction = 1)) AS fail_count
             FROM batches b ORDER BY b.import_time DESC"
        )?;
        let rows = stmt.query_map(params![STATUS_SYNCED], |row| {
            Ok(Batch {
                id: row.get("id")?,
                batch_no: row.get("batch_no")?,
                import_source: row.get("import_source")?,
                import_time: row.get::<_, DateTime<Utc>>("import_time")?,
                operator: row.get("operator")?,
                total_count: row.get("total_count")?,
                success_count: row.get("success_count")?,
                fail_count: row.get("fail_count")?,
                status: row.get("status")?,
                remark: row.get("remark")?,
            })
        })?;
        Ok(rows.collect::<Result<Vec<_>, _>>()?)
    }

    pub fn get_batch(&self, batch_id: &str) -> Result<Option<Batch>> {
        let mut stmt = self.conn.prepare(
            "SELECT b.id, b.batch_no, b.import_source, b.import_time, b.operator, b.status, b.remark,
                    (SELECT COUNT(*) FROM process_change_orders WHERE batch_id = b.id) AS total_count,
                    (SELECT COUNT(*) FROM process_change_orders WHERE batch_id = b.id AND status = ?) AS success_count,
                    (SELECT COUNT(*) FROM process_change_orders WHERE batch_id = b.id AND (has_missing_materials = 1 OR has_status_conflict = 1 OR is_overdue = 1 OR has_returned_correction = 1)) AS fail_count
             FROM batches b WHERE b.id = ?"
        )?;
        let mut rows = stmt.query(params![STATUS_SYNCED, batch_id])?;
        match rows.next()? {
            Some(row) => Ok(Some(Batch {
                id: row.get("id")?,
                batch_no: row.get("batch_no")?,
                import_source: row.get("import_source")?,
                import_time: row.get::<_, DateTime<Utc>>("import_time")?,
                operator: row.get("operator")?,
                total_count: row.get("total_count")?,
                success_count: row.get("success_count")?,
                fail_count: row.get("fail_count")?,
                status: row.get("status")?,
                remark: row.get("remark")?,
            })),
            None => Ok(None),
        }
    }

    pub fn get_batch_statistics(&self, batch_id: &str) -> Result<BatchStatistics> {
        let total: i64 = self.conn.query_row(
            "SELECT COUNT(*) FROM process_change_orders WHERE batch_id = ?",
            params![batch_id],
            |row| row.get(0),
        )?;

        let success: i64 = self.conn.query_row(
            "SELECT COUNT(*) FROM process_change_orders WHERE batch_id = ? AND status = ?",
            params![batch_id, STATUS_SYNCED],
            |row| row.get(0),
        )?;

        let fail: i64 = self.conn.query_row(
            "SELECT COUNT(*) FROM process_change_orders WHERE batch_id = ? AND (has_missing_materials = 1 OR has_status_conflict = 1 OR is_overdue = 1 OR has_returned_correction = 1)",
            params![batch_id],
            |row| row.get(0),
        )?;

        let pending: i64 = self.conn.query_row(
            "SELECT COUNT(*) FROM process_change_orders WHERE batch_id = ? AND status IN (?, ?)",
            params![batch_id, STATUS_PENDING_REVIEW, STATUS_REVIEW_PASSED],
            |row| row.get(0),
        )?;

        let overdue: i64 = self.conn.query_row(
            "SELECT COUNT(*) FROM process_change_orders WHERE batch_id = ? AND is_overdue = 1",
            params![batch_id],
            |row| row.get(0),
        )?;

        let missing_materials: i64 = self.conn.query_row(
            "SELECT COUNT(*) FROM process_change_orders WHERE batch_id = ? AND has_missing_materials = 1",
            params![batch_id],
            |row| row.get(0),
        )?;

        let status_conflict: i64 = self.conn.query_row(
            "SELECT COUNT(*) FROM process_change_orders WHERE batch_id = ? AND has_status_conflict = 1",
            params![batch_id],
            |row| row.get(0),
        )?;

        Ok(BatchStatistics {
            total,
            success,
            fail,
            pending,
            overdue,
            missing_materials,
            status_conflict,
        })
    }

    pub fn get_batch_failed_orders(&self, batch_id: &str) -> Result<Vec<ProcessChangeOrder>> {
        let mut stmt = self.conn.prepare(
            "SELECT * FROM process_change_orders WHERE batch_id = ? AND (has_missing_materials = 1 OR has_status_conflict = 1 OR is_overdue = 1 OR has_returned_correction = 1) ORDER BY order_no"
        )?;
        let rows = stmt.query_map(params![batch_id], |row| self.row_to_order(row))?;
        Ok(rows.collect::<Result<Vec<_>, _>>()?)
    }
}

fn new_id() -> String {
    uuid::Uuid::new_v4().to_string()
}

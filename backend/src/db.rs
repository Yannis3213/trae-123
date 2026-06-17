use rusqlite::{Connection, params};
use std::sync::Mutex;

pub struct AppState {
    pub db: Mutex<Connection>,
}

pub fn init_db() -> Result<Connection, Box<dyn std::error::Error>> {
    let conn = Connection::open("parts_approval.db")?;
    create_tables(&conn)?;
    seed_data(&conn)?;
    Ok(conn)
}

fn create_tables(conn: &Connection) -> Result<(), Box<dyn std::error::Error>> {
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            role TEXT NOT NULL,
            display_name TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS parts_orders (
            id TEXT PRIMARY KEY,
            order_no TEXT UNIQUE NOT NULL,
            title TEXT NOT NULL,
            description TEXT,
            status TEXT NOT NULL,
            current_handler TEXT NOT NULL,
            owner TEXT NOT NULL,
            version INTEGER NOT NULL DEFAULT 1,
            priority TEXT NOT NULL DEFAULT 'normal',
            warning_level TEXT NOT NULL DEFAULT 'normal',
            deadline TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            customer_name TEXT,
            service_address TEXT,
            device_model TEXT,
            parts_name TEXT,
            parts_quantity INTEGER NOT NULL DEFAULT 1,
            repair_note TEXT
        );

        CREATE TABLE IF NOT EXISTS audit_trail (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            parts_order_id TEXT NOT NULL,
            action TEXT NOT NULL,
            from_status TEXT,
            to_status TEXT,
            operator TEXT NOT NULL,
            operator_role TEXT NOT NULL,
            remark TEXT,
            version INTEGER NOT NULL,
            created_at TEXT NOT NULL,
            FOREIGN KEY (parts_order_id) REFERENCES parts_orders(id)
        );

        CREATE TABLE IF NOT EXISTS evidence (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            parts_order_id TEXT NOT NULL,
            evidence_type TEXT NOT NULL,
            title TEXT NOT NULL,
            description TEXT,
            url TEXT,
            uploaded_by TEXT NOT NULL,
            created_at TEXT NOT NULL,
            FOREIGN KEY (parts_order_id) REFERENCES parts_orders(id)
        );

        CREATE TABLE IF NOT EXISTS operation_outcomes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            parts_order_id TEXT NOT NULL,
            order_no TEXT,
            operation_type TEXT NOT NULL,
            success INTEGER NOT NULL DEFAULT 0,
            reason_code TEXT,
            reason TEXT,
            operator TEXT NOT NULL,
            operator_role TEXT NOT NULL,
            version_submitted INTEGER,
            version_current INTEGER,
            audit_trail_id INTEGER,
            batch_id TEXT,
            created_at TEXT NOT NULL,
            FOREIGN KEY (parts_order_id) REFERENCES parts_orders(id),
            FOREIGN KEY (audit_trail_id) REFERENCES audit_trail(id)
        );

        CREATE INDEX IF NOT EXISTS idx_audit_order ON audit_trail(parts_order_id);
        CREATE INDEX IF NOT EXISTS idx_evidence_order ON evidence(parts_order_id);
        CREATE INDEX IF NOT EXISTS idx_orders_status ON parts_orders(status);
        CREATE INDEX IF NOT EXISTS idx_orders_handler ON parts_orders(current_handler);
        CREATE INDEX IF NOT EXISTS idx_outcomes_order ON operation_outcomes(parts_order_id);
        CREATE INDEX IF NOT EXISTS idx_outcomes_batch ON operation_outcomes(batch_id);
        ",
    )?;
    Ok(())
}

fn seed_data(conn: &Connection) -> Result<(), Box<dyn std::error::Error>> {
    let user_count: i64 = conn.query_row("SELECT COUNT(*) FROM users", [], |row| row.get(0))?;
    if user_count > 0 {
        return Ok(());
    }

    let users = [
        (1, "cs_zhang", "123456", "customer_service", "张客服"),
        (2, "dispatcher_li", "123456", "dispatcher", "李调度"),
        (3, "manager_wang", "123456", "service_manager", "王经理"),
        (4, "reviewer_zhao", "123456", "reviewer", "赵复核"),
    ];
    for (id, username, password, role, display_name) in &users {
        conn.execute(
            "INSERT INTO users (id, username, password, role, display_name) VALUES (?1, ?2, ?3, ?4, ?5)",
            params![id, username, password, role, display_name],
        )?;
    }

    let orders = [
        // po-001: 待签收 + 证据齐全 → 客服可补正，调度可处理
        ("po-001", "BJ-2026-0601", "月底备件申请-北京朝阳区空调维修", "待签收", 1,
         "李调度", "张客服", "urgent", "high",
         "王先生", "北京市朝阳区建国路88号", "格力KFR-35GW", "压缩机", 1,
         "客户报修空调不制冷，检测需更换压缩机", "2026-06-17T09:00:00Z"),
        // po-002: 异常回传 + 只有1份证据 → 复核必失败（证据不足）
        ("po-002", "BJ-2026-0602", "月底备件申请-上海浦东冰箱维修", "异常回传", 2,
         "王经理", "李调度", "normal", "normal",
         "李女士", "上海市浦东新区陆家嘴环路1000号", "海尔BCD-458", "主控板", 1,
         "冰箱无法启动，疑似主控板故障，需进一步确认", "2026-06-16T14:30:00Z"),
        // po-003: 签收完成 + 3份证据齐全 → 已走完完整流程
        ("po-003", "BJ-2026-0603", "月底备件申请-广州天河洗衣机维修", "签收完成", 4,
         "赵复核", "张客服", "low", "low",
         "陈先生", "广州市天河区珠江新城", "小天鹅TG100", "排水泵", 2,
         "洗衣机排水异常，已确认更换排水泵", "2026-06-15T10:00:00Z"),
        // po-004: 待签收 + critical 紧急
        ("po-004", "BJ-2026-0604", "月底备件申请-深圳南山热水器维修", "待签收", 1,
         "李调度", "张客服", "urgent", "critical",
         "刘女士", "深圳市南山区科技园", "万和JSQ30", "点火器", 1,
         "热水器无法点火，客户急等使用", "2026-06-17T11:00:00Z"),
        // po-005: 异常回传 + 2份证据齐全 → 经理可复核通过 或 退回补正（演示用）
        ("po-005", "BJ-2026-0605", "月底备件申请-杭州西湖油烟机维修", "异常回传", 2,
         "王经理", "李调度", "normal", "high",
         "周先生", "杭州市西湖区文三路", "方太CXW-200", "电机", 1,
         "油烟机噪音大，振动异常，电机故障需复核确认", "2026-06-17T08:00:00Z"),
        // po-006: 待签收 + 普通
        ("po-006", "BJ-2026-0606", "月底备件申请-成都武侯燃气灶维修", "待签收", 1,
         "李调度", "张客服", "normal", "normal",
         "吴女士", "成都市武侯区人民南路", "老板JZT-7B13", "电磁阀", 1,
         "燃气灶打不着火，更换电磁阀", "2026-06-18T09:00:00Z"),
        // po-007: 签收完成
        ("po-007", "BJ-2026-0607", "月底备件申请-武汉江汉微波炉维修", "签收完成", 4,
         "赵复核", "张客服", "low", "low",
         "郑先生", "武汉市江汉区解放大道", "美的M1-L213B", "磁控管", 1,
         "微波炉不加热，已更换磁控管完成", "2026-06-14T15:00:00Z"),
        // po-008: 待签收 + 高
        ("po-008", "BJ-2026-0608", "月底备件申请-南京鼓楼电视机维修", "待签收", 1,
         "李调度", "张客服", "urgent", "high",
         "冯女士", "南京市鼓楼区中山路", "海信HZ55E52A", "电源板", 1,
         "电视机无法开机，急等维修", "2026-06-17T16:00:00Z"),
    ];

    let base_time = "2026-06-17T08:00:00Z";
    for (id, order_no, title, status, version, handler, owner, priority, warning_level,
         customer, address, device, parts, qty, note, deadline) in &orders
    {
        conn.execute(
            "INSERT INTO parts_orders (id, order_no, title, description, status,
                current_handler, owner, version, priority, warning_level, deadline,
                created_at, updated_at, customer_name, service_address, device_model,
                parts_name, parts_quantity, repair_note)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?12, ?13, ?14, ?15, ?16, ?17, ?18)",
            params![
                id, order_no, title, note, status,
                handler, owner, version, priority, warning_level, deadline,
                base_time, customer, address, device, parts, qty, note
            ],
        )?;
    }

    // 按单据插入审计轨迹，模拟真实流转
    // po-001: 待签收 → 只有创建记录
    conn.execute(
        "INSERT INTO audit_trail (parts_order_id, action, from_status, to_status,
            operator, operator_role, remark, version, created_at)
         VALUES (?1, '创建', NULL, '待签收', ?2, 'customer_service', '客服创建备件申请单', 1, ?3)",
        params!["po-001", "张客服", base_time],
    )?;

    // po-002: 待签收(v1) → 调度处理 → 异常回传(v2)
    conn.execute(
        "INSERT INTO audit_trail (parts_order_id, action, from_status, to_status,
            operator, operator_role, remark, version, created_at) VALUES
         ('po-002', '创建', NULL, '待签收', '张客服', 'customer_service', '客服创建备件申请单', 1, ?1),
         ('po-002', '调度处理完成转复核', '待签收', '异常回传', '李调度', 'dispatcher', '现场检测主控板故障，缺少出库单，待经理复核', 2, ?1)",
        params![base_time],
    )?;

    // po-003: 待签收(v1) → 调度处理 → 异常回传(v2) → 复核通过 → 签收完成(v4)
    conn.execute(
        "INSERT INTO audit_trail (parts_order_id, action, from_status, to_status,
            operator, operator_role, remark, version, created_at) VALUES
         ('po-003', '创建', NULL, '待签收', '张客服', 'customer_service', '客服创建备件申请单', 1, ?1),
         ('po-003', '调度处理完成转复核', '待签收', '异常回传', '李调度', 'dispatcher', '已完成排水泵更换，附核销单', 2, ?1),
         ('po-003', '【经理复核】复核通过', '异常回传', '签收完成', '王经理', 'service_manager', '证据齐全，同意签收完成', 3, ?1),
         ('po-003', '补正更新', '签收完成', '签收完成', '赵复核', 'reviewer', '复核员补充最终归档备注', 4, ?1)",
        params![base_time],
    )?;

    // po-004: 待签收
    conn.execute(
        "INSERT INTO audit_trail (parts_order_id, action, from_status, to_status,
            operator, operator_role, remark, version, created_at)
         VALUES ('po-004', '创建', NULL, '待签收', '张客服', 'customer_service', '紧急备件申请，客户家中有老人需用热水', 1, ?1)",
        params![base_time],
    )?;

    // po-005: 待签收(v1) → 调度处理 → 异常回传(v2)，证据齐全可复核
    conn.execute(
        "INSERT INTO audit_trail (parts_order_id, action, from_status, to_status,
            operator, operator_role, remark, version, created_at) VALUES
         ('po-005', '创建', NULL, '待签收', '张客服', 'customer_service', '客服创建备件申请单', 1, ?1),
         ('po-005', '调度处理完成转复核', '待签收', '异常回传', '李调度', 'dispatcher', '已拆检确认电机线圈磨损，附照片', 2, ?1)",
        params![base_time],
    )?;

    // po-006: 待签收
    conn.execute(
        "INSERT INTO audit_trail (parts_order_id, action, from_status, to_status,
            operator, operator_role, remark, version, created_at)
         VALUES ('po-006', '创建', NULL, '待签收', '张客服', 'customer_service', '客服创建备件申请单', 1, ?1)",
        params![base_time],
    )?;

    // po-007: 完整闭环
    conn.execute(
        "INSERT INTO audit_trail (parts_order_id, action, from_status, to_status,
            operator, operator_role, remark, version, created_at) VALUES
         ('po-007', '创建', NULL, '待签收', '张客服', 'customer_service', '客服创建备件申请单', 1, ?1),
         ('po-007', '调度处理完成转复核', '待签收', '异常回传', '李调度', 'dispatcher', '磁控管更换完毕，附3份材料', 2, ?1),
         ('po-007', '【经理复核】复核通过', '异常回传', '签收完成', '王经理', 'service_manager', '月底正常归档', 3, ?1),
         ('po-007', '补正更新', '签收完成', '签收完成', '赵复核', 'reviewer', '最终复核，确认无误', 4, ?1)",
        params![base_time],
    )?;

    // po-008: 待签收
    conn.execute(
        "INSERT INTO audit_trail (parts_order_id, action, from_status, to_status,
            operator, operator_role, remark, version, created_at)
         VALUES ('po-008', '创建', NULL, '待签收', '张客服', 'customer_service', '高优先级月底紧急处理', 1, ?1)",
        params![base_time],
    )?;

    let evidences = [
        // po-001: 待签收 - 2份证据 → 齐全
        ("po-001", "parts_application", "备件申请单", "客户签字确认的备件申请单扫描件", "/uploads/po001-apply.pdf", "张客服"),
        ("po-001", "warehouse_outbound", "仓库出库单", "仓库压缩机出库记录", "/uploads/po001-outbound.pdf", "李调度"),
        // po-002: 异常回传 - 仅1份证据 → 证据不足，复核必失败
        ("po-002", "parts_application", "备件申请单", "备件申请单原件", "/uploads/po002-apply.pdf", "张客服"),
        // po-003: 签收完成 - 3份齐全
        ("po-003", "parts_application", "备件申请单", "洗衣机备件申请单", "/uploads/po003-apply.pdf", "张客服"),
        ("po-003", "warehouse_outbound", "仓库出库单", "排水泵出库记录", "/uploads/po003-outbound.pdf", "李调度"),
        ("po-003", "usage_verification", "使用核销单", "维修完成核销记录，附客户签收单", "/uploads/po003-verify.pdf", "赵复核"),
        // po-004: 待签收 - 1份
        ("po-004", "parts_application", "备件申请单（紧急）", "热水器紧急备件申请，标注客户家中有老人", "/uploads/po004-apply.pdf", "张客服"),
        // po-005: 异常回传 - 2份齐全 → 经理可复核通过 或 退回补正（演示用）
        ("po-005", "parts_application", "备件申请单", "油烟机备件申请", "/uploads/po005-apply.pdf", "张客服"),
        ("po-005", "repair_photo", "故障现场照片", "油烟机电机磨损照片×3张，附维修现场视频截图", "/uploads/po005-photo.jpg", "李调度"),
        // po-006: 待签收 - 1份
        ("po-006", "parts_application", "备件申请单", "燃气灶备件申请单", "/uploads/po006-apply.pdf", "张客服"),
        // po-007: 签收完成 - 3份齐全
        ("po-007", "parts_application", "备件申请单", "微波炉备件申请单", "/uploads/po007-apply.pdf", "张客服"),
        ("po-007", "warehouse_outbound", "仓库出库单", "磁控管出库记录", "/uploads/po007-outbound.pdf", "李调度"),
        ("po-007", "usage_verification", "使用核销单", "微波炉维修完成核销", "/uploads/po007-verify.pdf", "赵复核"),
        // po-008: 待签收 - 1份
        ("po-008", "parts_application", "备件申请单（高优）", "电视机紧急备件申请，月底前必须完成", "/uploads/po008-apply.pdf", "张客服"),
    ];

    for (order_id, ev_type, title, desc, url, uploader) in &evidences {
        conn.execute(
            "INSERT INTO evidence (parts_order_id, evidence_type, title, description,
                url, uploaded_by, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![order_id, ev_type, title, desc, url, uploader, base_time],
        )?;
    }

    // Seed 四类失败演示数据（带回执追溯）
    let outcomes = [
        // 1. 旧版本冲突：po-001 王经理(越权) 尝试用旧版本 v0 复核 → 实际还在待签收，李调度是当前处理人
        ("po-001", "BJ-2026-0601", "batch:approve", false, Some("version_conflict"),
         Some("旧版本冲突：当前版本 v1，您提交 v0"), "王经理", "service_manager", Some(0), Some(1), None, Some("batch-demo-1"), "2026-06-17T08:10:00Z"),
        // 2. 越权操作：po-002 李调度尝试复核自己的异常回传单（越权）
        ("po-002", "BJ-2026-0602", "status:approve", false, Some("permission_denied"),
         Some("越权操作：只有服务经理/复核员可以执行复核通过操作"), "李调度", "dispatcher", Some(2), Some(2), None, None, "2026-06-17T08:15:00Z"),
        // 3. 证据不足：po-002 经理复核时只有 1 份证据，未达到 2 份
        ("po-002", "BJ-2026-0602", "status:approve", false, Some("evidence_insufficient"),
         Some("证据不足：需要至少 2 份证据（当前 1 份）"), "王经理", "service_manager", Some(2), Some(2), None, None, "2026-06-17T08:20:00Z"),
        // 4. 状态冲突：po-003 已签收完成，张客服尝试补正
        ("po-003", "BJ-2026-0603", "correct", false, Some("status_conflict"),
         Some("状态冲突：只有「待签收」状态的申请单可以补正，当前状态是 [签收完成]"), "张客服", "customer_service", Some(4), Some(4), None, None, "2026-06-17T08:25:00Z"),
        // 5. 批量混合样例 - 成功
        ("po-003", "BJ-2026-0603", "batch:complete_review", true, None, None,
         "王经理", "service_manager", Some(3), Some(3), Some(4), Some("batch-demo-2"), "2026-06-17T08:05:00Z"),
        // 6. 补正失败（非客服尝试）
        ("po-006", "BJ-2026-0606", "correct", false, Some("permission_denied"),
         Some("越权操作：只有客服专员可以补正申请单，您的角色是 [dispatcher]"), "李调度", "dispatcher", Some(1), Some(1), None, None, "2026-06-17T08:30:00Z"),
    ];

    for (order_id, order_no, op_type, success, reason_code, reason, operator, op_role, v_sub, v_cur, audit_id, batch_id, ctime) in &outcomes {
        conn.execute(
            "INSERT INTO operation_outcomes (parts_order_id, order_no, operation_type, success,
                reason_code, reason, operator, operator_role, version_submitted, version_current,
                audit_trail_id, batch_id, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)",
            params![
                order_id, order_no, op_type, if *success { 1 } else { 0 },
                reason_code, reason, operator, op_role, v_sub, v_cur, audit_id, batch_id, ctime
            ],
        )?;
    }

    Ok(())
}

#[allow(dead_code)]
pub fn insert_outcome(
    conn: &Connection,
    parts_order_id: &str,
    order_no: Option<&str>,
    operation_type: &str,
    success: bool,
    reason_code: Option<&str>,
    reason: Option<&str>,
    operator: &str,
    operator_role: &str,
    version_submitted: Option<i64>,
    version_current: Option<i64>,
    audit_trail_id: Option<i64>,
    batch_id: Option<&str>,
    created_at: &str,
) -> Result<i64, Box<dyn std::error::Error>> {
    conn.execute(
        "INSERT INTO operation_outcomes (parts_order_id, order_no, operation_type, success,
            reason_code, reason, operator, operator_role, version_submitted, version_current,
            audit_trail_id, batch_id, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)",
        params![
            parts_order_id, order_no, operation_type, if success { 1 } else { 0 },
            reason_code, reason, operator, operator_role, version_submitted, version_current,
            audit_trail_id, batch_id, created_at
        ],
    )?;
    Ok(conn.last_insert_rowid())
}

use crate::models::User;
use crate::models::LatestOutcomeSummary;

pub fn get_latest_outcome_summaries(
    conn: &Connection,
    ids: &[String],
    user: Option<&User>,
) -> Result<Vec<LatestOutcomeSummary>, rusqlite::Error> {
    if ids.is_empty() {
        return Ok(vec![]);
    }

    let mut result = Vec::new();
    for id in ids {
        let mut agg_params: Vec<Box<dyn rusqlite::ToSql>> = vec![Box::new(id.clone())];
        let rf = match user {
            Some(u) if u.role == "service_manager" || u.role == "reviewer" => "".to_string(),
            Some(u) => {
                agg_params.push(Box::new(u.role.clone()));
                agg_params.push(Box::new(u.display_name.clone()));
                " AND (operator_role = ?2 OR operator = ?3)".to_string()
            }
            None => "".to_string(),
        };
        let agg_sql = format!(
            "SELECT COUNT(*), COALESCE(SUM(CASE WHEN success=1 THEN 1 ELSE 0 END),0),
                    COALESCE(SUM(CASE WHEN success=0 THEN 1 ELSE 0 END),0),
                    MAX(CASE WHEN success=1 THEN created_at ELSE NULL END)
             FROM operation_outcomes WHERE parts_order_id = ?1{}",
            rf
        );
        let (total, success, failure, latest_success): (i64, i64, i64, Option<String>) =
            conn.query_row(&agg_sql, rusqlite::params_from_iter(agg_params.iter().map(|p| &**p)),
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3).ok())))
            .unwrap_or((0, 0, 0, None));

        let mut fail_params: Vec<Box<dyn rusqlite::ToSql>> = vec![Box::new(id.clone())];
        let rf2 = match user {
            Some(u) if u.role == "service_manager" || u.role == "reviewer" => "".to_string(),
            Some(u) => {
                fail_params.push(Box::new(u.role.clone()));
                fail_params.push(Box::new(u.display_name.clone()));
                " AND (operator_role = ?2 OR operator = ?3)".to_string()
            }
            None => "".to_string(),
        };
        let fail_sql = format!(
            "SELECT reason_code, reason, created_at, operator, operation_type, batch_id, order_no
             FROM operation_outcomes WHERE parts_order_id = ?1 AND success = 0{}
             ORDER BY created_at DESC, id DESC LIMIT 1",
            rf2
        );
        let fail_row: Result<(Option<String>, Option<String>, Option<String>, Option<String>, Option<String>, Option<String>, Option<String>), _> =
            conn.query_row(&fail_sql, rusqlite::params_from_iter(fail_params.iter().map(|p| &**p)),
                |r| Ok((r.get(0).ok(), r.get(1).ok(), r.get(2).ok(), r.get(3).ok(), r.get(4).ok(), r.get(5).ok(), r.get(6).ok())));
        let (fail_code, fail_reason, fail_at, fail_op, fail_optype, fail_batch, order_no) =
            fail_row.unwrap_or((None, None, None, None, None, None, None));

        result.push(LatestOutcomeSummary {
            parts_order_id: id.clone(),
            order_no,
            last_failure_code: fail_code,
            last_failure_reason: fail_reason,
            last_failure_at: fail_at,
            last_failure_operator: fail_op,
            last_failure_operation: fail_optype,
            last_batch_id: fail_batch,
            latest_success_at: latest_success,
            total_count: total,
            success_count: success,
            failure_count: failure,
        });
    }

    Ok(result)
}

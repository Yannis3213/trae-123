use chrono::{Duration, Utc};
use rusqlite::Connection;
use serde_json::json;
use uuid::Uuid;

use crate::db::{
    get_all_users, insert_audit, insert_batch_import, insert_batch_item, insert_ticket, insert_user,
};
use crate::models::{AuditTrail, BatchImport, BatchImportItem, ServiceTicket, User};

fn days_ago(n: i64) -> String {
    (Utc::now() - Duration::days(n)).to_rfc3339()
}

fn days_from_now(n: i64) -> String {
    (Utc::now() + Duration::days(n)).to_rfc3339()
}

pub fn seed_data(conn: &Connection) -> anyhow::Result<()> {
    let existing_users = get_all_users(conn)?;
    if !existing_users.is_empty() {
        return Ok(());
    }

    let consultant = User::new("consultant", "123456", "consultant", "张伟");
    let leader = User::new("leader", "123456", "leader", "李娜");
    let admin = User::new("admin", "123456", "admin", "王强");

    insert_user(conn, &consultant)?;
    insert_user(conn, &leader)?;
    insert_user(conn, &admin)?;

    let now = Utc::now().to_rfc3339();

    // SC001 - 顺利场景（archived）
    let sc001 = ServiceTicket {
        id: Uuid::new_v4().to_string(),
        ticket_no: "SC001".to_string(),
        customer_name: "北京科技有限公司".to_string(),
        customer_contact: "张经理 13800138001".to_string(),
        service_type: "系统部署".to_string(),
        priority: "high".to_string(),
        description: "完成客户ERP系统的部署与配置，包括数据库、应用服务器及客户端安装调试。".to_string(),
        status: "archived".to_string(),
        evidence: Some("部署截图及验收报告已上传，客户签字确认。".to_string()),
        exception_reason: None,
        assigned_to: Some(consultant.id.clone()),
        created_by: Some(admin.id.clone()),
        reviewed_by: Some(leader.id.clone()),
        registered_at: days_ago(10),
        processed_at: Some(days_ago(8)),
        verified_at: Some(days_ago(5)),
        archived_at: Some(days_ago(3)),
        due_at: days_ago(2),
        retry_count: 0,
        last_retry_at: None,
    };
    insert_ticket(conn, &sc001)?;

    insert_audit(
        conn,
        &AuditTrail::new(
            &sc001.id,
            "register",
            None,
            Some("registered"),
            Some(&admin.id),
            &admin.display_name,
            Some("创建工单 SC001"),
            None,
        ),
    )?;
    insert_audit(
        conn,
        &AuditTrail::new(
            &sc001.id,
            "process",
            Some("registered"),
            Some("processing"),
            Some(&consultant.id),
            &consultant.display_name,
            Some("开始办理部署工作"),
            Some("已分配服务器资源，开始环境准备"),
        ),
    )?;
    insert_audit(
        conn,
        &AuditTrail::new(
            &sc001.id,
            "verify",
            Some("processing"),
            Some("verified"),
            Some(&leader.id),
            &leader.display_name,
            Some("核验通过，部署符合规范"),
            None,
        ),
    )?;
    insert_audit(
        conn,
        &AuditTrail::new(
            &sc001.id,
            "archive",
            Some("verified"),
            Some("archived"),
            Some(&leader.id),
            &leader.display_name,
            Some("工单完成，归档结案"),
            None,
        ),
    )?;

    // SC002 - 缺料场景（processing）
    let sc002 = ServiceTicket {
        id: Uuid::new_v4().to_string(),
        ticket_no: "SC002".to_string(),
        customer_name: "上海贸易集团".to_string(),
        customer_contact: "李总 13900139002".to_string(),
        service_type: "硬件安装".to_string(),
        priority: "urgent".to_string(),
        description: "为客户新办公区安装网络设备及服务器机柜，共计20台设备。".to_string(),
        status: "processing".to_string(),
        evidence: Some("现场照片已上传，已完成10台设备安装。".to_string()),
        exception_reason: Some("客户物料缺失，剩余10台设备待客户采购到货后继续安装。".to_string()),
        assigned_to: Some(consultant.id.clone()),
        created_by: Some(admin.id.clone()),
        reviewed_by: None,
        registered_at: days_ago(5),
        processed_at: Some(days_ago(3)),
        verified_at: None,
        archived_at: None,
        due_at: days_from_now(2),
        retry_count: 0,
        last_retry_at: None,
    };
    insert_ticket(conn, &sc002)?;

    insert_audit(
        conn,
        &AuditTrail::new(
            &sc002.id,
            "register",
            None,
            Some("registered"),
            Some(&admin.id),
            &admin.display_name,
            Some("创建工单 SC002"),
            None,
        ),
    )?;
    insert_audit(
        conn,
        &AuditTrail::new(
            &sc002.id,
            "process",
            Some("registered"),
            Some("processing"),
            Some(&consultant.id),
            &consultant.display_name,
            Some("现场开始安装，发现客户物料缺失"),
            Some("已完成部分安装"),
        ),
    )?;

    // SC003 - 超时场景（returned）
    let sc003 = ServiceTicket {
        id: Uuid::new_v4().to_string(),
        ticket_no: "SC003".to_string(),
        customer_name: "广州制造股份".to_string(),
        customer_contact: "王工 13700137003".to_string(),
        service_type: "数据迁移".to_string(),
        priority: "medium".to_string(),
        description: "将客户旧系统数据迁移至新平台，包括5年历史数据。".to_string(),
        status: "returned".to_string(),
        evidence: Some("数据迁移脚本及日志已提交。".to_string()),
        exception_reason: Some(
            "迁移后部分数据校验不通过，且已超过截止时间，退回补正。需重新校验并补充缺失字段。"
                .to_string(),
        ),
        assigned_to: Some(consultant.id.clone()),
        created_by: Some(admin.id.clone()),
        reviewed_by: Some(leader.id.clone()),
        registered_at: days_ago(15),
        processed_at: Some(days_ago(10)),
        verified_at: None,
        archived_at: None,
        due_at: days_ago(1),
        retry_count: 1,
        last_retry_at: Some(days_ago(1)),
    };
    insert_ticket(conn, &sc003)?;

    insert_audit(
        conn,
        &AuditTrail::new(
            &sc003.id,
            "register",
            None,
            Some("registered"),
            Some(&admin.id),
            &admin.display_name,
            Some("创建工单 SC003"),
            None,
        ),
    )?;
    insert_audit(
        conn,
        &AuditTrail::new(
            &sc003.id,
            "process",
            Some("registered"),
            Some("processing"),
            Some(&consultant.id),
            &consultant.display_name,
            Some("数据迁移工作已完成，提交核验"),
            Some("迁移脚本执行完成"),
        ),
    )?;
    insert_audit(
        conn,
        &AuditTrail::new(
            &sc003.id,
            "return",
            Some("processing"),
            Some("returned"),
            Some(&leader.id),
            &leader.display_name,
            Some("核验不通过，数据校验有问题且超时"),
            None,
        ),
    )?;

    // SC004 - 退回补正场景（registered）
    let sc004 = ServiceTicket {
        id: Uuid::new_v4().to_string(),
        ticket_no: "SC004".to_string(),
        customer_name: "深圳金融科技".to_string(),
        customer_contact: "陈总监 13600136004".to_string(),
        service_type: "安全审计".to_string(),
        priority: "high".to_string(),
        description: "进行年度系统安全审计，出具完整审计报告及整改建议。".to_string(),
        status: "registered".to_string(),
        evidence: None,
        exception_reason: None,
        assigned_to: Some(consultant.id.clone()),
        created_by: Some(admin.id.clone()),
        reviewed_by: Some(leader.id.clone()),
        registered_at: days_ago(2),
        processed_at: None,
        verified_at: None,
        archived_at: None,
        due_at: days_from_now(7),
        retry_count: 1,
        last_retry_at: Some(days_ago(2)),
    };
    insert_ticket(conn, &sc004)?;

    insert_audit(
        conn,
        &AuditTrail::new(
            &sc004.id,
            "register",
            None,
            Some("registered"),
            Some(&admin.id),
            &admin.display_name,
            Some("创建工单 SC004"),
            None,
        ),
    )?;
    insert_audit(
        conn,
        &AuditTrail::new(
            &sc004.id,
            "process",
            Some("registered"),
            Some("processing"),
            Some(&consultant.id),
            &consultant.display_name,
            Some("提交审计初稿"),
            Some("初稿已完成"),
        ),
    )?;
    insert_audit(
        conn,
        &AuditTrail::new(
            &sc004.id,
            "return",
            Some("processing"),
            Some("returned"),
            Some(&leader.id),
            &leader.display_name,
            Some("报告缺少渗透测试章节，退回补正"),
            None,
        ),
    )?;
    insert_audit(
        conn,
        &AuditTrail::new(
            &sc004.id,
            "correct",
            Some("returned"),
            Some("registered"),
            Some(&consultant.id),
            &consultant.display_name,
            Some("已补充渗透测试章节内容，重新提交"),
            None,
        ),
    )?;

    // SC005 - 状态冲突场景（conflict）
    let sc005 = ServiceTicket {
        id: Uuid::new_v4().to_string(),
        ticket_no: "SC005".to_string(),
        customer_name: "成都软件开发公司".to_string(),
        customer_contact: "刘经理 13500135005".to_string(),
        service_type: "系统升级".to_string(),
        priority: "medium".to_string(),
        description: "客户系统从V2.0升级至V3.0，含数据库升级和功能迁移。".to_string(),
        status: "conflict".to_string(),
        evidence: None,
        exception_reason: Some("批量导入时发现工单号SC005已存在，产生冲突。".to_string()),
        assigned_to: Some(consultant.id.clone()),
        created_by: Some(admin.id.clone()),
        reviewed_by: None,
        registered_at: days_ago(6),
        processed_at: None,
        verified_at: None,
        archived_at: None,
        due_at: days_from_now(4),
        retry_count: 0,
        last_retry_at: None,
    };
    insert_ticket(conn, &sc005)?;

    insert_audit(
        conn,
        &AuditTrail::new(
            &sc005.id,
            "register",
            None,
            Some("registered"),
            Some(&admin.id),
            &admin.display_name,
            Some("创建工单 SC005"),
            None,
        ),
    )?;
    insert_audit(
        conn,
        &AuditTrail::new(
            &sc005.id,
            "conflict",
            Some("registered"),
            Some("conflict"),
            Some(&admin.id),
            &admin.display_name,
            Some("批量导入冲突：工单号已存在"),
            None,
        ),
    )?;

    // 批量导入演示记录
    let batch = BatchImport {
        id: Uuid::new_v4().to_string(),
        batch_no: "BATCH202401001".to_string(),
        file_name: "tickets_import_20240115.xlsx".to_string(),
        total_count: 5,
        success_count: 2,
        new_count: 2,
        overwrite_count: 1,
        conflict_count: 1,
        fail_count: 1,
        status: "partial".to_string(),
        imported_by: Some(admin.id.clone()),
        imported_at: days_ago(1),
        error_log: Some("部分行处理失败，详见失败项。".to_string()),
    };
    insert_batch_import(conn, &batch)?;

    // Item 1: new 成功
    let raw1 = json!({
        "ticket_no": "SC006",
        "customer_name": "武汉物流公司",
        "customer_contact": "赵经理 13400134006",
        "service_type": "网络维护",
        "priority": "low",
        "description": "季度网络设备巡检与维护。",
        "due_at": days_from_now(10),
        "assigned_to": consultant.id.clone(),
        "overwrite": false
    })
    .to_string();
    let item1 = BatchImportItem {
        id: Uuid::new_v4().to_string(),
        batch_id: batch.id.clone(),
        ticket_no: "SC006".to_string(),
        row_index: 1,
        action: "new".to_string(),
        status: "success".to_string(),
        ticket_id: None,
        error_message: None,
        retry_count: 0,
        last_retry_at: None,
        raw_data: raw1,
        created_at: days_ago(1),
    };
    insert_batch_item(conn, &item1)?;

    let sc006 = ServiceTicket {
        id: Uuid::new_v4().to_string(),
        ticket_no: "SC006".to_string(),
        customer_name: "武汉物流公司".to_string(),
        customer_contact: "赵经理 13400134006".to_string(),
        service_type: "网络维护".to_string(),
        priority: "low".to_string(),
        description: "季度网络设备巡检与维护。".to_string(),
        status: "registered".to_string(),
        evidence: None,
        exception_reason: None,
        assigned_to: Some(consultant.id.clone()),
        created_by: Some(admin.id.clone()),
        reviewed_by: None,
        registered_at: days_ago(1),
        processed_at: None,
        verified_at: None,
        archived_at: None,
        due_at: days_from_now(10),
        retry_count: 0,
        last_retry_at: None,
    };
    insert_ticket(conn, &sc006)?;
    insert_audit(
        conn,
        &AuditTrail::new(
            &sc006.id,
            "import",
            None,
            Some("registered"),
            Some(&admin.id),
            &admin.display_name,
            Some(&format!("批量导入创建工单（SC006），指派给{}", consultant.display_name)),
            None,
        ),
    )?;

    // Item 2: new 成功
    let raw2 = json!({
        "ticket_no": "SC007",
        "customer_name": "南京教育集团",
        "customer_contact": "孙老师 13300133007",
        "service_type": "培训服务",
        "priority": "medium",
        "description": "为学校教师提供系统使用培训。",
        "due_at": days_from_now(5),
        "assigned_to": consultant.id.clone(),
        "overwrite": false
    })
    .to_string();
    let item2 = BatchImportItem {
        id: Uuid::new_v4().to_string(),
        batch_id: batch.id.clone(),
        ticket_no: "SC007".to_string(),
        row_index: 2,
        action: "new".to_string(),
        status: "success".to_string(),
        ticket_id: None,
        error_message: None,
        retry_count: 0,
        last_retry_at: None,
        raw_data: raw2,
        created_at: days_ago(1),
    };
    insert_batch_item(conn, &item2)?;

    let sc007 = ServiceTicket {
        id: Uuid::new_v4().to_string(),
        ticket_no: "SC007".to_string(),
        customer_name: "南京教育集团".to_string(),
        customer_contact: "孙老师 13300133007".to_string(),
        service_type: "培训服务".to_string(),
        priority: "medium".to_string(),
        description: "为学校教师提供系统使用培训。".to_string(),
        status: "registered".to_string(),
        evidence: None,
        exception_reason: None,
        assigned_to: Some(consultant.id.clone()),
        created_by: Some(admin.id.clone()),
        reviewed_by: None,
        registered_at: days_ago(1),
        processed_at: None,
        verified_at: None,
        archived_at: None,
        due_at: days_from_now(5),
        retry_count: 0,
        last_retry_at: None,
    };
    insert_ticket(conn, &sc007)?;
    insert_audit(
        conn,
        &AuditTrail::new(
            &sc007.id,
            "import",
            None,
            Some("registered"),
            Some(&admin.id),
            &admin.display_name,
            Some(&format!("批量导入创建工单（SC007），指派给{}", consultant.display_name)),
            None,
        ),
    )?;

    // Item 3: overwrite
    let raw3 = json!({
        "ticket_no": "SC001",
        "customer_name": "北京科技有限公司",
        "customer_contact": "张经理 13800138001",
        "service_type": "系统部署（升级）",
        "priority": "high",
        "description": "完成客户ERP系统的部署与配置（更新版）。",
        "due_at": days_from_now(15),
        "assigned_to": consultant.id.clone(),
        "overwrite": true
    })
    .to_string();
    let item3 = BatchImportItem {
        id: Uuid::new_v4().to_string(),
        batch_id: batch.id.clone(),
        ticket_no: "SC001".to_string(),
        row_index: 3,
        action: "overwrite".to_string(),
        status: "success".to_string(),
        ticket_id: Some(sc001.id.clone()),
        error_message: None,
        retry_count: 0,
        last_retry_at: None,
        raw_data: raw3,
        created_at: days_ago(1),
    };
    insert_batch_item(conn, &item3)?;

    conn.execute(
        "UPDATE service_tickets SET customer_name = ?1, customer_contact = ?2,
         service_type = ?3, priority = ?4, description = ?5, due_at = ?6,
         assigned_to = ?7, status = ?8 WHERE id = ?9",
        rusqlite::params![
            "北京科技有限公司（升级后）", "张经理 13800138001",
            "系统部署（升级）", "high",
            "完成客户ERP系统的部署与配置（更新版，批量导入覆盖）。",
            days_from_now(15), consultant.id, "registered", sc001.id
        ],
    )?;

    insert_audit(
        conn,
        &AuditTrail::new(
            &sc001.id,
            "import",
            Some("archived"),
            Some("registered"),
            Some(&admin.id),
            &admin.display_name,
            Some(&format!("批量导入覆盖工单（SC001），指派给{}，开启覆盖模式", consultant.display_name)),
            None,
        ),
    )?;

    // Item 4: conflict（SC002 已存在，overwrite=false）
    let raw4 = json!({
        "ticket_no": "SC002",
        "customer_name": "上海贸易集团",
        "customer_contact": "李总 13900139002",
        "service_type": "硬件安装",
        "priority": "urgent",
        "description": "办公区网络设备安装。",
        "due_at": days_from_now(3),
        "overwrite": false
    })
    .to_string();
    let item4 = BatchImportItem {
        id: Uuid::new_v4().to_string(),
        batch_id: batch.id.clone(),
        ticket_no: "SC002".to_string(),
        row_index: 4,
        action: "conflict".to_string(),
        status: "failed".to_string(),
        ticket_id: Some(sc002.id.clone()),
        error_message: Some("工单号已存在且未指定覆盖".to_string()),
        retry_count: 0,
        last_retry_at: None,
        raw_data: raw4,
        created_at: days_ago(1),
    };
    insert_batch_item(conn, &item4)?;

    insert_audit(
        conn,
        &AuditTrail::new(
            &sc002.id,
            "conflict",
            Some("processing"),
            Some("conflict"),
            Some(&admin.id),
            &admin.display_name,
            Some("批量导入冲突：工单号SC002已存在，未指定覆盖"),
            None,
        ),
    )?;

    // Item 5: fail（缺少必要字段）
    let raw5 = json!({
        "ticket_no": "",
        "customer_name": "",
        "customer_contact": "",
        "service_type": "咨询服务",
        "priority": "invalid",
        "description": "",
        "due_at": "",
        "overwrite": false
    })
    .to_string();
    let item5 = BatchImportItem {
        id: Uuid::new_v4().to_string(),
        batch_id: batch.id.clone(),
        ticket_no: "".to_string(),
        row_index: 5,
        action: "fail".to_string(),
        status: "failed".to_string(),
        ticket_id: None,
        error_message: Some("工单号不能为空; 客户名称不能为空; 客户联系方式不能为空; 优先级不合法; 描述不能为空; 截止时间不能为空".to_string()),
        retry_count: 0,
        last_retry_at: None,
        raw_data: raw5,
        created_at: days_ago(1),
    };
    insert_batch_item(conn, &item5)?;

    // =========================================================================
    // BATCH-003：重试演示批次（包含 new 重试成功 / overwrite 重试成功 / conflict 再次冲突 三类场景）
    // =========================================================================
    let batch3 = BatchImport {
        id: Uuid::new_v4().to_string(),
        batch_no: "BATCH-003".to_string(),
        file_name: "retry_demo.json".to_string(),
        status: "partial".to_string(),
        total_count: 3,
        success_count: 2,
        new_count: 1,
        overwrite_count: 1,
        conflict_count: 1,
        fail_count: 0,
        imported_by: Some(admin.id.clone()),
        imported_at: days_ago(1),
        error_log: None,
    };
    insert_batch_import(conn, &batch3)?;

    // --- 场景 R1：初始 fail（字段缺失），重试成功 → retried / new ---
    let sc008_id = Uuid::new_v4().to_string();
    let raw_r1 = json!({
        "ticket_no": "SC008",
        "customer_name": "深圳新能源科技",
        "customer_contact": "张工 13700137008",
        "service_type": "系统部署",
        "priority": "high",
        "description": "新能源工厂车间MES系统部署。",
        "due_at": days_from_now(25),
        "assigned_to": consultant.id,
        "overwrite": false
    }).to_string();
    // 先 INSERT 工单（外键需要）
    conn.execute(
        "INSERT INTO service_tickets (id, ticket_no, customer_name, customer_contact, service_type, priority, description, status, assigned_to, created_by, registered_at, due_at, retry_count, last_retry_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)",
        rusqlite::params![
            sc008_id, "SC008", "深圳新能源科技", "张工 13700137008", "系统部署", "high",
            "新能源工厂车间MES系统部署。", "registered", consultant.id,
            admin.id, days_ago(1), days_from_now(25), 1, days_ago(1)
        ],
    )?;
    // 审计
    insert_audit(conn, &AuditTrail::new(
        &sc008_id, "retry", None, Some("registered"),
        Some(&admin.id), &admin.display_name,
        Some(&format!("重试批量导入创建工单（行号：0），指派给{}", consultant.display_name)),
        None,
    ))?;
    // 最后插入 batch 明细（外键约束）
    let item_r1 = BatchImportItem {
        id: Uuid::new_v4().to_string(),
        batch_id: batch3.id.clone(),
        ticket_no: "SC008".to_string(),
        row_index: 0,
        action: "new".to_string(),
        status: "retried".to_string(),
        ticket_id: Some(sc008_id.clone()),
        error_message: None,
        retry_count: 1,
        last_retry_at: Some(days_ago(1)),
        raw_data: raw_r1,
        created_at: days_ago(1),
    };
    insert_batch_item(conn, &item_r1)?;

    // --- 场景 R2：初始 conflict（SC003 已存在 overwrite=false），重试 overwrite=true → retried / overwrite ---
    let raw_r2 = json!({
        "ticket_no": "SC003",
        "customer_name": "广州金融服务中心（覆盖更新）",
        "customer_contact": "刘经理 13900139009",
        "service_type": "技术支持",
        "priority": "urgent",
        "description": "交易系统延迟问题排查与优化（重试覆盖后更新描述）。",
        "due_at": days_from_now(8),
        "assigned_to": consultant.id,
        "overwrite": true
    }).to_string();
    let item_r2 = BatchImportItem {
        id: Uuid::new_v4().to_string(),
        batch_id: batch3.id.clone(),
        ticket_no: "SC003".to_string(),
        row_index: 1,
        action: "overwrite".to_string(),
        status: "retried".to_string(),
        ticket_id: Some(sc003.id.clone()),
        error_message: None,
        retry_count: 1,
        last_retry_at: Some(days_ago(1)),
        raw_data: raw_r2,
        created_at: days_ago(1),
    };
    insert_batch_item(conn, &item_r2)?;
    // SC003 原状态 verified，覆盖后 registered
    conn.execute(
        "UPDATE service_tickets SET customer_name = ?1, customer_contact = ?2, service_type = ?3,
         priority = ?4, description = ?5, due_at = ?6, assigned_to = ?7, status = ?8,
         retry_count = ?9, last_retry_at = ?10 WHERE id = ?11",
        rusqlite::params![
            "广州金融服务中心（覆盖更新）", "刘经理 13900139009", "技术支持", "urgent",
            "交易系统延迟问题排查与优化（重试覆盖后更新描述）。", days_from_now(8), consultant.id,
            "registered", 1, days_ago(1), sc003.id
        ],
    )?;
    // 首次 conflict 审计
    insert_audit(conn, &AuditTrail::new(
        &sc003.id, "conflict", Some("verified"), Some("conflict"),
        Some(&admin.id), &admin.display_name,
        Some(&format!("批量导入冲突：工单号SC003已存在，指派给{}，未指定覆盖", consultant.display_name)),
        None,
    ))?;
    // retry 覆盖审计（conflict → registered）
    insert_audit(conn, &AuditTrail::new(
        &sc003.id, "retry", Some("conflict"), Some("registered"),
        Some(&admin.id), &admin.display_name,
        Some(&format!("重试批量导入覆盖工单（行号：1），指派给{}", consultant.display_name)),
        None,
    ))?;

    // --- 场景 R3：初始 conflict（SC004 已存在 overwrite=false），重试仍 overwrite=false → 再次 conflict / failed ---
    let raw_r3 = json!({
        "ticket_no": "SC004",
        "customer_name": "杭州医疗健康集团",
        "customer_contact": "陈总 13600136004",
        "service_type": "咨询服务",
        "priority": "medium",
        "description": "HIS系统接口改造咨询（重试后仍未指定覆盖，再次冲突）。",
        "due_at": days_from_now(6),
        "assigned_to": consultant.id,
        "overwrite": false
    }).to_string();
    let item_r3 = BatchImportItem {
        id: Uuid::new_v4().to_string(),
        batch_id: batch3.id.clone(),
        ticket_no: "SC004".to_string(),
        row_index: 2,
        action: "conflict".to_string(),
        status: "failed".to_string(),
        ticket_id: Some(sc004.id.clone()),
        error_message: Some("工单号已存在且未指定覆盖（已重试2次）".to_string()),
        retry_count: 2,
        last_retry_at: Some(days_ago(1)),
        raw_data: raw_r3,
        created_at: days_ago(1),
    };
    insert_batch_item(conn, &item_r3)?;
    // 首次冲突：returned → conflict
    insert_audit(conn, &AuditTrail::new(
        &sc004.id, "conflict", Some("returned"), Some("conflict"),
        Some(&admin.id), &admin.display_name,
        Some(&format!("批量导入冲突：工单号SC004已存在，指派给{}，未指定覆盖", consultant.display_name)),
        None,
    ))?;
    // 重试再冲突：conflict → conflict
    insert_audit(conn, &AuditTrail::new(
        &sc004.id, "conflict", Some("conflict"), Some("conflict"),
        Some(&admin.id), &admin.display_name,
        Some(&format!("重试批量导入冲突：工单号已存在（行号：2），指派给{}，未指定覆盖", consultant.display_name)),
        None,
    ))?;
    // SC004 状态保持 conflict
    conn.execute(
        "UPDATE service_tickets SET status = ?1, retry_count = ?2, last_retry_at = ?3 WHERE id = ?4",
        rusqlite::params!["conflict", 2, days_ago(1), sc004.id],
    )?;

    let _ = now;
    Ok(())
}

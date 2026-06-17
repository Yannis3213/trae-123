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

    let _ = now;
    Ok(())
}

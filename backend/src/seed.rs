use anyhow::Result;
use uuid::Uuid;
use chrono::{Duration, Utc};
use serde_json::json;

use crate::db::Database;
use crate::models::*;

pub fn seed_database(db: &Database) -> Result<()> {
    seed_users(db)?;
    seed_orders(db)?;
    seed_attachments(db)?;
    Ok(())
}

fn seed_users(db: &Database) -> Result<()> {
    let users = vec![
        User {
            id: Uuid::new_v4(),
            username: "check_in_agent".to_string(),
            role: UserRole::CheckInAgent,
            display_name: "值机员-李明".to_string(),
        },
        User {
            id: Uuid::new_v4(),
            username: "baggage_supervisor".to_string(),
            role: UserRole::BaggageSupervisor,
            display_name: "行李主管-王芳".to_string(),
        },
        User {
            id: Uuid::new_v4(),
            username: "station_manager".to_string(),
            role: UserRole::StationManager,
            display_name: "站点经理-张伟".to_string(),
        },
    ];

    for user in &users {
        db.create_user(user, "123456")?;
    }

    Ok(())
}

fn seed_orders(db: &Database) -> Result<()> {
    let now = Utc::now();

    let orders = vec![
        SpecialServiceOrder {
            id: Uuid::new_v4(),
            order_no: "SSO-2024-001".to_string(),
            passenger_name: "张三".to_string(),
            passenger_id: "110101199001011234".to_string(),
            flight_no: "CA1234".to_string(),
            flight_date: "2024-06-20".to_string(),
            service_type: ServiceType::SpecialPassenger,
            priority: Priority::High,
            deadline: now + Duration::hours(48),
            status: OrderStatus::PendingVerification,
            current_handler: "值机员-李明".to_string(),
            current_handler_role: UserRole::CheckInAgent.as_str().to_string(),
            responsible_person: "值机员-李明".to_string(),
            abnormal_tags: vec!["轮椅旅客".to_string(), "无人陪伴".to_string()],
            import_source: "批量导入-20240615批次".to_string(),
            online_data: json!({
                "passenger_name": "张三",
                "service_type": "轮椅服务",
                "wheelchair_type": "WCHR",
                "departure_airport": "PEK",
                "arrival_airport": "SHA",
                "special_meal": false
            }),
            import_data: json!({
                "passenger_name": "张三",
                "service_type": "轮椅服务",
                "wheelchair_type": "WCHC",
                "departure_airport": "PEK",
                "arrival_airport": "SHA",
                "special_meal": true,
                "meal_type": "低脂餐"
            }),
            difference_fields: vec!["wheelchair_type".to_string(), "special_meal".to_string(), "meal_type".to_string()],
            result: None,
            reject_reason: None,
            audit_remark: None,
            last_action_phase: None,
            last_action_by: None,
            last_action_at: None,
            version: 1,
            created_at: now - Duration::hours(2),
            updated_at: now - Duration::hours(2),
        },
        SpecialServiceOrder {
            id: Uuid::new_v4(),
            order_no: "SSO-2024-002".to_string(),
            passenger_name: "李四".to_string(),
            passenger_id: "310101198505055678".to_string(),
            flight_no: "MU5678".to_string(),
            flight_date: "2024-06-21".to_string(),
            service_type: ServiceType::ServiceReservation,
            priority: Priority::Medium,
            deadline: now + Duration::hours(72),
            status: OrderStatus::PendingVerification,
            current_handler: "行李主管-王芳".to_string(),
            current_handler_role: UserRole::BaggageSupervisor.as_str().to_string(),
            responsible_person: "行李主管-王芳".to_string(),
            abnormal_tags: vec!["特殊餐食".to_string()],
            import_source: "批量导入-20240615批次".to_string(),
            online_data: json!({
                "passenger_name": "李四",
                "service_type": "特殊餐食",
                "meal_type": "素食餐",
                "flight_segment": "PEK-SHA"
            }),
            import_data: json!({
                "passenger_name": "李四",
                "service_type": "特殊餐食",
                "meal_type": "素食餐",
                "flight_segment": "PEK-SHA"
            }),
            difference_fields: vec![],
            result: None,
            reject_reason: None,
            audit_remark: Some("数据已初步核对，等待主管办理".to_string()),
            last_action_phase: Some("correction".to_string()),
            last_action_by: Some("值机员-李明".to_string()),
            last_action_at: Some((now - Duration::hours(1)).to_rfc3339()),
            version: 2,
            created_at: now - Duration::hours(5),
            updated_at: now - Duration::hours(1),
        },
        SpecialServiceOrder {
            id: Uuid::new_v4(),
            order_no: "SSO-2024-003".to_string(),
            passenger_name: "王五".to_string(),
            passenger_id: "440101197803039012".to_string(),
            flight_no: "CZ3456".to_string(),
            flight_date: "2024-06-19".to_string(),
            service_type: ServiceType::ArrivalTransfer,
            priority: Priority::High,
            deadline: now + Duration::hours(12),
            status: OrderStatus::VerificationFailed,
            current_handler: "值机员-待补正".to_string(),
            current_handler_role: UserRole::CheckInAgent.as_str().to_string(),
            responsible_person: "站点经理-张伟".to_string(),
            abnormal_tags: vec!["VIP旅客".to_string(), "转机时间紧".to_string()],
            import_source: "线上申请".to_string(),
            online_data: json!({
                "passenger_name": "王五",
                "service_type": "到达接机",
                "vip_level": "金卡",
                "transfer_flight": "CZ7890",
                "transfer_airport": "CAN",
                "transfer_time": "2024-06-19 18:30"
            }),
            import_data: json!({
                "passenger_name": "王五",
                "service_type": "到达接机",
                "vip_level": "白金卡",
                "transfer_flight": "CZ7890",
                "transfer_airport": "CAN",
                "transfer_time": "2024-06-19 18:30",
                "luggage_count": 3
            }),
            difference_fields: vec!["vip_level".to_string(), "luggage_count".to_string()],
            result: None,
            reject_reason: Some("VIP等级与系统不符，请核实旅客会员等级信息".to_string()),
            audit_remark: Some("第一次核验失败，已退回补正".to_string()),
            last_action_phase: Some("reject".to_string()),
            last_action_by: Some("行李主管-王芳".to_string()),
            last_action_at: Some((now - Duration::hours(3)).to_rfc3339()),
            version: 3,
            created_at: now - Duration::days(1),
            updated_at: now - Duration::hours(3),
        },
        SpecialServiceOrder {
            id: Uuid::new_v4(),
            order_no: "SSO-2024-004".to_string(),
            passenger_name: "赵六".to_string(),
            passenger_id: "510101199212123456".to_string(),
            flight_no: "HU1111".to_string(),
            flight_date: "2024-06-18".to_string(),
            service_type: ServiceType::SpecialPassenger,
            priority: Priority::Low,
            deadline: now - Duration::hours(2),
            status: OrderStatus::VerificationCompleted,
            current_handler: "已完成".to_string(),
            current_handler_role: UserRole::StationManager.as_str().to_string(),
            responsible_person: "站点经理-张伟".to_string(),
            abnormal_tags: vec!["盲人旅客".to_string()],
            import_source: "批量导入-20240610批次".to_string(),
            online_data: json!({
                "passenger_name": "赵六",
                "service_type": "盲人陪护",
                "has_guide_dog": true,
                "guide_dog_name": "豆豆",
                "contact_person": "赵七",
                "contact_phone": "13800138000"
            }),
            import_data: json!({
                "passenger_name": "赵六",
                "service_type": "盲人陪护",
                "has_guide_dog": true,
                "guide_dog_name": "豆豆",
                "contact_person": "赵七",
                "contact_phone": "13800138000"
            }),
            difference_fields: vec![],
            result: Some("核验通过，服务已安排妥当，导盲犬证明文件齐全".to_string()),
            reject_reason: None,
            audit_remark: Some("已完成最终核验，所有信息一致".to_string()),
            last_action_phase: Some("review".to_string()),
            last_action_by: Some("站点经理-张伟".to_string()),
            last_action_at: Some((now - Duration::days(1)).to_rfc3339()),
            version: 4,
            created_at: now - Duration::days(3),
            updated_at: now - Duration::days(1),
        },
    ];

    for order in &orders {
        db.create_order(order)?;
    }

    Ok(())
}

fn seed_attachments(db: &Database) -> Result<()> {
    let orders = db.list_orders(&OrderListQuery {
        status: None,
        service_type: None,
        priority: None,
        keyword: None,
        page: Some(1),
        page_size: Some(10),
    })?;

    if orders.is_empty() {
        return Ok(());
    }

    let attachments = vec![
        (0, "轮椅服务申请单.pdf", "application/pdf", 102400, "值机员-李明"),
        (0, "旅客身份证扫描件.jpg", "image/jpeg", 204800, "值机员-李明"),
        (1, "特殊餐食确认单.pdf", "application/pdf", 51200, "值机员-李明"),
        (2, "VIP会员卡扫描件.jpg", "image/jpeg", 153600, "行李主管-王芳"),
        (2, "转机行程单.pdf", "application/pdf", 81920, "行李主管-王芳"),
        (3, "导盲犬证明.pdf", "application/pdf", 92160, "站点经理-张伟"),
        (3, "盲人证明文件.jpg", "image/jpeg", 184320, "站点经理-张伟"),
    ];

    for (order_idx, file_name, file_type, file_size, uploaded_by) in attachments {
        if order_idx < orders.len() {
            let attachment = OrderAttachment {
                id: Uuid::new_v4(),
                order_id: orders[order_idx].id,
                file_name: file_name.to_string(),
                file_type: file_type.to_string(),
                file_size,
                uploaded_by: uploaded_by.to_string(),
                uploaded_at: Utc::now() - chrono::Duration::hours(2),
            };
            db.create_attachment(&attachment)?;
        }
    }

    Ok(())
}

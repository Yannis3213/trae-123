mod handlers;
mod models;
mod repository;
mod services;

use poem::middleware::Cors;
use poem::{EndpointExt, Route};
use sqlx::SqlitePool;
use tracing_subscriber::EnvFilter;

use crate::handlers::*;
use crate::models::*;
use crate::repository::Repository;

const DB_PATH: &str = "data.db";

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    tracing_subscriber::fmt()
        .with_env_filter(EnvFilter::from_default_env().add_directive("info".parse()?))
        .init();

    if !std::path::Path::new(DB_PATH).exists() {
        if let Some(parent) = std::path::Path::new(DB_PATH).parent() {
            std::fs::create_dir_all(parent)?;
        }
    }

    let db_url = format!("sqlite:{}?mode=rwc", DB_PATH);
    let pool = SqlitePool::connect(&db_url).await?;

    init_db(&pool).await?;
    seed_data(&pool).await?;

    let cors = Cors::new()
        .allow_origin("http://localhost:3103".parse::<poem::http::HeaderValue>()?)
        .allow_methods(vec![
            poem::http::Method::GET,
            poem::http::Method::POST,
            poem::http::Method::PUT,
            poem::http::Method::DELETE,
            poem::http::Method::OPTIONS,
        ])
        .allow_headers(vec![
            "Content-Type".parse::<poem::http::header::HeaderName>()?,
            "X-Role".parse::<poem::http::header::HeaderName>()?,
            "X-User-Id".parse::<poem::http::header::HeaderName>()?,
        ]);

    let app = Route::new()
        .at("/api/replacement-orders", poem::get(list_orders).post(create_order))
        .at("/api/replacement-orders/batch-process", poem::post(batch_process))
        .at("/api/replacement-orders/import", poem::post(import_orders))
        .at("/api/replacement-orders/:id", poem::get(get_order))
        .at("/api/replacement-orders/:id/process", poem::put(process_order))
        .at("/api/replacement-orders/:id/attachments", poem::get(get_attachments).post(add_attachment))
        .at("/api/import/:batchId", poem::get(get_import_batch))
        .at("/api/audit-trail", poem::get(get_audit_trail))
        .with(cors)
        .data(pool);

    tracing::info!("Server starting on http://0.0.0.0:8103");
    poem::Server::new(poem::listener::TcpListener::bind("0.0.0.0:8103"))
        .run(app)
        .await?;

    Ok(())
}

async fn init_db(pool: &SqlitePool) -> Result<(), sqlx::Error> {
    sqlx::query(
        "CREATE TABLE IF NOT EXISTS replacement_orders (
            id TEXT PRIMARY KEY,
            order_no TEXT UNIQUE NOT NULL,
            station_name TEXT NOT NULL,
            spare_part_name TEXT NOT NULL,
            spare_part_code TEXT NOT NULL,
            quantity INTEGER NOT NULL DEFAULT 1,
            reason TEXT NOT NULL DEFAULT '',
            related_work_order TEXT DEFAULT '',
            status TEXT NOT NULL DEFAULT 'pending_review',
            version INTEGER NOT NULL DEFAULT 1,
            current_handler TEXT NOT NULL,
            current_role TEXT NOT NULL DEFAULT 'inspector',
            is_overdue INTEGER NOT NULL DEFAULT 0,
            has_exception INTEGER NOT NULL DEFAULT 0,
            import_batch_id TEXT,
            created_by TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        )",
    )
    .execute(pool)
    .await?;

    sqlx::query(
        "CREATE TABLE IF NOT EXISTS attachments (
            id TEXT PRIMARY KEY,
            order_id TEXT NOT NULL,
            filename TEXT NOT NULL,
            file_type TEXT NOT NULL,
            file_size INTEGER NOT NULL DEFAULT 0,
            file_path TEXT NOT NULL DEFAULT '',
            is_evidence INTEGER NOT NULL DEFAULT 0,
            uploaded_by TEXT NOT NULL,
            uploaded_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (order_id) REFERENCES replacement_orders(id) ON DELETE CASCADE
        )",
    )
    .execute(pool)
    .await?;

    sqlx::query(
        "CREATE TABLE IF NOT EXISTS process_records (
            id TEXT PRIMARY KEY,
            order_id TEXT NOT NULL,
            role TEXT NOT NULL,
            handler TEXT NOT NULL,
            action TEXT NOT NULL,
            from_status TEXT NOT NULL DEFAULT '',
            to_status TEXT NOT NULL DEFAULT '',
            version_from INTEGER NOT NULL DEFAULT 0,
            version_to INTEGER NOT NULL DEFAULT 0,
            remark TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (order_id) REFERENCES replacement_orders(id) ON DELETE CASCADE
        )",
    )
    .execute(pool)
    .await?;

    sqlx::query(
        "CREATE TABLE IF NOT EXISTS audit_notes (
            id TEXT PRIMARY KEY,
            order_id TEXT NOT NULL,
            content TEXT NOT NULL,
            operator TEXT NOT NULL,
            role TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (order_id) REFERENCES replacement_orders(id) ON DELETE CASCADE
        )",
    )
    .execute(pool)
    .await?;

    sqlx::query(
        "CREATE TABLE IF NOT EXISTS exception_reasons (
            id TEXT PRIMARY KEY,
            order_id TEXT NOT NULL,
            type TEXT NOT NULL,
            description TEXT NOT NULL,
            created_by TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (order_id) REFERENCES replacement_orders(id) ON DELETE CASCADE
        )",
    )
    .execute(pool)
    .await?;

    sqlx::query(
        "CREATE TABLE IF NOT EXISTS import_batches (
            id TEXT PRIMARY KEY,
            batch_no TEXT UNIQUE NOT NULL,
            source TEXT NOT NULL DEFAULT '',
            total INTEGER NOT NULL DEFAULT 0,
            success_count INTEGER NOT NULL DEFAULT 0,
            fail_count INTEGER NOT NULL DEFAULT 0,
            conflict_count INTEGER NOT NULL DEFAULT 0,
            imported_by TEXT NOT NULL,
            imported_at TEXT NOT NULL DEFAULT (datetime('now'))
        )",
    )
    .execute(pool)
    .await?;

    sqlx::query(
        "CREATE TABLE IF NOT EXISTS import_results (
            id TEXT PRIMARY KEY,
            batch_id TEXT NOT NULL,
            row_index INTEGER NOT NULL,
            order_no TEXT NOT NULL DEFAULT '',
            success INTEGER NOT NULL DEFAULT 0,
            conflict_type TEXT,
            error TEXT,
            differences TEXT,
            FOREIGN KEY (batch_id) REFERENCES import_batches(id) ON DELETE CASCADE
        )",
    )
    .execute(pool)
    .await?;

    Ok(())
}

async fn seed_data(pool: &SqlitePool) -> Result<(), Box<dyn std::error::Error>> {
    let count: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM replacement_orders")
        .fetch_one(pool)
        .await?;

    if count.0 > 0 {
        tracing::info!("Seed data already exists, skipping");
        return Ok(());
    }

    tracing::info!("Seeding initial data...");

    let orders: Vec<(&str, &str, &str, &str, i32, &str, &str, &str, i32, &str, &str, i32, i32, Option<&str>, &str)> = vec![
        ("RO-20260601-0001", "华东光伏电站A", "逆变器IGBT模块", "INV-IGBT-001", 2, "运行中频繁跳闸", "WO-2026-001", "pending_review", 1, "engineer-001", "engineer", 0, 0, None, "inspector-001"),
        ("RO-20260601-0002", "华北风电场B", "汇流箱熔断器", "CB-FUSE-002", 5, "熔断器老化损坏", "WO-2026-002", "pending_review", 1, "engineer-001", "engineer", 0, 0, None, "inspector-001"),
        ("RO-20260602-0003", "西北光伏电站C", "组串逆变器", "STR-INV-003", 1, "逆变器效率下降", "WO-2026-003", "pending_review", 1, "engineer-001", "engineer", 0, 0, None, "inspector-001"),
        ("RO-20260602-0004", "华南光伏电站D", "MPPT控制器", "MPPT-CTR-004", 1, "MPPT跟踪异常", "WO-2026-004", "pending_review", 1, "engineer-001", "engineer", 0, 0, None, "inspector-001"),
        ("RO-20260603-0005", "华东光伏电站A", "直流断路器", "DC-BRK-005", 3, "断路器无法合闸", "WO-2026-005", "approved", 2, "manager-001", "manager", 0, 0, None, "inspector-001"),
        ("RO-20260603-0006", "华北风电场B", "防雷器", "SPD-006", 2, "防雷器指示窗变红", "WO-2026-006", "approved", 2, "manager-001", "manager", 0, 0, None, "inspector-001"),
        ("RO-20260604-0007", "西北光伏电站C", "光伏接线盒", "PV-JBOX-007", 4, "接线盒发热严重", "WO-2026-007", "approved", 2, "manager-001", "manager", 0, 0, None, "inspector-001"),
        ("RO-20260605-0008", "华南光伏电站D", "数据采集器", "DAQ-008", 1, "数据采集中断", "", "synced", 3, "manager-001", "manager", 0, 0, None, "inspector-001"),
        ("RO-20260605-0009", "华东光伏电站A", "通讯网关", "GW-009", 1, "通讯中断", "", "synced", 3, "manager-001", "manager", 0, 0, None, "inspector-001"),
        ("RO-20260606-0010", "华北风电场B", "温度传感器", "TEMP-S-010", 6, "温度监测异常", "WO-2026-010", "returned", 2, "inspector-001", "inspector", 0, 0, None, "inspector-001"),
        ("RO-20260606-0011", "西北光伏电站C", "辐射传感器", "RAD-S-011", 2, "辐射数据偏差大", "WO-2026-011", "returned", 2, "inspector-001", "inspector", 1, 0, None, "inspector-001"),
        ("RO-20260607-0012", "华南光伏电站D", "电缆接头", "CABLE-J-012", 10, "电缆接头过热", "WO-2026-012", "pending_review", 1, "engineer-001", "engineer", 0, 1, None, "inspector-001"),
    ];

    let base_date = chrono::NaiveDate::from_ymd_opt(2026, 6, 1).unwrap();

    for (i, (order_no, station, part, code, qty, reason, wo, status, ver, handler, role, overdue, exc, _batch, creator)) in orders.iter().enumerate() {
        let id = uuid::Uuid::new_v4().to_string();
        let day_offset = i as i64;
        let created = base_date + chrono::Duration::days(day_offset);
        let created_at = format!("{} 08:00:00", created.format("%Y-%m-%d"));
        let updated_at = if *ver > 1 {
            let updated = base_date + chrono::Duration::days(day_offset + 1);
            format!("{} 10:00:00", updated.format("%Y-%m-%d"))
        } else {
            created_at.clone()
        };

        sqlx::query(
            "INSERT INTO replacement_orders (id, order_no, station_name, spare_part_name, spare_part_code, quantity, reason, related_work_order, status, version, current_handler, current_role, is_overdue, has_exception, import_batch_id, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
        )
        .bind(&id)
        .bind(*order_no)
        .bind(*station)
        .bind(*part)
        .bind(*code)
        .bind(*qty)
        .bind(*reason)
        .bind(*wo)
        .bind(*status)
        .bind(*ver)
        .bind(*handler)
        .bind(*role)
        .bind(*overdue)
        .bind(*exc)
        .bind(None::<String>)
        .bind(*creator)
        .bind(&created_at)
        .bind(&updated_at)
        .execute(pool)
        .await?;

        let create_record = ProcessRecord {
            id: uuid::Uuid::new_v4().to_string(),
            order_id: id.clone(),
            role: "inspector".to_string(),
            handler: (*creator).to_string(),
            action: "create".to_string(),
            from_status: "".to_string(),
            to_status: "pending_review".to_string(),
            version_from: 0,
            version_to: 1,
            remark: "创建备件更换单".to_string(),
            created_at: created_at.clone(),
        };
        Repository::create_process_record(pool, &create_record).await?;

        let create_note = AuditNote {
            id: uuid::Uuid::new_v4().to_string(),
            order_id: id.clone(),
            content: format!("{} 创建备件更换单 {}", creator, order_no),
            operator: (*creator).to_string(),
            role: "inspector".to_string(),
            created_at: created_at.clone(),
        };
        Repository::create_audit_note(pool, &create_note).await?;

        if *status == "approved" || *status == "synced" || *status == "returned" {
            let approve_record = ProcessRecord {
                id: uuid::Uuid::new_v4().to_string(),
                order_id: id.clone(),
                role: "engineer".to_string(),
                handler: (*handler).to_string(),
                action: "approve".to_string(),
                from_status: "pending_review".to_string(),
                to_status: "approved".to_string(),
                version_from: 1,
                version_to: 2,
                remark: "审核通过".to_string(),
                created_at: updated_at.clone(),
            };
            Repository::create_process_record(pool, &approve_record).await?;

            let approve_note = AuditNote {
                id: uuid::Uuid::new_v4().to_string(),
                order_id: id.clone(),
                content: format!("{} 审批通过", handler),
                operator: (*handler).to_string(),
                role: "engineer".to_string(),
                created_at: updated_at.clone(),
            };
            Repository::create_audit_note(pool, &approve_note).await?;

            let evidence_att = Attachment {
                id: uuid::Uuid::new_v4().to_string(),
                order_id: id.clone(),
                filename: format!("现场照片_{}_1.jpg", code),
                file_type: "image/jpeg".to_string(),
                file_size: 1024000,
                file_path: format!("/uploads/{}/{}.jpg", id, uuid::Uuid::new_v4()),
                is_evidence: 1,
                uploaded_by: (*handler).to_string(),
                uploaded_at: updated_at.clone(),
            };
            Repository::create_attachment(pool, &evidence_att).await?;
        }

        if *status == "synced" {
            let sync_date = format!("{} 14:00:00", (base_date + chrono::Duration::days(day_offset as i64 + 2)).format("%Y-%m-%d"));
            let sync_record = ProcessRecord {
                id: uuid::Uuid::new_v4().to_string(),
                order_id: id.clone(),
                role: "manager".to_string(),
                handler: (*handler).to_string(),
                action: "sync".to_string(),
                from_status: "approved".to_string(),
                to_status: "synced".to_string(),
                version_from: 2,
                version_to: 3,
                remark: "已同步到ERP系统".to_string(),
                created_at: sync_date.clone(),
            };
            Repository::create_process_record(pool, &sync_record).await?;

            let sync_note = AuditNote {
                id: uuid::Uuid::new_v4().to_string(),
                order_id: id.clone(),
                content: format!("{} 同步完成", handler),
                operator: (*handler).to_string(),
                role: "manager".to_string(),
                created_at: sync_date.clone(),
            };
            Repository::create_audit_note(pool, &sync_note).await?;

            let sync_att = Attachment {
                id: uuid::Uuid::new_v4().to_string(),
                order_id: id.clone(),
                filename: format!("ERP同步凭证_{}.pdf", code),
                file_type: "application/pdf".to_string(),
                file_size: 512000,
                file_path: format!("/uploads/{}/{}.pdf", id, uuid::Uuid::new_v4()),
                is_evidence: 1,
                uploaded_by: (*handler).to_string(),
                uploaded_at: sync_date,
            };
            Repository::create_attachment(pool, &sync_att).await?;
        }

        if *status == "returned" {
            let return_record = ProcessRecord {
                id: uuid::Uuid::new_v4().to_string(),
                order_id: id.clone(),
                role: "engineer".to_string(),
                handler: "engineer-001".to_string(),
                action: "return".to_string(),
                from_status: "pending_review".to_string(),
                to_status: "returned".to_string(),
                version_from: 1,
                version_to: 2,
                remark: "信息不完整，请补充后重新提交".to_string(),
                created_at: updated_at.clone(),
            };
            Repository::create_process_record(pool, &return_record).await?;

            let return_note = AuditNote {
                id: uuid::Uuid::new_v4().to_string(),
                order_id: id.clone(),
                content: "engineer-001 退回".to_string(),
                operator: "engineer-001".to_string(),
                role: "engineer".to_string(),
                created_at: updated_at,
            };
            Repository::create_audit_note(pool, &return_note).await?;
        }

        if *exc == 1 {
            let exc_reason = ExceptionReason {
                id: uuid::Uuid::new_v4().to_string(),
                order_id: id.clone(),
                r#type: "quality_exception".to_string(),
                description: "备件到货质量不合格，需更换供应商".to_string(),
                created_by: "inspector-001".to_string(),
                created_at: created_at.clone(),
            };
            Repository::create_exception_reason(pool, &exc_reason).await?;
        }

        if i < 8 {
            let normal_att = Attachment {
                id: uuid::Uuid::new_v4().to_string(),
                order_id: id.clone(),
                filename: format!("故障记录_{}.png", code),
                file_type: "image/png".to_string(),
                file_size: 2048000,
                file_path: format!("/uploads/{}/{}.png", id, uuid::Uuid::new_v4()),
                is_evidence: 0,
                uploaded_by: (*creator).to_string(),
                uploaded_at: created_at,
            };
            Repository::create_attachment(pool, &normal_att).await?;
        }
    }

    let batch1_id = uuid::Uuid::new_v4().to_string();
    let batch1 = ImportBatch {
        id: batch1_id.clone(),
        batch_no: "IMP-20260610-0001".to_string(),
        source: "线上系统导入".to_string(),
        total: 3,
        success_count: 2,
        fail_count: 0,
        conflict_count: 1,
        imported_by: "inspector-001".to_string(),
        imported_at: "2026-06-10 09:00:00".to_string(),
    };
    Repository::create_import_batch(pool, &batch1).await?;

    let batch1_results = vec![
        ImportResult {
            id: uuid::Uuid::new_v4().to_string(),
            batch_id: batch1_id.clone(),
            row_index: 0,
            order_no: "RO-20260610-0001".to_string(),
            success: 1,
            conflict_type: None,
            error: None,
            differences: None,
        },
        ImportResult {
            id: uuid::Uuid::new_v4().to_string(),
            batch_id: batch1_id.clone(),
            row_index: 1,
            order_no: "RO-20260610-0002".to_string(),
            success: 1,
            conflict_type: None,
            error: None,
            differences: None,
        },
        ImportResult {
            id: uuid::Uuid::new_v4().to_string(),
            batch_id: batch1_id.clone(),
            row_index: 2,
            order_no: "RO-20260610-0003".to_string(),
            success: 0,
            conflict_type: Some("duplicate_backfill".to_string()),
            error: Some("Duplicate station+spare_part combination".to_string()),
            differences: None,
        },
    ];
    for r in &batch1_results {
        Repository::create_import_result(pool, r).await?;
    }

    let batch2_id = uuid::Uuid::new_v4().to_string();
    let batch2 = ImportBatch {
        id: batch2_id.clone(),
        batch_no: "IMP-20260611-0002".to_string(),
        source: "线下Excel导入".to_string(),
        total: 4,
        success_count: 2,
        fail_count: 1,
        conflict_count: 1,
        imported_by: "inspector-001".to_string(),
        imported_at: "2026-06-11 14:00:00".to_string(),
    };
    Repository::create_import_batch(pool, &batch2).await?;

    let batch2_results = vec![
        ImportResult {
            id: uuid::Uuid::new_v4().to_string(),
            batch_id: batch2_id.clone(),
            row_index: 0,
            order_no: "RO-20260611-0001".to_string(),
            success: 1,
            conflict_type: None,
            error: None,
            differences: None,
        },
        ImportResult {
            id: uuid::Uuid::new_v4().to_string(),
            batch_id: batch2_id.clone(),
            row_index: 1,
            order_no: "RO-20260611-0002".to_string(),
            success: 1,
            conflict_type: None,
            error: None,
            differences: None,
        },
        ImportResult {
            id: uuid::Uuid::new_v4().to_string(),
            batch_id: batch2_id.clone(),
            row_index: 2,
            order_no: "RO-20260611-0003".to_string(),
            success: 0,
            conflict_type: Some("online_offline_conflict".to_string()),
            error: Some("Quantity differs from existing order".to_string()),
            differences: Some("existing_quantity=2, new_quantity=5".to_string()),
        },
        ImportResult {
            id: uuid::Uuid::new_v4().to_string(),
            batch_id: batch2_id.clone(),
            row_index: 3,
            order_no: "RO-20260611-0004".to_string(),
            success: 0,
            conflict_type: Some("overwrite_request".to_string()),
            error: Some("Cannot overwrite existing order".to_string()),
            differences: None,
        },
    ];
    for r in &batch2_results {
        Repository::create_import_result(pool, r).await?;
    }

    tracing::info!("Seed data inserted successfully");
    Ok(())
}

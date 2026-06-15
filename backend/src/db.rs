use rusqlite::Connection;
use std::sync::Mutex;
use std::path::Path;

use crate::models::{Requisition, User, OperationLog};

pub struct Db(pub Mutex<Connection>);

impl Db {
    pub fn init() -> Result<Self, String> {
        let db_path = Path::new("data/requisitions.db");
        if let Some(parent) = db_path.parent() {
            std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        let conn = Connection::open(db_path).map_err(|e| e.to_string())?;
        conn.execute_batch("PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;")
            .map_err(|e| e.to_string())?;
        Ok(Db(Mutex::new(conn)))
    }

    pub fn create_tables(&self) -> Result<(), String> {
        let conn = self.0.lock().map_err(|e| e.to_string())?;
        conn.execute_batch(
            "DROP TABLE IF EXISTS operation_logs;
             DROP TABLE IF EXISTS requisitions;
             DROP TABLE IF EXISTS users;
             CREATE TABLE users (
                id TEXT PRIMARY KEY,
                username TEXT NOT NULL UNIQUE,
                password TEXT NOT NULL,
                display_name TEXT NOT NULL,
                role TEXT NOT NULL,
                store_name TEXT
            );
            CREATE TABLE requisitions (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                store_name TEXT NOT NULL,
                responsible_person TEXT NOT NULL,
                responsible_person_id TEXT NOT NULL,
                priority TEXT NOT NULL DEFAULT 'medium',
                deadline TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'draft',
                stage TEXT NOT NULL DEFAULT 'registration',
                inspection_category TEXT NOT NULL DEFAULT '',
                inspection_items TEXT NOT NULL DEFAULT '',
                rectification_items TEXT NOT NULL DEFAULT '',
                review_items TEXT NOT NULL DEFAULT '',
                evidence_urls TEXT NOT NULL DEFAULT '',
                rejection_reason TEXT,
                version INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            CREATE TABLE operation_logs (
                id TEXT PRIMARY KEY,
                requisition_id TEXT NOT NULL,
                action TEXT NOT NULL,
                operator TEXT NOT NULL,
                operator_role TEXT NOT NULL,
                detail TEXT NOT NULL DEFAULT '',
                version INTEGER,
                err_code TEXT,
                created_at TEXT NOT NULL
            );"
        ).map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn seed_data(&self) -> Result<(), String> {
        let conn = self.0.lock().map_err(|e| e.to_string())?;
        let count: i64 = conn.query_row(
            "SELECT COUNT(*) FROM users", [], |row| row.get(0)
        ).unwrap_or(0);
        if count > 0 {
            return Ok(());
        }

        let users = vec![
            User {
                id: "u001".into(),
                username: "store_manager".into(),
                password: "123456".into(),
                display_name: "张店长".into(),
                role: "store_manager".into(),
                store_name: Some("朝阳旗舰店".into()),
            },
            User {
                id: "u002".into(),
                username: "store_manager2".into(),
                password: "123456".into(),
                display_name: "李店长".into(),
                role: "store_manager".into(),
                store_name: Some("海淀万达店".into()),
            },
            User {
                id: "u003".into(),
                username: "qc_specialist".into(),
                password: "123456".into(),
                display_name: "王品控".into(),
                role: "qc_specialist".into(),
                store_name: None,
            },
            User {
                id: "u004".into(),
                username: "ops_manager".into(),
                password: "123456".into(),
                display_name: "赵营运经理".into(),
                role: "operations_manager".into(),
                store_name: None,
            },
        ];

        for u in &users {
            conn.execute(
                "INSERT INTO users (id, username, password, display_name, role, store_name) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                rusqlite::params![u.id, u.username, u.password, u.display_name, u.role, u.store_name],
            ).map_err(|e| e.to_string())?;
        }

        let now = chrono::Utc::now().naive_utc().format("%Y-%m-%dT%H:%M:%S").to_string();
        let deadline_normal = "2026-06-30T23:59:59".to_string();
        let deadline_near = "2026-06-18T23:59:59".to_string();
        let deadline_overdue = "2026-06-10T23:59:59".to_string();

        let requisitions = vec![
            Requisition {
                id: "r001".into(),
                title: "后厨卫生巡检整改".into(),
                store_name: "朝阳旗舰店".into(),
                responsible_person: "张店长".into(),
                responsible_person_id: "u001".into(),
                priority: "high".into(),
                deadline: deadline_normal.clone(),
                status: "draft".into(),
                stage: "registration".into(),
                inspection_category: "后厨卫生".into(),
                inspection_items: "灶台油污未及时清理；排烟罩滤网积油严重；下水道盖板缺失".into(),
                rectification_items: "每日营业结束后深度清洁灶台；每周清洗排烟罩滤网；申请更换下水道盖板".into(),
                review_items: "".into(),
                evidence_urls: "[]".into(),
                rejection_reason: None,
                version: 1,
                created_at: now.clone(),
                updated_at: now.clone(),
            },
            Requisition {
                id: "r002".into(),
                title: "食品安全存储巡检整改".into(),
                store_name: "朝阳旗舰店".into(),
                responsible_person: "张店长".into(),
                responsible_person_id: "u001".into(),
                priority: "high".into(),
                deadline: deadline_near.clone(),
                status: "submitted".into(),
                stage: "verification".into(),
                inspection_category: "食品安全".into(),
                inspection_items: "生熟食品混放；冰箱温度记录缺失；过期调味料未清理".into(),
                rectification_items: "严格执行生熟分区存放；每日记录冰箱温度两次；全面清查并销毁过期调味料".into(),
                review_items: "".into(),
                evidence_urls: "[\"evidence_food_safety_1.jpg\"]".into(),
                rejection_reason: None,
                version: 1,
                created_at: now.clone(),
                updated_at: now.clone(),
            },
            Requisition {
                id: "r003".into(),
                title: "前厅服务标准巡检整改".into(),
                store_name: "海淀万达店".into(),
                responsible_person: "李店长".into(),
                responsible_person_id: "u002".into(),
                priority: "medium".into(),
                deadline: deadline_overdue.clone(),
                status: "rejected".into(),
                stage: "registration".into(),
                inspection_category: "服务标准".into(),
                inspection_items: "员工未佩戴工牌；点餐系统响应缓慢；顾客投诉处理流程不规范".into(),
                rectification_items: "全员补发工牌并纳入晨检；联系IT部门检修点餐系统；修订顾客投诉SOP".into(),
                review_items: "".into(),
                evidence_urls: "[]".into(),
                rejection_reason: Some("整改措施不够具体，请补充完成时限和验收标准".into()),
                version: 2,
                created_at: now.clone(),
                updated_at: now.clone(),
            },
            Requisition {
                id: "r004".into(),
                title: "消防安全设备巡检整改".into(),
                store_name: "海淀万达店".into(),
                responsible_person: "李店长".into(),
                responsible_person_id: "u002".into(),
                priority: "critical".into(),
                deadline: deadline_normal.clone(),
                status: "verified".into(),
                stage: "archive".into(),
                inspection_category: "消防安全".into(),
                inspection_items: "灭火器过期未更换；安全出口标识灯不亮；消防通道堆放杂物".into(),
                rectification_items: "立即更换全部过期灭火器；报修安全出口标识灯；清理消防通道并设置警示线".into(),
                review_items: "整改落实到位，现场已确认".into(),
                evidence_urls: "[\"evidence_fire_1.jpg\",\"evidence_fire_2.jpg\"]".into(),
                rejection_reason: None,
                version: 1,
                created_at: now.clone(),
                updated_at: now.clone(),
            },
        ];

        for r in &requisitions {
            conn.execute(
                "INSERT INTO requisitions (id, title, store_name, responsible_person, responsible_person_id, priority, deadline, status, stage, inspection_category, inspection_items, rectification_items, review_items, evidence_urls, rejection_reason, version, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18)",
                rusqlite::params![r.id, r.title, r.store_name, r.responsible_person, r.responsible_person_id, r.priority, r.deadline, r.status, r.stage, r.inspection_category, r.inspection_items, r.rectification_items, r.review_items, r.evidence_urls, r.rejection_reason, r.version, r.created_at, r.updated_at],
            ).map_err(|e| e.to_string())?;
        }

        let logs = vec![
            OperationLog {
                id: "log001".into(),
                requisition_id: "r001".into(),
                action: "create".into(),
                operator: "张店长".into(),
                operator_role: "store_manager".into(),
                detail: "创建巡检整改单".into(),
                created_at: now.clone(),
                version: Some(1),
                err_code: None,
            },
            OperationLog {
                id: "log002".into(),
                requisition_id: "r002".into(),
                action: "submit".into(),
                operator: "张店长".into(),
                operator_role: "store_manager".into(),
                detail: "提交巡检整改单进入核验阶段".into(),
                created_at: now.clone(),
                version: Some(1),
                err_code: None,
            },
            OperationLog {
                id: "log003".into(),
                requisition_id: "r003".into(),
                action: "create".into(),
                operator: "李店长".into(),
                operator_role: "store_manager".into(),
                detail: "创建巡检整改单".into(),
                created_at: now.clone(),
                version: Some(1),
                err_code: None,
            },
            OperationLog {
                id: "log004".into(),
                requisition_id: "r003".into(),
                action: "submit".into(),
                operator: "李店长".into(),
                operator_role: "store_manager".into(),
                detail: "提交巡检整改单进入核验阶段".into(),
                created_at: now.clone(),
                version: Some(1),
                err_code: None,
            },
            OperationLog {
                id: "log005".into(),
                requisition_id: "r003".into(),
                action: "reject".into(),
                operator: "王品控".into(),
                operator_role: "qc_specialist".into(),
                detail: "整改措施不够具体，请补充完成时限和验收标准".into(),
                created_at: now.clone(),
                version: Some(2),
                err_code: Some("STATUS_CONFLICT".into()),
            },
            OperationLog {
                id: "log006".into(),
                requisition_id: "r004".into(),
                action: "create".into(),
                operator: "李店长".into(),
                operator_role: "store_manager".into(),
                detail: "创建巡检整改单".into(),
                created_at: now.clone(),
                version: Some(1),
                err_code: None,
            },
            OperationLog {
                id: "log007".into(),
                requisition_id: "r004".into(),
                action: "submit".into(),
                operator: "李店长".into(),
                operator_role: "store_manager".into(),
                detail: "提交巡检整改单进入核验阶段".into(),
                created_at: now.clone(),
                version: Some(1),
                err_code: None,
            },
            OperationLog {
                id: "log008".into(),
                requisition_id: "r004".into(),
                action: "verify".into(),
                operator: "王品控".into(),
                operator_role: "qc_specialist".into(),
                detail: "核验通过，整改措施落实到位".into(),
                created_at: now.clone(),
                version: Some(1),
                err_code: None,
            },
        ];

        for l in &logs {
            conn.execute(
                "INSERT INTO operation_logs (id, requisition_id, action, operator, operator_role, detail, version, err_code, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
                rusqlite::params![l.id, l.requisition_id, l.action, l.operator, l.operator_role, l.detail, l.version, l.err_code, l.created_at],
            ).map_err(|e| e.to_string())?;
        }

        Ok(())
    }

    pub fn reset_seed(&self) -> Result<(), String> {
        let conn = self.0.lock().map_err(|e| e.to_string())?;
        conn.execute_batch(
            "DELETE FROM operation_logs;
             DELETE FROM requisitions;
             DELETE FROM users;"
        ).map_err(|e| e.to_string())?;
        drop(conn);
        self.seed_data()
    }
}

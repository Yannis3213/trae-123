-- 生鲜超市-月底集中处理促销任务系统 数据库 Schema

PRAGMA foreign_keys = ON;

-- 用户表
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    name TEXT NOT NULL,
    role TEXT NOT NULL, -- buyer: 采购员, store_manager: 门店主管, area_supervisor: 区域督导
    store TEXT,
    area TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 促销任务表
CREATE TABLE IF NOT EXISTS promotion_tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    task_no TEXT UNIQUE NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    category TEXT,
    promotion_type TEXT,
    store TEXT NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    deadline DATE NOT NULL,
    budget REAL DEFAULT 0,
    actual_cost REAL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'pending_assign',
    -- pending_assign: 待分派, assigned: 已转办, in_progress: 处理中
    -- pending_review: 待复核, reviewed: 已回访, returned: 已退回, completed: 已归档
    current_role TEXT NOT NULL DEFAULT 'buyer',
    -- 当前处理角色: buyer, store_manager, area_supervisor
    buyer_id INTEGER,
    store_manager_id INTEGER,
    area_supervisor_id INTEGER,
    created_by INTEGER NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    last_assigned_at DATETIME,
    process_deadline DATETIME,
    review_deadline DATETIME,
    is_overdue INTEGER DEFAULT 0,
    overdue_level TEXT DEFAULT 'normal', -- normal: 正常, warning: 临期, overdue: 逾期
    return_reason TEXT,
    failure_reason TEXT,
    FOREIGN KEY (buyer_id) REFERENCES users(id),
    FOREIGN KEY (store_manager_id) REFERENCES users(id),
    FOREIGN KEY (area_supervisor_id) REFERENCES users(id),
    FOREIGN KEY (created_by) REFERENCES users(id)
);

-- 促销任务操作记录表（审计轨迹）
CREATE TABLE IF NOT EXISTS task_audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id INTEGER NOT NULL,
    operator_id INTEGER NOT NULL,
    operator_name TEXT NOT NULL,
    operator_role TEXT NOT NULL,
    action TEXT NOT NULL, -- create, assign, process, submit, review, return, archive, correct
    from_status TEXT,
    to_status TEXT NOT NULL,
    remark TEXT,
    evidence_url TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (task_id) REFERENCES promotion_tasks(id),
    FOREIGN KEY (operator_id) REFERENCES users(id)
);

-- 促销任务证据表
CREATE TABLE IF NOT EXISTS task_evidences (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id INTEGER NOT NULL,
    uploader_id INTEGER NOT NULL,
    evidence_type TEXT NOT NULL, -- register: 登记, process: 过程, review: 复核, correction: 补正
    title TEXT NOT NULL,
    description TEXT,
    file_url TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (task_id) REFERENCES promotion_tasks(id),
    FOREIGN KEY (uploader_id) REFERENCES users(id)
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_tasks_status ON promotion_tasks(status);
CREATE INDEX IF NOT EXISTS idx_tasks_current_role ON promotion_tasks(current_role);
CREATE INDEX IF NOT EXISTS idx_tasks_store ON promotion_tasks(store);
CREATE INDEX IF NOT EXISTS idx_tasks_deadline ON promotion_tasks(deadline);
CREATE INDEX IF NOT EXISTS idx_logs_task_id ON task_audit_logs(task_id);
CREATE INDEX IF NOT EXISTS idx_evidences_task_id ON task_evidences(task_id);

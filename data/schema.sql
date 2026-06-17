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
    -- 超时责任字段
    process_overdue INTEGER DEFAULT 0, -- 处理环节是否超时
    review_overdue INTEGER DEFAULT 0, -- 复核环节是否超时
    process_overdue_user_id INTEGER, -- 处理环节超时责任人
    review_overdue_user_id INTEGER, -- 复核环节超时责任人
    process_overdue_reason TEXT, -- 处理超时异常原因
    review_overdue_reason TEXT, -- 复核超时异常原因
    process_overdue_user_name TEXT, -- 处理环节超时责任人姓名
    review_overdue_user_name TEXT, -- 复核环节超时责任人姓名
    FOREIGN KEY (buyer_id) REFERENCES users(id),
    FOREIGN KEY (store_manager_id) REFERENCES users(id),
    FOREIGN KEY (area_supervisor_id) REFERENCES users(id),
    FOREIGN KEY (created_by) REFERENCES users(id)
);

-- 促销任务操作记录表（审计轨迹）
CREATE TABLE IF NOT EXISTS task_audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id INTEGER NOT NULL,
    task_no TEXT, -- 冗余任务编号，方便查询
    operator_id INTEGER NOT NULL,
    operator_name TEXT NOT NULL,
    operator_role TEXT NOT NULL,
    action TEXT NOT NULL, -- create, assign, process, submit, review, return, archive, correct
    from_status TEXT,
    to_status TEXT NOT NULL,
    remark TEXT,
    evidence_url TEXT,
    evidence_id INTEGER, -- 关联证据ID
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (task_id) REFERENCES promotion_tasks(id),
    FOREIGN KEY (operator_id) REFERENCES users(id)
);

-- 促销任务证据表
CREATE TABLE IF NOT EXISTS task_evidences (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id INTEGER NOT NULL,
    audit_log_id INTEGER, -- 关联审计日志ID
    uploader_id INTEGER NOT NULL,
    uploader_name TEXT, -- 冗余上传人姓名
    evidence_type TEXT NOT NULL, -- register: 登记, process: 过程, review: 复核, correction: 补正, archive: 归档
    title TEXT NOT NULL,
    description TEXT,
    file_url TEXT,
    file_name TEXT, -- 文件名称
    file_size INTEGER, -- 文件大小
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
CREATE INDEX IF NOT EXISTS idx_logs_action ON task_audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_logs_operator_id ON task_audit_logs(operator_id);
CREATE INDEX IF NOT EXISTS idx_logs_created_at ON task_audit_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_evidences_task_id ON task_evidences(task_id);
CREATE INDEX IF NOT EXISTS idx_evidences_type ON task_evidences(evidence_type);

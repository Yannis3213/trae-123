-- 用户表
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('消防文员', '防火监督员', '站点负责人')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 演练预约单表
CREATE TABLE IF NOT EXISTS drill_appointments (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    drill_type TEXT NOT NULL,
    location TEXT NOT NULL,
    scheduled_at TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT '待审核' CHECK(status IN ('待审核', '审核通过', '已同步', '已拒绝', '已归档')),
    applicant_id TEXT NOT NULL,
    handler_id TEXT,
    evidence_json TEXT,
    anomaly_reason TEXT,
    deadline_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    version INTEGER NOT NULL DEFAULT 1,
    FOREIGN KEY (applicant_id) REFERENCES users(id),
    FOREIGN KEY (handler_id) REFERENCES users(id)
);

-- 演练方案表
CREATE TABLE IF NOT EXISTS drill_plans (
    id TEXT PRIMARY KEY,
    appointment_id TEXT NOT NULL,
    title TEXT NOT NULL,
    plan_content TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT '待审核',
    reviewer_id TEXT,
    evidence_json TEXT,
    anomaly_reason TEXT,
    deadline_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    version INTEGER NOT NULL DEFAULT 1,
    FOREIGN KEY (appointment_id) REFERENCES drill_appointments(id),
    FOREIGN KEY (reviewer_id) REFERENCES users(id)
);

-- 演练记录表
CREATE TABLE IF NOT EXISTS drill_records (
    id TEXT PRIMARY KEY,
    plan_id TEXT NOT NULL,
    title TEXT NOT NULL,
    record_content TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT '待审核',
    final_reviewer_id TEXT,
    evidence_json TEXT,
    anomaly_reason TEXT,
    deadline_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    version INTEGER NOT NULL DEFAULT 1,
    FOREIGN KEY (plan_id) REFERENCES drill_plans(id),
    FOREIGN KEY (final_reviewer_id) REFERENCES users(id)
);

-- 附件表
CREATE TABLE IF NOT EXISTS attachments (
    id TEXT PRIMARY KEY,
    business_type TEXT NOT NULL CHECK(business_type IN ('appointment', 'plan', 'record')),
    business_id TEXT NOT NULL,
    file_name TEXT NOT NULL,
    file_path TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    uploaded_by TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (uploaded_by) REFERENCES users(id)
);

-- 处理日志表
CREATE TABLE IF NOT EXISTS processing_logs (
    id TEXT PRIMARY KEY,
    business_type TEXT NOT NULL,
    business_id TEXT NOT NULL,
    action TEXT NOT NULL,
    operator_id TEXT NOT NULL,
    old_status TEXT,
    new_status TEXT,
    remark TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (operator_id) REFERENCES users(id)
);

-- 审核备注表
CREATE TABLE IF NOT EXISTS audit_notes (
    id TEXT PRIMARY KEY,
    business_type TEXT NOT NULL,
    business_id TEXT NOT NULL,
    note TEXT NOT NULL,
    author_id TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (author_id) REFERENCES users(id)
);

-- 异常原因表
CREATE TABLE IF NOT EXISTS anomaly_causes (
    id TEXT PRIMARY KEY,
    business_type TEXT NOT NULL,
    business_id TEXT NOT NULL,
    cause_type TEXT NOT NULL CHECK(cause_type IN ('缺证据', '越权', '旧版本', '状态冲突')),
    description TEXT NOT NULL,
    reporter_id TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (reporter_id) REFERENCES users(id)
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_drill_appointments_status ON drill_appointments(status);
CREATE INDEX IF NOT EXISTS idx_drill_appointments_deadline ON drill_appointments(deadline_at);
CREATE INDEX IF NOT EXISTS idx_drill_plans_status ON drill_plans(status);
CREATE INDEX IF NOT EXISTS idx_drill_plans_deadline ON drill_plans(deadline_at);
CREATE INDEX IF NOT EXISTS idx_drill_records_status ON drill_records(status);
CREATE INDEX IF NOT EXISTS idx_drill_records_deadline ON drill_records(deadline_at);
CREATE INDEX IF NOT EXISTS idx_attachments_business ON attachments(business_type, business_id);
CREATE INDEX IF NOT EXISTS idx_processing_logs_business ON processing_logs(business_type, business_id);
CREATE INDEX IF NOT EXISTS idx_audit_notes_business ON audit_notes(business_type, business_id);
CREATE INDEX IF NOT EXISTS idx_anomaly_causes_business ON anomaly_causes(business_type, business_id);

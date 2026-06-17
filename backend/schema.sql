CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('front_desk', 'dentist', 'director')),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS appointments (
    id TEXT PRIMARY KEY,
    patient_name TEXT NOT NULL,
    patient_phone TEXT NOT NULL,
    appointment_time DATETIME NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending_assign' CHECK (status IN ('pending_assign', 'transferred', 'followed_up')),
    current_handler_id TEXT REFERENCES users(id),
    deadline DATETIME NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS appointment_tracks (
    id TEXT PRIMARY KEY,
    appointment_id TEXT NOT NULL REFERENCES appointments(id),
    operator_id TEXT NOT NULL REFERENCES users(id),
    operator_role TEXT NOT NULL,
    action TEXT NOT NULL,
    from_status TEXT,
    to_status TEXT NOT NULL,
    remark TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS evidences (
    id TEXT PRIMARY KEY,
    appointment_id TEXT NOT NULL REFERENCES appointments(id),
    type TEXT NOT NULL CHECK (type IN ('schedule', 'arrival', 'no_show', 'other')),
    name TEXT NOT NULL,
    url TEXT NOT NULL,
    uploaded_by TEXT NOT NULL REFERENCES users(id),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS exception_logs (
    id TEXT PRIMARY KEY,
    appointment_id TEXT REFERENCES appointments(id),
    operator_id TEXT REFERENCES users(id),
    error_type TEXT NOT NULL,
    error_message TEXT NOT NULL,
    request_data TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_appointments_status ON appointments(status);
CREATE INDEX IF NOT EXISTS idx_appointments_handler ON appointments(current_handler_id);
CREATE INDEX IF NOT EXISTS idx_tracks_appointment ON appointment_tracks(appointment_id);
CREATE INDEX IF NOT EXISTS idx_evidences_appointment ON evidences(appointment_id);
CREATE INDEX IF NOT EXISTS idx_exceptions_appointment ON exception_logs(appointment_id);

INSERT OR IGNORE INTO users (id, username, password_hash, name, role) VALUES 
('u001', 'frontdesk', 'pbkdf2:sha256:100000$demo$7a70d41f2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e', '张前台', 'front_desk'),
('u002', 'dentist', 'pbkdf2:sha256:100000$demo$7a70d41f2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e', '李医生', 'dentist'),
('u003', 'director', 'pbkdf2:sha256:100000$demo$7a70d41f2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e', '王院长', 'director');

INSERT OR IGNORE INTO appointments (id, patient_name, patient_phone, appointment_time, status, current_handler_id, deadline) VALUES 
('a001', '张三', '13800138001', '2026-06-20 09:00:00', 'pending_assign', 'u001', '2026-06-25 23:59:59'),
('a002', '李四', '13800138002', '2026-06-19 14:30:00', 'pending_assign', 'u001', '2026-06-20 23:59:59'),
('a003', '王五', '13800138003', '2026-06-18 10:00:00', 'transferred', 'u002', '2026-06-18 23:59:59'),
('a004', '赵六', '13800138004', '2026-06-17 15:00:00', 'followed_up', 'u003', '2026-06-17 23:59:59'),
('a005', '钱七', '13800138005', '2026-06-22 11:00:00', 'pending_assign', 'u001', '2026-06-30 23:59:59');

INSERT OR IGNORE INTO appointment_tracks (id, appointment_id, operator_id, operator_role, action, from_status, to_status, remark) VALUES 
('t001', 'a001', 'u001', 'front_desk', '创建预约记录', NULL, 'pending_assign', '录入患者基本信息和预约时间'),
('t002', 'a002', 'u001', 'front_desk', '创建预约记录', NULL, 'pending_assign', '患者要求下午就诊'),
('t003', 'a003', 'u001', 'front_desk', '创建预约记录', NULL, 'pending_assign', '洗牙项目'),
('t004', 'a003', 'u002', 'dentist', '核对预约信息', 'pending_assign', 'transferred', '已确认患者到诊，完成洗牙治疗'),
('t005', 'a004', 'u001', 'front_desk', '创建预约记录', NULL, 'pending_assign', '补牙项目'),
('t006', 'a004', 'u002', 'dentist', '核对预约信息', 'pending_assign', 'transferred', '患者已到诊，完成补牙治疗'),
('t007', 'a004', 'u003', 'director', '确认处理结果', 'transferred', 'followed_up', '治疗过程规范，已回访患者确认满意度');

INSERT OR IGNORE INTO evidences (id, appointment_id, type, name, url, uploaded_by) VALUES 
('e001', 'a001', 'schedule', '预约排班表.png', '/uploads/e001.png', 'u001'),
('e002', 'a002', 'schedule', '预约确认截图.jpg', '/uploads/e002.jpg', 'u001'),
('e003', 'a003', 'schedule', '排班记录.pdf', '/uploads/e003.pdf', 'u001'),
('e004', 'a003', 'arrival', '签到记录.png', '/uploads/e004.png', 'u001'),
('e005', 'a004', 'schedule', '预约单.jpg', '/uploads/e005.jpg', 'u001'),
('e006', 'a004', 'arrival', '到诊确认单.png', '/uploads/e006.png', 'u001');

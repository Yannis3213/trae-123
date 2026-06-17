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
    to_status TEXT,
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

INSERT OR IGNORE INTO appointments (id, patient_name, patient_phone, appointment_time, status, current_handler_id, deadline, version, created_at, updated_at) VALUES
('a001', '张三', '13800138001', '2026-06-20 09:00:00', 'pending_assign', 'u001', '2026-06-25 23:59:59', 1, '2026-06-17 18:13:39', '2026-06-17 18:13:39'),
('a002', '李四', '13800138999', '2026-06-19 16:00:00', 'pending_assign', 'u001', '2026-06-20 23:59:59', 2, '2026-06-17 18:13:39', '2026-06-17 18:16:00'),
('a003', '王五', '13800138003', '2026-06-18 10:00:00', 'transferred', 'u002', '2026-06-18 23:59:59', 2, '2026-06-17 18:13:39', '2026-06-17 18:14:00'),
('a004', '赵六', '13800138004', '2026-06-17 15:00:00', 'followed_up', 'u003', '2026-06-17 23:59:59', 3, '2026-06-17 18:13:39', '2026-06-17 18:14:30'),
('a005', '钱七', '13800138005', '2026-06-22 11:00:00', 'pending_assign', 'u001', '2026-06-30 23:59:59', 1, '2026-06-17 18:13:39', '2026-06-17 18:13:39'),
('a006', '孙八', '13800138006', '2026-06-18 08:30:00', 'pending_assign', 'u001', '2026-06-20 12:00:00', 2, '2026-06-17 18:13:39', '2026-06-17 18:16:30'),
('a007', '周九', '13800138007', '2026-06-15 16:00:00', 'transferred', 'u002', '2026-06-16 23:59:59', 2, '2026-06-17 18:13:39', '2026-06-17 18:15:00'),
('a008', '吴十', '13800138008', '2026-06-21 13:00:00', 'pending_assign', 'u001', '2026-06-28 23:59:59', 1, '2026-06-17 18:13:39', '2026-06-17 18:13:39');

INSERT OR IGNORE INTO appointment_tracks (id, appointment_id, operator_id, operator_role, action, from_status, to_status, remark, created_at) VALUES
('t001', 'a001', 'u001', 'front_desk', '维护入口数据', NULL, 'pending_assign', '录入患者基本信息和预约时间', '2026-06-17 18:13:39'),
('t002', 'a002', 'u001', 'front_desk', '维护入口数据', NULL, 'pending_assign', '患者要求下午就诊', '2026-06-17 18:13:39'),
('t013', 'a002', 'u001', 'front_desk', '维护入口数据', NULL, NULL, '预约时间: 2026-06-19 14:30:00 → 2026-06-19 16:00:00; 联系电话: 13800138002 → 13800138999', '2026-06-17 18:16:00'),
('t003', 'a003', 'u001', 'front_desk', '维护入口数据', NULL, 'pending_assign', '洗牙项目', '2026-06-17 18:13:39'),
('t004', 'a003', 'u002', 'dentist', '核对预约信息', 'pending_assign', 'transferred', '已确认患者到诊，完成洗牙治疗', '2026-06-17 18:14:00'),
('t005', 'a004', 'u001', 'front_desk', '维护入口数据', NULL, 'pending_assign', '补牙项目', '2026-06-17 18:13:39'),
('t006', 'a004', 'u002', 'dentist', '核对预约信息', 'pending_assign', 'transferred', '患者已到诊，完成补牙治疗', '2026-06-17 18:14:15'),
('t007', 'a004', 'u003', 'director', '确认处理结果', 'transferred', 'followed_up', '治疗过程规范，已回访患者确认满意度', '2026-06-17 18:14:30'),
('t008', 'a005', 'u001', 'front_desk', '维护入口数据', NULL, 'pending_assign', '牙齿矫正初诊', '2026-06-17 18:13:39'),
('t009', 'a006', 'u001', 'front_desk', '维护入口数据', NULL, 'pending_assign', '根管治疗预约，截止日期较紧', '2026-06-17 18:13:39'),
('t014', 'a006', 'u001', 'front_desk', '维护入口数据', NULL, NULL, '截止时间: 2026-06-19 23:59:59 → 2026-06-20 12:00:00', '2026-06-17 18:16:30'),
('t010', 'a007', 'u001', 'front_desk', '维护入口数据', NULL, 'pending_assign', '拔牙预约', '2026-06-17 18:13:39'),
('t011', 'a007', 'u002', 'dentist', '核对预约信息', 'pending_assign', 'transferred', '已确认到诊，完成拔牙手术，已逾期处理', '2026-06-17 18:15:00'),
('t012', 'a008', 'u001', 'front_desk', '维护入口数据', NULL, 'pending_assign', '种植牙咨询', '2026-06-17 18:13:39');

INSERT OR IGNORE INTO evidences (id, appointment_id, type, name, url, uploaded_by, created_at) VALUES
('e001', 'a001', 'schedule', '预约排班表.png', '/uploads/e001.png', 'u001', '2026-06-17 18:13:39'),
('e002', 'a002', 'schedule', '预约确认截图.jpg', '/uploads/e002.jpg', 'u001', '2026-06-17 18:13:39'),
('e003', 'a003', 'schedule', '排班记录.pdf', '/uploads/e003.pdf', 'u001', '2026-06-17 18:13:39'),
('e004', 'a003', 'arrival', '签到记录.png', '/uploads/e004.png', 'u001', '2026-06-17 18:14:00'),
('e005', 'a004', 'schedule', '预约单.jpg', '/uploads/e005.jpg', 'u001', '2026-06-17 18:13:39'),
('e006', 'a004', 'arrival', '到诊确认单.png', '/uploads/e006.png', 'u001', '2026-06-17 18:14:15'),
('e007', 'a005', 'schedule', '矫正预约排班.png', '/uploads/e007.png', 'u001', '2026-06-17 18:13:39'),
('e008', 'a006', 'schedule', '根管治疗排班.jpg', '/uploads/e008.jpg', 'u001', '2026-06-17 18:13:39'),
('e009', 'a007', 'schedule', '拔牙预约单.png', '/uploads/e009.png', 'u001', '2026-06-17 18:13:39'),
('e010', 'a007', 'arrival', '到诊签到单.jpg', '/uploads/e010.jpg', 'u001', '2026-06-17 18:15:00'),
('e011', 'a008', 'schedule', '种植咨询排班.pdf', '/uploads/e011.pdf', 'u001', '2026-06-17 18:13:39'),
('e012', 'a002', 'schedule', '预约变更确认.jpg', '/uploads/e012.jpg', 'u001', '2026-06-17 18:16:00');

INSERT OR IGNORE INTO exception_logs (id, appointment_id, operator_id, error_type, error_message, request_data, created_at) VALUES
('ex001', 'a001', 'u003', 'unauthorized', '跨角色操作：角色director无法设置状态pending_assign', '{"target_status":"pending_assign","operator_role":"director"}', '2026-06-17 14:30:00'),
('ex002', 'a002', 'u001', 'status_conflict', '状态顺序错误：pending_assign -> followed_up', '{"from_status":"pending_assign","to_status":"followed_up"}', '2026-06-18 09:15:00'),
('ex003', 'a003', 'u002', 'missing_evidence', '缺少到诊确认或爽约处理证据（首次尝试）', '{"target_status":"transferred"}', '2026-06-18 08:00:00'),
('ex004', 'a006', 'u001', 'old_version', '版本冲突：期望版本1，当前版本2', '{"expected_version":1,"current_version":2}', '2026-06-18 11:00:00'),
('ex005', 'a007', 'u002', 'duplicate_submit', '重复提交：当前状态已是transferred', '{"target_status":"transferred"}', '2026-06-16 17:00:00');

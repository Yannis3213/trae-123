-- 畜牧养殖场免疫记录系统数据库初始化脚本

-- 用户表
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    real_name TEXT NOT NULL,
    role TEXT NOT NULL, -- registrar: 免疫登记员, auditor: 免疫审核主管, reviewer: 场长复核负责人
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 免疫计划表
CREATE TABLE IF NOT EXISTS immunization_plans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    plan_no TEXT UNIQUE NOT NULL,
    plan_name TEXT NOT NULL,
    vaccine_type TEXT NOT NULL,
    target_animal TEXT NOT NULL,
    plan_date DATE NOT NULL,
    dosage TEXT NOT NULL,
    operator TEXT NOT NULL,
    status TEXT DEFAULT 'pending', -- pending: 待执行, completed: 已完成
    created_by INTEGER NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (created_by) REFERENCES users(id)
);

-- 免疫记录表（主表）
CREATE TABLE IF NOT EXISTS immunization_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    record_no TEXT UNIQUE NOT NULL,
    plan_id INTEGER,
    vaccine_type TEXT NOT NULL,
    vaccine_batch TEXT NOT NULL,
    animal_type TEXT NOT NULL,
    animal_count INTEGER NOT NULL,
    inoculation_date DATE NOT NULL,
    operator TEXT NOT NULL,
    status TEXT NOT NULL, -- pending_correction: 待补正, reviewing: 复核中, completed: 办结
    current_stage TEXT NOT NULL, -- plan: 免疫计划, registration: 接种登记, review: 异常复查
    warning_level TEXT DEFAULT 'normal', -- normal: 正常, approaching: 临期, overdue: 逾期
    is_abnormal BOOLEAN DEFAULT 0,
    abnormal_reason TEXT,
    material_shortage BOOLEAN DEFAULT 0,
    timeout BOOLEAN DEFAULT 0,
    timeout_reason TEXT,
    correction_reason TEXT,
    correction_count INTEGER DEFAULT 0,
    registrar_id INTEGER,
    auditor_id INTEGER,
    reviewer_id INTEGER,
    registered_at TIMESTAMP,
    audited_at TIMESTAMP,
    reviewed_at TIMESTAMP,
    due_date DATE NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (plan_id) REFERENCES immunization_plans(id),
    FOREIGN KEY (registrar_id) REFERENCES users(id),
    FOREIGN KEY (auditor_id) REFERENCES users(id),
    FOREIGN KEY (reviewer_id) REFERENCES users(id)
);

-- 免疫记录操作日志（用于回溯）
CREATE TABLE IF NOT EXISTS record_operation_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    record_id INTEGER NOT NULL,
    operator_id INTEGER NOT NULL,
    operation TEXT NOT NULL, -- create, submit, correct, audit, review, reject, complete
    from_status TEXT,
    to_status TEXT,
    remark TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (record_id) REFERENCES immunization_records(id),
    FOREIGN KEY (operator_id) REFERENCES users(id)
);

-- 接种登记表
CREATE TABLE IF NOT EXISTS inoculation_registrations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    record_id INTEGER UNIQUE NOT NULL,
    actual_count INTEGER NOT NULL,
    vaccination_site TEXT NOT NULL,
    vaccine_manufacturer TEXT NOT NULL,
    operator_signature TEXT NOT NULL,
    remarks TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (record_id) REFERENCES immunization_records(id)
);

-- 异常复查表
CREATE TABLE IF NOT EXISTS abnormal_reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    record_id INTEGER UNIQUE NOT NULL,
    abnormal_type TEXT NOT NULL, -- vaccine_reaction: 疫苗反应, material_shortage: 缺料, other: 其他
    abnormal_count INTEGER NOT NULL,
    handling_measures TEXT NOT NULL,
    review_result TEXT NOT NULL,
    reviewer_signature TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (record_id) REFERENCES immunization_records(id)
);

-- 插入演示用户
INSERT OR IGNORE INTO users (username, password, real_name, role) VALUES
('registrar1', '123456', '李登记', 'registrar'),
('auditor1', '123456', '王主管', 'auditor'),
('reviewer1', '123456', '张场长', 'reviewer');

-- 插入演示免疫计划
INSERT OR IGNORE INTO immunization_plans (plan_no, plan_name, vaccine_type, target_animal, plan_date, dosage, operator, status, created_by) VALUES
('PLAN202606001', '2026年6月口蹄疫疫苗接种计划', '口蹄疫疫苗', '肉牛', '2026-06-20', '2ml/头', '李登记', 'pending', 1),
('PLAN202606002', '2026年6月禽流感疫苗接种计划', '禽流感疫苗', '肉鸡', '2026-06-15', '0.5ml/羽', '李登记', 'pending', 1),
('PLAN202606003', '2026年6月猪瘟疫苗接种计划', '猪瘟疫苗', '生猪', '2026-06-10', '1ml/头', '李登记', 'completed', 1);

-- 插入演示免疫记录 - 场景1：顺利完成
INSERT OR IGNORE INTO immunization_records (
    record_no, plan_id, vaccine_type, vaccine_batch, animal_type, animal_count,
    inoculation_date, operator, status, current_stage, warning_level,
    is_abnormal, material_shortage, timeout,
    registrar_id, auditor_id, reviewer_id,
    registered_at, audited_at, reviewed_at,
    due_date
) VALUES (
    'REC202606001', 3, '猪瘟疫苗', 'BATCH202605001', '生猪', 500,
    '2026-06-10', '李登记', 'completed', 'review', 'normal',
    0, 0, 0,
    1, 2, 3,
    '2026-06-10 10:00:00', '2026-06-10 14:00:00', '2026-06-10 16:00:00',
    '2026-06-12'
);

-- 插入演示免疫记录 - 场景2：缺料待补正
INSERT OR IGNORE INTO immunization_records (
    record_no, plan_id, vaccine_type, vaccine_batch, animal_type, animal_count,
    inoculation_date, operator, status, current_stage, warning_level,
    is_abnormal, material_shortage, timeout, correction_reason, correction_count,
    registrar_id, auditor_id,
    registered_at, audited_at,
    due_date
) VALUES (
    'REC202606002', 1, '口蹄疫疫苗', 'BATCH202606001', '肉牛', 200,
    '2026-06-20', '李登记', 'pending_correction', 'registration', 'approaching',
    1, 1, 0, '疫苗库存不足，仅接种150头，缺50头', 1,
    1, NULL,
    '2026-06-20 09:00:00', '2026-06-20 11:00:00',
    '2026-06-25'
);

-- 插入演示免疫记录 - 场景3：超期待补正
INSERT OR IGNORE INTO immunization_records (
    record_no, plan_id, vaccine_type, vaccine_batch, animal_type, animal_count,
    inoculation_date, operator, status, current_stage, warning_level,
    is_abnormal, material_shortage, timeout, timeout_reason, correction_count,
    registrar_id,
    registered_at,
    due_date
) VALUES (
    'REC202606003', 2, '禽流感疫苗', 'BATCH202606002', '肉鸡', 1000,
    '2026-06-15', '李登记', 'pending_correction', 'registration', 'overdue',
    1, 0, 1, '饲养员请假，延误接种时间', 0,
    1,
    '2026-06-15 08:00:00',
    '2026-06-18'
);

-- 插入演示免疫记录 - 场景4：退回补正
INSERT OR IGNORE INTO immunization_records (
    record_no, plan_id, vaccine_type, vaccine_batch, animal_type, animal_count,
    inoculation_date, operator, status, current_stage, warning_level,
    is_abnormal, material_shortage, timeout, correction_reason, correction_count,
    registrar_id, auditor_id,
    registered_at, audited_at,
    due_date
) VALUES (
    'REC202606004', 1, '口蹄疫疫苗', 'BATCH202606003', '肉牛', 150,
    '2026-06-21', '李登记', 'pending_correction', 'review', 'approaching',
    1, 0, 0, '异常原因描述不清晰，需补充具体处理措施', 2,
    1, NULL,
    '2026-06-21 10:00:00', '2026-06-21 15:00:00',
    '2026-06-26'
);

-- 插入演示免疫记录 - 场景5：复核中
INSERT OR IGNORE INTO immunization_records (
    record_no, plan_id, vaccine_type, vaccine_batch, animal_type, animal_count,
    inoculation_date, operator, status, current_stage, warning_level,
    is_abnormal, material_shortage, timeout,
    registrar_id, auditor_id,
    registered_at, audited_at,
    due_date
) VALUES (
    'REC202606005', 1, '口蹄疫疫苗', 'BATCH202606004', '肉牛', 180,
    '2026-06-22', '李登记', 'reviewing', 'review', 'normal',
    0, 0, 0,
    1, 2,
    '2026-06-22 09:30:00', '2026-06-22 13:00:00',
    '2026-06-27'
);

-- 接种登记数据
INSERT OR IGNORE INTO inoculation_registrations (record_id, actual_count, vaccination_site, vaccine_manufacturer, operator_signature, remarks) VALUES
(1, 500, '颈部肌肉注射', '某生物制药有限公司', '李登记', '接种顺利，无异常反应'),
(2, 150, '颈部肌肉注射', '某生物制药有限公司', '李登记', '疫苗不足，剩余50头待补'),
(3, 1000, '翅膀皮下注射', '某禽用疫苗厂', '李登记', '接种时间延误3天'),
(4, 150, '颈部肌肉注射', '某生物制药有限公司', '李登记', '有3头出现轻微疫苗反应'),
(5, 180, '颈部肌肉注射', '某生物制药有限公司', '李登记', '正常接种');

-- 异常复查数据
INSERT OR IGNORE INTO abnormal_reviews (record_id, abnormal_type, abnormal_count, handling_measures, review_result, reviewer_signature) VALUES
(4, 'vaccine_reaction', 3, '观察24小时，给予电解多维饮水', '已恢复正常', '王主管');

-- 操作日志
INSERT OR IGNORE INTO record_operation_logs (record_id, operator_id, operation, from_status, to_status, remark) VALUES
-- 场景1 REC202606001 顺利完成（id=1）
(1, 1, 'create', NULL, 'pending_correction', '创建免疫记录→下一责任人：免疫登记员'),
(1, 1, 'submit', 'pending_correction', 'reviewing', '提交人：李登记→下一责任人：免疫审核主管'),
(1, 2, 'audit_pass', 'reviewing', 'reviewing', '办理人：王主管→下一责任人：场长复核负责人'),
(1, 3, 'review_pass', 'reviewing', 'completed', '复核人：张场长→下一责任人：已办结'),
-- 场景2 REC202606002 缺料退回（id=2）
(2, 1, 'create', NULL, 'pending_correction', '创建免疫记录→下一责任人：免疫登记员'),
(2, 1, 'submit', 'pending_correction', 'reviewing', '提交人：李登记→下一责任人：免疫审核主管'),
(2, 2, 'audit_reject', 'reviewing', 'pending_correction', '退回补正原因：疫苗库存不足，仅接种150头，缺50头，办理人：王主管→下一责任人：免疫登记员'),
(2, 1, 'correct', 'pending_correction', 'pending_correction', '补正人：李登记，补正说明：已申请补充疫苗调拨→下一责任人：免疫登记员'),
(2, 1, 'resubmit', 'pending_correction', 'reviewing', '重新提交人：李登记→下一责任人：免疫审核主管'),
-- 场景3 REC202606003 超时（id=3）
(3, 1, 'create', NULL, 'pending_correction', '超时责任人：李登记，超时原因：饲养员请假，延误接种时间→下一责任人：免疫登记员'),
-- 场景4 REC202606004 多次退回（id=4）
(4, 1, 'create', NULL, 'pending_correction', '创建免疫记录→下一责任人：免疫登记员'),
(4, 1, 'submit', 'pending_correction', 'reviewing', '提交人：李登记→下一责任人：免疫审核主管'),
(4, 2, 'audit_reject', 'reviewing', 'pending_correction', '退回补正原因：异常原因描述不清，办理人：王主管→下一责任人：免疫登记员'),
(4, 1, 'correct', 'pending_correction', 'pending_correction', '补正人：李登记，补正说明：补充了疫苗反应详情→下一责任人：免疫登记员'),
(4, 1, 'resubmit', 'pending_correction', 'reviewing', '重新提交人：李登记→下一责任人：免疫审核主管'),
(4, 2, 'audit_pass', 'reviewing', 'reviewing', '办理人：王主管→下一责任人：场长复核负责人'),
(4, 3, 'review_reject', 'reviewing', 'pending_correction', '退回补正原因：处理措施描述不够具体，复核人：张场长→下一责任人：免疫登记员'),
(4, 1, 'correct', 'pending_correction', 'pending_correction', '补正人：李登记，补正说明：补充了具体处理措施步骤→下一责任人：免疫登记员'),
-- 场景5 REC202606005 复核中待场长（id=5）
(5, 1, 'create', NULL, 'pending_correction', '创建免疫记录→下一责任人：免疫登记员'),
(5, 1, 'submit', 'pending_correction', 'reviewing', '提交人：李登记→下一责任人：免疫审核主管'),
(5, 2, 'audit_pass', 'reviewing', 'reviewing', '办理人：王主管→下一责任人：场长复核负责人');

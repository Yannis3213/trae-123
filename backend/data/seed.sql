-- 初始化数据脚本
-- 包含演示账号和测试数据

-- 演示账号（密码统一为: password123）
INSERT OR IGNORE INTO users (username, password_hash, real_name, role, department) VALUES
('registrar01', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', '张登记', 'registrar', '线路巡检登记组'),
('supervisor01', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', '李主管', 'supervisor', '线路巡检审核组'),
('reviewer01', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', '王复核', 'reviewer', '运营中心复核组');

-- 正常流转单据
INSERT OR IGNORE INTO inspection_orders (order_no, line_name, inspection_date, inspector, status, current_handler, due_date, created_by, inspection_material_count, exception_count, rectification_evidence_count, exception_deadline, rectification_deadline) VALUES
('INSP-2026-0001', '1路公交线', '2026-06-01', '张登记', 'pending_confirm', '王复核', '2026-06-15', 'registrar01', 3, 0, 0, NULL, NULL),
('INSP-2026-0002', '2路公交线', '2026-06-02', '张登记', 'pending_review', '李主管', '2026-06-16', 'registrar01', 2, 0, 0, NULL, NULL);

-- 缺材料单据
INSERT OR IGNORE INTO inspection_orders (order_no, line_name, inspection_date, inspector, status, current_handler, due_date, created_by, inspection_material_count, exception_count, rectification_evidence_count, exception_deadline, rectification_deadline) VALUES
('INSP-2026-0003', '3路公交线', '2026-06-03', '张登记', 'pending_review', '李主管', '2026-06-17', 'registrar01', 0, 0, 0, NULL, NULL);

-- 超时/逾期单据
INSERT OR IGNORE INTO inspection_orders (order_no, line_name, inspection_date, inspector, status, current_handler, due_date, created_by, inspection_material_count, exception_count, rectification_evidence_count, exception_deadline, rectification_deadline) VALUES
('INSP-2026-0004', '4路公交线', '2026-05-20', '张登记', 'pending_review', '李主管', '2026-05-25', 'registrar01', 2, 0, 0, NULL, NULL),
('INSP-2026-0005', '5路公交线', '2026-06-05', '张登记', 'rectifying', '李主管', '2026-06-18', 'registrar01', 2, 2, 0, '2026-06-08', '2026-06-15');

-- 退回补正/状态冲突单据
INSERT OR IGNORE INTO inspection_orders (order_no, line_name, inspection_date, inspector, status, current_handler, due_date, created_by, inspection_material_count, exception_count, rectification_evidence_count, exception_deadline, rectification_deadline) VALUES
('INSP-2026-0006', '6路公交线', '2026-06-06', '张登记', 'rejected', '张登记', '2026-06-19', 'registrar01', 2, 1, 0, '2026-06-09', NULL),
('INSP-2026-0007', '7路公交线', '2026-06-07', '张登记', 'confirmed', '王复核', '2026-06-20', 'registrar01', 3, 1, 2, '2026-06-10', '2026-06-17');

-- 巡检记录 - 正常单据
INSERT OR IGNORE INTO inspection_records (order_id, record_type, content, location, version, created_by) VALUES
(1, 'inspection', '1路公交全线正常，车辆设施完好，站点标识清晰', '1路全线', 1, 'registrar01'),
(2, 'inspection', '2路公交全线检查完成', '2路全线', 1, 'registrar01');

-- 巡检记录 - 缺材料单据
INSERT OR IGNORE INTO inspection_records (order_id, record_type, content, location, version, created_by) VALUES
(3, 'inspection', '3路公交检查记录待补充', '3路全线', 1, 'registrar01');

-- 巡检记录 - 超期单据
INSERT OR IGNORE INTO inspection_records (order_id, record_type, content, location, version, created_by) VALUES
(4, 'inspection', '4路公交检查记录', '4路全线', 1, 'registrar01');

-- 巡检记录 - 异常单据
INSERT OR IGNORE INTO inspection_records (order_id, record_type, content, location, abnormal_type, abnormal_level, reported_at, version, created_by) VALUES
(5, 'inspection', '5路公交检查发现异常', '5路全线', NULL, NULL, NULL, 1, 'registrar01'),
(5, 'exception', '5路公交K2+300处站牌破损严重', '5路K2+300', 'facility_damage', 'major', '2026-06-05 10:30:00', 1, 'registrar01'),
(5, 'exception', '5路公交K5+100处路面有坑洼', '5路K5+100', 'road_damage', 'minor', '2026-06-05 11:15:00', 1, 'registrar01'),
(7, 'inspection', '7路公交检查完成，有异常已整改', '7路全线', NULL, NULL, NULL, 1, 'registrar01'),
(7, 'exception', '7路公交K3+500处候车亭损坏', '7路K3+500', 'facility_damage', 'major', '2026-06-07 09:20:00', 2, 'registrar01'),
(7, 'rectification', '已更换候车亭面板，修复完成', '7路K3+500', NULL, NULL, NULL, 1, 'registrar01');

-- 异常原因
INSERT OR IGNORE INTO exception_causes (record_id, cause_type, description, created_by) VALUES
(2, 'natural_wear', '长期风吹日晒导致自然老化', 'registrar01'),
(3, 'traffic_accident', '车辆刮蹭导致', 'registrar01'),
(5, 'unknown', '待查明', 'registrar01');

-- 整改跟踪记录
INSERT OR IGNORE INTO rectification_trackings (order_id, record_id, tracking_step, action_description, operator, operate_at, evidence_required, evidence_provided, status) VALUES
(7, 6, '发现异常', '巡检发现候车亭损坏，登记异常', 'registrar01', '2026-06-07 09:20:00', 0, 0, 'completed'),
(7, 6, '安排整改', '主管安排维修队处理', 'supervisor01', '2026-06-07 14:00:00', 0, 0, 'completed'),
(7, 6, '现场整改', '维修队更换面板，修复完成', 'registrar01', '2026-06-15 10:00:00', 2, 2, 'completed'),
(7, 6, '整改验收', '主管验收通过', 'supervisor01', '2026-06-16 09:00:00', 1, 1, 'completed'),
(5, 2, '发现异常', '巡检发现站牌破损', 'registrar01', '2026-06-05 10:30:00', 0, 0, 'completed'),
(5, 2, '安排整改', '已安排维修', 'supervisor01', '2026-06-05 15:00:00', 0, 0, 'completed'),
(5, 2, '现场整改', '待提供整改证据', 'registrar01', '2026-06-14 09:00:00', 2, 0, 'pending');

-- 附件 - 整改证据
INSERT OR IGNORE INTO attachments (order_id, record_id, tracking_id, file_name, file_path, file_type, file_size, evidence_type, uploaded_by) VALUES
(7, 6, 3, '整改前照片.jpg', '/data/attachments/INSP-2026-0007/before.jpg', 'image/jpeg', 2048000, 'before_repair', 'registrar01'),
(7, 6, 3, '整改后照片.jpg', '/data/attachments/INSP-2026-0007/after.jpg', 'image/jpeg', 2150000, 'after_repair', 'registrar01'),
(7, 6, 4, '验收报告.pdf', '/data/attachments/INSP-2026-0007/acceptance.pdf', 'application/pdf', 1536000, 'acceptance', 'supervisor01');

-- 处理记录
INSERT OR IGNORE INTO processing_records (order_id, action, from_status, to_status, operator, remark, version) VALUES
(1, '创建草稿', NULL, 'draft', 'registrar01', '创建线路巡检单', 1),
(1, '提交审核', 'draft', 'pending_review', 'registrar01', '巡检材料齐全，提交审核', 1),
(1, '审核通过', 'pending_review', 'pending_confirm', 'supervisor01', '审核通过，提交运营中心确认', 2),
(2, '创建草稿', NULL, 'draft', 'registrar01', '创建线路巡检单', 1),
(2, '提交审核', 'draft', 'pending_review', 'registrar01', '提交审核', 1),
(3, '创建草稿', NULL, 'draft', 'registrar01', '创建线路巡检单', 1),
(3, '提交审核', 'draft', 'pending_review', 'registrar01', '提交审核（材料待补）', 1),
(4, '创建草稿', NULL, 'draft', 'registrar01', '创建线路巡检单', 1),
(4, '提交审核', 'draft', 'pending_review', 'registrar01', '提交审核', 1),
(5, '创建草稿', NULL, 'draft', 'registrar01', '创建线路巡检单', 1),
(5, '提交审核', 'draft', 'pending_review', 'registrar01', '发现2处异常', 1),
(5, '审核发现异常', 'pending_review', 'rectifying', 'supervisor01', '异常待整改', 2),
(6, '创建草稿', NULL, 'draft', 'registrar01', '创建线路巡检单', 1),
(6, '提交审核', 'draft', 'pending_review', 'registrar01', '提交审核', 1),
(6, '退回补正', 'pending_review', 'rejected', 'supervisor01', '异常原因不明确，退回补正', 2),
(7, '创建草稿', NULL, 'draft', 'registrar01', '创建线路巡检单', 1),
(7, '提交审核', 'draft', 'pending_review', 'registrar01', '发现1处异常', 1),
(7, '审核通过', 'pending_review', 'rectifying', 'supervisor01', '安排整改', 2),
(7, '整改完成', 'rectifying', 'pending_confirm', 'registrar01', '整改完成，证据齐全', 3),
(7, '确认通过', 'pending_confirm', 'confirmed', 'reviewer01', '运营中心确认通过', 4);

-- 审计备注
INSERT OR IGNORE INTO audit_notes (order_id, note_type, content, noted_by) VALUES
(6, 'rejection', '退回原因：异常原因描述不清晰，需要补充具体原因分析。位置描述需要更精确。', 'supervisor01'),
(3, 'warning', '该单缺少巡检材料，需要补充3份巡检记录后才能审核。', 'supervisor01'),
(4, 'overdue', '该单据已逾期20天，请尽快处理。', 'system');

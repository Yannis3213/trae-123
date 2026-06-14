-- 幼儿园-月底集中处理接送记录系统 演示数据

-- 幼儿园
INSERT OR IGNORE INTO kindergartens (id, name, address, phone, created_at) VALUES
('kg-001', '阳光花园幼儿园', '阳光路123号', '0571-88881111', datetime('now')),
('kg-002', '彩虹湾实验幼儿园', '彩虹大道456号', '0571-88882222', datetime('now'));

-- 用户账号：密码统一 123456
INSERT OR IGNORE INTO users (id, username, password, real_name, role, kindergarten_id, created_at, updated_at) VALUES
('u-001', 'registrar01', '123456', '王小芳', 'registrar', 'kg-001', datetime('now'), datetime('now')),
('u-002', 'registrar02', '123456', '李小梅', 'registrar', 'kg-001', datetime('now'), datetime('now')),
('u-003', 'auditor01',   '123456', '张丽华', 'auditor_supervisor', 'kg-001', datetime('now'), datetime('now')),
('u-004', 'auditor02',   '123456', '陈大伟', 'auditor_supervisor', 'kg-001', datetime('now'), datetime('now')),
('u-005', 'principal01', '123456', '赵园长', 'kindergarten_principal', 'kg-001', datetime('now'), datetime('now')),
('u-006', 'registrar03', '123456', '孙小红', 'registrar', 'kg-002', datetime('now'), datetime('now')),
('u-007', 'auditor03',   '123456', '周主管', 'auditor_supervisor', 'kg-002', datetime('now'), datetime('now')),
('u-008', 'principal02', '123456', '钱园长', 'kindergarten_principal', 'kg-002', datetime('now'), datetime('now'));

-- 儿童
INSERT OR IGNORE INTO children (id, name, gender, birthday, class, kindergarten_id, head_teacher, health_teacher, created_at) VALUES
('c-001', '明小明', '男', '2021-03-15', '大一班', 'kg-001', '刘老师', '王保健', datetime('now')),
('c-002', '李小花', '女', '2020-06-20', '大二班', 'kg-001', '赵老师', '王保健', datetime('now')),
('c-003', '王小虎', '男', '2022-01-10', '中一班', 'kg-001', '陈老师', '李保健', datetime('now')),
('c-004', '张小月', '女', '2021-09-08', '大一班', 'kg-001', '刘老师', '王保健', datetime('now')),
('c-005', '孙小龙', '男', '2020-11-23', '大二班', 'kg-001', '赵老师', '王保健', datetime('now')),
('c-006', '钱小贝', '女', '2022-05-05', '中二班', 'kg-002', '周老师', '孙保健', datetime('now')),
('c-007', '吴小阳', '男', '2021-07-12', '大一班', 'kg-002', '郑老师', '孙保健', datetime('now'));

-- 接送授权人
INSERT OR IGNORE INTO authorized_persons (id, name, relationship, phone, id_card, photo_url, child_id, is_primary, created_at) VALUES
('ap-001', '明建国', '父亲', '13800000001', '330100198001010001', 'https://example.com/photos/ming1.jpg', 'c-001', 1, datetime('now')),
('ap-002', '美兰', '母亲', '13800000002', '330100198201010002', 'https://example.com/photos/ming2.jpg', 'c-001', 0, datetime('now')),
('ap-003', '李爷爷', '爷爷', '13800000003', '330100195001010003', NULL, 'c-001', 0, datetime('now')),
('ap-004', '李大强', '父亲', '13800000004', '330100198102020004', 'https://example.com/photos/li1.jpg', 'c-002', 1, datetime('now')),
('ap-005', '李秀英', '母亲', '13800000005', '330100198302020005', 'https://example.com/photos/li2.jpg', 'c-002', 0, datetime('now')),
('ap-006', '王大力', '父亲', '13800000006', '330100198003030006', NULL, 'c-003', 1, datetime('now')),
('ap-007', '张小军', '父亲', '13800000007', '330100198204040007', NULL, 'c-004', 1, datetime('now')),
('ap-008', '张小梅', '母亲', '13800000008', '330100198404040008', NULL, 'c-004', 0, datetime('now')),
('ap-009', '孙大伟', '父亲', '13800000009', '330100198105050009', NULL, 'c-005', 1, datetime('now')),
('ap-010', '钱小宝', '父亲', '13800000010', '330100198506060010', NULL, 'c-006', 1, datetime('now')),
('ap-011', '吴建军', '父亲', '13800000011', '330100198307070011', NULL, 'c-007', 1, datetime('now'));

-- 接送记录：四类演示数据
-- 第一类：正常流转（待审核）
INSERT OR IGNORE INTO pickup_records (
  id, record_no, child_id, kindergarten_id, pickup_date, pickup_type,
  authorized_person_id, actual_pickup_person, actual_pickup_phone, actual_pickup_relationship,
  authorization_evidence, pickup_time, confirm_time, status,
  current_handler_role, current_handler_id, deadline,
  head_teacher_record, health_teacher_record, version, created_by, created_at, updated_at
) VALUES (
  'pr-001', 'CS20260601000001', 'c-001', 'kg-001', '2026-06-01', '入园',
  'ap-001', '明建国', '13800000001', '父亲',
  '门禁卡号匹配+人脸识别通过', '07:55:00', NULL, 'pending_review',
  'auditor_supervisor', NULL, datetime('now', '+24 hours'),
  '刘老师：入园情绪正常', '晨检体温36.5℃，健康状况良好', 1, 'u-001', datetime('now'), datetime('now')
);

-- 第二类：审核通过（园长复核前，园长可见班主任/保健老师记录）
INSERT OR IGNORE INTO pickup_records (
  id, record_no, child_id, kindergarten_id, pickup_date, pickup_type,
  authorized_person_id, actual_pickup_person, actual_pickup_phone, actual_pickup_relationship,
  authorization_evidence, pickup_time, confirm_time, status,
  current_handler_role, current_handler_id, deadline,
  head_teacher_record, health_teacher_record, version, created_by, created_at, updated_at
) VALUES (
  'pr-002', 'CS20260601000002', 'c-002', 'kg-001', '2026-06-01', '离园',
  'ap-004', '李大强', '13800000004', '父亲',
  '身份证核验一致', '16:30:00', '16:35:00', 'review_passed',
  'kindergarten_principal', NULL, datetime('now', '+48 hours'),
  '赵老师：下午活动参与积极', '今日未发现异常，建议离园后注意饮食', 3, 'u-001', datetime('now'), datetime('now')
);

-- 第三类：退回补正（缺材料）
INSERT OR IGNORE INTO pickup_records (
  id, record_no, child_id, kindergarten_id, pickup_date, pickup_type,
  authorized_person_id, actual_pickup_person, actual_pickup_phone, actual_pickup_relationship,
  authorization_evidence, pickup_time, confirm_time, status,
  current_handler_role, current_handler_id, deadline,
  head_teacher_record, health_teacher_record, version, created_by, created_at, updated_at
) VALUES (
  'pr-003', 'CS20260601000003', 'c-003', 'kg-001', '2026-06-01', '离园',
  'ap-006', '王奶奶', '13800000099', '奶奶',
  '未上传身份证照片，仅口头说明', '16:40:00', '16:42:00', 'returned_for_correction',
  'registrar', 'u-001', datetime('now', '+12 hours'),
  '陈老师：离园时开心', NULL, 2, 'u-001', datetime('now'), datetime('now')
);

-- 第四类：异常留痕（未授权人员接走+超时临期）
INSERT OR IGNORE INTO pickup_records (
  id, record_no, child_id, kindergarten_id, pickup_date, pickup_type,
  authorized_person_id, actual_pickup_person, actual_pickup_phone, actual_pickup_relationship,
  authorization_evidence, pickup_time, confirm_time, status,
  current_handler_role, current_handler_id, deadline,
  head_teacher_record, health_teacher_record, version, created_by, created_at, updated_at
) VALUES (
  'pr-004', 'CS20260601000004', 'c-004', 'kg-001', '2026-06-02', '离园',
  NULL, '陌生男', '13900000000', '自称舅舅',
  '无法提供有效授权凭证，已登记紧急联系', '16:20:00', '16:25:00', 'abnormal_leave_trace',
  'kindergarten_principal', NULL, datetime('now', '+2 hours'),
  '刘老师：该人员非本班常见接送人，已电话联系家长张小军核实中',
  '离园前体温正常，情绪略显紧张，建议家长尽快确认',
  3, 'u-002', datetime('now'), datetime('now')
);

-- 附件（演示）
INSERT OR IGNORE INTO attachments (id, pickup_record_id, file_name, file_type, file_size, file_url, uploaded_by, upload_time, category) VALUES
('att-001', 'pr-001', '入园人脸识别截图.jpg', 'image/jpeg', 124000, 'https://example.com/files/pr001_face.jpg', 'u-001', datetime('now'), 'evidence'),
('att-002', 'pr-002', '离园身份证核验.pdf', 'application/pdf', 89000, 'https://example.com/files/pr002_id.pdf', 'u-001', datetime('now'), 'id_card'),
('att-003', 'pr-002', '离园授权委托书.jpg', 'image/jpeg', 156000, 'https://example.com/files/pr002_auth.jpg', 'u-001', datetime('now'), 'authorization'),
('att-004', 'pr-004', '陌生男子照片.jpg', 'image/jpeg', 203000, 'https://example.com/files/pr004_stranger.jpg', 'u-002', datetime('now'), 'evidence');

-- 处理记录（演示流转）
INSERT OR IGNORE INTO processing_records (id, pickup_record_id, action, from_status, to_status, handler_id, handler_role, handler_name, processing_time, opinion, evidence_required, evidence_provided, version_before, version_after) VALUES
('proc-001', 'pr-001', 'create', NULL, 'pending_review', 'u-001', 'registrar', '王小芳', datetime('now', '-5 hours'), '登记员创建6月1日明小明入园记录，资料齐全', NULL, '门禁记录、人脸识别', NULL, 1),
('proc-002', 'pr-002', 'create', NULL, 'pending_review', 'u-001', 'registrar', '王小芳', datetime('now', '-2 days'), '登记李小花6月1日离园记录', NULL, '身份证照片、授权书', NULL, 1),
('proc-003', 'pr-002', 'confirm_departure', 'pending_review', 'pending_review', 'u-003', 'auditor_supervisor', '张丽华', datetime('now', '-2 days', '+1 hour'), '离园确认签字完成，时间16:35', '离园确认时间', '签字截图', 1, 2),
('proc-004', 'pr-002', 'review_pass', 'pending_review', 'review_passed', 'u-003', 'auditor_supervisor', '张丽华', datetime('now', '-2 days', '+2 hours'), '资料齐全，审核通过，送园长复核', '授权凭证、接送人身份核验', '身份证+授权书', 2, 3),
('proc-005', 'pr-003', 'create', NULL, 'pending_review', 'u-001', 'registrar', '王小芳', datetime('now', '-1 day'), '王小虎6月1日离园，接送人王奶奶', NULL, '口头说明', NULL, 1),
('proc-006', 'pr-003', 'return_correction', 'pending_review', 'returned_for_correction', 'u-004', 'auditor_supervisor', '陈大伟', datetime('now', '-10 hours'), '缺王奶奶身份证照片及与家长的书面授权材料，请补正后重新提交', '补正：身份证照片、家长授权', NULL, 1, 2),
('proc-007', 'pr-004', 'create', NULL, 'pending_review', 'u-002', 'registrar', '李小梅', datetime('now', '-6 hours'), '张小月6月2日离园被陌生男子接走', NULL, '现场登记说明', NULL, 1),
('proc-008', 'pr-004', 'confirm_departure', 'pending_review', 'pending_review', 'u-003', 'auditor_supervisor', '张丽华', datetime('now', '-5 hours'), '紧急完成离园确认流程', '离园确认签字', '班主任补签字', 1, 2),
('proc-009', 'pr-004', 'abnormal_trace', 'pending_review', 'abnormal_leave_trace', 'u-003', 'auditor_supervisor', '张丽华', datetime('now', '-4 hours'), '存在未授权人员接走重大隐患，需园长复核后再同步', '异常原因+班主任/保健老师记录', '2条异常原因', 2, 3);

-- 审计备注
INSERT OR IGNORE INTO audit_remarks (id, pickup_record_id, remark, remark_type, created_by, created_at) VALUES
('ar-001', 'pr-001', '系统自动创建，流程进入待审核阶段', 'system', NULL, datetime('now', '-5 hours')),
('ar-002', 'pr-002', '接送审核主管审核通过：资料齐全，核验一致', 'manual', 'u-003', datetime('now', '-2 days', '+2 hours')),
('ar-003', 'pr-003', '审核主管退回补正：缺王奶奶身份证照片及家长书面授权', 'manual', 'u-004', datetime('now', '-10 hours')),
('ar-004', 'pr-004', '【高风险预警】未授权人员接走，请园长立即跟进家长联系确认', 'system', NULL, datetime('now', '-4 hours')),
('ar-005', 'pr-004', '已尝试联系家长张小军13800000007，暂未接通，已发短信通知，建议继续跟进', 'manual', 'u-003', datetime('now', '-3 hours'));

-- 异常原因
INSERT OR IGNORE INTO abnormal_reasons (id, pickup_record_id, reason_type, description, reported_by, reported_time, resolved, resolved_by, resolved_time, resolution_note) VALUES
('abr-001', 'pr-004', 'unauthorized_person', '接送人自称舅舅，但不在授权人列表中，无法提供有效的家长授权证明', 'u-003', datetime('now', '-4 hours'), 0, NULL, NULL, NULL),
('abr-002', 'pr-004', 'missing_materials', '仅现场登记了陌生男子照片及手机号，未留存身份证复印件、家长委托书等书面材料', 'u-003', datetime('now', '-4 hours'), 0, NULL, NULL, NULL);

-- 多添加几条不同状态的记录，方便筛选查看
INSERT OR IGNORE INTO pickup_records (
  id, record_no, child_id, kindergarten_id, pickup_date, pickup_type,
  authorized_person_id, actual_pickup_person, actual_pickup_phone, actual_pickup_relationship,
  authorization_evidence, pickup_time, confirm_time, status,
  current_handler_role, current_handler_id, deadline,
  head_teacher_record, health_teacher_record, version, created_by, created_at, updated_at
) VALUES
('pr-005', 'CS20260602000005', 'c-005', 'kg-001', '2026-06-02', '入园', 'ap-009', '孙大伟', '13800000009', '父亲', '人脸识别通过', '07:50:00', NULL, 'synced', NULL, NULL, NULL, '赵老师：入园表现稳定', '晨检正常', 3, 'u-002', datetime('now', '-1 day'), datetime('now', '-12 hours')),
('pr-006', 'CS20260602000006', 'c-001', 'kg-001', '2026-06-02', '离园', 'ap-002', '美兰', '13800000002', '母亲', '身份证核验通过', '16:30:00', '16:33:00', 'archived', NULL, NULL, NULL, '刘老师：今日表现好', '无异常', 5, 'u-001', datetime('now', '-2 days'), datetime('now', '-1 day')),
('pr-007', 'CS20260603000007', 'c-003', 'kg-001', '2026-06-03', '入园', 'ap-006', '王大力', '13800000006', '父亲', '门禁匹配', '08:02:00', NULL, 'pending_review', 'auditor_supervisor', NULL, datetime('now', '-2 hours'), '陈老师：稍迟到', '晨检36.8℃', 1, 'u-002', datetime('now', '-3 hours'), datetime('now', '-3 hours')),
('pr-008', 'CS20260531000008', 'c-002', 'kg-001', '2026-05-31', '离园', 'ap-005', '李秀英', '13800000005', '母亲', '人脸识别', '16:28:00', NULL, 'overdue', NULL, NULL, datetime('now', '-48 hours'), NULL, NULL, 2, 'u-001', datetime('now', '-3 days'), datetime('now', '-2 days'));

INSERT OR IGNORE INTO processing_records (id, pickup_record_id, action, from_status, to_status, handler_id, handler_role, handler_name, processing_time, opinion, evidence_required, evidence_provided, version_before, version_after) VALUES
('proc-010', 'pr-005', 'create', NULL, 'pending_review', 'u-002', 'registrar', '李小梅', datetime('now', '-1 day'), '创建孙小龙入园记录', NULL, NULL, NULL, 1),
('proc-011', 'pr-005', 'review_pass', 'pending_review', 'review_passed', 'u-004', 'auditor_supervisor', '陈大伟', datetime('now', '-1 day', '+1 hour'), '审核通过', NULL, NULL, 1, 2),
('proc-012', 'pr-005', 'sync', 'review_passed', 'synced', 'u-005', 'kindergarten_principal', '赵园长', datetime('now', '-12 hours'), '园长复核同步完成', NULL, NULL, 2, 3),
('proc-013', 'pr-006', 'create', NULL, 'pending_review', 'u-001', 'registrar', '王小芳', datetime('now', '-2 days'), '创建明小明离园', NULL, NULL, NULL, 1),
('proc-014', 'pr-006', 'confirm_departure', 'pending_review', 'pending_review', 'u-003', 'auditor_supervisor', '张丽华', datetime('now', '-2 days', '+1 hour'), '离园确认16:33', NULL, NULL, 1, 2),
('proc-015', 'pr-006', 'review_pass', 'pending_review', 'review_passed', 'u-003', 'auditor_supervisor', '张丽华', datetime('now', '-2 days', '+2 hours'), '通过', NULL, NULL, 2, 3),
('proc-016', 'pr-006', 'sync', 'review_passed', 'synced', 'u-005', 'kindergarten_principal', '赵园长', datetime('now', '-1 day', '+12 hours'), '同步', NULL, NULL, 3, 4),
('proc-017', 'pr-006', 'archive', 'synced', 'archived', 'u-005', 'kindergarten_principal', '赵园长', datetime('now', '-1 day'), '月底归档', NULL, NULL, 4, 5),
('proc-018', 'pr-008', 'create', NULL, 'pending_review', 'u-001', 'registrar', '王小芳', datetime('now', '-3 days'), '5月31日李小花离园记录', NULL, NULL, NULL, 1),
('proc-019', 'pr-008', 'overdue_push', 'pending_review', 'overdue', 'u-003', 'auditor_supervisor', '张丽华', datetime('now', '-2 days'), '逾期推进：截止时间已过约48小时，离园确认未完成', NULL, NULL, 1, 2);

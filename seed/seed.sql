-- 用户表 - 三类岗位
INSERT OR IGNORE INTO users (id, username, password, name, role) VALUES
(1, 'clerk', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', '张登记', 'clerk'),
(2, 'supervisor', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', '李主管', 'supervisor'),
(3, 'reviewer', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', '王复核', 'reviewer');

-- 导入批次
INSERT OR IGNORE INTO import_batches (id, batch_no, file_name, total_count, success_count, fail_count, imported_by, status) VALUES
(1, 'BATCH-2024-001', '官文清单2024-01月.xlsx', 10, 8, 2, 1, 'completed'),
(2, 'BATCH-2024-002', '官文清单2024-02月.xlsx', 5, 4, 1, 1, 'completed');

-- 官文处理单 - 覆盖各种状态和场景
INSERT OR IGNORE INTO official_documents
(id, doc_no, title, doc_type, applicant, patent_no, status, priority, due_date,
 import_batch_id, import_source, registered_by, registered_at,
 accepted_by, accepted_at, verified_by, verified_at,
 exception_reason, is_overdue, correction_count, remark) VALUES
-- 正常流程 - 待接单
(1, 'GW-2024-0001', '发明专利申请受理通知书', '受理通知书', '北京科技有限公司', 'CN202410001234.5', 'pending', 'high',
 datetime('now', '+7 days'), 1, '批量导入', 1, datetime('now', '-2 days'),
 NULL, NULL, NULL, NULL,
 NULL, 0, 0, '正常待接单单据'),

-- 正常流程 - 已接单
(2, 'GW-2024-0002', '实用新型专利授权通知书', '授权通知书', '上海创新科技', 'CN202420005678.9', 'accepted', 'normal',
 datetime('now', '+15 days'), 1, '批量导入', 1, datetime('now', '-5 days'),
 2, datetime('now', '-3 days'), NULL, NULL,
 NULL, 0, 0, '已接单，正在办理中'),

-- 正常流程 - 验收通过
(3, 'GW-2024-0003', '外观设计专利证书', '专利证书', '深圳设计公司', 'CN202430009012.3', 'verified', 'normal',
 datetime('now', '+30 days'), 1, '批量导入', 1, datetime('now', '-20 days'),
 2, datetime('now', '-18 days'), 3, datetime('now', '-10 days'),
 NULL, 0, 0, '已完成归档'),

-- 缺材料场景 - 待接单状态（登记员标记缺材料）
(4, 'GW-2024-0004', '发明专利实质审查请求书', '审查通知书', '广州制造集团', 'CN202410003456.7', 'pending', 'high',
 datetime('now', '+3 days'), 1, '批量导入', 1, datetime('now', '-4 days'),
 NULL, NULL, NULL, NULL,
 '缺少申请人身份证明文件、缺少委托书', 0, 1, '已退回补正，等待补充材料'),

-- 逾期场景 - 已接单状态
(5, 'GW-2024-0005', '专利年费缴纳通知书', '缴费通知书', '杭州电子科技', 'CN202310007890.1', 'accepted', 'urgent',
 datetime('now', '-2 days'), 1, '批量导入', 1, datetime('now', '-20 days'),
 2, datetime('now', '-15 days'), NULL, NULL,
 '年费缴纳期限已过，需尽快处理', 1, 0, '逾期预警，需加急办理'),

-- 退回补正场景 - 从已接单退回到待接单
(6, 'GW-2024-0006', '专利申请补正通知书', '补正通知书', '成都软件公司', 'CN202410002345.6', 'pending', 'high',
 datetime('now', '+5 days'), 2, '批量导入', 1, datetime('now', '-8 days'),
 2, datetime('now', '-6 days'), NULL, NULL,
 '权利要求书格式错误、说明书附图不清晰', 0, 2, '第二次补正，审核主管退回'),

-- 状态冲突示例 - 线上记录与导入来源不一致
(7, 'GW-2024-0007', '商标注册申请受理通知书', '商标通知书', '南京品牌公司', 'TM20240012345', 'accepted', 'normal',
 datetime('now', '+20 days'), 2, '批量导入', 1, datetime('now', '-10 days'),
 2, datetime('now', '-7 days'), NULL, NULL,
 NULL, 0, 0, '线上状态与导入时不一致，已同步更新'),

-- 验收通过 - 另一示例
(8, 'GW-2024-0008', '发明专利公布通知书', '公布通知书', '武汉研究院', 'CN202410006789.0', 'verified', 'low',
 datetime('now', '+60 days'), 1, '批量导入', 1, datetime('now', '-30 days'),
 2, datetime('now', '-25 days'), 3, datetime('now', '-5 days'),
 NULL, 0, 0, '正常流程完成归档'),

-- 待接单 - 另一示例
(9, 'GW-2024-0009', '实用新型专利申请受理通知书', '受理通知书', '西安创业公司', 'CN202420001234.5', 'pending', 'normal',
 datetime('now', '+10 days'), 2, '批量导入', 1, datetime('now', '-1 days'),
 NULL, NULL, NULL, NULL,
 NULL, 0, 0, '新导入单据');

-- 证据材料
INSERT OR IGNORE INTO doc_evidences (id, doc_id, file_name, file_type, file_size, uploaded_by) VALUES
(1, 2, '受理通知书扫描件.pdf', 'pdf', 2048000, 1),
(2, 2, '申请人委托书.pdf', 'pdf', 1024000, 1),
(3, 2, '专利说明书.pdf', 'pdf', 5120000, 2),
(4, 3, '授权证书原件.pdf', 'pdf', 3072000, 2),
(5, 3, '缴费凭证.png', 'png', 512000, 2),
(6, 3, '归档确认单.pdf', 'pdf', 1024000, 3),
(7, 5, '年费催缴通知.pdf', 'pdf', 1536000, 1),
(8, 6, '补正通知书.pdf', 'pdf', 2048000, 2),
(9, 6, '第一次补正材料.pdf', 'pdf', 4096000, 1),
(10, 7, '商标受理通知书.pdf', 'pdf', 2048000, 1);

-- 导入记录
INSERT OR IGNORE INTO import_records (id, batch_id, row_number, doc_no, title, status, fail_reason, is_duplicate, doc_id) VALUES
(1, 1, 1, 'GW-2024-0001', '发明专利申请受理通知书', 'success', NULL, 0, 1),
(2, 1, 2, 'GW-2024-0002', '实用新型专利授权通知书', 'success', NULL, 0, 2),
(3, 1, 3, 'GW-2024-0003', '外观设计专利证书', 'success', NULL, 0, 3),
(4, 1, 4, 'GW-2024-0004', '发明专利实质审查请求书', 'success', NULL, 0, 4),
(5, 1, 5, 'GW-2024-0005', '专利年费缴纳通知书', 'success', NULL, 0, 5),
(6, 1, 6, 'GW-2024-0008', '发明专利公布通知书', 'success', NULL, 0, 8),
(7, 1, 7, '', '', 'failed', '缺少官文号', 0, NULL),
(8, 1, 8, 'GW-2024-0003', '外观设计专利证书', 'failed', '官文号重复', 1, 3),
(9, 2, 1, 'GW-2024-0006', '专利申请补正通知书', 'success', NULL, 0, 6),
(10, 2, 2, 'GW-2024-0007', '商标注册申请受理通知书', 'success', NULL, 0, 7),
(11, 2, 3, 'GW-2024-0009', '实用新型专利申请受理通知书', 'success', NULL, 0, 9),
(12, 2, 4, 'GW-2024-0010', '无效宣告请求受理通知书', 'success', NULL, 0, NULL),
(13, 2, 5, '', '', 'failed', '缺少官文标题', 0, NULL);

-- 审计日志
INSERT OR IGNORE INTO audit_logs (id, doc_id, action, old_status, new_status, user_id, user_name, user_role, remark) VALUES
(1, 1, 'register', NULL, 'pending', 1, '张登记', 'clerk', '批量导入登记'),
(2, 2, 'register', NULL, 'pending', 1, '张登记', 'clerk', '批量导入登记'),
(3, 2, 'accept', 'pending', 'accepted', 2, '李主管', 'supervisor', '接单办理'),
(4, 3, 'register', NULL, 'pending', 1, '张登记', 'clerk', '批量导入登记'),
(5, 3, 'accept', 'pending', 'accepted', 2, '李主管', 'supervisor', '接单办理'),
(6, 3, 'verify', 'accepted', 'verified', 3, '王复核', 'reviewer', '复核通过，完成归档'),
(7, 4, 'register', NULL, 'pending', 1, '张登记', 'clerk', '批量导入登记'),
(8, 4, 'correction_request', 'pending', 'pending', 1, '张登记', 'clerk', '发起补正：缺少申请人身份证明文件'),
(9, 5, 'register', NULL, 'pending', 1, '张登记', 'clerk', '批量导入登记'),
(10, 5, 'accept', 'pending', 'accepted', 2, '李主管', 'supervisor', '接单办理，注意逾期风险'),
(11, 6, 'register', NULL, 'pending', 1, '张登记', 'clerk', '批量导入登记'),
(12, 6, 'accept', 'pending', 'accepted', 2, '李主管', 'supervisor', '接单办理'),
(13, 6, 'return_correction', 'accepted', 'pending', 2, '李主管', 'supervisor', '退回补正：权利要求书格式错误'),
(14, 6, 'correction_submit', 'pending', 'pending', 1, '张登记', 'clerk', '提交补正材料'),
(15, 7, 'register', NULL, 'pending', 1, '张登记', 'clerk', '批量导入登记'),
(16, 7, 'accept', 'pending', 'accepted', 2, '李主管', 'supervisor', '接单办理，已同步线上状态'),
(17, 8, 'register', NULL, 'pending', 1, '张登记', 'clerk', '批量导入登记'),
(18, 8, 'accept', 'pending', 'accepted', 2, '李主管', 'supervisor', '接单办理'),
(19, 8, 'verify', 'accepted', 'verified', 3, '王复核', 'reviewer', '复核通过，完成归档'),
(20, 9, 'register', NULL, 'pending', 1, '张登记', 'clerk', '批量导入登记');

-- 差异字段（线上记录与导入来源不一致）
INSERT OR IGNORE INTO field_diffs (id, doc_id, field, field_cn, old_value, new_value, source, detected_at) VALUES
-- GW-2024-0007 状态冲突：状态、优先级不一致
(1, 7, 'status', '状态', 'pending', 'accepted', 'import_vs_online', datetime('now', '-7 days')),
(2, 7, 'priority', '优先级', 'high', 'normal', 'import_vs_online', datetime('now', '-7 days')),
(3, 7, 'remark', '备注', '导入时备注', '线上状态与导入时不一致，已同步更新', 'import_vs_online', datetime('now', '-7 days')),
-- GW-2024-0005 逾期：是否逾期不一致
(4, 5, 'is_overdue', '是否逾期', '否', '是', 'system_detect', datetime('now', '-2 days')),
(5, 5, 'exception_reason', '异常原因', NULL, '年费缴纳期限已过，需尽快处理', 'system_detect', datetime('now', '-2 days')),
-- GW-2024-0004 缺材料：补正后的差异记录
(6, 4, 'correction_count', '补正次数', '0', '1', 'correction', datetime('now', '-3 days')),
(7, 4, 'exception_reason', '异常原因', NULL, '缺少申请人身份证明文件、缺少委托书', 'correction', datetime('now', '-3 days')),
-- GW-2024-0006 退回补正差异
(8, 6, 'status', '状态', 'accepted', 'pending', 'return_correction', datetime('now', '-6 days')),
(9, 6, 'correction_count', '补正次数', '1', '2', 'return_correction', datetime('now', '-6 days')),
(10, 6, 'exception_reason', '异常原因', '第一次补正不完整', '权利要求书格式错误、说明书附图不清晰', 'return_correction', datetime('now', '-6 days'));

-- 流转回执（与审计日志关联）
INSERT OR IGNORE INTO action_receipts (id, receipt_no, doc_id, action, old_status, new_status, handler_id, handler_name, handler_role, summary, audit_log_id) VALUES
-- GW-2024-0002 接单办理回执
(1, 'HZ-GW-2024-0002-JSD-0001', 2, 'accept', 'pending', 'accepted', 2, '李主管', 'supervisor', '官文处理审核主管接单办理，状态由待接单变更为已接单', 3),
-- GW-2024-0003 接单办理回执
(2, 'HZ-GW-2024-0003-JSD-0002', 3, 'accept', 'pending', 'accepted', 2, '李主管', 'supervisor', '官文处理审核主管接单办理，状态由待接单变更为已接单', 5),
-- GW-2024-0003 验收通过回执
(3, 'HZ-GW-2024-0003-YSD-0003', 3, 'verify', 'accepted', 'verified', 3, '王复核', 'reviewer', '知识产权代理所复核负责人验收通过，状态由已接单变更为验收通过', 6),
-- GW-2024-0004 发起补正回执
(4, 'HZ-GW-2024-0004-BZD-0004', 4, 'correction_request', 'pending', 'pending', 1, '张登记', 'clerk', '官文处理登记员发起补正：缺少申请人身份证明文件', 8),
-- GW-2024-0005 接单办理回执
(5, 'HZ-GW-2024-0005-JSD-0005', 5, 'accept', 'pending', 'accepted', 2, '李主管', 'supervisor', '官文处理审核主管接单办理，状态由待接单变更为已接单', 10),
-- GW-2024-0006 接单办理回执
(6, 'HZ-GW-2024-0006-JSD-0006', 6, 'accept', 'pending', 'accepted', 2, '李主管', 'supervisor', '官文处理审核主管接单办理，状态由待接单变更为已接单', 12),
-- GW-2024-0006 退回补正回执
(7, 'HZ-GW-2024-0006-THD-0007', 6, 'return_correction', 'accepted', 'pending', 2, '李主管', 'supervisor', '官文处理审核主管退回补正：权利要求书格式错误', 13),
-- GW-2024-0006 提交补正回执
(8, 'HZ-GW-2024-0006-TJD-0008', 6, 'correction_submit', 'pending', 'pending', 1, '张登记', 'clerk', '官文处理登记员提交补正材料', 14),
-- GW-2024-0007 接单办理回执
(9, 'HZ-GW-2024-0007-JSD-0009', 7, 'accept', 'pending', 'accepted', 2, '李主管', 'supervisor', '官文处理审核主管接单办理，状态由待接单变更为已接单', 16),
-- GW-2024-0008 接单办理回执
(10, 'HZ-GW-2024-0008-JSD-0010', 8, 'accept', 'pending', 'accepted', 2, '李主管', 'supervisor', '官文处理审核主管接单办理，状态由待接单变更为已接单', 18),
-- GW-2024-0008 验收通过回执
(11, 'HZ-GW-2024-0008-YSD-0011', 8, 'verify', 'accepted', 'verified', 3, '王复核', 'reviewer', '知识产权代理所复核负责人验收通过，状态由已接单变更为验收通过', 19);

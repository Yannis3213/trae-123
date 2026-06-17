-- 生鲜超市-月底集中处理促销任务系统 样例数据

-- 用户数据
INSERT OR IGNORE INTO users (id, username, password, name, role, store, area) VALUES
(1, 'buyer01', '123456', '张采购', 'buyer', NULL, '华东区'),
(2, 'buyer02', '123456', '李采购', 'buyer', NULL, '华东区'),
(3, 'store01', '123456', '王主管', 'store_manager', '朝阳门店', '华东区'),
(4, 'store02', '123456', '赵主管', 'store_manager', '海淀门店', '华东区'),
(5, 'store03', '123456', '刘主管', 'store_manager', '西城门店', '华东区'),
(6, 'super01', '123456', '陈督导', 'area_supervisor', NULL, '华东区'),
(7, 'super02', '123456', '杨督导', 'area_supervisor', NULL, '华东区');

-- 促销任务数据
INSERT OR IGNORE INTO promotion_tasks (
    id, task_no, title, description, category, promotion_type, store,
    start_date, end_date, deadline, budget, actual_cost, status, current_role,
    buyer_id, store_manager_id, area_supervisor_id, created_by,
    last_assigned_at, process_deadline, review_deadline, is_overdue, overdue_level,
    return_reason, failure_reason,
    process_overdue, review_overdue, process_overdue_user_id, review_overdue_user_id,
    process_overdue_reason, review_overdue_reason,
    process_overdue_user_name, review_overdue_user_name
) VALUES
-- 1. 待分派 - 采购员刚创建，待分派给门店主管
(1, 'CX202406001', '6月底生鲜促销活动-朝阳店', '6月底生鲜水果专区促销活动，预计客流量提升30%', '生鲜水果', '打折促销', '朝阳门店',
 '2024-06-25', '2024-06-30', '2024-06-28', 50000.00, 0, 'pending_assign', 'buyer',
 1, NULL, NULL, 1,
 NULL, NULL, NULL, 0, 'normal', NULL, NULL,
 0, 0, NULL, NULL, NULL, NULL, NULL, NULL),

-- 2. 待分派 - 另一笔
(2, 'CX202406002', '6月底肉类促销-海淀店', '月底肉类清仓促销，配合端午假期', '肉禽蛋品', '满减活动', '海淀门店',
 '2024-06-26', '2024-06-30', '2024-06-28', 80000.00, 0, 'pending_assign', 'buyer',
 1, NULL, NULL, 1,
 NULL, NULL, NULL, 0, 'normal', NULL, NULL,
 0, 0, NULL, NULL, NULL, NULL, NULL, NULL),

-- 3. 已转办 - 已分派给门店主管处理
(3, 'CX202406003', '6月蔬菜促销活动-西城店', '月底蔬菜专区买一送一活动', '蔬菜', '买赠活动', '西城门店',
 '2024-06-24', '2024-06-30', '2024-06-27', 30000.00, 0, 'assigned', 'store_manager',
 2, 5, NULL, 2,
 '2024-06-20 10:00:00', '2024-06-26 18:00:00', NULL, 0, 'warning', NULL, NULL,
 0, 0, NULL, NULL, NULL, NULL, NULL, NULL),

-- 4. 已转办 - 处理超时（设置过去的 deadline 让系统自动识别）
(4, 'CX202406004', '6月底水产促销-朝阳店', '月底活鲜水产品促销', '水产海鲜', '限时特价', '朝阳门店',
 '2024-06-26', '2024-06-30', '2024-06-29', 45000.00, 0, 'assigned', 'store_manager',
 1, 3, NULL, 1,
 '2024-06-21 09:30:00', '2024-01-27 18:00:00', NULL, 1, 'overdue', NULL, '门店主管未按时提交过程核验',
 1, 0, 3, NULL, '门店主管超过处理截止时间未提交过程核验', NULL, '王主管', NULL),

-- 5. 处理中 - 门店主管正在处理
(5, 'CX202406005', '6月熟食促销-海淀店', '月底熟食卤味专区促销', '熟食烘焙', '组合套餐', '海淀门店',
 '2024-06-23', '2024-06-30', '2024-06-28', 25000.00, 0, 'in_progress', 'store_manager',
 2, 4, NULL, 2,
 '2024-06-19 14:00:00', '2024-06-27 18:00:00', NULL, 0, 'normal', NULL, NULL,
 0, 0, NULL, NULL, NULL, NULL, NULL, NULL),

-- 6. 待复核 - 门店主管已提交，待区域督导复核
(6, 'CX202406006', '6月奶制品促销-朝阳店', '月底牛奶酸奶促销活动', '乳品饮料', '第二件半价', '朝阳门店',
 '2024-06-20', '2024-06-30', '2024-06-25', 35000.00, 32000.00, 'pending_review', 'area_supervisor',
 1, 3, 6, 1,
 '2024-06-18 08:00:00', '2024-06-22 18:00:00', '2024-06-25 18:00:00', 0, 'normal', NULL, NULL,
 0, 0, NULL, NULL, NULL, NULL, NULL, NULL),

-- 7. 待复核 - 复核超时
(7, 'CX202406007', '6月零食促销-西城店', '月底休闲零食促销', '休闲食品', '满99减30', '西城门店',
 '2024-06-21', '2024-06-30', '2024-06-26', 60000.00, 55000.00, 'pending_review', 'area_supervisor',
 2, 5, 6, 2,
 '2024-06-17 11:00:00', '2024-06-23 18:00:00', '2024-01-26 18:00:00', 1, 'overdue', NULL, '区域督导超时未复核',
 0, 1, NULL, 6, NULL, '区域督导超过复核截止时间未完成复核', NULL, '陈督导'),

-- 8. 已回访 - 区域督导已复核通过
(8, 'CX202406008', '6月粮油促销-海淀店', '月底米面油促销活动', '粮油调味', '会员专享价', '海淀门店',
 '2024-06-15', '2024-06-30', '2024-06-24', 100000.00, 92000.00, 'reviewed', 'buyer',
 1, 4, 6, 1,
 '2024-06-10 10:00:00', '2024-06-20 18:00:00', '2024-06-24 18:00:00', 0, 'normal', NULL, NULL,
 0, 0, NULL, NULL, NULL, NULL, NULL, NULL),

-- 9. 已回访 - 另一笔
(9, 'CX202406009', '6月酒饮促销-朝阳店', '月底酒水饮料促销', '酒水饮料', '买一送一', '朝阳门店',
 '2024-06-18', '2024-06-30', '2024-06-25', 75000.00, 68000.00, 'reviewed', 'buyer',
 2, 3, 7, 2,
 '2024-06-12 15:00:00', '2024-06-21 18:00:00', '2024-06-25 18:00:00', 0, 'normal', NULL, NULL,
 0, 0, NULL, NULL, NULL, NULL, NULL, NULL),

-- 10. 已退回 - 督导退回需要补正
(10, 'CX202406010', '6月日用百货促销-西城店', '月底日用百货促销活动', '日用百货', '满200减50', '西城门店',
 '2024-06-22', '2024-06-30', '2024-06-27', 40000.00, 0, 'returned', 'store_manager',
 1, 5, 6, 1,
 '2024-06-16 09:00:00', '2024-06-24 18:00:00', NULL, 0, 'warning', '过程核验证据不足，缺少现场照片和销售数据', NULL,
 0, 0, NULL, NULL, NULL, NULL, NULL, NULL),

-- 11. 已归档
(11, 'CX202405001', '5月劳动节促销-朝阳店', '5月劳动节生鲜促销活动', '综合', '全场促销', '朝阳门店',
 '2024-05-01', '2024-05-05', '2024-05-08', 120000.00, 115000.00, 'completed', 'buyer',
 1, 3, 6, 1,
 '2024-04-25 10:00:00', '2024-05-03 18:00:00', '2024-05-08 18:00:00', 0, 'normal', NULL, NULL,
 0, 0, NULL, NULL, NULL, NULL, NULL, NULL),

-- 12. 已归档 - 完整贯通流程（办理→提交→退回→补正→再提交→复核→归档）
(12, 'CX202406012', '6月底零食促销完整流程样例-朝阳店', '完整证据链演示任务，含退回补正全流程', '休闲食品', '满减活动', '朝阳门店',
 '2024-06-20', '2024-06-30', '2024-06-29', 68000.00, 62500.00, 'completed', 'buyer',
 1, 3, 6, 1,
 '2024-06-21 09:00:00', '2024-06-24 18:00:00', '2024-06-27 18:00:00', 0, 'normal', '过程核验证据不足，已补正', NULL,
 0, 0, NULL, NULL, NULL, NULL, NULL, NULL),

-- 13. 待归档 - 批量归档样例
(13, 'CX202406013', '7月初蔬菜促销-海淀店', '批量归档演示任务', '蔬菜', '限时折扣', '海淀门店',
 '2024-07-01', '2024-07-07', '2024-07-10', 55000.00, 51000.00, 'reviewed', 'buyer',
 2, 4, 6, 1,
 '2024-06-28 10:00:00', '2024-07-02 18:00:00', '2024-07-05 18:00:00', 0, 'normal', NULL, NULL,
 0, 0, NULL, NULL, NULL, NULL, NULL, NULL),

-- 14. 办理中 - 批量提交复核样例
(14, 'CX202406014', '7月初奶制品促销-朝阳店', '批量提交复核演示任务', '奶制品', '买赠活动', '朝阳门店',
 '2024-07-01', '2024-07-07', '2024-07-10', 42000.00, 0, 'in_progress', 'store_manager',
 1, 3, 6, 1,
 '2024-06-28 10:00:00', '2024-07-03 18:00:00', '2024-07-08 18:00:00', 0, 'normal', NULL, NULL,
 0, 0, NULL, NULL, NULL, NULL, NULL, NULL);

-- 证据表
INSERT OR IGNORE INTO task_evidences (
    id, task_id, audit_log_id, uploader_id, uploader_name, evidence_type,
    title, description, file_url, file_name, file_size
) VALUES
(1, 5, 13, 4, '赵主管', 'process',
 '现场布置照片1', '海淀店熟食促销现场布置', '/evidence/task5-process-1.jpg', 'task5-process-1.jpg', 1024000),
(2, 5, 53, 4, '赵主管', 'process',
 '促销活动方案', '5月熟食促销活动策划方案', '/evidence/task5-plan.pdf', 'task5-plan.pdf', 512000),
(3, 6, 16, 3, '王主管', 'process',
 '促销活动现场', '朝阳店奶制品促销活动现场照片', '/evidence/task6-process-1.jpg', 'task6-process-1.jpg', 2048000),
(4, 6, 18, 3, '王主管', 'process',
 '销售日报表', '活动期间销售数据报表', '/evidence/task6-submit-1.pdf', 'task6-submit-1.pdf', 768000),
(5, 6, 54, 3, '王主管', 'process',
 '顾客反馈记录', '促销活动顾客满意度调查记录', '/evidence/task6-feedback.xlsx', 'task6-feedback.xlsx', 128000),
(6, 7, 21, 5, '刘主管', 'process',
 '活动现场照片', '西城店零食促销现场', '/evidence/task7-process-1.jpg', 'task7-process-1.jpg', 1536000),
(7, 7, 22, 5, '刘主管', 'process',
 '过程核验报告', '促销活动过程核验报告', '/evidence/task7-submit-1.pdf', 'task7-submit-1.pdf', 896000),
(8, 8, 25, 4, '赵主管', 'process',
 '活动现场照片', '海淀店粮油促销现场', '/evidence/task8-process-1.jpg', 'task8-process-1.jpg', 1792000),
(9, 8, 26, 4, '赵主管', 'process',
 '过程核验资料', '活动过程核验完整资料', '/evidence/task8-submit-1.pdf', 'task8-submit-1.pdf', 640000),
(10, 8, 27, 6, '陈督导', 'review',
 '复核报告', '区域督导复核报告', '/evidence/task8-review-1.pdf', 'task8-review-1.pdf', 384000),
(11, 9, 30, 3, '王主管', 'process',
 '活动现场照片', '朝阳店酒饮促销现场', '/evidence/task9-process-1.jpg', 'task9-process-1.jpg', 1920000),
(12, 9, 31, 3, '王主管', 'process',
 '过程核验资料', '活动过程核验完整资料', '/evidence/task9-submit-1.pdf', 'task9-submit-1.pdf', 576000),
(13, 9, 32, 7, '杨督导', 'review',
 '复核报告', '区域督导复核报告', '/evidence/task9-review-1.pdf', 'task9-review-1.pdf', 448000),
(14, 10, 36, 5, '刘主管', 'process',
 '过程核验资料', '促销活动过程核验资料', '/evidence/task10-submit-1.pdf', 'task10-submit-1.pdf', 512000),
(15, 10, 37, 6, '陈督导', 'correction',
 '退回补正说明', '退回原因说明及要求补充的证据清单', '/evidence/task10-return.docx', 'task10-return.docx', 64000),
(16, 11, 40, 3, '王主管', 'process',
 '活动现场照片', '朝阳店5月促销现场', '/evidence/task11-process-1.jpg', 'task11-process-1.jpg', 2048000),
(17, 11, 41, 3, '王主管', 'process',
 '过程核验资料', '5月活动过程核验完整资料', '/evidence/task11-submit-1.pdf', 'task11-submit-1.pdf', 832000),
(18, 11, 42, 6, '陈督导', 'review',
 '复核报告', '5月区域督导复核报告', '/evidence/task11-review-1.pdf', 'task11-review-1.pdf', 576000),
(19, 11, 43, 1, '张采购', 'archive',
 '归档凭证', '促销任务最终归档凭证', '/evidence/task11-archive.pdf', 'task11-archive.pdf', 256000),
(20, 1, 2, 1, '张采购', 'register',
 '促销任务登记单', '6月底生鲜促销任务登记凭证', '/evidence/task1-register.pdf', 'task1-register.pdf', 128000),
(21, 4, 10, 1, '张采购', 'register',
 '水产促销登记单', '6月底水产促销任务登记凭证', '/evidence/task4-register.pdf', 'task4-register.pdf', 192000),

-- 任务12 - 完整贯通流程证据链（7条）
(22, 12, 46, 3, '王主管', 'process',
 '办理现场照片', '朝阳店零食促销活动开始办理现场照片', '/evidence/task12-process-1.jpg', 'task12-process-1.jpg', 2150400),
(23, 12, 47, 3, '王主管', 'process',
 '第一次过程核验资料', '零食促销第一次过程核验报告（证据不足版）', '/evidence/task12-submit-1.pdf', 'task12-submit-1.pdf', 640000),
(24, 12, 48, 6, '陈督导', 'correction',
 '退回补正通知书', '区域督导退回补正通知书及证据清单', '/evidence/task12-return.docx', 'task12-return.docx', 76800),
(25, 12, 49, 3, '王主管', 'correction',
 '补正材料汇总', '门店主管补正办理材料汇总（含现场照片+销售数据）', '/evidence/task12-correction.zip', 'task12-correction.zip', 3200000),
(26, 12, 50, 3, '王主管', 'process',
 '第二次过程核验资料', '补正后再次提交的完整过程核验报告', '/evidence/task12-submit-2.pdf', 'task12-submit-2.pdf', 960000),
(27, 12, 51, 6, '陈督导', 'review',
 '复核确认报告', '区域督导复核确认报告（补正后通过）', '/evidence/task12-review.pdf', 'task12-review.pdf', 480000),
(28, 12, 52, 1, '张采购', 'archive',
 '最终归档凭证', '促销任务最终归档凭证（含全流程证据清单）', '/evidence/task12-archive.pdf', 'task12-archive.pdf', 320000),

-- 任务13 - 批量归档样例（reviewed状态，带复核证据）
(29, 13, 59, 4, '赵主管', 'process',
 '蔬菜促销现场照片', '海淀店蔬菜促销活动现场照片', '/evidence/task13-process.jpg', 'task13-process.jpg', 1792000),
(30, 13, 60, 6, '陈督导', 'review',
 '批量复核确认报告', '区域督导批量复核确认报告', '/evidence/task13-review.pdf', 'task13-review.pdf', 448000),

-- 任务14 - 批量提交复核样例（in_progress状态，带过程证据）
(31, 14, 63, 3, '王主管', 'process',
 '奶制品促销现场照片', '朝阳店奶制品促销现场', '/evidence/task14-process.jpg', 'task14-process.jpg', 2048000);

-- 审计日志（带 task_no 和 evidence_id 关联）
INSERT OR IGNORE INTO task_audit_logs (
    id, task_id, task_no, operator_id, operator_name, operator_role,
    action, from_status, to_status, remark, evidence_url, evidence_id, created_at
) VALUES
-- 任务1 - 待分派
(1, 1, 'CX202406001', 1, '张采购', 'buyer',
 'create', NULL, 'pending_assign', '创建促销任务，待分派', NULL, NULL, '2024-06-20 09:00:00'),
(2, 1, 'CX202406001', 1, '张采购', 'buyer',
 'evidence', 'pending_assign', 'pending_assign', '补充促销任务登记凭证', '/evidence/task1-register.pdf', 20, '2024-06-20 09:15:00'),

-- 任务2 - 待分派
(3, 2, 'CX202406002', 1, '张采购', 'buyer',
 'create', NULL, 'pending_assign', '创建促销任务，待分派', NULL, NULL, '2024-06-20 10:00:00'),

-- 任务3 - 已转办
(4, 3, 'CX202406003', 2, '李采购', 'buyer',
 'create', NULL, 'pending_assign', '创建促销任务', NULL, NULL, '2024-06-19 10:00:00'),
(5, 3, 'CX202406003', 2, '李采购', 'buyer',
 'assign', 'pending_assign', 'assigned', '分派给西城店刘主管处理', NULL, NULL, '2024-06-20 10:00:00'),

-- 任务4 - 处理超时
(6, 4, 'CX202406004', 1, '张采购', 'buyer',
 'create', NULL, 'pending_assign', '创建促销任务', NULL, NULL, '2024-01-20 09:30:00'),
(7, 4, 'CX202406004', 1, '张采购', 'buyer',
 'assign', 'pending_assign', 'assigned', '分派给朝阳店王主管处理', NULL, NULL, '2024-01-21 09:30:00'),
(8, 4, 'CX202406004', 3, '王主管', 'store_manager',
 'process', 'assigned', 'in_progress', '开始处理水产促销任务', NULL, NULL, '2024-01-22 09:00:00'),
(9, 4, 'CX202406004', 3, '王主管', 'store_manager',
 'process', 'in_progress', 'assigned', '中途暂停处理', NULL, NULL, '2024-01-23 18:00:00'),
(10, 4, 'CX202406004', 1, '张采购', 'buyer',
 'evidence', 'assigned', 'assigned', '补充水产促销任务登记凭证', '/evidence/task4-register.pdf', 21, '2024-01-21 10:00:00'),

-- 任务5 - 处理中
(11, 5, 'CX202406005', 2, '李采购', 'buyer',
 'create', NULL, 'pending_assign', '创建促销任务', NULL, NULL, '2024-06-18 14:00:00'),
(12, 5, 'CX202406005', 2, '李采购', 'buyer',
 'assign', 'pending_assign', 'assigned', '分派给海淀店赵主管处理', NULL, NULL, '2024-06-19 14:00:00'),
(13, 5, 'CX202406005', 4, '赵主管', 'store_manager',
 'process', 'assigned', 'in_progress', '开始处理促销任务，已布置现场', '/evidence/task5-process-1.jpg', 1, '2024-06-22 09:00:00'),

-- 任务6 - 待复核
(14, 6, 'CX202406006', 1, '张采购', 'buyer',
 'create', NULL, 'pending_assign', '创建促销任务', NULL, NULL, '2024-06-16 08:00:00'),
(15, 6, 'CX202406006', 1, '张采购', 'buyer',
 'assign', 'pending_assign', 'assigned', '分派给朝阳店王主管处理', NULL, NULL, '2024-06-18 08:00:00'),
(16, 6, 'CX202406006', 3, '王主管', 'store_manager',
 'process', 'assigned', 'in_progress', '开始执行促销活动', '/evidence/task6-process-1.jpg', 3, '2024-06-19 10:00:00'),
(17, 6, 'CX202406006', 3, '王主管', 'store_manager',
 'evidence', 'in_progress', 'in_progress', '补充现场照片证据', NULL, NULL, '2024-06-20 10:00:00'),
(18, 6, 'CX202406006', 3, '王主管', 'store_manager',
 'submit', 'in_progress', 'pending_review', '提交过程核验，申请复核', '/evidence/task6-submit-1.pdf', 4, '2024-06-21 18:00:00'),

-- 任务7 - 复核超时
(19, 7, 'CX202406007', 2, '李采购', 'buyer',
 'create', NULL, 'pending_assign', '创建促销任务', NULL, NULL, '2024-01-15 11:00:00'),
(20, 7, 'CX202406007', 2, '李采购', 'buyer',
 'assign', 'pending_assign', 'assigned', '分派给西城店刘主管处理', NULL, NULL, '2024-01-17 11:00:00'),
(21, 7, 'CX202406007', 5, '刘主管', 'store_manager',
 'process', 'assigned', 'in_progress', '开始执行促销活动', '/evidence/task7-process-1.jpg', 6, '2024-01-19 09:00:00'),
(22, 7, 'CX202406007', 5, '刘主管', 'store_manager',
 'submit', 'in_progress', 'pending_review', '提交过程核验，申请复核', '/evidence/task7-submit-1.pdf', 7, '2024-01-22 16:00:00'),

-- 任务8 - 已回访
(23, 8, 'CX202406008', 1, '张采购', 'buyer',
 'create', NULL, 'pending_assign', '创建促销任务', NULL, NULL, '2024-06-08 10:00:00'),
(24, 8, 'CX202406008', 1, '张采购', 'buyer',
 'assign', 'pending_assign', 'assigned', '分派给海淀店赵主管处理', NULL, NULL, '2024-06-10 10:00:00'),
(25, 8, 'CX202406008', 4, '赵主管', 'store_manager',
 'process', 'assigned', 'in_progress', '开始执行促销活动', '/evidence/task8-process-1.jpg', 8, '2024-06-14 09:00:00'),
(26, 8, 'CX202406008', 4, '赵主管', 'store_manager',
 'submit', 'in_progress', 'pending_review', '提交过程核验，申请复核', '/evidence/task8-submit-1.pdf', 9, '2024-06-19 18:00:00'),
(27, 8, 'CX202406008', 6, '陈督导', 'area_supervisor',
 'review', 'pending_review', 'reviewed', '复核通过，销售数据达标', '/evidence/task8-review-1.pdf', 10, '2024-06-22 14:00:00'),

-- 任务9 - 已回访
(28, 9, 'CX202406009', 2, '李采购', 'buyer',
 'create', NULL, 'pending_assign', '创建促销任务', NULL, NULL, '2024-06-10 15:00:00'),
(29, 9, 'CX202406009', 2, '李采购', 'buyer',
 'assign', 'pending_assign', 'assigned', '分派给朝阳店王主管处理', NULL, NULL, '2024-06-12 15:00:00'),
(30, 9, 'CX202406009', 3, '王主管', 'store_manager',
 'process', 'assigned', 'in_progress', '开始执行促销活动', '/evidence/task9-process-1.jpg', 11, '2024-06-16 10:00:00'),
(31, 9, 'CX202406009', 3, '王主管', 'store_manager',
 'submit', 'in_progress', 'pending_review', '提交过程核验，申请复核', '/evidence/task9-submit-1.pdf', 12, '2024-06-20 17:00:00'),
(32, 9, 'CX202406009', 7, '杨督导', 'area_supervisor',
 'review', 'pending_review', 'reviewed', '复核通过，活动效果良好', '/evidence/task9-review-1.pdf', 13, '2024-06-23 11:00:00'),

-- 任务10 - 已退回
(33, 10, 'CX202406010', 1, '张采购', 'buyer',
 'create', NULL, 'pending_assign', '创建促销任务', NULL, NULL, '2024-06-14 09:00:00'),
(34, 10, 'CX202406010', 1, '张采购', 'buyer',
 'assign', 'pending_assign', 'assigned', '分派给西城店刘主管处理', NULL, NULL, '2024-06-16 09:00:00'),
(35, 10, 'CX202406010', 5, '刘主管', 'store_manager',
 'process', 'assigned', 'in_progress', '开始执行促销活动', NULL, NULL, '2024-06-18 09:00:00'),
(36, 10, 'CX202406010', 5, '刘主管', 'store_manager',
 'submit', 'in_progress', 'pending_review', '提交过程核验，申请复核', '/evidence/task10-submit-1.pdf', 14, '2024-06-21 18:00:00'),
(37, 10, 'CX202406010', 6, '陈督导', 'area_supervisor',
 'return', 'pending_review', 'returned', '退回补正：过程核验证据不足，缺少现场照片和销售数据', '/evidence/task10-return.docx', 15, '2024-06-22 16:00:00'),

-- 任务11 - 已归档（完整流程）
(38, 11, 'CX202405001', 1, '张采购', 'buyer',
 'create', NULL, 'pending_assign', '创建促销任务', NULL, NULL, '2024-04-20 10:00:00'),
(39, 11, 'CX202405001', 1, '张采购', 'buyer',
 'assign', 'pending_assign', 'assigned', '分派给朝阳店王主管处理', NULL, NULL, '2024-04-25 10:00:00'),
(40, 11, 'CX202405001', 3, '王主管', 'store_manager',
 'process', 'assigned', 'in_progress', '开始执行促销活动', '/evidence/task11-process-1.jpg', 16, '2024-04-30 09:00:00'),
(41, 11, 'CX202405001', 3, '王主管', 'store_manager',
 'submit', 'in_progress', 'pending_review', '提交过程核验，申请复核', '/evidence/task11-submit-1.pdf', 17, '2024-05-06 18:00:00'),
(42, 11, 'CX202405001', 6, '陈督导', 'area_supervisor',
 'review', 'pending_review', 'reviewed', '复核通过', '/evidence/task11-review-1.pdf', 18, '2024-05-07 16:00:00'),
(43, 11, 'CX202405001', 1, '张采购', 'buyer',
 'archive', 'reviewed', 'completed', '任务归档', '/evidence/task11-archive.pdf', 19, '2024-05-10 10:00:00'),

-- 任务12 - 完整贯通流程（办理→提交→退回→补正→再提交→复核→归档）
(44, 12, 'CX202406012', 1, '张采购', 'buyer',
 'create', NULL, 'pending_assign', '创建促销任务（完整证据链演示）', NULL, NULL, '2024-06-20 09:00:00'),
(45, 12, 'CX202406012', 1, '张采购', 'buyer',
 'assign', 'pending_assign', 'assigned', '分派给朝阳店王主管处理', NULL, NULL, '2024-06-21 09:00:00'),
(46, 12, 'CX202406012', 3, '王主管', 'store_manager',
 'process', 'assigned', 'in_progress', '开始办理促销活动，已布置现场', '/evidence/task12-process-1.jpg', 22, '2024-06-22 10:00:00'),
(47, 12, 'CX202406012', 3, '王主管', 'store_manager',
 'submit', 'in_progress', 'pending_review', '第一次提交过程核验，申请复核', '/evidence/task12-submit-1.pdf', 23, '2024-06-24 16:00:00'),
(48, 12, 'CX202406012', 6, '陈督导', 'area_supervisor',
 'return', 'pending_review', 'returned', '退回补正：证据不足，缺少现场照片和销售数据', '/evidence/task12-return.docx', 24, '2024-06-25 11:00:00'),
(49, 12, 'CX202406012', 3, '王主管', 'store_manager',
 'correct', 'returned', 'in_progress', '补正办理：补充现场照片和销售日报表', '/evidence/task12-correction.zip', 25, '2024-06-25 16:00:00'),
(50, 12, 'CX202406012', 3, '王主管', 'store_manager',
 'submit', 'in_progress', 'pending_review', '补正后再次提交过程核验', '/evidence/task12-submit-2.pdf', 26, '2024-06-26 10:00:00'),
(51, 12, 'CX202406012', 6, '陈督导', 'area_supervisor',
 'review', 'pending_review', 'reviewed', '复核通过：补正材料完整，销售数据达标', '/evidence/task12-review.pdf', 27, '2024-06-27 15:00:00'),
(52, 12, 'CX202406012', 1, '张采购', 'buyer',
 'archive', 'reviewed', 'completed', '任务归档（完整证据链）', '/evidence/task12-archive.pdf', 28, '2024-06-28 09:00:00'),

-- 补充：任务5 额外补充证据（活动方案）
(53, 5, 'CX202406005', 4, '赵主管', 'store_manager',
 'evidence', 'in_progress', 'in_progress', '补充促销活动策划方案证据', '/evidence/task5-plan.pdf', 2, '2024-06-22 10:00:00'),

-- 补充：任务6 额外补充证据（顾客反馈）
(54, 6, 'CX202406006', 3, '王主管', 'store_manager',
 'evidence', 'in_progress', 'in_progress', '补充顾客反馈记录证据', '/evidence/task6-feedback.xlsx', 5, '2024-06-20 11:00:00'),

-- 任务13 - 批量归档样例（已复核，待归档）
(55, 13, 'CX202406013', 2, '李采购', 'buyer',
 'create', NULL, 'pending_assign', '创建促销任务', NULL, NULL, '2024-06-28 10:00:00'),
(56, 13, 'CX202406013', 2, '李采购', 'buyer',
 'assign', 'pending_assign', 'assigned', '分派给海淀店赵主管处理', NULL, NULL, '2024-06-28 14:00:00'),
(57, 13, 'CX202406013', 4, '赵主管', 'store_manager',
 'process', 'assigned', 'in_progress', '开始执行蔬菜促销活动', NULL, NULL, '2024-07-01 09:00:00'),
(58, 13, 'CX202406013', 4, '赵主管', 'store_manager',
 'submit', 'in_progress', 'pending_review', '提交过程核验，申请复核', NULL, NULL, '2024-07-03 18:00:00'),
(59, 13, 'CX202406013', 4, '赵主管', 'store_manager',
 'evidence', 'pending_review', 'pending_review', '补充蔬菜促销现场照片证据', '/evidence/task13-process.jpg', 29, '2024-07-01 10:00:00'),
(60, 13, 'CX202406013', 6, '陈督导', 'area_supervisor',
 'review', 'pending_review', 'reviewed', '批量复核通过，销售数据达标', '/evidence/task13-review.pdf', 30, '2024-07-05 14:00:00'),

-- 任务14 - 批量提交复核样例（办理中）
(61, 14, 'CX202406014', 1, '张采购', 'buyer',
 'create', NULL, 'pending_assign', '创建促销任务', NULL, NULL, '2024-06-28 10:00:00'),
(62, 14, 'CX202406014', 1, '张采购', 'buyer',
 'assign', 'pending_assign', 'assigned', '分派给朝阳店王主管处理', NULL, NULL, '2024-06-28 14:00:00'),
(63, 14, 'CX202406014', 3, '王主管', 'store_manager',
 'process', 'assigned', 'in_progress', '开始执行奶制品促销活动', '/evidence/task14-process.jpg', 31, '2024-07-01 09:00:00');

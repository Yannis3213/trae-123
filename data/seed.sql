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
    return_reason, failure_reason
) VALUES
-- 待分派 - 采购员刚创建，待分派给门店主管
(1, 'CX202406001', '6月底生鲜促销活动-朝阳店', '6月底生鲜水果专区促销活动，预计客流量提升30%', '生鲜水果', '打折促销', '朝阳门店',
 '2024-06-25', '2024-06-30', '2024-06-28', 50000.00, 0, 'pending_assign', 'buyer',
 1, NULL, NULL, 1,
 NULL, NULL, NULL, 0, 'normal', NULL, NULL),

-- 待分派 - 另一笔
(2, 'CX202406002', '6月底肉类促销-海淀店', '月底肉类清仓促销，配合端午假期', '肉禽蛋品', '满减活动', '海淀门店',
 '2024-06-26', '2024-06-30', '2024-06-28', 80000.00, 0, 'pending_assign', 'buyer',
 1, NULL, NULL, 1,
 NULL, NULL, NULL, 0, 'normal', NULL, NULL),

-- 已转办 - 已分派给门店主管处理
(3, 'CX202406003', '6月蔬菜促销活动-西城店', '月底蔬菜专区买一送一活动', '蔬菜', '买赠活动', '西城门店',
 '2024-06-24', '2024-06-30', '2024-06-27', 30000.00, 0, 'assigned', 'store_manager',
 2, 5, NULL, 2,
 '2024-06-20 10:00:00', '2024-06-26 18:00:00', NULL, 0, 'warning', NULL, NULL),

-- 已转办 - 另一笔
(4, 'CX202406004', '6月底水产促销-朝阳店', '月底活鲜水产品促销', '水产海鲜', '限时特价', '朝阳门店',
 '2024-06-26', '2024-06-30', '2024-06-29', 45000.00, 0, 'assigned', 'store_manager',
 1, 3, NULL, 1,
 '2024-06-21 09:30:00', '2024-06-27 18:00:00', NULL, 1, 'overdue', NULL, '门店主管未按时提交过程核验'),

-- 处理中 - 门店主管正在处理
(5, 'CX202406005', '6月熟食促销-海淀店', '月底熟食卤味专区促销', '熟食烘焙', '组合套餐', '海淀门店',
 '2024-06-23', '2024-06-30', '2024-06-28', 25000.00, 0, 'in_progress', 'store_manager',
 2, 4, NULL, 2,
 '2024-06-19 14:00:00', '2024-06-27 18:00:00', NULL, 0, 'normal', NULL, NULL),

-- 待复核 - 门店主管已提交，待区域督导复核
(6, 'CX202406006', '6月奶制品促销-朝阳店', '月底牛奶酸奶促销活动', '乳品饮料', '第二件半价', '朝阳门店',
 '2024-06-20', '2024-06-30', '2024-06-25', 35000.00, 32000.00, 'pending_review', 'area_supervisor',
 1, 3, 6, 1,
 '2024-06-18 08:00:00', '2024-06-22 18:00:00', '2024-06-25 18:00:00', 0, 'normal', NULL, NULL),

-- 待复核 - 另一笔
(7, 'CX202406007', '6月零食促销-西城店', '月底休闲零食促销', '休闲食品', '满99减30', '西城门店',
 '2024-06-21', '2024-06-30', '2024-06-26', 60000.00, 55000.00, 'pending_review', 'area_supervisor',
 2, 5, 6, 2,
 '2024-06-17 11:00:00', '2024-06-23 18:00:00', '2024-06-26 18:00:00', 1, 'overdue', NULL, '区域督导超时未复核'),

-- 已回访 - 区域督导已复核通过
(8, 'CX202406008', '6月粮油促销-海淀店', '月底米面油促销活动', '粮油调味', '会员专享价', '海淀门店',
 '2024-06-15', '2024-06-30', '2024-06-24', 100000.00, 92000.00, 'reviewed', 'area_supervisor',
 1, 4, 6, 1,
 '2024-06-10 10:00:00', '2024-06-20 18:00:00', '2024-06-24 18:00:00', 0, 'normal', NULL, NULL),

-- 已回访 - 另一笔
(9, 'CX202406009', '6月酒饮促销-朝阳店', '月底酒水饮料促销', '酒水饮料', '买一送一', '朝阳门店',
 '2024-06-18', '2024-06-30', '2024-06-25', 75000.00, 68000.00, 'reviewed', 'area_supervisor',
 2, 3, 7, 2,
 '2024-06-12 15:00:00', '2024-06-21 18:00:00', '2024-06-25 18:00:00', 0, 'normal', NULL, NULL),

-- 已退回 - 督导退回需要补正
(10, 'CX202406010', '6月日用百货促销-西城店', '月底日用百货促销活动', '日用百货', '满200减50', '西城门店',
 '2024-06-22', '2024-06-30', '2024-06-27', 40000.00, 0, 'returned', 'store_manager',
 1, 5, 6, 1,
 '2024-06-16 09:00:00', '2024-06-24 18:00:00', NULL, 0, 'warning', '过程核验证据不足，缺少现场照片和销售数据', NULL),

-- 已归档
(11, 'CX202405001', '5月劳动节促销-朝阳店', '5月劳动节生鲜促销活动', '综合', '全场促销', '朝阳门店',
 '2024-05-01', '2024-05-05', '2024-05-08', 120000.00, 115000.00, 'completed', 'buyer',
 1, 3, 6, 1,
 '2024-04-25 10:00:00', '2024-05-03 18:00:00', '2024-05-08 18:00:00', 0, 'normal', NULL, NULL);

-- 操作审计日志
INSERT OR IGNORE INTO task_audit_logs (task_id, operator_id, operator_name, operator_role, action, from_status, to_status, remark, evidence_url) VALUES
-- 任务1
(1, 1, '张采购', 'buyer', 'create', NULL, 'pending_assign', '创建促销任务，待分派', NULL),
-- 任务2
(2, 1, '张采购', 'buyer', 'create', NULL, 'pending_assign', '创建促销任务，待分派', NULL),
-- 任务3
(3, 2, '李采购', 'buyer', 'create', NULL, 'pending_assign', '创建促销任务', NULL),
(3, 2, '李采购', 'buyer', 'assign', 'pending_assign', 'assigned', '分派给西城店刘主管处理', NULL),
-- 任务4
(4, 1, '张采购', 'buyer', 'create', NULL, 'pending_assign', '创建促销任务', NULL),
(4, 1, '张采购', 'buyer', 'assign', 'pending_assign', 'assigned', '分派给朝阳店王主管处理', NULL),
-- 任务5
(5, 2, '李采购', 'buyer', 'create', NULL, 'pending_assign', '创建促销任务', NULL),
(5, 2, '李采购', 'buyer', 'assign', 'pending_assign', 'assigned', '分派给海淀店赵主管处理', NULL),
(5, 4, '赵主管', 'store_manager', 'process', 'assigned', 'in_progress', '开始处理促销任务，已布置现场', '/evidence/task5-process-1.jpg'),
-- 任务6
(6, 1, '张采购', 'buyer', 'create', NULL, 'pending_assign', '创建促销任务', NULL),
(6, 1, '张采购', 'buyer', 'assign', 'pending_assign', 'assigned', '分派给朝阳店王主管处理', NULL),
(6, 3, '王主管', 'store_manager', 'process', 'assigned', 'in_progress', '开始执行促销活动', '/evidence/task6-process-1.jpg'),
(6, 3, '王主管', 'store_manager', 'submit', 'in_progress', 'pending_review', '提交过程核验，申请复核', '/evidence/task6-submit-1.pdf'),
-- 任务7
(7, 2, '李采购', 'buyer', 'create', NULL, 'pending_assign', '创建促销任务', NULL),
(7, 2, '李采购', 'buyer', 'assign', 'pending_assign', 'assigned', '分派给西城店刘主管处理', NULL),
(7, 5, '刘主管', 'store_manager', 'process', 'assigned', 'in_progress', '开始执行促销活动', '/evidence/task7-process-1.jpg'),
(7, 5, '刘主管', 'store_manager', 'submit', 'in_progress', 'pending_review', '提交过程核验，申请复核', '/evidence/task7-submit-1.pdf'),
-- 任务8
(8, 1, '张采购', 'buyer', 'create', NULL, 'pending_assign', '创建促销任务', NULL),
(8, 1, '张采购', 'buyer', 'assign', 'pending_assign', 'assigned', '分派给海淀店赵主管处理', NULL),
(8, 4, '赵主管', 'store_manager', 'process', 'assigned', 'in_progress', '开始执行促销活动', '/evidence/task8-process-1.jpg'),
(8, 4, '赵主管', 'store_manager', 'submit', 'in_progress', 'pending_review', '提交过程核验，申请复核', '/evidence/task8-submit-1.pdf'),
(8, 6, '陈督导', 'area_supervisor', 'review', 'pending_review', 'reviewed', '复核通过，销售数据达标', '/evidence/task8-review-1.pdf'),
-- 任务9
(9, 2, '李采购', 'buyer', 'create', NULL, 'pending_assign', '创建促销任务', NULL),
(9, 2, '李采购', 'buyer', 'assign', 'pending_assign', 'assigned', '分派给朝阳店王主管处理', NULL),
(9, 3, '王主管', 'store_manager', 'process', 'assigned', 'in_progress', '开始执行促销活动', '/evidence/task9-process-1.jpg'),
(9, 3, '王主管', 'store_manager', 'submit', 'in_progress', 'pending_review', '提交过程核验，申请复核', '/evidence/task9-submit-1.pdf'),
(9, 7, '杨督导', 'area_supervisor', 'review', 'pending_review', 'reviewed', '复核通过，活动效果良好', '/evidence/task9-review-1.pdf'),
-- 任务10
(10, 1, '张采购', 'buyer', 'create', NULL, 'pending_assign', '创建促销任务', NULL),
(10, 1, '张采购', 'buyer', 'assign', 'pending_assign', 'assigned', '分派给西城店刘主管处理', NULL),
(10, 5, '刘主管', 'store_manager', 'process', 'assigned', 'in_progress', '开始执行促销活动', NULL),
(10, 5, '刘主管', 'store_manager', 'submit', 'in_progress', 'pending_review', '提交过程核验，申请复核', '/evidence/task10-submit-1.pdf'),
(10, 6, '陈督导', 'area_supervisor', 'return', 'pending_review', 'returned', '退回补正：过程核验证据不足', NULL),
-- 任务11
(11, 1, '张采购', 'buyer', 'create', NULL, 'pending_assign', '创建促销任务', NULL),
(11, 1, '张采购', 'buyer', 'assign', 'pending_assign', 'assigned', '分派给朝阳店王主管处理', NULL),
(11, 3, '王主管', 'store_manager', 'process', 'assigned', 'in_progress', '开始执行促销活动', '/evidence/task11-process-1.jpg'),
(11, 3, '王主管', 'store_manager', 'submit', 'in_progress', 'pending_review', '提交过程核验，申请复核', '/evidence/task11-submit-1.pdf'),
(11, 6, '陈督导', 'area_supervisor', 'review', 'pending_review', 'reviewed', '复核通过', '/evidence/task11-review-1.pdf'),
(11, 1, '张采购', 'buyer', 'archive', 'reviewed', 'completed', '任务归档', NULL);

-- 证据数据
INSERT OR IGNORE INTO task_evidences (task_id, uploader_id, evidence_type, title, description, file_url) VALUES
(5, 4, 'process', '现场布置照片1', '海淀店熟食促销现场布置', '/evidence/task5-process-1.jpg'),
(6, 3, 'process', '促销活动现场', '朝阳店奶制品促销活动现场照片', '/evidence/task6-process-1.jpg'),
(6, 3, 'process', '销售日报表', '活动期间销售数据报表', '/evidence/task6-submit-1.pdf'),
(7, 5, 'process', '活动现场照片', '西城店零食促销现场', '/evidence/task7-process-1.jpg'),
(7, 5, 'process', '过程核验报告', '促销活动过程核验报告', '/evidence/task7-submit-1.pdf'),
(8, 4, 'process', '活动现场照片', '海淀店粮油促销现场', '/evidence/task8-process-1.jpg'),
(8, 4, 'process', '过程核验资料', '活动过程核验完整资料', '/evidence/task8-submit-1.pdf'),
(8, 6, 'review', '复核报告', '区域督导复核报告', '/evidence/task8-review-1.pdf'),
(9, 3, 'process', '活动现场照片', '朝阳店酒饮促销现场', '/evidence/task9-process-1.jpg'),
(9, 3, 'process', '过程核验资料', '活动过程核验完整资料', '/evidence/task9-submit-1.pdf'),
(9, 7, 'review', '复核报告', '区域督导复核报告', '/evidence/task9-review-1.pdf'),
(10, 5, 'process', '过程核验资料', '促销活动过程核验资料', '/evidence/task10-submit-1.pdf');

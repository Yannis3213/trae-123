const db = require('./database');
const bcrypt = require('bcryptjs');

function seed() {
  console.log('开始初始化 seed 数据...');

  const users = [
    { username: 'zhujun', password: 'zhujun123', role: 'registrar', real_name: '朱骏' },
    { username: 'chenggong', password: 'chenggong123', role: 'auditor', real_name: '程功' },
    { username: 'mengxiang', password: 'mengxiang123', role: 'reviewer', real_name: '孟翔' }
  ];

  const insertUser = db.prepare(
    'INSERT OR IGNORE INTO users (username, password, role, real_name) VALUES (?, ?, ?, ?)'
  );

  users.forEach(user => {
    const hashedPassword = bcrypt.hashSync(user.password, 10);
    insertUser.run(user.username, hashedPassword, user.role, user.real_name);
  });

  console.log('  - 用户数据初始化完成');

  const defectOrders = [
    {
      defect_no: 'DEF-2026-001',
      title: '登录页面验证码显示异常',
      description: '在 iOS Safari 浏览器下，验证码图片无法正常加载，显示为空白',
      severity: 'high',
      module: '用户模块',
      status: 'pending_correction',
      current_handler: 'zhujun',
      submitter: 'zhujun',
      due_date: '2026-06-20',
      responsible_person: '程功',
      warning_level: 'high',
      audit_remark: ''
    },
    {
      defect_no: 'DEF-2026-002',
      title: '订单列表分页功能失效',
      description: '点击下一页按钮后数据不刷新，仍显示第一页内容',
      severity: 'medium',
      module: '订单模块',
      status: 'pending_correction',
      current_handler: 'zhujun',
      submitter: 'zhujun',
      due_date: '2026-06-25',
      responsible_person: '程功',
      warning_level: 'normal',
      audit_remark: ''
    },
    {
      defect_no: 'DEF-2026-003',
      title: '报表导出文件格式错误',
      description: '导出的 Excel 文件打开后乱码，疑似编码问题',
      severity: 'high',
      module: '报表模块',
      status: 'reviewing',
      current_handler: 'chenggong',
      submitter: 'zhujun',
      due_date: '2026-06-18',
      responsible_person: '程功',
      warning_level: 'high',
      audit_remark: '已完成修复，待审核'
    },
    {
      defect_no: 'DEF-2026-004',
      title: '消息推送延迟严重',
      description: '用户操作后推送通知延迟超过5分钟',
      severity: 'medium',
      module: '消息模块',
      status: 'reviewing',
      current_handler: 'chenggong',
      submitter: 'zhujun',
      due_date: '2026-06-22',
      responsible_person: '程功',
      warning_level: 'normal',
      audit_remark: '正在排查原因'
    },
    {
      defect_no: 'DEF-2026-005',
      title: '个人中心头像上传失败',
      description: '上传超过2MB的图片时提示错误，缺少明确提示',
      severity: 'low',
      module: '用户模块',
      status: 'reviewing',
      current_handler: 'chenggong',
      submitter: 'zhujun',
      due_date: '2026-06-30',
      responsible_person: '程功',
      warning_level: 'low',
      audit_remark: '优化中'
    },
    {
      defect_no: 'DEF-2026-006',
      title: '搜索功能关键词高亮失效',
      description: '搜索结果中关键词没有高亮显示',
      severity: 'low',
      module: '搜索模块',
      status: 'completed',
      current_handler: 'mengxiang',
      submitter: 'zhujun',
      due_date: '2026-06-10',
      responsible_person: '程功',
      warning_level: 'low',
      audit_remark: '已办结'
    },
    {
      defect_no: 'DEF-2026-007',
      title: '支付回调通知重复发送',
      description: '支付成功后系统重复发送3次回调通知',
      severity: 'high',
      module: '支付模块',
      status: 'completed',
      current_handler: 'mengxiang',
      submitter: 'zhujun',
      due_date: '2026-06-08',
      responsible_person: '程功',
      warning_level: 'high',
      audit_remark: '已办结'
    },
    {
      defect_no: 'DEF-2026-008',
      title: '购物车数量计算错误',
      description: '多规格商品加入购物车后总数计算错误',
      severity: 'medium',
      module: '购物车模块',
      status: 'completed',
      current_handler: 'mengxiang',
      submitter: 'zhujun',
      due_date: '2026-06-12',
      responsible_person: '程功',
      warning_level: 'normal',
      audit_remark: '已办结'
    }
  ];

  const insertDefect = db.prepare(`
    INSERT OR IGNORE INTO defect_orders 
    (defect_no, title, description, severity, module, status, current_handler, submitter, due_date, responsible_person, warning_level, audit_remark, version)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `);

  const insertAudit = db.prepare(`
    INSERT INTO audit_trails (defect_order_id, action, old_status, new_status, operator, remark, version)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  defectOrders.forEach(defect => {
    const result = insertDefect.run(
      defect.defect_no,
      defect.title,
      defect.description,
      defect.severity,
      defect.module,
      defect.status,
      defect.current_handler,
      defect.submitter,
      defect.due_date,
      defect.responsible_person,
      defect.warning_level,
      defect.audit_remark
    );

    if (result.changes > 0) {
      const defectId = result.lastInsertRowid;
      
      insertAudit.run(
        defectId,
        '创建',
        null,
        'pending_correction',
        'zhujun',
        '创建缺陷处理单',
        1
      );

      if (defect.status === 'reviewing') {
        insertAudit.run(
          defectId,
          '提交审核',
          'pending_correction',
          'reviewing',
          'zhujun',
          '信息补正完成，提交审核',
          2
        );
        db.prepare('UPDATE defect_orders SET version = 2 WHERE id = ?').run(defectId);
      }

      if (defect.status === 'completed') {
        insertAudit.run(
          defectId,
          '提交审核',
          'pending_correction',
          'reviewing',
          'zhujun',
          '信息补正完成，提交审核',
          2
        );
        insertAudit.run(
          defectId,
          '审核通过',
          'reviewing',
          'completed',
          'chenggong',
          '修复验证通过',
          3
        );
        db.prepare('UPDATE defect_orders SET version = 3 WHERE id = ?').run(defectId);
      }
    }
  });

  console.log('  - 缺陷处理单数据初始化完成');
  console.log('  - 审计轨迹数据初始化完成');
  console.log('Seed 数据初始化完成！');
  console.log('');
  console.log('演示账号：');
  console.log('  项目助理（缺陷处理登记员）：zhujun / zhujun123');
  console.log('  开发负责人（缺陷处理审核主管）：chenggong / chenggong123');
  console.log('  交付经理（软件外包项目组复核负责人）：mengxiang / mengxiang123');
}

seed();

const db = require('./database');
const bcrypt = require('bcryptjs');

function seed() {
  console.log('开始初始化 seed 数据...');

  db.prepare('DELETE FROM audit_trails').run();
  db.prepare('DELETE FROM defect_orders').run();
  db.prepare('DELETE FROM users').run();

  const users = [
    { username: 'zhujun', password: 'zhujun123', role: 'registrar', real_name: '朱骏' },
    { username: 'chenggong', password: 'chenggong123', role: 'auditor', real_name: '程功' },
    { username: 'mengxiang', password: 'mengxiang123', role: 'reviewer', real_name: '孟翔' }
  ];

  const insertUser = db.prepare(
    'INSERT INTO users (username, password, role, real_name) VALUES (?, ?, ?, ?)'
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
      audit_remark: '',
      phase: 'pending'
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
      audit_remark: '',
      phase: 'pending'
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
      audit_remark: '已完成修复，待开发负责人办理审核',
      phase: 'process'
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
      audit_remark: '正在排查原因，待办理',
      phase: 'process'
    },
    {
      defect_no: 'DEF-2026-005',
      title: '个人中心头像上传失败',
      description: '上传超过2MB的图片时提示错误，缺少明确提示',
      severity: 'high',
      module: '用户模块',
      status: 'reviewing',
      current_handler: 'mengxiang',
      submitter: 'zhujun',
      due_date: '2026-06-15',
      responsible_person: '程功',
      warning_level: 'high',
      audit_remark: '开发负责人已办理完成，待交付经理复核归档',
      phase: 'archive'
    },
    {
      defect_no: 'DEF-2026-006',
      title: '搜索功能关键词高亮失效',
      description: '搜索结果中关键词没有高亮显示',
      severity: 'medium',
      module: '搜索模块',
      status: 'reviewing',
      current_handler: 'mengxiang',
      submitter: 'zhujun',
      due_date: '2026-06-28',
      responsible_person: '程功',
      warning_level: 'normal',
      audit_remark: '办理完成，待复核归档',
      phase: 'archive'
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
      audit_remark: '复核通过，已完成归档',
      archive_handler: 'mengxiang',
      archive_time: '2026-06-08 15:30:00',
      phase: 'completed'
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
      audit_remark: '复核通过，已完成归档',
      archive_handler: 'mengxiang',
      archive_time: '2026-06-12 10:20:00',
      phase: 'completed'
    }
  ];

  const insertDefect = db.prepare(`
    INSERT INTO defect_orders 
    (defect_no, title, description, severity, module, status, current_handler, submitter, due_date, responsible_person, warning_level, audit_remark, archive_handler, archive_time, version)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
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
      defect.audit_remark,
      defect.archive_handler || null,
      defect.archive_time || null
    );

    if (result.changes > 0) {
      const defectId = result.lastInsertRowid;
      let version = 1;

      insertAudit.run(
        defectId,
        '创建',
        null,
        'pending_correction',
        'zhujun',
        '创建缺陷处理单',
        version
      );

      if (defect.phase === 'process' || defect.phase === 'archive' || defect.phase === 'completed') {
        version++;
        insertAudit.run(
          defectId,
          '提交审核',
          'pending_correction',
          'reviewing',
          'zhujun',
          '信息补正完成，提交审核',
          version
        );
      }

      if (defect.phase === 'archive' || defect.phase === 'completed') {
        version++;
        insertAudit.run(
          defectId,
          '办理完成',
          'reviewing',
          'reviewing',
          'chenggong',
          '开发负责人办理完成，提交复核归档',
          version
        );
      }

      if (defect.phase === 'completed') {
        version++;
        insertAudit.run(
          defectId,
          '复核归档',
          'reviewing',
          'completed',
          'mengxiang',
          '交付经理复核通过，完成归档',
          version
        );
      }

      db.prepare('UPDATE defect_orders SET version = ? WHERE id = ?').run(version, defectId);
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
  console.log('');
  console.log('四类演示数据：');
  console.log('  待补正（项目助理处理）：2 条');
  console.log('  办理中（开发负责人处理）：2 条');
  console.log('  待归档（交付经理处理）：2 条');
  console.log('  已办结（归档完成）：2 条');
}

seed();

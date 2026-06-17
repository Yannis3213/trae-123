const bcrypt = require('bcryptjs');
const { initTables, getDb } = require('./db');

const db = getDb();

function seed() {
  initTables();
  console.log('开始插入演示数据...');

  const insertRole = db.prepare('INSERT OR IGNORE INTO roles (code, name, description) VALUES (?, ?, ?)');
  insertRole.run('register', '投放计划登记员', '负责登记投放计划单');
  insertRole.run('operator', '运营专员', '负责运营执行，不能跳环节');
  insertRole.run('shop_owner', '店铺负责人', '负责店铺归档');
  insertRole.run('warehouse_owner', '仓配主管', '负责仓配，不能替店铺负责人归档');
  insertRole.run('admin', '系统管理员', '系统管理员');

  const hashPwd = (p) => bcrypt.hashSync(p, 10);
  const insertUser = db.prepare('INSERT OR IGNORE INTO users (username, password, name, role, department) VALUES (?, ?, ?, ?, ?)');
  
  insertUser.run('register01', hashPwd('123456'), '张登记', 'register', '登记部');
  insertUser.run('operator01', hashPwd('123456'), '李运营', 'operator', '运营部');
  insertUser.run('operator02', hashPwd('123456'), '王运营', 'operator', '运营部');
  insertUser.run('shop01', hashPwd('123456'), '赵店铺', 'shop_owner', '店铺管理部');
  insertUser.run('warehouse01', hashPwd('123456'), '钱仓配', 'warehouse_owner', '仓配部');
  insertUser.run('admin', hashPwd('123456'), '系统管理员', 'admin', 'IT部');

  const users = db.prepare('SELECT * FROM users').all();
  const userMap = {};
  users.forEach(u => userMap[u.username] = u);

  const now = new Date();
  const fmt = (d) => d.toISOString().slice(0, 19).replace('T', ' ');
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return fmt(x); };

  const businessLines = ['广告投放', '预算消耗', '投放计划单登记'];
  const statuses = ['待接单', '已接单', '验收通过'];
  const warningLevels = ['正常', '预警', '紧急'];

  const scenarios = [
    { title: '618大促亚马逊北美站广告投放', business: '广告投放', status: '验收通过', evidence: '已提交', abnormal: null, overdue: 0, returned: 0, days: -15, conflict: null, desc: '顺利流程' },
    { title: '618大促速卖通广告预算消耗', business: '预算消耗', status: '已接单', evidence: '待提交', abnormal: '缺少投放截图凭证', overdue: 0, returned: 0, days: -5, conflict: null, desc: '缺证据' },
    { title: 'Shopee东南亚站点月度投放登记', business: '投放计划单登记', status: '待接单', evidence: '待提交', abnormal: null, overdue: 1, returned: 0, days: 0, conflict: null, desc: '逾期未处理' },
    { title: 'Lazada越南站新品推广投放', business: '广告投放', status: '已接单', evidence: '已提交', abnormal: null, overdue: 0, returned: 1, days: -3, conflict: null, returnReason: '预算金额与申请不符，请核对后重新提交', desc: '退回补正' },
    { title: 'TikTok美区6月网红带货投放', business: '广告投放', status: '待接单', evidence: '已提交', abnormal: '状态冲突：登记员标记已接单但运营专员未确认', overdue: 0, returned: 0, days: -2, conflict: '登记员与运营专员状态不一致', desc: '状态冲突' },
    { title: 'eBay澳洲站6月预算消耗汇总', business: '预算消耗', status: '验收通过', evidence: '已提交', abnormal: null, overdue: 0, returned: 0, days: -10, conflict: null, desc: '顺利流程' },
    { title: 'Mercado Libre拉美站广告登记', business: '投放计划单登记', status: '已接单', evidence: '待提交', abnormal: '缺少ROI数据报表', overdue: 0, returned: 0, days: -1, conflict: null, desc: '缺证据' },
    { title: 'Amazon欧洲站Prime Day预热投放', business: '广告投放', status: '待接单', evidence: '待提交', abnormal: null, overdue: 1, returned: 0, days: 1, conflict: null, desc: '逾期预警' },
    { title: '独立站6月Google Ads预算消耗', business: '预算消耗', status: '验收通过', evidence: '已提交', abnormal: null, overdue: 0, returned: 0, days: -8, conflict: null, desc: '顺利流程' },
    { title: 'Facebook中东站斋月投放登记', business: '投放计划单登记', status: '已接单', evidence: '已提交', abnormal: null, overdue: 0, returned: 1, days: -4, conflict: null, returnReason: '受众定向设置错误，请修正', desc: '退回补正' },
    { title: 'Pinterest家居品类推广投放', business: '广告投放', status: '待接单', evidence: '已提交', abnormal: '状态冲突：系统状态待接单但实际已启动投放', overdue: 0, returned: 0, days: -6, conflict: '系统状态与实际执行不同步', desc: '状态冲突' },
    { title: 'Snapchat Z世代6月广告预算', business: '预算消耗', status: '已接单', evidence: '待提交', abnormal: null, overdue: 0, returned: 0, days: -2, conflict: null, desc: '处理中' }
  ];

  const insertOrder = db.prepare(`INSERT OR IGNORE INTO plan_orders 
    (order_no, title, business_line, amount, budget, spent, status, 
     current_handler_id, next_handler_id, shop_owner_id, warehouse_owner_id, operator_id, register_id,
     evidence_status, abnormal_reason, deadline, warning_level, is_overdue, is_returned, return_reason, conflict_note,
     attachment_count, remark, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);

  const insertTrack = db.prepare(`INSERT INTO order_tracks 
    (order_id, action, from_status, to_status, operator_id, operator_name, operator_role, remark, evidence, abnormal_reason)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);

  const insertAttach = db.prepare(`INSERT INTO attachments 
    (order_id, file_name, file_path, file_size, file_type, uploaded_by)
    VALUES (?, ?, ?, ?, ?, ?)`);

  const insertQueue = db.prepare(`INSERT OR IGNORE INTO monthly_queue 
    (order_id, responsible_id, responsible_name, deadline, warning_level, status, queue_month, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);

  const monthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  scenarios.forEach((s, idx) => {
    const orderNo = `PO${monthStr.replace('-', '')}${String(idx + 1).padStart(4, '0')}`;
    const register = userMap['register01'];
    const operator = idx % 2 === 0 ? userMap['operator01'] : userMap['operator02'];
    const shopOwner = userMap['shop01'];
    const warehouseOwner = userMap['warehouse01'];
    
    const amount = 50000 + Math.floor(Math.random() * 200000);
    const budget = amount;
    const spent = s.status === '验收通过' ? amount : s.status === '已接单' ? Math.floor(amount * 0.6) : 0;
    
    const deadline = addDays(now, s.days);
    const warningLevel = s.overdue ? '紧急' : (s.abnormal ? '预警' : '正常');

    const info = insertOrder.run(
      orderNo, s.title, s.business, amount, budget, spent, s.status,
      operator.id, shopOwner.id, shopOwner.id, warehouseOwner.id, operator.id, register.id,
      s.evidence, s.abnormal, deadline, warningLevel, s.overdue, s.returned, s.returnReason || null, s.conflict,
      s.evidence === '已提交' ? 2 : 0, `场景：${s.desc}`,
      addDays(now, s.days - 5), addDays(now, s.days - 1)
    );

    const orderId = info.lastInsertRowid || db.prepare('SELECT id FROM plan_orders WHERE order_no = ?').get(orderNo).id;

    insertTrack.run(orderId, '创建投放计划单', null, '待接单', register.id, register.name, register.role, `创建投放计划单：${s.title}`, null, null);

    if (s.status === '已接单' || s.status === '验收通过') {
      insertTrack.run(orderId, '接单', '待接单', '已接单', operator.id, operator.name, operator.role, s.returned ? '重新接单' : '运营专员接单处理', s.evidence === '已提交' ? '已上传投放截图和预算报表' : null, s.abnormal);
    }

    if (s.returned) {
      insertTrack.run(orderId, '退回补正', '已接单', '待接单', shopOwner.id, shopOwner.name, shopOwner.role, s.returnReason || '信息不完整，请补充', null, s.returnReason);
    }

    if (s.status === '验收通过') {
      insertTrack.run(orderId, '验收通过', '已接单', '验收通过', shopOwner.id, shopOwner.name, shopOwner.role, '店铺负责人审核通过，归档完成', '投放报告、消耗明细、ROI分析报告', null);
    }

    if (s.evidence === '已提交') {
      insertAttach.run(orderId, '投放截图.png', `/uploads/${orderNo}_1.png`, 256000, 'image/png', operator.id);
      insertAttach.run(orderId, '预算消耗明细.xlsx', `/uploads/${orderNo}_2.xlsx`, 128000, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', operator.id);
    }

    insertQueue.run(
      orderId, operator.id, operator.name, deadline, warningLevel, s.status, monthStr, idx + 1
    );
  });

  const insertAudit = db.prepare(`INSERT INTO audit_trails 
    (order_id, user_id, user_name, user_role, action, old_value, new_value, ip_address)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
  
  for (let i = 1; i <= 12; i++) {
    insertAudit.run(i, userMap['register01'].id, userMap['register01'].name, userMap['register01'].role, '创建投放计划单', null, `PO${monthStr.replace('-','')}${String(i).padStart(4,'0')}`, '127.0.0.1');
  }

  console.log('演示数据插入完成！');
  console.log('演示账号：');
  console.log('  投放计划登记员: register01 / 123456');
  console.log('  运营专员: operator01 / 123456');
  console.log('  店铺负责人: shop01 / 123456');
  console.log('  仓配主管: warehouse01 / 123456');
  console.log('  系统管理员: admin / 123456');
}

seed();

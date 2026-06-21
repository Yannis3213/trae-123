const { run, get, all, initSchema } = require('./db');
const { v4: uuidv4 } = require('uuid');

async function seed() {
  await initSchema();

  await run('DELETE FROM audit_logs');
  await run('DELETE FROM order_versions');
  await run('DELETE FROM stockout_tracking');
  await run('DELETE FROM delivery_confirmations');
  await run('DELETE FROM replenishment_orders');
  await run('DELETE FROM users');
  await run('DELETE FROM stores');

  const stores = [
    { id: 's001', name: '便利店·朝阳店', code: 'BJ-CY-001', address: '北京市朝阳区建国路88号', manager: '张店长' },
    { id: 's002', name: '便利店·海淀店', code: 'BJ-HD-002', address: '北京市海淀区中关村大街1号', manager: '李店长' },
    { id: 's003', name: '便利店·西城店', code: 'BJ-XC-003', address: '北京市西城区西单北大街100号', manager: '王店长' },
  ];

  for (const s of stores) {
    await run('INSERT INTO stores (id, name, code, address, manager) VALUES (?, ?, ?, ?, ?)',
      [s.id, s.name, s.code, s.address, s.manager]);
  }

  const users = [
    { id: 'u001', username: 'registrar01', password: '123456', role: 'registrar', name: '赵登记', store_id: 's001' },
    { id: 'u002', username: 'registrar02', password: '123456', role: 'registrar', name: '钱登记', store_id: 's002' },
    { id: 'u003', username: 'supervisor01', password: '123456', role: 'supervisor', name: '孙主管', store_id: null },
    { id: 'u004', username: 'supervisor02', password: '123456', role: 'supervisor', name: '周主管', store_id: null },
    { id: 'u005', username: 'reviewer01', password: '123456', role: 'reviewer', name: '吴复核', store_id: null },
    { id: 'u006', username: 'ops_supervisor', password: '123456', role: 'ops_supervisor', name: '郑督导', store_id: null },
    { id: 'u007', username: 'store_manager', password: '123456', role: 'store_manager', name: '张店长', store_id: 's001' },
  ];

  for (const u of users) {
    await run('INSERT INTO users (id, username, password, role, name, store_id) VALUES (?, ?, ?, ?, ?, ?)',
      [u.id, u.username, u.password, u.role, u.name, u.store_id]);
  }

  const now = Date.now();
  const orders = [
    {
      id: 'o001', order_no: 'RP-20260601-001', store_id: 's001',
      product_name: '可口可乐 330ml*24', product_code: 'SKU-COKE-001',
      quantity: 50, unit: '箱', urgency: 'high',
      status: 'pending_assignment', current_handler: 'u003', current_handler_role: 'supervisor',
      created_by: 'u001', created_by_role: 'registrar',
      version: 1,
      created_at: new Date(now - 86400000 * 3).toISOString(),
    },
    {
      id: 'o002', order_no: 'RP-20260601-002', store_id: 's001',
      product_name: '农夫山泉 550ml*24', product_code: 'SKU-WATER-001',
      quantity: 100, unit: '箱', urgency: 'normal',
      status: 'transferred', current_handler: 'u004', current_handler_role: 'supervisor',
      created_by: 'u001', created_by_role: 'registrar',
      version: 2,
      created_at: new Date(now - 86400000 * 2).toISOString(),
    },
    {
      id: 'o003', order_no: 'RP-20260602-001', store_id: 's002',
      product_name: '康师傅方便面 红烧牛肉*24', product_code: 'SKU-NOODLE-001',
      quantity: 30, unit: '箱', urgency: 'normal',
      status: 'correction_pending', current_handler: 'u002', current_handler_role: 'registrar',
      created_by: 'u002', created_by_role: 'registrar',
      version: 2,
      created_at: new Date(now - 86400000 * 2).toISOString(),
    },
    {
      id: 'o004', order_no: 'RP-20260602-002', store_id: 's002',
      product_name: '乐事薯片 原味 70g*24', product_code: 'SKU-CHIPS-001',
      quantity: 20, unit: '箱', urgency: 'low',
      status: 'handling', current_handler: 'u003', current_handler_role: 'supervisor',
      created_by: 'u002', created_by_role: 'registrar',
      version: 1,
      created_at: new Date(now - 86400000).toISOString(),
    },
    {
      id: 'o005', order_no: 'RP-20260603-001', store_id: 's003',
      product_name: '伊利纯牛奶 250ml*24', product_code: 'SKU-MILK-001',
      quantity: 80, unit: '箱', urgency: 'high',
      status: 'revisit_completed', current_handler: 'u005', current_handler_role: 'reviewer',
      created_by: 'u001', created_by_role: 'registrar',
      version: 3,
      created_at: new Date(now - 86400000 * 5).toISOString(),
    },
    {
      id: 'o006', order_no: 'RP-20260603-002', store_id: 's001',
      product_name: '雀巢咖啡 速溶 100条', product_code: 'SKU-COFFEE-001',
      quantity: 10, unit: '箱', urgency: 'normal',
      status: 'archived', current_handler: null, current_handler_role: null,
      created_by: 'u001', created_by_role: 'registrar',
      version: 2,
      created_at: new Date(now - 86400000 * 7).toISOString(),
    },
    {
      id: 'o007', order_no: 'RP-20260604-001', store_id: 's003',
      product_name: '旺旺雪饼 540g*12', product_code: 'SKU-SNACK-001',
      quantity: 15, unit: '箱', urgency: 'normal',
      status: 'pending_assignment', current_handler: null, current_handler_role: null,
      created_by: 'u002', created_by_role: 'registrar',
      version: 1,
      created_at: new Date(now - 86400000 * 0.5).toISOString(),
    },
  ];

  for (const o of orders) {
    await run(`
      INSERT INTO replenishment_orders
      (id, order_no, store_id, product_name, product_code, quantity, unit, urgency,
       status, current_handler, current_handler_role, version,
       created_by, created_by_role, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [o.id, o.order_no, o.store_id, o.product_name, o.product_code,
        o.quantity, o.unit, o.urgency, o.status, o.current_handler,
        o.current_handler_role, o.version, o.created_by, o.created_by_role,
        o.created_at, o.created_at]);
  }

  const snapshots = [
    { id: 'v001', order_id: 'o002', version: 1, snapshot: JSON.stringify({ quantity: 80 }), changed_by: 'u001', changed_by_role: 'registrar', change_reason: '初始创建', created_at: new Date(now - 86400000 * 2).toISOString() },
    { id: 'v002', order_id: 'o002', version: 2, snapshot: JSON.stringify({ quantity: 100, remark: '增加至100箱，天气炎热' }), changed_by: 'u001', changed_by_role: 'registrar', change_reason: '数量补正', created_at: new Date(now - 86400000 * 1.5).toISOString() },
    { id: 'v003', order_id: 'o003', version: 1, snapshot: JSON.stringify({ quantity: 30, product_code: 'SKU-NOODLE-001-WRONG' }), changed_by: 'u002', changed_by_role: 'registrar', change_reason: '初始创建（编码有误）', created_at: new Date(now - 86400000 * 2).toISOString() },
    { id: 'v004', order_id: 'o003', version: 2, snapshot: JSON.stringify({ status: 'correction_pending', reason: '产品编码异常需补正' }), changed_by: 'u003', changed_by_role: 'supervisor', change_reason: '退回补正', created_at: new Date(now - 86400000).toISOString() },
    { id: 'v005', order_id: 'o005', version: 1, snapshot: JSON.stringify({ quantity: 60 }), changed_by: 'u001', changed_by_role: 'registrar', change_reason: '初始创建', created_at: new Date(now - 86400000 * 5).toISOString() },
    { id: 'v006', order_id: 'o005', version: 2, snapshot: JSON.stringify({ quantity: 70 }), changed_by: 'u002', changed_by_role: 'registrar', change_reason: '门店追加10箱', created_at: new Date(now - 86400000 * 4).toISOString() },
    { id: 'v007', order_id: 'o005', version: 3, snapshot: JSON.stringify({ quantity: 80, remark: '最终确认80箱' }), changed_by: 'u003', changed_by_role: 'supervisor', change_reason: '审核调整', created_at: new Date(now - 86400000 * 3).toISOString() },
    { id: 'v008', order_id: 'o006', version: 1, snapshot: JSON.stringify({ quantity: 8 }), changed_by: 'u001', changed_by_role: 'registrar', change_reason: '初始创建', created_at: new Date(now - 86400000 * 7).toISOString() },
    { id: 'v009', order_id: 'o006', version: 2, snapshot: JSON.stringify({ quantity: 10 }), changed_by: 'u001', changed_by_role: 'registrar', change_reason: '补录加量', created_at: new Date(now - 86400000 * 6).toISOString() },
    { id: 'v010', order_id: 'o004', version: 1, snapshot: JSON.stringify({ quantity: 20 }), changed_by: 'u002', changed_by_role: 'registrar', change_reason: '初始创建', created_at: new Date(now - 86400000).toISOString() },
    { id: 'v011', order_id: 'o001', version: 1, snapshot: JSON.stringify({ quantity: 50 }), changed_by: 'u001', changed_by_role: 'registrar', change_reason: '初始创建', created_at: new Date(now - 86400000 * 3).toISOString() },
    { id: 'v012', order_id: 'o007', version: 1, snapshot: JSON.stringify({ quantity: 15 }), changed_by: 'u002', changed_by_role: 'registrar', change_reason: '初始创建', created_at: new Date(now - 86400000 * 0.5).toISOString() },
  ];
  for (const v of snapshots) {
    await run(`INSERT INTO order_versions (id, order_id, version, snapshot, changed_by, changed_by_role, change_reason, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [v.id, v.order_id, v.version, v.snapshot, v.changed_by, v.changed_by_role, v.change_reason, v.created_at]);
  }

  const audits = [
    { id: 'a001', order_id: 'o001', action: 'create', from_status: null, to_status: 'pending_assignment', operator: 'u001', operator_role: 'registrar', remark: '赵登记创建补货申请', audit_note: '待分派', created_at: new Date(now - 86400000 * 3).toISOString() },
    { id: 'a002', order_id: 'o001', action: 'assign', from_status: 'pending_assignment', to_status: 'pending_assignment', operator: 'u005', operator_role: 'reviewer', remark: '复核负责人分派给孙主管', audit_note: '待分派-分派至孙主管', created_at: new Date(now - 86400000 * 2.5).toISOString() },
    { id: 'a003', order_id: 'o002', action: 'create', from_status: null, to_status: 'pending_assignment', operator: 'u001', operator_role: 'registrar', remark: '赵登记创建申请', audit_note: '待分派', created_at: new Date(now - 86400000 * 2).toISOString() },
    { id: 'a004', order_id: 'o002', action: 'amend', from_status: 'pending_assignment', to_status: 'pending_assignment', operator: 'u001', operator_role: 'registrar', remark: '补正数量：80→100', audit_note: '补正-数量调整', created_at: new Date(now - 86400000 * 1.5).toISOString() },
    { id: 'a005', order_id: 'o002', action: 'transfer', from_status: 'pending_assignment', to_status: 'transferred', operator: 'u003', operator_role: 'supervisor', remark: '孙主管转办给周主管', audit_note: '已转办', created_at: new Date(now - 86400000).toISOString() },
    { id: 'a006', order_id: 'o003', action: 'create', from_status: null, to_status: 'handling', operator: 'u002', operator_role: 'registrar', remark: '钱登记创建申请', audit_note: '待分派', created_at: new Date(now - 86400000 * 2).toISOString() },
    { id: 'a007', order_id: 'o003', action: 'reject', from_status: 'handling', to_status: 'correction_pending', operator: 'u003', operator_role: 'supervisor', remark: '主管审核不通过，要求补正产品编码', audit_note: '补正-产品编码异常', created_at: new Date(now - 86400000).toISOString() },
    { id: 'a008', order_id: 'o004', action: 'create', from_status: null, to_status: 'pending_assignment', operator: 'u002', operator_role: 'registrar', remark: '钱登记创建申请', audit_note: '待分派', created_at: new Date(now - 86400000).toISOString() },
    { id: 'a009', order_id: 'o004', action: 'assign', from_status: 'pending_assignment', to_status: 'handling', operator: 'u005', operator_role: 'reviewer', remark: '分派给孙主管办理', audit_note: '办理中', created_at: new Date(now - 86400000 * 0.5).toISOString() },
    { id: 'a010', order_id: 'o005', action: 'create', from_status: null, to_status: 'pending_assignment', operator: 'u001', operator_role: 'registrar', remark: '创建，60箱', audit_note: '待分派', created_at: new Date(now - 86400000 * 5).toISOString() },
    { id: 'a011', order_id: 'o005', action: 'amend', from_status: 'pending_assignment', to_status: 'pending_assignment', operator: 'u002', operator_role: 'registrar', remark: '补正：60→70', audit_note: '补正', created_at: new Date(now - 86400000 * 4).toISOString() },
    { id: 'a012', order_id: 'o005', action: 'transfer', from_status: 'pending_assignment', to_status: 'handling', operator: 'u003', operator_role: 'supervisor', remark: '主管办理，审核调整80箱', audit_note: '已转办-办理中', created_at: new Date(now - 86400000 * 3).toISOString() },
    { id: 'a013', order_id: 'o005', action: 'revisit', from_status: 'handling', to_status: 'revisit_completed', operator: 'u005', operator_role: 'reviewer', remark: '复核负责人回访门店确认无缺货', audit_note: '已回访', created_at: new Date(now - 86400000 * 2).toISOString() },
    { id: 'a014', order_id: 'o006', action: 'create', from_status: null, to_status: 'pending_assignment', operator: 'u001', operator_role: 'registrar', remark: '创建8箱', audit_note: '待分派', created_at: new Date(now - 86400000 * 7).toISOString() },
    { id: 'a015', order_id: 'o006', action: 'amend', from_status: 'pending_assignment', to_status: 'handling', operator: 'u001', operator_role: 'registrar', remark: '补正到10箱', audit_note: '补正', created_at: new Date(now - 86400000 * 6).toISOString() },
    { id: 'a016', order_id: 'o006', action: 'approve', from_status: 'handling', to_status: 'revisit_completed', operator: 'u003', operator_role: 'supervisor', remark: '孙主管审核通过', audit_note: '办理-已通过', created_at: new Date(now - 86400000 * 5).toISOString() },
    { id: 'a017', order_id: 'o006', action: 'archive', from_status: 'revisit_completed', to_status: 'archived', operator: 'u005', operator_role: 'reviewer', remark: '吴复核归档', audit_note: '归档', created_at: new Date(now - 86400000 * 4).toISOString() },
    { id: 'a018', order_id: 'o007', action: 'create', from_status: null, to_status: 'pending_assignment', operator: 'u002', operator_role: 'registrar', remark: '钱登记创建', audit_note: '待分派', created_at: new Date(now - 86400000 * 0.5).toISOString() },
  ];
  for (const a of audits) {
    await run(`INSERT INTO audit_logs (id, order_id, action, from_status, to_status, operator, operator_role, remark, audit_note, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [a.id, a.order_id, a.action, a.from_status, a.to_status, a.operator, a.operator_role, a.remark, a.audit_note, a.created_at]);
  }

  const stockouts = [
    { id: 'st001', order_id: 'o001', store_id: 's001', product_name: '可口可乐 330ml*24', product_code: 'SKU-COKE-001', missing_qty: 20, status: 'tracking', remark: '配送延迟导致缺货' },
    { id: 'st002', order_id: null, store_id: 's002', product_name: '康师傅冰红茶 500ml*15', product_code: 'SKU-TEA-001', missing_qty: 5, status: 'resolved', remark: '已协调紧急配送' },
    { id: 'st003', order_id: 'o005', store_id: 's003', product_name: '伊利纯牛奶 250ml*24', product_code: 'SKU-MILK-001', missing_qty: 10, status: 'resolved', remark: '补货到位已解决' },
    { id: 'st004', order_id: null, store_id: 's001', product_name: '乐事薯片 原味 70g*24', product_code: 'SKU-CHIPS-001', missing_qty: 3, status: 'tracking', remark: '持续跟踪' },
  ];
  for (const st of stockouts) {
    await run(`INSERT INTO stockout_tracking (id, order_id, store_id, product_name, product_code, missing_qty, status, remark, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [st.id, st.order_id, st.store_id, st.product_name, st.product_code, st.missing_qty, st.status, st.remark, new Date().toISOString()]);
  }

  const deliveries = [
    { id: 'd001', order_id: 'o005', store_id: 's003', delivered_qty: 80, confirmed_by: 'u005', confirmed_at: new Date(now - 86400000 * 2).toISOString(), remark: '80箱全部送达，门店签收' },
    { id: 'd002', order_id: 'o006', store_id: 's001', delivered_qty: 10, confirmed_by: 'u005', confirmed_at: new Date(now - 86400000 * 4).toISOString(), remark: '已送达' },
    { id: 'd003', order_id: 'o004', store_id: 's002', delivered_qty: 10, confirmed_by: 'u003', confirmed_at: new Date(now - 86400000 * 0.3).toISOString(), remark: '部分送达，剩余10箱待配送' },
  ];
  for (const d of deliveries) {
    await run(`INSERT INTO delivery_confirmations (id, order_id, store_id, delivered_qty, confirmed_by, confirmed_at, remark)
      VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [d.id, d.order_id, d.store_id, d.delivered_qty, d.confirmed_by, d.confirmed_at, d.remark]);
  }

  console.log('✅ Seed 数据初始化完成！');
  console.log('📁 数据库文件: backend/data/replenishment.db');
  console.log('👤 演示账号 (密码统一为 123456):');
  console.log('   补货登记员     : registrar01 (赵登记) / registrar02 (钱登记)');
  console.log('   补货审核主管   : supervisor01 (孙主管) / supervisor02 (周主管)');
  console.log('   连锁复核负责人 : reviewer01 (吴复核)');
  console.log('   营运督导       : ops_supervisor (郑督导) - 仅查看');
  console.log('   门店店长       : store_manager (张店长) - 仅查看朝阳店');
  process.exit(0);
}

seed().catch((e) => { console.error(e); process.exit(1); });

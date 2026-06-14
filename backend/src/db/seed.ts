import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { getDb } from './connection.js';
import { CONFIG } from '../config/index.js';

const seedData = () => {
  const db = getDb();

  const existingUsers = db.prepare('SELECT COUNT(*) as count FROM USER').get() as { count: number };
  if (existingUsers.count > 0) {
    console.log('Database already seeded. Skipping...');
    return;
  }

  const tx = db.transaction(() => {
    const hashedPassword = bcrypt.hashSync('123456', CONFIG.PASSWORD_SALT);

    const users = [
      { id: uuidv4(), username: 'manager01', password: hashedPassword, role: 'STORE_MANAGER', name: '张伟', store: '朝阳门店' },
      { id: uuidv4(), username: 'manager02', password: hashedPassword, role: 'STORE_MANAGER', name: '李娜', store: '海淀店' },
      { id: uuidv4(), username: 'qc01', password: hashedPassword, role: 'QC_SPECIALIST', name: '王芳', store: null },
      { id: uuidv4(), username: 'qc02', password: hashedPassword, role: 'QC_SPECIALIST', name: '刘强', store: null },
      { id: uuidv4(), username: 'ops01', password: hashedPassword, role: 'OPERATIONS_MANAGER', name: '陈明', store: null },
    ];

    const insertUser = db.prepare(`
      INSERT INTO USER (id, username, password, role, name, store)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    users.forEach(user => {
      insertUser.run(user.id, user.username, user.password, user.role, user.name, user.store);
    });

    const storeManager1 = users[0];
    const storeManager2 = users[1];
    const qcSpecialist = users[2];
    const opsManager = users[4];

    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const nextWeek = new Date(today);
    nextWeek.setDate(nextWeek.getDate() + 7);
    const lastWeek = new Date(today);
    lastWeek.setDate(lastWeek.getDate() - 7);

    const orders = [
      {
        id: uuidv4(),
        order_no: 'DISH-2024-0001',
        title: '夏季新品-芒果冰沙',
        status: 'PENDING_VERIFY',
        priority: 'HIGH',
        creator_id: storeManager1.id,
        creator_name: storeManager1.name,
        current_handler_id: qcSpecialist.id,
        current_handler_name: qcSpecialist.name,
        deadline: tomorrow.toISOString(),
        version: 1,
        dish_name: '芒果冰沙',
        dish_category: '饮品',
        recipe: '新鲜芒果200g，冰块100g，糖浆30ml，酸奶50ml',
        dish_image: '/samples/mango-smoothie.jpg',
        cost_price: 8.5,
        sale_price: 22.0,
        gross_margin: 61.4,
        promotion_strategy: '第二杯半价',
        store_scope: JSON.stringify(['朝阳门店', '海淀店', '西城店']),
        launch_date: tomorrow.toISOString().split('T')[0],
        sale_period: '2024年夏季',
      },
      {
        id: uuidv4(),
        order_no: 'DISH-2024-0002',
        title: '招牌牛肉面升级',
        status: 'PENDING_SUBMIT',
        priority: 'URGENT',
        creator_id: storeManager1.id,
        creator_name: storeManager1.name,
        current_handler_id: storeManager1.id,
        current_handler_name: storeManager1.name,
        deadline: tomorrow.toISOString(),
        version: 1,
        dish_name: '招牌牛肉面',
        dish_category: '主食',
        recipe: '',
        dish_image: '',
        cost_price: undefined,
        sale_price: undefined,
        gross_margin: undefined,
      },
      {
        id: uuidv4(),
        order_no: 'DISH-2024-0003',
        title: '儿童套餐-小熊饭团',
        status: 'REJECTED',
        priority: 'MEDIUM',
        creator_id: storeManager2.id,
        creator_name: storeManager2.name,
        current_handler_id: storeManager2.id,
        current_handler_name: storeManager2.name,
        deadline: nextWeek.toISOString(),
        version: 2,
        dish_name: '小熊饭团',
        dish_category: '儿童餐',
        recipe: '米饭150g，海苔5g，香肠1根，蔬菜适量',
        dish_image: '/samples/bear-rice.jpg',
        cost_price: 6.0,
        sale_price: 18.0,
        gross_margin: 66.7,
        store_scope: JSON.stringify(['海淀店']),
        launch_date: nextWeek.toISOString().split('T')[0],
      },
      {
        id: uuidv4(),
        order_no: 'DISH-2024-0004',
        title: '下午茶套餐-英式松饼',
        status: 'PENDING_REVIEW',
        priority: 'LOW',
        creator_id: storeManager2.id,
        creator_name: storeManager2.name,
        current_handler_id: opsManager.id,
        current_handler_name: opsManager.name,
        deadline: nextWeek.toISOString(),
        version: 1,
        dish_name: '英式松饼套餐',
        dish_category: '下午茶',
        recipe: '松饼2块，奶油50g，果酱30g，配红茶1杯',
        dish_image: '/samples/scones.jpg',
        cost_price: 12.0,
        sale_price: 38.0,
        gross_margin: 68.4,
        promotion_strategy: '下午茶时段8折',
        store_scope: JSON.stringify(['全部门店']),
        launch_date: nextWeek.toISOString().split('T')[0],
        sale_period: '长期供应',
      },
      {
        id: uuidv4(),
        order_no: 'DISH-2024-0005',
        title: '限时特惠-麻辣小龙虾',
        status: 'PENDING_VERIFY',
        priority: 'URGENT',
        creator_id: storeManager1.id,
        creator_name: storeManager1.name,
        current_handler_id: qcSpecialist.id,
        current_handler_name: qcSpecialist.name,
        deadline: yesterday.toISOString(),
        version: 1,
        dish_name: '麻辣小龙虾',
        dish_category: '海鲜',
        recipe: '小龙虾500g，干辣椒20g，花椒10g，秘制酱料',
        dish_image: '/samples/crayfish.jpg',
        cost_price: 35.0,
        sale_price: 88.0,
        gross_margin: 60.2,
        store_scope: JSON.stringify(['朝阳门店']),
        launch_date: yesterday.toISOString().split('T')[0],
        sale_period: '限时1个月',
      },
      {
        id: uuidv4(),
        order_no: 'DISH-2024-0006',
        title: '健康轻食-藜麦沙拉',
        status: 'ARCHIVED',
        priority: 'MEDIUM',
        creator_id: storeManager1.id,
        creator_name: storeManager1.name,
        current_handler_id: opsManager.id,
        current_handler_name: opsManager.name,
        deadline: lastWeek.toISOString(),
        version: 3,
        dish_name: '藜麦牛油果沙拉',
        dish_category: '轻食',
        recipe: '藜麦100g，牛油果50g，鸡胸肉80g，蔬菜100g',
        dish_image: '/samples/quinoa-salad.jpg',
        cost_price: 10.0,
        sale_price: 32.0,
        gross_margin: 68.8,
        store_scope: JSON.stringify(['朝阳门店', '海淀店']),
        launch_date: lastWeek.toISOString().split('T')[0],
        sale_period: '长期供应',
      },
    ];

    const insertOrder = db.prepare(`
      INSERT INTO DISH_ORDER (
        id, order_no, title, status, priority, creator_id, creator_name,
        current_handler_id, current_handler_name, deadline, version,
        dish_name, dish_category, recipe, dish_image, cost_price, sale_price,
        gross_margin, promotion_strategy, store_scope, launch_date, sale_period
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    orders.forEach(order => {
      insertOrder.run(
        order.id, order.order_no, order.title, order.status, order.priority,
        order.creator_id, order.creator_name, order.current_handler_id,
        order.current_handler_name, order.deadline, order.version,
        order.dish_name, order.dish_category, order.recipe, order.dish_image,
        order.cost_price, order.sale_price, order.gross_margin,
        order.promotion_strategy, order.store_scope, order.launch_date, order.sale_period
      );
    });

    const attachments = [
      {
        id: uuidv4(),
        order_id: orders[0].id,
        file_name: '芒果冰沙配方审批表.pdf',
        file_type: 'application/pdf',
        file_size: 1024000,
        file_path: '/uploads/mango-recipe.pdf',
        evidence_type: 'MENU',
        uploaded_by: storeManager1.id,
      },
      {
        id: uuidv4(),
        order_id: orders[0].id,
        file_name: '成本核算表.xlsx',
        file_type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        file_size: 256000,
        file_path: '/uploads/mango-cost.xlsx',
        evidence_type: 'PRICE',
        uploaded_by: storeManager1.id,
      },
      {
        id: uuidv4(),
        order_id: orders[3].id,
        file_name: '松饼配方.pdf',
        file_type: 'application/pdf',
        file_size: 800000,
        file_path: '/uploads/scones-recipe.pdf',
        evidence_type: 'MENU',
        uploaded_by: storeManager2.id,
      },
      {
        id: uuidv4(),
        order_id: orders[3].id,
        file_name: '价格审批表.pdf',
        file_type: 'application/pdf',
        file_size: 500000,
        file_path: '/uploads/scones-price.pdf',
        evidence_type: 'PRICE',
        uploaded_by: storeManager2.id,
      },
      {
        id: uuidv4(),
        order_id: orders[3].id,
        file_name: '门店发布计划.pdf',
        file_type: 'application/pdf',
        file_size: 300000,
        file_path: '/uploads/scones-store.pdf',
        evidence_type: 'STORE',
        uploaded_by: qcSpecialist.id,
      },
    ];

    const insertAttachment = db.prepare(`
      INSERT INTO ATTACHMENT (
        id, order_id, file_name, file_type, file_size, file_path,
        evidence_type, uploaded_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    attachments.forEach(att => {
      insertAttachment.run(
        att.id, att.order_id, att.file_name, att.file_type, att.file_size,
        att.file_path, att.evidence_type, att.uploaded_by
      );
    });

    const records = [
      {
        id: uuidv4(),
        order_id: orders[2].id,
        operator_id: storeManager2.id,
        operator_name: storeManager2.name,
        operator_role: storeManager2.role,
        action: '创建单据',
        from_status: 'DRAFT',
        to_status: 'PENDING_VERIFY',
        remark: '提交儿童套餐上新申请',
      },
      {
        id: uuidv4(),
        order_id: orders[2].id,
        operator_id: qcSpecialist.id,
        operator_name: qcSpecialist.name,
        operator_role: qcSpecialist.role,
        action: '退回补正',
        from_status: 'PENDING_VERIFY',
        to_status: 'REJECTED',
        remark: '缺少营养成分检测报告，请补充后重新提交',
      },
      {
        id: uuidv4(),
        order_id: orders[5].id,
        operator_id: storeManager1.id,
        operator_name: storeManager1.name,
        operator_role: storeManager1.role,
        action: '创建单据',
        from_status: 'DRAFT',
        to_status: 'PENDING_VERIFY',
        remark: '提交藜麦沙拉上新申请',
      },
      {
        id: uuidv4(),
        order_id: orders[5].id,
        operator_id: qcSpecialist.id,
        operator_name: qcSpecialist.name,
        operator_role: qcSpecialist.role,
        action: '核验通过',
        from_status: 'PENDING_VERIFY',
        to_status: 'PENDING_REVIEW',
        remark: '材料齐全，配方合理',
      },
      {
        id: uuidv4(),
        order_id: orders[5].id,
        operator_id: opsManager.id,
        operator_name: opsManager.name,
        operator_role: opsManager.role,
        action: '复核通过',
        from_status: 'PENDING_REVIEW',
        to_status: 'ARCHIVED',
        remark: '同意上市',
      },
    ];

    const insertRecord = db.prepare(`
      INSERT INTO PROCESS_RECORD (
        id, order_id, operator_id, operator_name, operator_role, action,
        from_status, to_status, remark
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    records.forEach(rec => {
      insertRecord.run(
        rec.id, rec.order_id, rec.operator_id, rec.operator_name,
        rec.operator_role, rec.action, rec.from_status, rec.to_status, rec.remark
      );
    });

    const exceptions = [
      {
        id: uuidv4(),
        order_id: orders[2].id,
        type: 'MISSING_EVIDENCE',
        message: '缺少营养成分检测报告',
        operator_id: qcSpecialist.id,
        resolved: false,
      },
      {
        id: uuidv4(),
        order_id: orders[4].id,
        type: 'TIME_OUT',
        message: '单据已超过截止时间',
        operator_id: opsManager.id,
        resolved: false,
      },
    ];

    const insertException = db.prepare(`
      INSERT INTO EXCEPTION_REASON (
        id, order_id, type, message, operator_id, resolved
      ) VALUES (?, ?, ?, ?, ?, ?)
    `);

    exceptions.forEach(ex => {
      insertException.run(ex.id, ex.order_id, ex.type, ex.message, ex.operator_id, ex.resolved);
    });
  });

  try {
    tx();
    console.log('Seed data inserted successfully.');
    console.log('Demo accounts:');
    console.log('  - 门店店长: manager01 / 123456 (张伟)');
    console.log('  - 门店店长: manager02 / 123456 (李娜)');
    console.log('  - 品控专员: qc01 / 123456 (王芳)');
    console.log('  - 品控专员: qc02 / 123456 (刘强)');
    console.log('  - 营运经理: ops01 / 123456 (陈明)');
  } catch (error) {
    console.error('Error seeding data:', error);
    throw error;
  }
};

seedData();

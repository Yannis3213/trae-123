const { initDatabase, getDb } = require('./db');
const { v4: uuid } = require('uuid');

const today = new Date();
const fmt = (d) => d.toISOString().slice(0, 10);
const addDays = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};

const now = () => new Date().toISOString();

function seed() {
  const db = initDatabase();
  const userCheck = db.prepare('SELECT COUNT(*) AS c FROM users').get();
  if (userCheck.c > 0) {
    console.log('数据库已存在数据，跳过初始化。如需重新初始化，请删除 backend/data/admin-logistics.db 文件。');
    return;
  }

  const tx = db.transaction(() => {
    const adminM = {
      id: 'u_admin_mgr', username: 'admin_manager', password: '123456',
      role: '行政经理', display_name: '王经理', department: '行政后勤中心'
    };
    const logisticsS = {
      id: 'u_logistics_sup', username: 'logistics_supervisor', password: '123456',
      role: '后勤主管', display_name: '李主管', department: '行政后勤中心'
    };
    const adminC = {
      id: 'u_admin_clerk', username: 'admin_clerk', password: '123456',
      role: '行政专员', display_name: '张专员', department: '行政后勤中心'
    };
    const applicant1 = {
      id: 'u_app_1', username: 'zhangsan', password: '123456',
      role: '申请人', display_name: '张三', department: '研发中心'
    };
    const applicant2 = {
      id: 'u_app_2', username: 'lisi', password: '123456',
      role: '申请人', display_name: '李四', department: '市场部'
    };

    const users = [adminM, logisticsS, adminC, applicant1, applicant2];
    const insertUser = db.prepare(
      'INSERT INTO users (id, username, password, role, display_name, department) VALUES (@id, @username, @password, @role, @display_name, @department)'
    );
    users.forEach(u => insertUser.run(u));

    const supplies = [
      { id: 's1', name: 'A4复印纸', category: '纸张耗材', unit: '箱', stock: 150, min_stock: 20, spec: '70g 500张/包 5包/箱' },
      { id: 's2', name: '签字笔', category: '文具办公', unit: '盒', stock: 80, min_stock: 10, spec: '0.5mm 黑色 12支/盒' },
      { id: 's3', name: '文件夹', category: '文具办公', unit: '个', stock: 200, min_stock: 30, spec: 'A4 蓝色 双夹' },
      { id: 's4', name: '打印墨盒', category: '设备耗材', unit: '个', stock: 25, min_stock: 5, spec: 'HP-202A 黑色' },
      { id: 's5', name: '订书机', category: '文具办公', unit: '台', stock: 40, min_stock: 5, spec: '标准型 12号' },
      { id: 's6', name: '便利贴', category: '文具办公', unit: '本', stock: 300, min_stock: 50, spec: '76*76mm 黄色' },
      { id: 's7', name: 'U盘', category: '数码办公', unit: '个', stock: 15, min_stock: 3, spec: '32GB USB3.0' },
      { id: 's8', name: '垃圾袋', category: '清洁用品', unit: '卷', stock: 120, min_stock: 20, spec: '大号 50只/卷' },
    ];
    const insertSupply = db.prepare(
      'INSERT INTO office_supplies (id, name, category, unit, stock, min_stock, spec) VALUES (@id, @name, @category, @unit, @stock, @min_stock, @spec)'
    );
    supplies.forEach(s => insertSupply.run(s));

    const insertRequest = db.prepare(`
      INSERT INTO supply_requests
      (id, request_no, title, applicant_id, applicant_name, department, status,
       current_handler, current_handler_role, apply_date, deadline, urgent,
       total_amount, purpose, materials, version,
       approver_id, approver_name, approve_time, approve_remark,
       stock_operator_id, stock_operator_name, stock_sync_time, stock_evidence,
       exception_reason, exception_type, has_exception)
      VALUES
      (@id, @request_no, @title, @applicant_id, @applicant_name, @department, @status,
              @current_handler, @current_handler_role, @apply_date, @deadline, @urgent,
              @total_amount, @purpose, @materials, @version,
              @approver_id, @approver_name, @approve_time, @approve_remark,
              @stock_operator_id, @stock_operator_name, @stock_sync_time, @stock_evidence,
              @exception_reason, @exception_type, @has_exception)
    `);
    const insertItem = db.prepare(`
      INSERT INTO request_items (id, request_id, supply_id, supply_name, category, quantity, unit_price, subtotal, stock_deducted)
      VALUES (@id, @request_id, @supply_id, @supply_name, @category, @quantity, @unit_price, @subtotal, @stock_deducted)
    `);
    const insertRecord = db.prepare(`
      INSERT INTO processing_records (id, request_id, action, from_status, to_status,
        operator_id, operator_name, operator_role, remark, evidence_provided, exception_detected,
        version_before, version_after)
      VALUES (@id, @request_id, @action, @from_status, @to_status,
              @operator_id, @operator_name, @operator_role, @remark, @evidence_provided,
              @exception_detected, @version_before, @version_after)
    `);
    const insertAttachment = db.prepare(`
      INSERT INTO attachments (id, request_id, file_name, file_type, file_size, uploaded_by, evidence_type)
      VALUES (@id, @request_id, @file_name, @file_type, @file_size, @uploaded_by, @evidence_type)
    `);
    const insertNote = db.prepare(`
      INSERT INTO audit_notes (id, request_id, author_id, author_name, author_role, content)
      VALUES (@id, @request_id, @author_id, @author_name, @author_role, @content)
    `);

    const d1 = fmt(today);
    const requests = [
      {
        id: 'r1',
        request_no: 'REQ-2026-001',
        title: '研发中心6月办公用品申领',
        applicant_id: 'u_app_1',
        applicant_name: '张三',
        department: '研发中心',
        status: '待审核',
        current_handler: 'u_admin_mgr',
        current_handler_role: '行政经理',
        apply_date: d1,
        deadline: fmt(addDays(today, 2)),
        urgent: 1,
        total_amount: 0,
        purpose: '研发部新入职5名员工办公用品配置及日常补充',
        materials: '入职人员名单.xlsx,部门需求确认单.pdf',
        version: 1,
        approver_id: null,
        approver_name: null,
        approve_time: null,
        approve_remark: null,
        stock_operator_id: null,
        stock_operator_name: null,
        stock_sync_time: null,
        stock_evidence: null,
        exception_reason: null,
        exception_type: null,
        has_exception: 0,
      },
      {
        id: 'r2',
        request_no: 'REQ-2026-002',
        title: '市场部展会物资申领',
        applicant_id: 'u_app_2',
        applicant_name: '李四',
        department: '市场部',
        status: '待审核',
        current_handler: 'u_admin_mgr',
        current_handler_role: '行政经理',
        apply_date: fmt(addDays(today, -5)),
        deadline: fmt(addDays(today, -1)),
        urgent: 0,
        total_amount: 0,
        purpose: 'Q2行业展会宣传及客户接待物资',
        materials: null,
        version: 1,
        approver_id: null,
        approver_name: null,
        approve_time: null,
        approve_remark: null,
        stock_operator_id: null,
        stock_operator_name: null,
        stock_sync_time: null,
        stock_evidence: null,
        exception_reason: null,
        exception_type: null,
        has_exception: 0,
      },
      {
        id: 'r3',
        request_no: 'REQ-2026-003',
        title: '行政部日常耗材补充',
        applicant_id: 'u_admin_clerk',
        applicant_name: '张专员',
        department: '行政后勤中心',
        status: '审核通过',
        current_handler: 'u_logistics_sup',
        current_handler_role: '后勤主管',
        apply_date: fmt(addDays(today, -3)),
        deadline: fmt(addDays(today, 1)),
        urgent: 0,
        total_amount: 0,
        purpose: '前台及公共区域耗材月度补充',
        materials: '月度盘点表.xlsx',
        version: 2,
        approver_id: 'u_admin_mgr',
        approver_name: '王经理',
        approve_time: fmt(addDays(today, -2)),
        approve_remark: '同意，按现有库存发放，墨盒数量需扣减后同步',
        stock_operator_id: null,
        stock_operator_name: null,
        stock_sync_time: null,
        stock_evidence: null,
        exception_reason: null,
        exception_type: null,
        has_exception: 0,
      },
      {
        id: 'r4',
        request_no: 'REQ-2026-004',
        title: '财务部办公用品申领',
        applicant_id: 'u_app_1',
        applicant_name: '张三',
        department: '财务部',
        status: '已同步',
        current_handler: null,
        current_handler_role: null,
        apply_date: fmt(addDays(today, -10)),
        deadline: fmt(addDays(today, -6)),
        urgent: 0,
        total_amount: 0,
        purpose: '财务部季度办公用品补充',
        materials: '季度预算审批单.pdf',
        version: 3,
        approver_id: 'u_admin_mgr',
        approver_name: '王经理',
        approve_time: fmt(addDays(today, -9)),
        approve_remark: '同意发放',
        stock_operator_id: 'u_logistics_sup',
        stock_operator_name: '李主管',
        stock_sync_time: fmt(addDays(today, -8)),
        stock_evidence: '出库单-2026-004.pdf',
        exception_reason: null,
        exception_type: null,
        has_exception: 0,
      },
    ];

    const r1Items = [
      { id: 'i1', request_id: 'r1', supply_id: 's1', supply_name: 'A4复印纸', category: '纸张耗材', quantity: 10, unit_price: 120, subtotal: 1200, stock_deducted: 0 },
      { id: 'i2', request_id: 'r1', supply_id: 's2', supply_name: '签字笔', category: '文具办公', quantity: 5, unit_price: 35, subtotal: 175, stock_deducted: 0 },
      { id: 'i3', request_id: 'r1', supply_id: 's3', supply_name: '文件夹', category: '文具办公', quantity: 20, unit_price: 18, subtotal: 360, stock_deducted: 0 },
      { id: 'i4', request_id: 'r1', supply_id: 's7', supply_name: 'U盘', category: '数码办公', quantity: 5, unit_price: 65, subtotal: 325, stock_deducted: 0 },
    ];
    const r2Items = [
      { id: 'i5', request_id: 'r2', supply_id: 's1', supply_name: 'A4复印纸', category: '纸张耗材', quantity: 5, unit_price: 120, subtotal: 600, stock_deducted: 0 },
      { id: 'i6', request_id: 'r2', supply_id: 's6', supply_name: '便利贴', category: '文具办公', quantity: 30, unit_price: 8, subtotal: 240, stock_deducted: 0 },
      { id: 'i7', request_id: 'r2', supply_id: 's5', supply_name: '订书机', category: '文具办公', quantity: 3, unit_price: 45, subtotal: 135, stock_deducted: 0 },
    ];
    const r3Items = [
      { id: 'i8', request_id: 'r3', supply_id: 's4', supply_name: '打印墨盒', category: '设备耗材', quantity: 4, unit_price: 280, subtotal: 1120, stock_deducted: 0 },
      { id: 'i9', request_id: 'r3', supply_id: 's8', supply_name: '垃圾袋', category: '清洁用品', quantity: 10, unit_price: 25, subtotal: 250, stock_deducted: 0 },
    ];
    const r4Items = [
      { id: 'i10', request_id: 'r4', supply_id: 's1', supply_name: 'A4复印纸', category: '纸张耗材', quantity: 8, unit_price: 120, subtotal: 960, stock_deducted: 1 },
      { id: 'i11', request_id: 'r4', supply_id: 's2', supply_name: '签字笔', category: '文具办公', quantity: 10, unit_price: 35, subtotal: 350, stock_deducted: 1 },
      { id: 'i12', request_id: 'r4', supply_id: 's3', supply_name: '文件夹', category: '文具办公', quantity: 15, unit_price: 18, subtotal: 270, stock_deducted: 1 },
    ];

    requests.forEach(r => {
      let total = 0;
      if (r.id === 'r1') r1Items.forEach(i => { total += i.subtotal; });
      if (r.id === 'r2') r2Items.forEach(i => { total += i.subtotal; });
      if (r.id === 'r3') r3Items.forEach(i => { total += i.subtotal; });
      if (r.id === 'r4') r4Items.forEach(i => { total += i.subtotal; });
      r.total_amount = total;
      insertRequest.run(r);
    });

    [...r1Items, ...r2Items, ...r3Items, ...r4Items].forEach(i => insertItem.run(i));

    insertRecord.run({
      id: 'pr1', request_id: 'r1', action: '提交申领',
      from_status: null, to_status: '待审核',
      operator_id: 'u_app_1', operator_name: '张三', operator_role: '申请人',
      remark: '新员工入职配置', evidence_provided: null, exception_detected: null,
      version_before: 0, version_after: 1,
    });
    insertRecord.run({
      id: 'pr2', request_id: 'r2', action: '提交申领',
      from_status: null, to_status: '待审核',
      operator_id: 'u_app_2', operator_name: '李四', operator_role: '申请人',
      remark: '展会物资', evidence_provided: null, exception_detected: null,
      version_before: 0, version_after: 1,
    });
    insertRecord.run({
      id: 'pr3', request_id: 'r3', action: '提交申领',
      from_status: null, to_status: '待审核',
      operator_id: 'u_admin_clerk', operator_name: '张专员', operator_role: '行政专员',
      remark: null, evidence_provided: null, exception_detected: null,
      version_before: 0, version_after: 1,
    });
    insertRecord.run({
      id: 'pr4', request_id: 'r3', action: '审核通过',
      from_status: '待审核', to_status: '审核通过',
      operator_id: 'u_admin_mgr', operator_name: '王经理', operator_role: '行政经理',
      remark: '按现有库存发放', evidence_provided: '部门月度盘点确认', exception_detected: null,
      version_before: 1, version_after: 2,
    });
    insertRecord.run({
      id: 'pr5', request_id: 'r4', action: '提交申领',
      from_status: null, to_status: '待审核',
      operator_id: 'u_app_1', operator_name: '张三', operator_role: '申请人',
      remark: '季度补充', evidence_provided: null, exception_detected: null,
      version_before: 0, version_after: 1,
    });
    insertRecord.run({
      id: 'pr6', request_id: 'r4', action: '审核通过',
      from_status: '待审核', to_status: '审核通过',
      operator_id: 'u_admin_mgr', operator_name: '王经理', operator_role: '行政经理',
      remark: '同意发放', evidence_provided: '预算审批单', exception_detected: null,
      version_before: 1, version_after: 2,
    });
    insertRecord.run({
      id: 'pr7', request_id: 'r4', action: '库存扣减同步',
      from_status: '审核通过', to_status: '已同步',
      operator_id: 'u_logistics_sup', operator_name: '李主管', operator_role: '后勤主管',
      remark: '已完成出库，库存已更新', evidence_provided: '出库单-2026-004.pdf', exception_detected: null,
      version_before: 2, version_after: 3,
    });

    insertAttachment.run({
      id: 'a1', request_id: 'r1', file_name: '入职人员名单.xlsx', file_type: 'xlsx', file_size: 24576, uploaded_by: 'u_app_1', evidence_type: '申领材料'
    });
    insertAttachment.run({
      id: 'a2', request_id: 'r1', file_name: '部门需求确认单.pdf', file_type: 'pdf', file_size: 156789, uploaded_by: 'u_app_1', evidence_type: '申领材料'
    });
    insertAttachment.run({
      id: 'a3', request_id: 'r3', file_name: '月度盘点表.xlsx', file_type: 'xlsx', file_size: 32768, uploaded_by: 'u_admin_clerk', evidence_type: '申领材料'
    });
    insertAttachment.run({
      id: 'a4', request_id: 'r4', file_name: '季度预算审批单.pdf', file_type: 'pdf', file_size: 204800, uploaded_by: 'u_app_1', evidence_type: '申领材料'
    });
    insertAttachment.run({
      id: 'a5', request_id: 'r4', file_name: '出库单-2026-004.pdf', file_type: 'pdf', file_size: 98304, uploaded_by: 'u_logistics_sup', evidence_type: '库存扣减证据'
    });

    insertNote.run({
      id: 'n1', request_id: 'r3', author_id: 'u_admin_mgr', author_name: '王经理', author_role: '行政经理',
      content: '墨盒库存紧张，建议下次申领前请提前通知采购。'
    });
  });

  tx();
  console.log('✅ 数据库初始化完成！');
  console.log('');
  console.log('📋 演示账号：');
  console.log('  行政经理   admin_manager / 123456');
  console.log('  后勤主管   logistics_supervisor / 123456');
  console.log('  行政专员   admin_clerk / 123456');
  console.log('  申请人张三   zhangsan / 123456');
  console.log('  申请人李四   lisi / 123456');
  console.log('');
  console.log('📄 四类演示单据：');
  console.log('  REQ-2026-001  待审核（正常流转-紧急 正常流转，材料齐全');
  console.log('  REQ-2026-002  待审核（缺材料+临期/逾期 异常：无附件');
  console.log('  REQ-2026-003  审核通过（库存扣减环节）');
  console.log('  REQ-2026-004  已同步（完整流程，参考用）');
}

seed();

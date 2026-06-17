const { getDb } = require('../db')
const config = require('../config')

function initDatabase() {
  const db = getDb()

  const createTables = db.transaction(() => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        role TEXT NOT NULL,
        role_name TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS vehicle_applications (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        application_no TEXT UNIQUE NOT NULL,
        applicant_dept TEXT NOT NULL,
        applicant_name TEXT NOT NULL,
        applicant_phone TEXT,
        use_date TEXT NOT NULL,
        start_time TEXT NOT NULL,
        end_time TEXT NOT NULL,
        start_location TEXT NOT NULL,
        end_location TEXT NOT NULL,
        passenger_count INTEGER,
        use_reason TEXT,
        
        vehicle_plate TEXT,
        driver_name TEXT,
        dispatch_remark TEXT,
        dispatch_time TEXT,
        
        start_mileage REAL,
        end_mileage REAL,
        total_mileage REAL,
        mileage_evidence TEXT,
        toll_fee REAL,
        parking_fee REAL,
        other_fee REAL,
        mileage_remark TEXT,
        
        status TEXT NOT NULL DEFAULT '草稿',
        current_handler TEXT,
        current_handler_name TEXT,
        version INTEGER NOT NULL DEFAULT 1,
        import_source TEXT,
        import_batch_no TEXT,
        exception_type TEXT,
        exception_remark TEXT,
        audit_remark TEXT,
        
        created_by TEXT NOT NULL,
        created_by_name TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        is_deleted INTEGER DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS vehicle_application_versions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        application_id INTEGER NOT NULL,
        application_no TEXT NOT NULL,
        version INTEGER NOT NULL,
        data_snapshot TEXT NOT NULL,
        changed_fields TEXT,
        status_before TEXT,
        status_after TEXT,
        handler_before TEXT,
        handler_after TEXT,
        operator TEXT NOT NULL,
        operator_name TEXT NOT NULL,
        operation_remark TEXT,
        failure_reason TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (application_id) REFERENCES vehicle_applications(id)
      );

      CREATE TABLE IF NOT EXISTS audit_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        application_id INTEGER,
        application_no TEXT,
        operation_type TEXT NOT NULL,
        module TEXT NOT NULL,
        status_before TEXT,
        status_after TEXT,
        handler_before TEXT,
        handler_after TEXT,
        operator TEXT NOT NULL,
        operator_name TEXT NOT NULL,
        operator_role TEXT NOT NULL,
        failure_reason TEXT,
        remark TEXT,
        ip_address TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS batch_imports (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        batch_no TEXT UNIQUE NOT NULL,
        file_name TEXT NOT NULL,
        total_count INTEGER NOT NULL DEFAULT 0,
        success_count INTEGER NOT NULL DEFAULT 0,
        fail_count INTEGER NOT NULL DEFAULT 0,
        exception_count INTEGER NOT NULL DEFAULT 0,
        operator TEXT NOT NULL,
        operator_name TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS import_records (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        batch_no TEXT NOT NULL,
        row_index INTEGER NOT NULL,
        application_no TEXT,
        import_data TEXT NOT NULL,
        is_success INTEGER NOT NULL DEFAULT 0,
        is_exception INTEGER NOT NULL DEFAULT 0,
        exception_type TEXT,
        exception_fields TEXT,
        error_message TEXT,
        online_data TEXT,
        diff_fields TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_va_status ON vehicle_applications(status);
      CREATE INDEX IF NOT EXISTS idx_va_handler ON vehicle_applications(current_handler);
      CREATE INDEX IF NOT EXISTS idx_va_created ON vehicle_applications(created_at);
      CREATE INDEX IF NOT EXISTS idx_va_exception ON vehicle_applications(exception_type);
      CREATE INDEX IF NOT EXISTS idx_audit_app ON audit_logs(application_id);
      CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at);
      CREATE INDEX IF NOT EXISTS idx_import_batch ON import_records(batch_no);
    `)

    const insertUsers = db.prepare(`
      INSERT OR IGNORE INTO users (username, name, role, role_name) VALUES
      ('admin_staff_01', '张专员', 'admin_staff', '行政专员'),
      ('logistics_sup_01', '李主管', 'logistics_supervisor', '后勤主管'),
      ('admin_mgr_01', '王经理', 'admin_manager', '行政经理')
    `)
    insertUsers.run()

    const sampleApps = [
      {
        application_no: 'YC202606001',
        applicant_dept: '市场部',
        applicant_name: '刘市场',
        applicant_phone: '13800138001',
        use_date: '2026-06-20',
        start_time: '09:00',
        end_time: '18:00',
        start_location: '公司总部',
        end_location: '会展中心',
        passenger_count: 4,
        use_reason: '参加展会',
        vehicle_plate: null,
        driver_name: null,
        dispatch_remark: null,
        dispatch_time: null,
        start_mileage: null,
        end_mileage: null,
        total_mileage: null,
        mileage_evidence: null,
        toll_fee: null,
        parking_fee: null,
        other_fee: null,
        mileage_remark: null,
        status: config.status.DRAFT,
        current_handler: 'admin_staff_01',
        current_handler_name: '张专员',
        version: 1,
        import_source: '线上录入',
        import_batch_no: null,
        exception_type: null,
        exception_remark: null,
        created_by: 'admin_staff_01',
        created_by_name: '张专员'
      },
      {
        application_no: 'YC202606002',
        applicant_dept: '销售部',
        applicant_name: '陈销售',
        applicant_phone: '13800138002',
        use_date: '2026-06-15',
        start_time: '08:30',
        end_time: '17:30',
        start_location: '公司总部',
        end_location: '客户公司',
        passenger_count: 2,
        use_reason: '客户拜访',
        vehicle_plate: '京A12345',
        driver_name: '赵师傅',
        dispatch_remark: '已安排商务车',
        dispatch_time: '2026-06-14 16:00',
        start_mileage: 12500,
        end_mileage: 12680,
        total_mileage: 180,
        mileage_evidence: null,
        toll_fee: 45,
        parking_fee: 30,
        other_fee: 0,
        mileage_remark: '里程已记录，待回写证据',
        status: config.status.PENDING_REVIEW,
        current_handler: 'logistics_sup_01',
        current_handler_name: '李主管',
        version: 2,
        import_source: '线上录入',
        import_batch_no: null,
        exception_type: config.exceptionTypes.MISSING_MATERIALS,
        exception_remark: '缺少里程回写证据（油费发票、高速通行记录），请补充后提交复核',
        created_by: 'admin_staff_01',
        created_by_name: '张专员'
      },
      {
        application_no: 'YC202606003',
        applicant_dept: '人事部',
        applicant_name: '孙人事',
        applicant_phone: '13800138003',
        use_date: '2026-06-10',
        start_time: '10:00',
        end_time: '16:00',
        start_location: '公司总部',
        end_location: '人才市场',
        passenger_count: 3,
        use_reason: '招聘面试',
        vehicle_plate: '京B67890',
        driver_name: '钱师傅',
        dispatch_remark: '已安排',
        dispatch_time: '2026-06-09 15:00',
        start_mileage: 15200,
        end_mileage: 15320,
        total_mileage: 120,
        mileage_evidence: 'inv_20260610_001',
        toll_fee: 20,
        parking_fee: 15,
        other_fee: 0,
        mileage_remark: '里程回写完整，费用已核对',
        status: config.status.ARCHIVED,
        current_handler: null,
        version: 3,
        import_source: '线上录入',
        import_batch_no: null,
        exception_type: null,
        exception_remark: null,
        created_by: 'admin_staff_01',
        created_by_name: '张专员'
      },
      {
        application_no: 'YC202606004',
        applicant_dept: '财务部',
        applicant_name: '周财务',
        applicant_phone: '13800138004',
        use_date: '2026-06-05',
        start_time: '09:00',
        end_time: '12:00',
        start_location: '公司总部',
        end_location: '税务局',
        passenger_count: 2,
        use_reason: '办理税务',
        vehicle_plate: '京C11111',
        driver_name: '李师傅',
        dispatch_remark: '已安排',
        dispatch_time: '2026-06-04 17:00',
        start_mileage: 18000,
        end_mileage: 18050,
        total_mileage: 50,
        mileage_evidence: 'inv_20260605_004',
        toll_fee: 10,
        parking_fee: 5,
        other_fee: 0,
        mileage_remark: '里程数据异常，待核对',
        status: config.status.RETURNED,
        current_handler: 'admin_staff_01',
        current_handler_name: '张专员',
        version: 2,
        import_source: '批量导入',
        import_batch_no: 'IMP202606001',
        exception_type: config.exceptionTypes.RETURNED,
        exception_remark: '退回原因：里程数据与实际路线不符，请核对后重新提交',
        created_by: 'admin_staff_01',
        created_by_name: '张专员'
      },
      {
        application_no: 'YC202606005',
        applicant_dept: '技术部',
        applicant_name: '吴技术',
        applicant_phone: '13800138005',
        use_date: '2026-06-01',
        start_time: '08:00',
        end_time: '20:00',
        start_location: '公司总部',
        end_location: '外地项目现场',
        passenger_count: 5,
        use_reason: '项目实施',
        vehicle_plate: null,
        driver_name: null,
        dispatch_remark: null,
        dispatch_time: null,
        start_mileage: null,
        end_mileage: null,
        total_mileage: null,
        mileage_evidence: null,
        toll_fee: null,
        parking_fee: null,
        other_fee: null,
        mileage_remark: null,
        status: config.status.DRAFT,
        current_handler: 'admin_staff_01',
        current_handler_name: '张专员',
        version: 1,
        import_source: '批量导入',
        import_batch_no: 'IMP202606001',
        exception_type: config.exceptionTypes.OVERDUE,
        exception_remark: '用车日期已逾期超过15天，请确认是否仍需处理或作废',
        created_by: 'admin_staff_01',
        created_by_name: '张专员'
      }
    ]

    const insertApp = db.prepare(`
      INSERT OR IGNORE INTO vehicle_applications (
        application_no, applicant_dept, applicant_name, applicant_phone,
        use_date, start_time, end_time, start_location, end_location,
        passenger_count, use_reason, vehicle_plate, driver_name,
        dispatch_remark, dispatch_time, start_mileage, end_mileage,
        total_mileage, mileage_evidence, toll_fee, parking_fee, other_fee,
        mileage_remark, status, current_handler, current_handler_name,
        version, import_source, import_batch_no, exception_type,
        exception_remark, created_by, created_by_name
      ) VALUES (
        @application_no, @applicant_dept, @applicant_name, @applicant_phone,
        @use_date, @start_time, @end_time, @start_location, @end_location,
        @passenger_count, @use_reason, @vehicle_plate, @driver_name,
        @dispatch_remark, @dispatch_time, @start_mileage, @end_mileage,
        @total_mileage, @mileage_evidence, @toll_fee, @parking_fee, @other_fee,
        @mileage_remark, @status, @current_handler, @current_handler_name,
        @version, @import_source, @import_batch_no, @exception_type,
        @exception_remark, @created_by, @created_by_name
      )
    `)

    const allFields = [
      'application_no', 'applicant_dept', 'applicant_name', 'applicant_phone',
      'use_date', 'start_time', 'end_time', 'start_location', 'end_location',
      'passenger_count', 'use_reason', 'vehicle_plate', 'driver_name',
      'dispatch_remark', 'dispatch_time', 'start_mileage', 'end_mileage',
      'total_mileage', 'mileage_evidence', 'toll_fee', 'parking_fee', 'other_fee',
      'mileage_remark', 'status', 'current_handler', 'current_handler_name',
      'version', 'import_source', 'import_batch_no', 'exception_type',
      'exception_remark', 'created_by', 'created_by_name'
    ]

    for (const app of sampleApps) {
      const normalizedApp = {}
      for (const field of allFields) {
        normalizedApp[field] = app[field] !== undefined ? app[field] : null
      }
      insertApp.run(normalizedApp)
    }

    const insertAuditLogs = db.prepare(`
      INSERT OR IGNORE INTO audit_logs (
        application_id, application_no, operation_type, module,
        status_before, status_after, operator, operator_name,
        operator_role, remark
      ) VALUES (
        @application_id, @application_no, @operation_type, @module,
        @status_before, @status_after, @operator, @operator_name,
        @operator_role, @remark
      )
    `)

    const auditLogs = [
      {
        application_id: 2,
        application_no: 'YC202606002',
        operation_type: '提交复核',
        module: config.modules.VEHICLE_APPLICATION,
        status_before: config.status.DRAFT,
        status_after: config.status.PENDING_REVIEW,
        operator: 'admin_staff_01',
        operator_name: '张专员',
        operator_role: 'admin_staff',
        remark: '提交用车申请单，缺少里程回写证据'
      },
      {
        application_id: 3,
        application_no: 'YC202606003',
        operation_type: '归档确认',
        module: config.modules.MILEAGE_WRITEBACK,
        status_before: config.status.PENDING_REVIEW,
        status_after: config.status.ARCHIVED,
        operator: 'admin_mgr_01',
        operator_name: '王经理',
        operator_role: 'admin_manager',
        remark: '里程回写完整，费用核对无误，已归档'
      },
      {
        application_id: 4,
        application_no: 'YC202606004',
        operation_type: '复核退回',
        module: config.modules.VEHICLE_DISPATCH,
        status_before: config.status.PENDING_REVIEW,
        status_after: config.status.RETURNED,
        operator: 'logistics_sup_01',
        operator_name: '李主管',
        operator_role: 'logistics_supervisor',
        remark: '里程数据异常，已退回修改'
      }
    ]

    for (const log of auditLogs) {
      insertAuditLogs.run(log)
    }

    const insertBatch = db.prepare(`
      INSERT OR IGNORE INTO batch_imports (
        batch_no, file_name, total_count, success_count,
        fail_count, exception_count, operator, operator_name
      ) VALUES (
        'IMP202606001', '用车申请单_202606.xlsx', 5, 4, 1, 3,
        'admin_staff_01', '张专员'
      )
    `)
    insertBatch.run()

    const insertRecord = db.prepare(`
      INSERT OR IGNORE INTO import_records (
        batch_no, row_index, application_no, import_data,
        is_success, is_exception, exception_type, exception_fields,
        error_message, online_data, diff_fields
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)

    insertRecord.run(
      'IMP202606001', 2, 'YC202606004',
      JSON.stringify({ application_no: 'YC202606004', applicant_dept: '财务部', applicant_name: '周财务', use_date: '2026-06-05', start_time: '09:00', end_time: '12:00', start_location: '公司总部', end_location: '税务局', vehicle_plate: '京C99999', driver_name: '李师傅', start_mileage: 18000, end_mileage: 18080, total_mileage: 80 }),
      1, 1, '数据不一致', JSON.stringify(['vehicle_plate', 'total_mileage']),
      null,
      JSON.stringify({ application_no: 'YC202606004', applicant_dept: '财务部', applicant_name: '周财务', use_date: '2026-06-05', start_time: '09:00', end_time: '12:00', start_location: '公司总部', end_location: '税务局', vehicle_plate: '京C11111', driver_name: '李师傅', start_mileage: 18000, end_mileage: 18050, total_mileage: 50 }),
      JSON.stringify([
        { field: 'vehicle_plate', label: '车牌号', importValue: '京C99999', onlineValue: '京C11111' },
        { field: 'total_mileage', label: '总里程', importValue: 80, onlineValue: 50 }
      ])
    )

    insertRecord.run(
      'IMP202606001', 3, 'YC202606005',
      JSON.stringify({ application_no: 'YC202606005', applicant_dept: '技术部', applicant_name: '吴技术', use_date: '2026-06-01', start_time: '08:00', end_time: '20:00', start_location: '公司总部', end_location: '外地项目现场', passenger_count: 5, use_reason: '项目实施', vehicle_plate: '京D56789' }),
      1, 1, '逾期', JSON.stringify(['use_date']),
      null,
      null,
      JSON.stringify([
        { field: 'vehicle_plate', label: '车牌号', importValue: '京D56789', onlineValue: null }
      ])
    )
  })

  createTables()
  console.log('✅ 数据库初始化完成')
  console.log('📋 演示账号：')
  console.log('   行政专员：admin_staff_01 / 张专员')
  console.log('   后勤主管：logistics_sup_01 / 李主管')
  console.log('   行政经理：admin_mgr_01 / 王经理')
  console.log('📝 示例数据已创建 5 条用车申请单')
}

if (require.main === module) {
  initDatabase()
}

module.exports = { initDatabase }

const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const dbDir = path.join(__dirname, '..', 'data');
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

const dbPath = path.join(dbDir, 'pet_care.db');
const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      real_name TEXT NOT NULL,
      role TEXT NOT NULL,
      department TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime')),
      is_active INTEGER DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS care_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_no TEXT UNIQUE NOT NULL,
      pet_name TEXT NOT NULL,
      pet_type TEXT NOT NULL,
      pet_breed TEXT,
      pet_gender TEXT,
      pet_age TEXT,
      pet_weight TEXT,
      owner_name TEXT NOT NULL,
      owner_phone TEXT NOT NULL,
      admit_date TEXT NOT NULL,
      expected_discharge_date TEXT,
      primary_diagnosis TEXT NOT NULL,
      attending_vet TEXT,
      nursing_level TEXT,
      ward TEXT,
      cage_no TEXT,
      status TEXT NOT NULL DEFAULT 'PENDING',
      current_handler TEXT,
      version INTEGER DEFAULT 1,
      created_by TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now','localtime')),
      updated_at TEXT DEFAULT (datetime('now','localtime')),
      import_batch_id TEXT,
      import_source TEXT,
      is_offline_import INTEGER DEFAULT 0,
      audit_remark TEXT,
      is_overdue INTEGER DEFAULT 0,
      is_material_missing INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS attachments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      file_name TEXT NOT NULL,
      file_type TEXT,
      file_size INTEGER,
      evidence_type TEXT NOT NULL,
      upload_by TEXT NOT NULL,
      uploaded_at TEXT DEFAULT (datetime('now','localtime')),
      FOREIGN KEY (order_id) REFERENCES care_orders(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS nursing_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      record_time TEXT NOT NULL,
      record_type TEXT NOT NULL,
      content TEXT NOT NULL,
      recorded_by TEXT NOT NULL,
      temperature TEXT,
      heart_rate TEXT,
      respiration TEXT,
      mental_status TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime')),
      FOREIGN KEY (order_id) REFERENCES care_orders(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS medication_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      medicine_name TEXT NOT NULL,
      dosage TEXT NOT NULL,
      administration TEXT,
      admin_time TEXT NOT NULL,
      administered_by TEXT NOT NULL,
      verification_status TEXT DEFAULT 'UNVERIFIED',
      verified_by TEXT,
      verified_at TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime')),
      FOREIGN KEY (order_id) REFERENCES care_orders(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS discharge_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER UNIQUE NOT NULL,
      discharge_date TEXT NOT NULL,
      discharge_diagnosis TEXT NOT NULL,
      treatment_summary TEXT,
      discharge_advice TEXT,
      vet_signature TEXT NOT NULL,
      owner_signature TEXT,
      confirmed_by TEXT NOT NULL,
      confirmed_at TEXT DEFAULT (datetime('now','localtime')),
      FOREIGN KEY (order_id) REFERENCES care_orders(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS process_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      order_no TEXT,
      batch_no TEXT,
      action TEXT NOT NULL,
      from_status TEXT,
      to_status TEXT,
      operator TEXT NOT NULL,
      operator_role TEXT NOT NULL,
      remark TEXT,
      fail_reason TEXT,
      version_before INTEGER,
      version_after INTEGER,
      evidence_checked TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime')),
      FOREIGN KEY (order_id) REFERENCES care_orders(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER,
      order_no TEXT,
      batch_no TEXT,
      action TEXT NOT NULL,
      result TEXT NOT NULL,
      reason TEXT,
      fail_reason TEXT,
      operator TEXT NOT NULL,
      operator_role TEXT NOT NULL,
      details TEXT,
      ip_address TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime')),
      FOREIGN KEY (order_id) REFERENCES care_orders(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS import_batches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_no TEXT UNIQUE NOT NULL,
      source TEXT NOT NULL,
      file_name TEXT,
      total_count INTEGER DEFAULT 0,
      success_count INTEGER DEFAULT 0,
      fail_count INTEGER DEFAULT 0,
      fail_reason TEXT,
      imported_by TEXT NOT NULL,
      imported_at TEXT DEFAULT (datetime('now','localtime')),
      checksum TEXT,
      status TEXT DEFAULT 'COMPLETED',
      retry_count INTEGER DEFAULT 0,
      last_retry_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_care_orders_status ON care_orders(status);
    CREATE INDEX IF NOT EXISTS idx_care_orders_created_by ON care_orders(created_by);
    CREATE INDEX IF NOT EXISTS idx_care_orders_current_handler ON care_orders(current_handler);
    CREATE INDEX IF NOT EXISTS idx_process_records_order_id ON process_records(order_id);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_order_id ON audit_logs(order_id);
    CREATE INDEX IF NOT EXISTS idx_nursing_records_order_id ON nursing_records(order_id);
    CREATE INDEX IF NOT EXISTS idx_medication_records_order_id ON medication_records(order_id);
  `);

  console.log('数据库表结构创建完成');
}

function seedDemoData() {
  const userCount = db.prepare('SELECT COUNT(*) as cnt FROM users').get().cnt;
  if (userCount === 0) {
    const insertUser = db.prepare(`
      INSERT INTO users (username, password, real_name, role, department)
      VALUES (?, ?, ?, ?, ?)
    `);

    const users = [
      ['nurse1', '123456', '李护士', 'REGISTER', '住院部前台'],
      ['nurse2', '123456', '王护士', 'REGISTER', '住院部前台'],
      ['vet1', '123456', '张医师', 'VET', '兽医部'],
      ['vet2', '123456', '刘医师', 'VET', '兽医部'],
      ['nurse_supervisor', '123456', '赵主管', 'SUPERVISOR', '护理部'],
      ['director1', '123456', '陈院长', 'DIRECTOR', '院办']
    ];

    users.forEach(u => insertUser.run(...u));
    console.log('演示用户创建完成 (共6个账号)');
  }

  const orderCount = db.prepare('SELECT COUNT(*) as cnt FROM care_orders').get().cnt;
  if (orderCount === 0) {
    const insertOrder = db.prepare(`
      INSERT INTO care_orders (order_no, pet_name, pet_type, pet_breed, pet_gender, pet_age, pet_weight,
        owner_name, owner_phone, admit_date, expected_discharge_date, primary_diagnosis, attending_vet,
        nursing_level, ward, cage_no, status, current_handler, created_by, import_batch_id, import_source,
        is_offline_import, audit_remark, is_overdue, is_material_missing)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertNursing = db.prepare(`
      INSERT INTO nursing_records (order_id, record_time, record_type, content, recorded_by, temperature, heart_rate, respiration, mental_status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertMedication = db.prepare(`
      INSERT INTO medication_records (order_id, medicine_name, dosage, administration, admin_time, administered_by)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    const insertAttachment = db.prepare(`
      INSERT INTO attachments (order_id, file_name, file_type, file_size, evidence_type, upload_by)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    const insertProcess = db.prepare(`
      INSERT INTO process_records (order_id, order_no, batch_no, action, from_status, to_status, operator, operator_role, remark, fail_reason, version_before, version_after, evidence_checked)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertAudit = db.prepare(`
      INSERT INTO audit_logs (order_id, order_no, batch_no, action, result, reason, fail_reason, operator, operator_role, details)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const orders = [
      {
        order_no: 'ZY20240601001',
        pet_name: '豆豆', pet_type: '犬', pet_breed: '金毛', pet_gender: '公', pet_age: '3岁', pet_weight: '28kg',
        owner_name: '张先生', owner_phone: '13800138001',
        admit_date: '2024-06-01 09:30:00', expected_discharge_date: '2024-06-08',
        primary_diagnosis: '细小病毒感染', attending_vet: '张医师',
        nursing_level: '一级护理', ward: 'A区', cage_no: 'A-101',
        status: 'ARCHIVED', current_handler: null,
        created_by: 'nurse1',
        import_batch_id: null, import_source: null, is_offline_import: 0,
        audit_remark: null, is_overdue: 0, is_material_missing: 0
      },
      {
        order_no: 'ZY20240601002',
        pet_name: '咪咪', pet_type: '猫', pet_breed: '英短', pet_gender: '母', pet_age: '2岁', pet_weight: '4.5kg',
        owner_name: '李女士', owner_phone: '13800138002',
        admit_date: '2024-06-01 14:20:00', expected_discharge_date: '2024-06-05',
        primary_diagnosis: '泌尿系统结石', attending_vet: '刘医师',
        nursing_level: '二级护理', ward: 'B区', cage_no: 'B-203',
        status: 'PENDING', current_handler: null,
        created_by: 'nurse2',
        import_batch_id: 'BATCH20240601', import_source: '离线台账导入', is_offline_import: 1,
        audit_remark: null, is_overdue: 1, is_material_missing: 0
      },
      {
        order_no: 'ZY20240602003',
        pet_name: '旺财', pet_type: '犬', pet_breed: '柯基', pet_gender: '公', pet_age: '5岁', pet_weight: '12kg',
        owner_name: '王先生', owner_phone: '13800138003',
        admit_date: '2024-06-02 10:00:00', expected_discharge_date: '2024-06-10',
        primary_diagnosis: '骨折内固定术后', attending_vet: '张医师',
        nursing_level: '一级护理', ward: 'A区', cage_no: 'A-102',
        status: 'ACCEPTED', current_handler: 'vet1',
        created_by: 'nurse1',
        import_batch_id: null, import_source: null, is_offline_import: 0,
        audit_remark: null, is_overdue: 0, is_material_missing: 1
      },
      {
        order_no: 'ZY20240603004',
        pet_name: '雪球', pet_type: '兔', pet_breed: '垂耳兔', pet_gender: '母', pet_age: '1岁', pet_weight: '2kg',
        owner_name: '赵小姐', owner_phone: '13800138004',
        admit_date: '2024-06-03 11:30:00', expected_discharge_date: '2024-06-07',
        primary_diagnosis: '胃肠道异物', attending_vet: '刘医师',
        nursing_level: '二级护理', ward: 'C区', cage_no: 'C-301',
        status: 'PENDING', current_handler: null,
        created_by: 'nurse2',
        import_batch_id: null, import_source: null, is_offline_import: 0,
        audit_remark: '退回补正：缺少术前签字单', is_overdue: 0, is_material_missing: 1
      },
      {
        order_no: 'ZY20240605005',
        pet_name: '大黄', pet_type: '犬', pet_breed: '中华田园犬', pet_gender: '公', pet_age: '7岁', pet_weight: '20kg',
        owner_name: '孙先生', owner_phone: '13800138005',
        admit_date: '2024-06-05 08:45:00', expected_discharge_date: '2024-06-12',
        primary_diagnosis: '慢性肾衰急性发作', attending_vet: '张医师',
        nursing_level: '特级护理', ward: 'ICU', cage_no: 'ICU-001',
        status: 'VERIFIED', current_handler: 'nurse_supervisor',
        created_by: 'nurse1',
        import_batch_id: null, import_source: null, is_offline_import: 0,
        audit_remark: null, is_overdue: 0, is_material_missing: 0
      },
      {
        order_no: 'ZY20240608006',
        pet_name: '花花', pet_type: '猫', pet_breed: '布偶', pet_gender: '母', pet_age: '4岁', pet_weight: '5kg',
        owner_name: '周女士', owner_phone: '13800138006',
        admit_date: '2024-06-08 16:00:00', expected_discharge_date: '2024-06-15',
        primary_diagnosis: '产后子痫', attending_vet: '刘医师',
        nursing_level: '一级护理', ward: 'B区', cage_no: 'B-201',
        status: 'PENDING', current_handler: null,
        created_by: 'nurse1',
        import_batch_id: 'BATCH20240601', import_source: '离线台账导入', is_offline_import: 1,
        audit_remark: null, is_overdue: 1, is_material_missing: 0
      },
      {
        order_no: 'ZY20240610007',
        pet_name: '小灰', pet_type: '犬', pet_breed: '泰迪', pet_gender: '公', pet_age: '6岁', pet_weight: '5kg',
        owner_name: '吴先生', owner_phone: '13800138007',
        admit_date: '2024-06-10 09:00:00', expected_discharge_date: '2024-06-14',
        primary_diagnosis: '髌骨脱位手术', attending_vet: '张医师',
        nursing_level: '二级护理', ward: 'A区', cage_no: 'A-103',
        status: 'ACCEPTED', current_handler: 'vet2',
        created_by: 'nurse2',
        import_batch_id: null, import_source: null, is_offline_import: 0,
        audit_remark: null, is_overdue: 0, is_material_missing: 0
      },
      {
        order_no: 'ZY20240612008',
        pet_name: '小白', pet_type: '猫', pet_breed: '美短', pet_gender: '公', pet_age: '3岁', pet_weight: '4.8kg',
        owner_name: '郑先生', owner_phone: '13800138008',
        admit_date: '2024-06-12 14:30:00', expected_discharge_date: '2024-06-18',
        primary_diagnosis: '糖尿病酮症酸中毒', attending_vet: '刘医师',
        nursing_level: '特级护理', ward: 'ICU', cage_no: 'ICU-002',
        status: 'VERIFIED', current_handler: 'nurse_supervisor',
        created_by: 'nurse1',
        import_batch_id: null, import_source: null, is_offline_import: 0,
        audit_remark: null, is_overdue: 0, is_material_missing: 0
      },
      {
        order_no: 'ZY20240613009',
        pet_name: '可乐', pet_type: '犬', pet_breed: '哈士奇', pet_gender: '公', pet_age: '2岁', pet_weight: '22kg',
        owner_name: '冯先生', owner_phone: '13800138009',
        admit_date: '2024-06-13 10:15:00', expected_discharge_date: '2024-06-20',
        primary_diagnosis: '异物性肠梗阻术后', attending_vet: '张医师',
        nursing_level: '一级护理', ward: 'A区', cage_no: 'A-104',
        status: 'PENDING', current_handler: null,
        created_by: 'nurse2',
        import_batch_id: null, import_source: null, is_offline_import: 0,
        audit_remark: '退回补正：术后护理记录不完整', is_overdue: 0, is_material_missing: 1
      },
      {
        order_no: 'ZY20240614010',
        pet_name: '奶茶', pet_type: '猫', pet_breed: '暹罗', pet_gender: '母', pet_age: '5岁', pet_weight: '3.8kg',
        owner_name: '陈女士', owner_phone: '13800138010',
        admit_date: '2024-06-14 11:00:00', expected_discharge_date: '2024-06-21',
        primary_diagnosis: '胰腺炎', attending_vet: '刘医师',
        nursing_level: '一级护理', ward: 'B区', cage_no: 'B-202',
        status: 'PENDING', current_handler: null,
        created_by: 'nurse1',
        import_batch_id: 'BATCH20240614', import_source: 'HIS系统同步', is_offline_import: 0,
        audit_remark: null, is_overdue: 0, is_material_missing: 0
      }
    ];

    const orderIds = {};
    orders.forEach(o => {
      const result = insertOrder.run(o.order_no, o.pet_name, o.pet_type, o.pet_breed, o.pet_gender,
        o.pet_age, o.pet_weight, o.owner_name, o.owner_phone, o.admit_date, o.expected_discharge_date,
        o.primary_diagnosis, o.attending_vet, o.nursing_level, o.ward, o.cage_no, o.status,
        o.current_handler, o.created_by, o.import_batch_id, o.import_source, o.is_offline_import,
        o.audit_remark, o.is_overdue, o.is_material_missing);
      orderIds[o.order_no] = result.lastInsertRowid;
    });

    const nursingData = [
      { order: 'ZY20240601001', time: '2024-06-01 12:00', type: '生命体征', content: '生命体征平稳，精神尚可', by: 'nurse1', temp: '38.5', hr: '98', resp: '22', mental: '良好' },
      { order: 'ZY20240601001', time: '2024-06-01 18:00', type: '喂药记录', content: '抗病毒药物投喂，配合益生菌', by: 'nurse1', temp: null, hr: null, resp: null, mental: null },
      { order: 'ZY20240601001', time: '2024-06-02 08:00', type: '晨间护理', content: '更换垫料，清洁体表，输液通道通畅', by: 'nurse2', temp: '38.7', hr: '102', resp: '24', mental: '一般' },
      { order: 'ZY20240602003', time: '2024-06-02 14:00', type: '术后观察', content: '伤口无渗液，患肢制动良好', by: 'nurse1', temp: '38.9', hr: '110', resp: '26', mental: '嗜睡' },
      { order: 'ZY20240602003', time: '2024-06-02 20:00', type: '疼痛评估', content: '疼痛评分3分，给予止痛药', by: 'nurse2', temp: null, hr: null, resp: null, mental: null },
      { order: 'ZY20240605005', time: '2024-06-05 12:00', type: '生命体征', content: '血压偏高，肾功能监测中', by: 'nurse1', temp: '39.1', hr: '120', resp: '30', mental: '萎靡' },
      { order: 'ZY20240605005', time: '2024-06-05 18:00', type: '输液记录', content: '持续静脉补液，调节电解质', by: 'nurse2', temp: null, hr: null, resp: null, mental: null },
      { order: 'ZY20240605005', time: '2024-06-06 08:00', type: '晨间护理', content: '尿量监测，各项指标有好转', by: 'nurse1', temp: '38.8', hr: '108', resp: '26', mental: '一般' },
      { order: 'ZY20240610007', time: '2024-06-10 15:00', type: '术前准备', content: '禁食禁水，备皮完成', by: 'nurse2', temp: null, hr: null, resp: null, mental: null },
      { order: 'ZY20240612008', time: '2024-06-12 18:00', type: '重症监护', content: '血糖监测，胰岛素泵入中', by: 'nurse1', temp: '39.5', hr: '130', resp: '32', mental: '昏迷' },
      { order: 'ZY20240612008', time: '2024-06-13 08:00', type: '晨间护理', content: '血糖趋于稳定，意识恢复', by: 'nurse2', temp: '39.0', hr: '115', resp: '28', mental: '清醒' },
      { order: 'ZY20240614010', time: '2024-06-14 14:00', type: '生命体征', content: '频繁呕吐，脱水征阳性', by: 'nurse1', temp: '39.2', hr: '125', resp: '28', mental: '萎靡' }
    ];

    nursingData.forEach(n => {
      const oid = orderIds[n.order];
      if (oid) insertNursing.run(oid, n.time, n.type, n.content, n.by, n.temp, n.hr, n.resp, n.mental);
    });

    const medicationData = [
      { order: 'ZY20240601001', med: '干扰素', dose: '200万IU', admin: '皮下注射', time: '2024-06-01 12:30', by: 'nurse1' },
      { order: 'ZY20240601001', med: '头孢噻呋钠', dose: '1g', admin: '静脉滴注', time: '2024-06-01 14:00', by: 'nurse1' },
      { order: 'ZY20240601001', med: '益生菌', dose: '1袋', admin: '口服', time: '2024-06-01 18:00', by: 'nurse1' },
      { order: 'ZY20240602003', med: '曲马多', dose: '50mg', admin: '口服', time: '2024-06-02 20:00', by: 'nurse2' },
      { order: 'ZY20240605005', med: '生理盐水', dose: '500ml', admin: '静脉滴注', time: '2024-06-05 12:00', by: 'nurse1' },
      { order: 'ZY20240605005', med: '碳酸氢钠', dose: '20ml', admin: '静脉推注', time: '2024-06-05 15:00', by: 'nurse2' },
      { order: 'ZY20240605005', med: '速尿', dose: '20mg', admin: '静脉推注', time: '2024-06-05 18:00', by: 'nurse1' },
      { order: 'ZY20240612008', med: '胰岛素', dose: '4U', admin: '皮下注射', time: '2024-06-12 20:00', by: 'nurse1' },
      { order: 'ZY20240612008', med: '氯化钾', dose: '10ml', admin: '静脉滴注', time: '2024-06-13 09:00', by: 'nurse2' },
      { order: 'ZY20240614010', med: '奥美拉唑', dose: '20mg', admin: '静脉推注', time: '2024-06-14 15:00', by: 'nurse1' }
    ];

    medicationData.forEach(m => {
      const oid = orderIds[m.order];
      if (oid) insertMedication.run(oid, m.med, m.dose, m.admin, m.time, m.by);
    });

    const attachmentData = [
      { order: 'ZY20240601001', name: '入院同意书.pdf', type: 'pdf', size: 245000, etype: '入院文书', by: 'nurse1' },
      { order: 'ZY20240601001', name: '血常规报告.jpg', type: 'jpg', size: 890000, etype: '检验报告', by: 'nurse1' },
      { order: 'ZY20240601001', name: '出院小结.pdf', type: 'pdf', size: 312000, etype: '出院文书', by: 'vet1' },
      { order: 'ZY20240602003', name: '术前影像片.dcm', type: 'dcm', size: 5600000, etype: '影像资料', by: 'nurse1' },
      { order: 'ZY20240605005', name: '入院同意书.pdf', type: 'pdf', size: 245000, etype: '入院文书', by: 'nurse1' },
      { order: 'ZY20240605005', name: '肾功能报告.pdf', type: 'pdf', size: 180000, etype: '检验报告', by: 'vet1' },
      { order: 'ZY20240610007', name: '术前知情同意书.pdf', type: 'pdf', size: 298000, etype: '手术文书', by: 'nurse2' },
      { order: 'ZY20240612008', name: 'ICU监护记录.pdf', type: 'pdf', size: 420000, etype: '监护记录', by: 'nurse1' }
    ];

    attachmentData.forEach(a => {
      const oid = orderIds[a.order];
      if (oid) insertAttachment.run(oid, a.name, a.type, a.size, a.etype, a.by);
    });

    const processData = [
      { order: 'ZY20240601001', order_no: 'ZY20240601001', batch_no: null, action: '创建', from: null, to: 'PENDING', op: 'nurse1', role: 'REGISTER', remark: '前台登记入院', fail_reason: null, vb: 1, va: 1, ec: null },
      { order: 'ZY20240601001', order_no: 'ZY20240601001', batch_no: null, action: '接单', from: 'PENDING', to: 'ACCEPTED', op: 'vet1', role: 'VET', remark: '张医师接诊', fail_reason: null, vb: 1, va: 2, ec: '入院文书' },
      { order: 'ZY20240601001', order_no: 'ZY20240601001', batch_no: null, action: '用药核对', from: 'ACCEPTED', to: 'ACCEPTED', op: 'nurse_supervisor', role: 'SUPERVISOR', remark: '用药记录核对完成', fail_reason: null, vb: 2, va: 3, ec: '用药记录' },
      { order: 'ZY20240601001', order_no: 'ZY20240601001', batch_no: null, action: '出院确认', from: 'ACCEPTED', to: 'VERIFIED', op: 'vet1', role: 'VET', remark: '出院确认，体征平稳', fail_reason: null, vb: 3, va: 4, ec: '出院文书' },
      { order: 'ZY20240601001', order_no: 'ZY20240601001', batch_no: null, action: '复核归档', from: 'VERIFIED', to: 'ARCHIVED', op: 'director1', role: 'DIRECTOR', remark: '院长复核通过，资料完整归档', fail_reason: null, vb: 4, va: 5, ec: '全部证据' },
      { order: 'ZY20240602003', order_no: 'ZY20240602003', batch_no: null, action: '创建', from: null, to: 'PENDING', op: 'nurse1', role: 'REGISTER', remark: '骨折术后入院', fail_reason: null, vb: 1, va: 1, ec: null },
      { order: 'ZY20240602003', order_no: 'ZY20240602003', batch_no: null, action: '接单', from: 'PENDING', to: 'ACCEPTED', op: 'vet1', role: 'VET', remark: '张医师接管', fail_reason: null, vb: 1, va: 2, ec: '影像资料' },
      { order: 'ZY20240605005', order_no: 'ZY20240605005', batch_no: null, action: '创建', from: null, to: 'PENDING', op: 'nurse1', role: 'REGISTER', remark: '肾衰急诊入院', fail_reason: null, vb: 1, va: 1, ec: null },
      { order: 'ZY20240605005', order_no: 'ZY20240605005', batch_no: null, action: '接单', from: 'PENDING', to: 'ACCEPTED', op: 'vet1', role: 'VET', remark: 'ICU收治', fail_reason: null, vb: 1, va: 2, ec: '入院文书,检验报告' },
      { order: 'ZY20240605005', order_no: 'ZY20240605005', batch_no: null, action: '用药核对', from: 'ACCEPTED', to: 'VERIFIED', op: 'nurse_supervisor', role: 'SUPERVISOR', remark: '主管核对用药通过', fail_reason: null, vb: 2, va: 3, ec: '用药记录' },
      { order: 'ZY20240610007', order_no: 'ZY20240610007', batch_no: null, action: '创建', from: null, to: 'PENDING', op: 'nurse2', role: 'REGISTER', remark: '髌骨脱位术前入院', fail_reason: null, vb: 1, va: 1, ec: null },
      { order: 'ZY20240610007', order_no: 'ZY20240610007', batch_no: null, action: '接单', from: 'PENDING', to: 'ACCEPTED', op: 'vet2', role: 'VET', remark: '刘医师接管', fail_reason: null, vb: 1, va: 2, ec: '手术文书' },
      { order: 'ZY20240612008', order_no: 'ZY20240612008', batch_no: null, action: '创建', from: null, to: 'PENDING', op: 'nurse1', role: 'REGISTER', remark: '糖尿病酮症急诊', fail_reason: null, vb: 1, va: 1, ec: null },
      { order: 'ZY20240612008', order_no: 'ZY20240612008', batch_no: null, action: '接单', from: 'PENDING', to: 'ACCEPTED', op: 'vet2', role: 'VET', remark: 'ICU收治', fail_reason: null, vb: 1, va: 2, ec: '监护记录' },
      { order: 'ZY20240612008', order_no: 'ZY20240612008', batch_no: null, action: '用药核对', from: 'ACCEPTED', to: 'VERIFIED', op: 'nurse_supervisor', role: 'SUPERVISOR', remark: '主管核对通过', fail_reason: null, vb: 2, va: 3, ec: '用药记录' },
      { order: 'ZY20240603004', order_no: 'ZY20240603004', batch_no: null, action: '创建', from: null, to: 'PENDING', op: 'nurse2', role: 'REGISTER', remark: '术前入院登记', fail_reason: null, vb: 1, va: 1, ec: null },
      { order: 'ZY20240603004', order_no: 'ZY20240603004', batch_no: null, action: '退回补正', from: 'PENDING', to: 'PENDING', op: 'vet1', role: 'VET', remark: '退回补正', fail_reason: '缺少术前签字单', vb: 1, va: 2, ec: null },
      { order: 'ZY20240613009', order_no: 'ZY20240613009', batch_no: null, action: '创建', from: null, to: 'PENDING', op: 'nurse2', role: 'REGISTER', remark: '肠梗阻术后', fail_reason: null, vb: 1, va: 1, ec: null },
      { order: 'ZY20240613009', order_no: 'ZY20240613009', batch_no: null, action: '退回补正', from: 'PENDING', to: 'PENDING', op: 'vet1', role: 'VET', remark: '退回补正', fail_reason: '术后护理记录不完整', vb: 1, va: 2, ec: null }
    ];

    processData.forEach(p => {
      const oid = orderIds[p.order];
      if (oid) insertProcess.run(oid, p.order_no, p.batch_no, p.action, p.from, p.to, p.op, p.role, p.remark, p.fail_reason, p.vb, p.va, p.ec);
    });

    const auditData = [
      { order: 'ZY20240601001', order_no: 'ZY20240601001', batch_no: null, action: '正常流转归档', result: 'SUCCESS', reason: null, fail_reason: null, op: 'system', role: 'SYSTEM', details: '完整流程示范单' },
      { order: 'ZY20240601002', order_no: 'ZY20240601002', batch_no: 'BATCH20240601', action: '超时检测', result: 'WARN', reason: '入院超过3天未接单处理', fail_reason: '逾期未处理', op: 'system', role: 'SYSTEM', details: '逾期单号标记，需尽快处理，来源离线台账' },
      { order: 'ZY20240602003', order_no: 'ZY20240602003', batch_no: null, action: '材料缺失检测', result: 'WARN', reason: '缺少术后护理影像附件', fail_reason: '缺少影像资料', op: 'system', role: 'SYSTEM', details: '缺材料标记，办理前需补全' },
      { order: 'ZY20240603004', order_no: 'ZY20240603004', batch_no: null, action: '退回补正拦截', result: 'WARN', reason: '兽医师退回：缺少术前签字单', fail_reason: '缺少术前签字单', op: 'vet1', role: 'VET', details: '登记员需补正后重新提交' },
      { order: 'ZY20240608006', order_no: 'ZY20240608006', batch_no: 'BATCH20240601', action: '超时检测', result: 'WARN', reason: '离线台账导入后7天未处理', fail_reason: '逾期未处理', op: 'system', role: 'SYSTEM', details: '逾期单号，来源：离线台账导入 BATCH20240601' },
      { order: 'ZY20240613009', order_no: 'ZY20240613009', batch_no: null, action: '退回补正拦截', result: 'WARN', reason: '兽医师退回：术后护理记录不完整', fail_reason: '护理记录不完整', op: 'vet1', role: 'VET', details: '护理记录需补充完整后再提交' },
      { order: null, order_no: null, batch_no: 'BATCH20240601', action: '批量导入BATCH20240601', result: 'PARTIAL', reason: '共导入5条，成功3条失败2条', fail_reason: '重复单号ZY20240601001、字段缺失', op: 'nurse1', role: 'REGISTER', details: '失败原因：重复单号、字段缺失，可重试' },
      { order: null, order_no: null, batch_no: 'BATCH20240614', action: '批量导入BATCH20240614', result: 'SUCCESS', reason: null, fail_reason: null, op: 'nurse2', role: 'REGISTER', details: 'HIS系统同步1条成功' }
    ];

    auditData.forEach(a => {
      const oid = a.order ? orderIds[a.order] : null;
      insertAudit.run(oid, a.order_no, a.batch_no, a.action, a.result, a.reason, a.fail_reason, a.op, a.role, a.details);
    });

    const insertBatch = db.prepare(`
      INSERT INTO import_batches (batch_no, source, file_name, total_count, success_count, fail_count, fail_reason, imported_by, checksum, status, retry_count)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertBatch.run('BATCH20240601', '离线台账导入', '6月住院台账.xlsx', 5, 3, 2, '重复单号1条、字段缺失1条', 'nurse1', 'a8f3c2e1', 'PARTIAL', 0);
    insertBatch.run('BATCH20240614', 'HIS系统同步', null, 1, 1, 0, null, 'nurse2', 'b7d4f9a2', 'COMPLETED', 0);

    console.log('演示数据创建完成 (10条住院护理单、12条护理记录、10条用药记录、8个附件、19条处理记录、8条审计日志、2个导入批次)');
  }
}

try {
  initDatabase();
  seedDemoData();
  console.log(`数据库初始化完成: ${dbPath}`);
} catch (e) {
  console.error('初始化失败:', e);
  process.exit(1);
} finally {
  db.close();
}

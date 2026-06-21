const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');

const dataDir = path.join(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'consultation.db');
if (fs.existsSync(dbPath)) {
  fs.unlinkSync(dbPath);
}

let SQL;
let db;

function saveToDisk() {
  const data = db.export();
  const buffer = Buffer.from(data);
  fs.writeFileSync(dbPath, buffer);
}

class Statement {
  constructor(sql) {
    this.sql = sql;
  }
  _bindParams(params) {
    const arr = Array.isArray(params) ? params : (params ? [params] : []);
    return arr.map(v => {
      if (v === null || v === undefined) return null;
      if (typeof v === 'boolean') return v ? 1 : 0;
      if (typeof v === 'object') return JSON.stringify(v);
      return v;
    });
  }
  run(...params) {
    const stmt = db.prepare(this.sql);
    try {
      const bound = this._bindParams(params);
      if (bound.length > 0) stmt.bind(bound);
      stmt.step();
    } finally {
      stmt.free();
    }
    const lastIdQuery = db.exec('SELECT last_insert_rowid() as id');
    const lastInsertRowid = lastIdQuery[0]?.values[0]?.[0] || 0;
    return { changes: 1, lastInsertRowid };
  }
  get(...params) {
    const stmt = db.prepare(this.sql);
    try {
      const bound = this._bindParams(params);
      if (bound.length > 0) stmt.bind(bound);
      if (stmt.step()) {
        return stmt.getAsObject();
      }
      return undefined;
    } finally {
      stmt.free();
    }
  }
  all(...params) {
    const stmt = db.prepare(this.sql);
    const results = [];
    try {
      const bound = this._bindParams(params);
      if (bound.length > 0) stmt.bind(bound);
      while (stmt.step()) {
        results.push(stmt.getAsObject());
      }
      return results;
    } finally {
      stmt.free();
    }
  }
}

const dbWrap = {
  prepare(sql) { return new Statement(sql); },
  exec(sql) { db.exec(sql); },
  transaction(fn) {
    return function (...args) {
      db.run('BEGIN');
      try {
        const result = fn(...args);
        db.run('COMMIT');
        return result;
      } catch (e) {
        db.run('ROLLBACK');
        throw e;
      }
    };
  }
};

async function main() {
  SQL = await initSqlJs();
  db = new SQL.Database();

  dbWrap.exec(`
    CREATE TABLE users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      department TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE departments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL,
      code TEXT UNIQUE NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE consultation_forms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      form_no TEXT UNIQUE NOT NULL,
      patient_name TEXT NOT NULL,
      patient_gender TEXT,
      patient_age INTEGER,
      patient_id_no TEXT,
      patient_bed_no TEXT,
      from_department TEXT NOT NULL,
      to_department TEXT NOT NULL,
      consultation_type TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'normal',
      deadline DATETIME,
      chief_complaint TEXT,
      present_illness TEXT,
      past_history TEXT,
      examination TEXT,
      diagnosis TEXT,
      consultation_purpose TEXT NOT NULL,
      requester_id INTEGER,
      requester_name TEXT,
      schedule_date TEXT,
      schedule_doctor TEXT,
      schedule_place TEXT,
      result_conclusion TEXT,
      result_opinion TEXT,
      result_doctor TEXT,
      result_date TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      business_line TEXT NOT NULL DEFAULT 'registration',
      current_handler TEXT,
      current_handler_name TEXT DEFAULT '',
      exception_reason TEXT,
      evidence_files TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (requester_id) REFERENCES users(id)
    );

    CREATE TABLE supplementary_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      form_id INTEGER NOT NULL,
      field_name TEXT NOT NULL,
      original_value TEXT,
      supplementary_value TEXT NOT NULL,
      operator_id INTEGER,
      operator_name TEXT,
      operator_role TEXT,
      remark TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (form_id) REFERENCES consultation_forms(id),
      FOREIGN KEY (operator_id) REFERENCES users(id)
    );

    CREATE TABLE operation_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      form_id INTEGER,
      operator_id INTEGER,
      operator_name TEXT,
      operator_role TEXT,
      action TEXT NOT NULL,
      action_detail TEXT,
      from_status TEXT,
      to_status TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (form_id) REFERENCES consultation_forms(id),
      FOREIGN KEY (operator_id) REFERENCES users(id)
    );

    CREATE INDEX idx_forms_status ON consultation_forms(status);
    CREATE INDEX idx_forms_priority ON consultation_forms(priority);
    CREATE INDEX idx_forms_handler ON consultation_forms(current_handler);
    CREATE INDEX idx_forms_handler_name ON consultation_forms(current_handler_name);
    CREATE INDEX idx_forms_deadline ON consultation_forms(deadline);
    CREATE INDEX idx_forms_business ON consultation_forms(business_line);
    CREATE INDEX idx_logs_form ON operation_logs(form_id);
  `);

  const insertUser = dbWrap.prepare(`
    INSERT INTO users (username, password, name, role, department)
    VALUES (?, ?, ?, ?, ?)
  `);

  const users = [
    ['dept_secretary_01', '123456', '张秘书', 'dept_secretary', '心内科'],
    ['dept_secretary_02', '123456', '李秘书', 'dept_secretary', '神经内科'],
    ['qc_doctor_01', '123456', '王质控', 'qc_doctor', '医务部'],
    ['qc_doctor_02', '123456', '赵质控', 'qc_doctor', '医务部'],
    ['director_01', '123456', '孙主任', 'medical_director', '医务部']
  ];
  users.forEach(u => insertUser.run(...u));

  const insertDept = dbWrap.prepare(`
    INSERT INTO departments (name, code) VALUES (?, ?)
  `);
  const depts = [
    ['心内科', 'CARD'],
    ['神经内科', 'NEUR'],
    ['呼吸内科', 'RESP'],
    ['消化内科', 'GAST'],
    ['普外科', 'SURG'],
    ['骨科', 'ORTH'],
    ['妇产科', 'OBGY'],
    ['儿科', 'PED'],
    ['急诊科', 'EMER'],
    ['ICU', 'ICU'],
    ['放射科', 'RAD'],
    ['超声科', 'US'],
    ['病理科', 'PATH']
  ];
  depts.forEach(d => insertDept.run(...d));

  const insertForm = dbWrap.prepare(`
    INSERT INTO consultation_forms (
      form_no, patient_name, patient_gender, patient_age, patient_id_no, patient_bed_no,
      from_department, to_department, consultation_type, priority, deadline,
      chief_complaint, present_illness, past_history, examination, diagnosis, consultation_purpose,
      requester_id, requester_name, schedule_date, schedule_doctor, schedule_place,
      result_conclusion, result_opinion, result_doctor, result_date,
      status, business_line, current_handler, current_handler_name, exception_reason, evidence_files
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertSupp = dbWrap.prepare(`
    INSERT INTO supplementary_records (form_id, field_name, original_value, supplementary_value, operator_id, operator_name, operator_role, remark)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertLog = dbWrap.prepare(`
    INSERT INTO operation_logs (form_id, operator_id, operator_name, operator_role, action, action_detail, from_status, to_status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const formsData = [
    {
      form_no: 'HZ202606001', patient_name: '陈建国', patient_gender: '男', patient_age: 68,
      patient_id_no: '110101195801011234', patient_bed_no: 'A-302-1',
      from_department: '心内科', to_department: '呼吸内科', consultation_type: '普通会诊',
      priority: 'normal', deadline: '2026-06-22 17:00:00',
      chief_complaint: '反复胸闷伴呼吸困难3天',
      present_illness: '患者3天前无明显诱因出现胸闷，活动后加重，伴呼吸困难，夜间不能平卧，咳嗽咳痰。',
      past_history: '高血压病史10年，糖尿病史5年',
      examination: '双肺呼吸音粗，可闻及湿罗音，心率102次/分，律不齐。',
      diagnosis: '冠心病、心力衰竭、肺部感染？',
      consultation_purpose: '请呼吸内科协助评估肺部感染情况并指导抗感染治疗方案',
      requester_id: 1, requester_name: '张秘书',
      schedule_date: '2026-06-21 14:00', schedule_doctor: '李医生', schedule_place: '心内科A区医生办公室',
      result_conclusion: '', result_opinion: '', result_doctor: '', result_date: '',
      status: 'pending', business_line: 'registration', current_handler: 'qc_doctor', current_handler_name: '',
      exception_reason: '', evidence_files: JSON.stringify([])
    },
    {
      form_no: 'HZ202606002', patient_name: '刘秀英', patient_gender: '女', patient_age: 56,
      patient_id_no: '110101197003055678', patient_bed_no: 'B-205-3',
      from_department: '神经内科', to_department: '心内科', consultation_type: '普通会诊',
      priority: 'urgent', deadline: '2026-06-21 20:00:00',
      chief_complaint: '头痛伴右侧肢体无力6小时',
      present_illness: '患者6小时前突发头痛，程度剧烈，伴右侧肢体肌力下降，言语含糊。',
      past_history: '房颤病史3年，未规律服药',
      examination: '神志清楚，右侧鼻唇沟浅，右上肢肌力3级，右下肢肌力4级。',
      diagnosis: '脑栓塞？房颤',
      consultation_purpose: '请心内科评估房颤抗凝及心功能情况',
      requester_id: 2, requester_name: '李秘书',
      schedule_date: '2026-06-21 16:30', schedule_doctor: '王医生', schedule_place: '神经内科B区会议室',
      result_conclusion: '', result_opinion: '', result_doctor: '', result_date: '',
      status: 'accepted', business_line: 'verification', current_handler: 'qc_doctor', current_handler_name: '王质控',
      exception_reason: '', evidence_files: JSON.stringify(['头颅CT.pdf', '心电图.pdf'])
    },
    {
      form_no: 'HZ202606003', patient_name: '王大力', patient_gender: '男', patient_age: 45,
      patient_id_no: '110101198105129012', patient_bed_no: 'ICU-08',
      from_department: '急诊科', to_department: '普外科', consultation_type: '急会诊',
      priority: 'emergency', deadline: '2026-06-21 12:00:00',
      chief_complaint: '腹痛伴血压下降4小时',
      present_illness: '患者4小时前饮酒后出现上腹部剧烈疼痛，伴恶心呕吐，随后出现血压下降、意识模糊。',
      past_history: '胆囊结石病史2年',
      examination: '腹肌紧张，全腹压痛反跳痛阳性，血压85/50mmHg，心率130次/分。',
      diagnosis: '急性腹膜炎？感染性休克',
      consultation_purpose: '请普外科紧急评估是否需手术探查',
      requester_id: 1, requester_name: '张秘书',
      schedule_date: '2026-06-21 09:00', schedule_doctor: '周主任', schedule_place: 'ICU病房',
      result_conclusion: '考虑急性重症胰腺炎并发感染性休克',
      result_opinion: '建议立即行腹腔穿刺引流，密切监测生命体征，暂不考虑手术治疗，继续保守治疗。',
      result_doctor: '周主任', result_date: '2026-06-21 10:30',
      status: 'accepted', business_line: 'verification', current_handler: 'qc_doctor', current_handler_name: '王质控',
      exception_reason: '', evidence_files: JSON.stringify(['腹部CT.pdf'])
    },
    {
      form_no: 'HZ202606004', patient_name: '赵秀兰', patient_gender: '女', patient_age: 72,
      patient_id_no: '110101195402083456', patient_bed_no: 'C-108-2',
      from_department: '消化内科', to_department: '病理科', consultation_type: '病理会诊',
      priority: 'normal', deadline: '2026-06-23 17:00:00',
      chief_complaint: '胃镜发现胃窦占位1周',
      present_illness: '患者1周前因反酸嗳气行胃镜检查，发现胃窦部溃疡性病变，活检送病理。',
      past_history: '无特殊',
      examination: '贫血貌，上腹部轻压痛。',
      diagnosis: '胃窦占位（性质待定）',
      consultation_purpose: '请病理科会诊胃镜活检切片，明确病变性质',
      requester_id: 2, requester_name: '李秘书',
      schedule_date: '', schedule_doctor: '', schedule_place: '',
      result_conclusion: '', result_opinion: '', result_doctor: '', result_date: '',
      status: 'pending', business_line: 'registration', current_handler: 'qc_doctor', current_handler_name: '',
      exception_reason: '病理切片尚未送达病理科', evidence_files: JSON.stringify([])
    },
    {
      form_no: 'HZ202606005', patient_name: '孙小明', patient_gender: '男', patient_age: 32,
      patient_id_no: '110101199406157890', patient_bed_no: 'D-412-1',
      from_department: '骨科', to_department: '放射科', consultation_type: '影像会诊',
      priority: 'normal', deadline: '2026-06-22 12:00:00',
      chief_complaint: '右膝关节外伤后疼痛肿胀2天',
      present_illness: '患者2天前运动时扭伤右膝关节，疼痛明显，活动受限，伴关节肿胀。',
      past_history: '无特殊',
      examination: '右膝关节肿胀，压痛阳性，前抽屉试验可疑阳性。',
      diagnosis: '右膝关节损伤，前交叉韧带损伤？',
      consultation_purpose: '请放射科会诊右膝关节MRI，评估韧带损伤程度',
      requester_id: 1, requester_name: '张秘书',
      schedule_date: '2026-06-21 10:00', schedule_doctor: '陈医生', schedule_place: '放射科阅片室',
      result_conclusion: '右膝关节前交叉韧带完全撕裂，伴半月板后角损伤',
      result_opinion: '建议关节镜下前交叉韧带重建术，半月板修复或部分切除。',
      result_doctor: '陈医生', result_date: '2026-06-21 11:30',
      status: 'verified', business_line: 'archiving', current_handler: 'medical_director', current_handler_name: '',
      exception_reason: '', evidence_files: JSON.stringify(['右膝MRI_01.dcm', '右膝MRI_02.dcm'])
    },
    {
      form_no: 'HZ202606006', patient_name: '李桂芳', patient_gender: '女', patient_age: 61,
      patient_id_no: '110101196509234567', patient_bed_no: 'A-305-2',
      from_department: '心内科', to_department: '超声科', consultation_type: '影像会诊',
      priority: 'urgent', deadline: '2026-06-21 18:00:00',
      chief_complaint: '胸闷气短加重1天',
      present_illness: '患者1天前胸闷气短症状明显加重，伴双下肢水肿，尿量减少。',
      past_history: '扩张性心肌病病史5年',
      examination: '端坐呼吸，双下肢凹陷性水肿，心界扩大。',
      diagnosis: '扩张性心肌病、心功能IV级',
      consultation_purpose: '请超声科急查心脏彩超，评估心功能及心包积液情况',
      requester_id: 1, requester_name: '张秘书',
      schedule_date: '2026-06-21 15:00', schedule_doctor: '吴医生', schedule_place: '超声科3室',
      result_conclusion: '左室射血分数28%，中大量心包积液',
      result_opinion: '心功能明显下降，建议行心包穿刺引流缓解压迫症状。',
      result_doctor: '吴医生', result_date: '2026-06-21 16:00',
      status: 'verified', business_line: 'archiving', current_handler: 'medical_director', current_handler_name: '',
      exception_reason: '', evidence_files: JSON.stringify(['心超报告.pdf'])
    },
    {
      form_no: 'HZ202606007', patient_name: '周志强', patient_gender: '男', patient_age: 50,
      patient_id_no: '110101197605121111', patient_bed_no: 'B-201-1',
      from_department: '神经内科', to_department: '康复科', consultation_type: '普通会诊',
      priority: 'normal', deadline: '2026-06-24 17:00:00',
      chief_complaint: '脑梗死后左侧肢体活动不利2周',
      present_illness: '患者2周前突发脑梗死，经治疗后生命体征平稳，左侧肢体肌力3-4级，需康复介入。',
      past_history: '高血压病史8年',
      examination: '左侧肢体肌张力增高，左上肢肌力3级，左下肢肌力4级。',
      diagnosis: '脑梗死恢复期、左侧肢体偏瘫',
      consultation_purpose: '请康复科评估并制定康复训练方案',
      requester_id: 2, requester_name: '李秘书',
      schedule_date: '2026-06-22 09:00', schedule_doctor: '郑医生', schedule_place: '康复治疗室',
      result_conclusion: '', result_opinion: '', result_doctor: '', result_date: '',
      status: 'passed', business_line: 'archiving', current_handler: '', current_handler_name: '孙主任',
      exception_reason: '', evidence_files: JSON.stringify([])
    },
    {
      form_no: 'HZ202606008', patient_name: '吴美玲', patient_gender: '女', patient_age: 28,
      patient_id_no: '110101199802142222', patient_bed_no: 'E-503-1',
      from_department: '妇产科', to_department: 'ICU', consultation_type: '急会诊',
      priority: 'emergency', deadline: '2026-06-21 10:00:00',
      chief_complaint: '剖宫产术后呼吸困难伴血氧下降2小时',
      present_illness: '患者2小时前行剖宫产术，术后即刻出现呼吸困难、烦躁不安，SPO2下降至85%。',
      past_history: '无特殊',
      examination: '呼吸急促，SPO2 88%（面罩吸氧10L/min），双肺可闻及湿罗音。',
      diagnosis: '羊水栓塞？ARDS',
      consultation_purpose: '请ICU紧急会诊，评估是否需转入ICU行呼吸支持治疗',
      requester_id: 1, requester_name: '张秘书',
      schedule_date: '2026-06-21 08:30', schedule_doctor: '钱主任', schedule_place: '手术室',
      result_conclusion: '考虑羊水栓塞可能，急性呼吸窘迫综合征',
      result_opinion: '立即转入ICU，行气管插管机械通气，给予大剂量激素、抗凝等治疗。',
      result_doctor: '钱主任', result_date: '2026-06-21 09:15',
      status: 'passed', business_line: 'archiving', current_handler: '', current_handler_name: '孙主任',
      exception_reason: '', evidence_files: JSON.stringify(['血气分析.pdf', '床旁胸片.pdf'])
    },
    {
      form_no: 'HZ202606009', patient_name: '郑海涛', patient_gender: '男', patient_age: 63,
      patient_id_no: '110101196308158888', patient_bed_no: 'F-601-2',
      from_department: 'ICU', to_department: '神经内科', consultation_type: '急会诊',
      priority: 'emergency', deadline: '2026-06-21 16:00:00',
      chief_complaint: '意识障碍伴右侧肢体偏瘫1天',
      present_illness: '患者1天前突发意识障碍，呼之不应，伴右侧肢体偏瘫，急诊头颅CT提示左侧大脑半球大面积脑梗死。',
      past_history: '高血压病史12年，心房颤动病史5年',
      examination: '浅昏迷，右侧肢体肌张力低，右上肢肌力1级，右下肢肌力2级，双侧巴氏征阳性。',
      diagnosis: '大面积脑栓塞、心房颤动',
      consultation_purpose: '请神经内科会诊评估溶栓取栓指征及后续神经康复方案',
      requester_id: 2, requester_name: '李秘书',
      schedule_date: '2026-06-21 13:00', schedule_doctor: '冯主任', schedule_place: 'ICU病房',
      result_conclusion: '左侧颈内动脉闭塞所致大面积脑栓塞，已超溶栓时间窗',
      result_opinion: '建议保守治疗，给予脱水降颅压、抗凝、神经保护等治疗，待病情稳定后行康复训练。',
      result_doctor: '冯主任', result_date: '2026-06-21 14:30',
      status: 'accepted', business_line: 'archiving', current_handler: 'medical_director', current_handler_name: '孙主任',
      exception_reason: '患者家属对治疗方案有疑问，需医务部协调沟通', evidence_files: JSON.stringify(['头颅CT.pdf', '凝血功能.pdf'])
    }
  ];

  formsData.forEach(f => {
    const { lastInsertRowid: formId } = insertForm.run(
      f.form_no, f.patient_name, f.patient_gender, f.patient_age, f.patient_id_no, f.patient_bed_no,
      f.from_department, f.to_department, f.consultation_type, f.priority, f.deadline,
      f.chief_complaint, f.present_illness, f.past_history, f.examination, f.diagnosis, f.consultation_purpose,
      f.requester_id, f.requester_name, f.schedule_date, f.schedule_doctor, f.schedule_place,
      f.result_conclusion, f.result_opinion, f.result_doctor, f.result_date,
      f.status, f.business_line, f.current_handler, f.current_handler_name, f.exception_reason, f.evidence_files
    );

    if (f.status === 'pending') {
      insertLog.run(
        formId, f.requester_id, f.requester_name, 'dept_secretary',
        '发起会诊申请', `创建会诊申请单 ${f.form_no}`,
        null, 'pending'
      );
    }
    if (f.status === 'accepted' && f.current_handler === 'qc_doctor') {
      insertLog.run(
        formId, f.requester_id, f.requester_name, 'dept_secretary',
        '发起会诊申请', `创建会诊申请单 ${f.form_no}`,
        null, 'pending'
      );
      insertLog.run(
        formId, 3, '王质控', 'qc_doctor',
        '接单处理', '质控医生接单，开始核验会诊过程',
        'pending', 'accepted'
      );
    }
    if (f.status === 'verified') {
      insertLog.run(
        formId, f.requester_id, f.requester_name, 'dept_secretary',
        '发起会诊申请', `创建会诊申请单 ${f.form_no}`,
        null, 'pending'
      );
      insertLog.run(
        formId, 3, '王质控', 'qc_doctor',
        '接单处理', '质控医生接单，开始核验会诊过程',
        'pending', 'accepted'
      );
      insertLog.run(
        formId, 3, '王质控', 'qc_doctor',
        '核验通过', '会诊过程核验通过，提交医务部主任复核',
        'accepted', 'verified'
      );
    }
    if (f.status === 'passed') {
      insertLog.run(
        formId, f.requester_id, f.requester_name, 'dept_secretary',
        '发起会诊申请', `创建会诊申请单 ${f.form_no}`,
        null, 'pending'
      );
      insertLog.run(
        formId, 3, '王质控', 'qc_doctor',
        '接单处理', '质控医生接单，开始核验会诊过程',
        'pending', 'accepted'
      );
      insertLog.run(
        formId, 3, '王质控', 'qc_doctor',
        '核验通过', '会诊过程核验通过，提交医务部主任复核',
        'accepted', 'verified'
      );
      insertLog.run(
        formId, 5, '孙主任', 'medical_director',
        '医务部主任接单', '医务部主任接单，开始复核归档',
        'verified', 'accepted'
      );
      insertLog.run(
        formId, 5, '孙主任', 'medical_director',
        '验收通过，复核归档完成', '医务部主任复核通过，申请单归档完成',
        'accepted', 'passed'
      );
    }
    if (f.form_no === 'HZ202606009') {
      insertLog.run(
        formId, f.requester_id, f.requester_name, 'dept_secretary',
        '发起会诊申请', `创建会诊申请单 ${f.form_no}`,
        null, 'pending'
      );
      insertLog.run(
        formId, 3, '王质控', 'qc_doctor',
        '接单处理', '质控医生接单，开始核验会诊过程',
        'pending', 'accepted'
      );
      insertLog.run(
        formId, 3, '王质控', 'qc_doctor',
        '核验通过', '会诊过程核验通过，提交医务部主任复核',
        'accepted', 'verified'
      );
      insertLog.run(
        formId, 5, '孙主任', 'medical_director',
        '医务部主任接单', '医务部主任接单处理，协调家属沟通事宜',
        'verified', 'accepted'
      );
      insertLog.run(
        formId, 5, '孙主任', 'medical_director',
        '补录/编辑信息', '修改字段: exception_reason（原值保留，新增补录记录）',
        'accepted', 'accepted'
      );
      insertSupp.run(
        formId, 'exception_reason', '', '患者家属对治疗方案有疑问，需医务部协调沟通',
        5, '孙主任', 'medical_director', '主任标注异常原因待协调'
      );
    }
    if (f.form_no === 'HZ202606005') {
      insertSupp.run(
        formId, 'schedule_date', '', '2026-06-21 10:00',
        3, '王质控', 'qc_doctor', '补录会诊排班时间'
      );
      insertSupp.run(
        formId, 'schedule_doctor', '', '陈医生',
        3, '王质控', 'qc_doctor', '补录会诊执行医生'
      );
    }
  });

  saveToDisk();
  console.log('=========================================');
  console.log('  数据库初始化完成！');
  console.log(`  共创建 ${users.length} 个用户账号`);
  console.log(`  共创建 ${depts.length} 个科室`);
  console.log(`  共创建 ${formsData.length} 条会诊申请单`);
  console.log(`  数据库文件: ${dbPath}`);
  console.log('=========================================');
}

main().catch(e => {
  console.error('初始化失败:', e);
  process.exit(1);
});

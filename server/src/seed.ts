import { initDb, runSql, queryOne } from './db';

initDb();

const seedUsers = [
  { username: 'zhangsan', password: '123456', realName: '张三', role: 'checkin_staff' },
  { username: 'lisi', password: '123456', realName: '李四', role: 'baggage_supervisor' },
  { username: 'wangwu', password: '123456', realName: '王五', role: 'station_manager' },
];

const seedRecords = [
  {
    recordNo: 'CI20260622001',
    passengerName: '陈小明',
    idCardNo: '110101199001011234',
    flightNo: 'CA1234',
    departure: '北京首都',
    destination: '上海虹桥',
    departureDate: '2026-06-22',
    seatNo: '12A',
    gate: 'B05',
    boardingTime: '2026-06-22 14:30:00',
    checkinStatus: 'completed',
    baggageStatus: 'verified',
    overallStatus: 'completed',
    currentHandlerRole: 'station_manager',
    lastHandler: '王五',
    lastOpinion: '信息完整，行李核对无误，同意办结',
    version: 4,
  },
  {
    recordNo: 'CI20260622002',
    passengerName: '刘芳芳',
    idCardNo: '310101199203154567',
    flightNo: 'MU5678',
    departure: '上海虹桥',
    destination: '广州白云',
    departureDate: '2026-06-22',
    seatNo: '08C',
    gate: 'A12',
    boardingTime: '2026-06-22 16:00:00',
    checkinStatus: 'completed',
    baggageStatus: 'verified',
    overallStatus: 'reviewing',
    currentHandlerRole: 'station_manager',
    lastHandler: '李四',
    lastOpinion: '行李已核对完成，请站点经理复核',
    version: 3,
  },
  {
    recordNo: 'CI20260622003',
    passengerName: '赵大海',
    idCardNo: '440101198507207890',
    flightNo: 'CZ3456',
    departure: '广州白云',
    destination: '成都天府',
    departureDate: '2026-06-22',
    seatNo: '',
    gate: '',
    boardingTime: '',
    checkinStatus: 'missing',
    baggageStatus: 'pending',
    overallStatus: 'pending_correction',
    currentHandlerRole: 'checkin_staff',
    lastHandler: '李四',
    lastOpinion: '旅客值机信息缺失座位号和登机口，请补正',
    version: 2,
  },
  {
    recordNo: 'CI20260622004',
    passengerName: '孙小红',
    idCardNo: '510101199311082345',
    flightNo: 'EU2233',
    departure: '成都天府',
    destination: '北京大兴',
    departureDate: '2026-06-22',
    seatNo: '15F',
    gate: 'D08',
    boardingTime: '2026-06-22 09:00:00',
    checkinStatus: 'completed',
    baggageStatus: 'missing',
    overallStatus: 'pending_correction',
    currentHandlerRole: 'baggage_supervisor',
    lastHandler: '张三',
    lastOpinion: '已办理值机，行李托运缺项待行李主管核对',
    version: 2,
  },
  {
    recordNo: 'CI20260622005',
    passengerName: '周建国',
    idCardNo: '320101197805056789',
    flightNo: 'HO1122',
    departure: '南京禄口',
    destination: '三亚凤凰',
    departureDate: '2026-06-21',
    seatNo: '20B',
    gate: 'C03',
    boardingTime: '2026-06-21 20:00:00',
    checkinStatus: 'completed',
    baggageStatus: 'verified',
    overallStatus: 'timeout',
    currentHandlerRole: 'station_manager',
    lastHandler: '李四',
    lastOpinion: '航班已起飞超过24小时，超时未办结',
    version: 3,
  },
  {
    recordNo: 'CI20260622006',
    passengerName: '吴美玲',
    idCardNo: '330101199509093456',
    flightNo: 'FM9988',
    departure: '杭州萧山',
    destination: '西安咸阳',
    departureDate: '2026-06-22',
    seatNo: '06D',
    gate: 'E15',
    boardingTime: '2026-06-22 11:30:00',
    checkinStatus: 'completed',
    baggageStatus: 'verified',
    overallStatus: 'returned_correction',
    currentHandlerRole: 'checkin_staff',
    lastHandler: '王五',
    lastOpinion: '行李重量与申报不符，退回重新核对补正',
    version: 3,
  },
];

const seedBaggage = [
  { recordIdx: 0, tag: 'CA1234001', weight: 20, type: 'checked', verified: 1, verifiedAt: '2026-06-22 13:00:00', verifiedBy: '李四', remark: '一件托运行李' },
  { recordIdx: 1, tag: 'MU5678001', weight: 18.5, type: 'checked', verified: 1, verifiedAt: '2026-06-22 14:30:00', verifiedBy: '李四', remark: '标准托运行李' },
  { recordIdx: 1, tag: 'MU5678002', weight: 5, type: 'carry_on', verified: 1, verifiedAt: '2026-06-22 14:32:00', verifiedBy: '李四', remark: '随身行李' },
  { recordIdx: 4, tag: 'HO1122001', weight: 25, type: 'checked', verified: 1, verifiedAt: '2026-06-21 18:30:00', verifiedBy: '李四', remark: '超时件' },
  { recordIdx: 5, tag: 'FM9988001', weight: 22, type: 'checked', verified: 1, verifiedAt: '2026-06-22 10:00:00', verifiedBy: '李四', remark: '申报18kg，实际22kg，待补正' },
];

const seedProcessing = [
  { recordIdx: 0, action: 'create', fromStatus: null, toStatus: 'pending_baggage_verify', handler: '张三', handlerRole: 'checkin_staff', opinion: '旅客值机办理完成，信息完整', evidence: '值机凭证扫描件', exceptionReason: '' },
  { recordIdx: 0, action: 'process', fromStatus: 'pending_baggage_verify', toStatus: 'pending_review', handler: '李四', handlerRole: 'baggage_supervisor', opinion: '行李核对无误，1件20kg', evidence: '行李称重单', exceptionReason: '' },
  { recordIdx: 0, action: 'review', fromStatus: 'pending_review', toStatus: 'reviewing', handler: '王五', handlerRole: 'station_manager', opinion: '开始复核', evidence: '', exceptionReason: '' },
  { recordIdx: 0, action: 'complete', fromStatus: 'reviewing', toStatus: 'completed', handler: '王五', handlerRole: 'station_manager', opinion: '信息完整，行李核对无误，同意办结', evidence: '最终审核单', exceptionReason: '' },
  { recordIdx: 1, action: 'create', fromStatus: null, toStatus: 'pending_baggage_verify', handler: '张三', handlerRole: 'checkin_staff', opinion: '旅客值机办理完成', evidence: '', exceptionReason: '' },
  { recordIdx: 1, action: 'process', fromStatus: 'pending_baggage_verify', toStatus: 'pending_review', handler: '李四', handlerRole: 'baggage_supervisor', opinion: '行李已核对完成，请站点经理复核', evidence: '行李条码照片', exceptionReason: '' },
  { recordIdx: 1, action: 'review', fromStatus: 'pending_review', toStatus: 'reviewing', handler: '王五', handlerRole: 'station_manager', opinion: '复核中', evidence: '', exceptionReason: '' },
  { recordIdx: 2, action: 'create', fromStatus: null, toStatus: 'pending_correction', handler: '张三', handlerRole: 'checkin_staff', opinion: '初始录入', evidence: '', exceptionReason: '座位号缺失' },
  { recordIdx: 2, action: 'return', fromStatus: 'pending_baggage_verify', toStatus: 'pending_correction', handler: '李四', handlerRole: 'baggage_supervisor', opinion: '旅客值机信息缺失座位号和登机口，请补正', evidence: '', exceptionReason: '值机信息缺项' },
  { recordIdx: 3, action: 'create', fromStatus: null, toStatus: 'pending_baggage_verify', handler: '张三', handlerRole: 'checkin_staff', opinion: '已办理值机，行李托运缺项待行李主管核对', evidence: '', exceptionReason: '行李信息缺项' },
  { recordIdx: 4, action: 'create', fromStatus: null, toStatus: 'pending_baggage_verify', handler: '张三', handlerRole: 'checkin_staff', opinion: '值机办理', evidence: '', exceptionReason: '' },
  { recordIdx: 4, action: 'process', fromStatus: 'pending_baggage_verify', toStatus: 'pending_review', handler: '李四', handlerRole: 'baggage_supervisor', opinion: '行李核对完成', evidence: '', exceptionReason: '' },
  { recordIdx: 4, action: 'review', fromStatus: 'pending_review', toStatus: 'timeout', handler: '王五', handlerRole: 'station_manager', opinion: '航班已起飞超过24小时，超时未办结', evidence: '航班动态截图', exceptionReason: '超过办结时限' },
  { recordIdx: 5, action: 'create', fromStatus: null, toStatus: 'pending_baggage_verify', handler: '张三', handlerRole: 'checkin_staff', opinion: '值机办理完成', evidence: '', exceptionReason: '' },
  { recordIdx: 5, action: 'process', fromStatus: 'pending_baggage_verify', toStatus: 'pending_review', handler: '李四', handlerRole: 'baggage_supervisor', opinion: '行李核对完成', evidence: '', exceptionReason: '' },
  { recordIdx: 5, action: 'return', fromStatus: 'pending_review', toStatus: 'returned_correction', handler: '王五', handlerRole: 'station_manager', opinion: '行李重量与申报不符，退回重新核对补正', evidence: '称重单与申报单对比', exceptionReason: '行李重量不符' },
];

const seedAttachments = [
  { recordIdx: 0, fileName: '值机凭证.pdf', filePath: '/attachments/ci001_1.pdf', size: 102400, type: 'application/pdf', uploadedBy: '张三' },
  { recordIdx: 0, fileName: '行李称重单.jpg', filePath: '/attachments/ci001_2.jpg', size: 204800, type: 'image/jpeg', uploadedBy: '李四' },
  { recordIdx: 1, fileName: '身份证扫描件.jpg', filePath: '/attachments/ci002_1.jpg', size: 153600, type: 'image/jpeg', uploadedBy: '张三' },
  { recordIdx: 2, fileName: '补正说明.docx', filePath: '/attachments/ci003_1.docx', size: 51200, type: 'application/docx', uploadedBy: '张三' },
  { recordIdx: 4, fileName: '超时说明.pdf', filePath: '/attachments/ci005_1.pdf', size: 81920, type: 'application/pdf', uploadedBy: '王五' },
  { recordIdx: 5, fileName: '称重对比图.png', filePath: '/attachments/ci006_1.png', size: 307200, type: 'image/png', uploadedBy: '王五' },
];

const seedAuditNotes = [
  { recordIdx: 0, note: '首次录入系统，信息完整', operator: '张三', operatorRole: 'checkin_staff' },
  { recordIdx: 0, note: '复核通过，办结归档', operator: '王五', operatorRole: 'station_manager' },
  { recordIdx: 2, note: '值机信息缺项，退回补正', operator: '李四', operatorRole: 'baggage_supervisor' },
  { recordIdx: 4, note: '航班超时，标记为超时状态', operator: '王五', operatorRole: 'station_manager' },
  { recordIdx: 5, note: '行李重量不符，退回补正', operator: '王五', operatorRole: 'station_manager' },
];

function seed() {
  const existing = queryOne('SELECT COUNT(*) as count FROM users') as { count: number } | undefined;
  if (existing && existing.count > 0) {
    console.log('数据库已存在数据，跳过 seed');
    return;
  }

  const recordIds: number[] = [];

  seedRecords.forEach((r) => {
    const sql = `
      INSERT INTO checkin_records 
      (record_no, passenger_name, id_card_no, flight_no, departure, destination, departure_date,
       seat_no, gate, boarding_time, checkin_status, baggage_status, overall_status,
       current_handler_role, last_handler, last_opinion, version)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    const result = runSql(sql, [
      r.recordNo, r.passengerName, r.idCardNo, r.flightNo, r.departure, r.destination,
      r.departureDate, r.seatNo, r.gate, r.boardingTime, r.checkinStatus, r.baggageStatus,
      r.overallStatus, r.currentHandlerRole, r.lastHandler, r.lastOpinion, r.version
    ]);
    recordIds.push(result.lastInsertRowid);
  });

  seedUsers.forEach(u => {
    runSql(
      'INSERT INTO users (username, password, real_name, role) VALUES (?, ?, ?, ?)',
      [u.username, u.password, u.realName, u.role]
    );
  });

  seedBaggage.forEach(b => {
    runSql(
      'INSERT INTO baggage_items (checkin_record_id, baggage_tag, weight, type, is_verified, verified_at, verified_by, remark) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [recordIds[b.recordIdx], b.tag, b.weight, b.type, b.verified, b.verifiedAt, b.verifiedBy, b.remark]
    );
  });

  seedProcessing.forEach(p => {
    runSql(
      'INSERT INTO processing_records (checkin_record_id, action, from_status, to_status, handler, handler_role, opinion, evidence, exception_reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [recordIds[p.recordIdx], p.action, p.fromStatus, p.toStatus, p.handler, p.handlerRole, p.opinion, p.evidence, p.exceptionReason]
    );
  });

  seedAttachments.forEach(a => {
    runSql(
      'INSERT INTO attachments (checkin_record_id, file_name, file_path, file_size, file_type, uploaded_by) VALUES (?, ?, ?, ?, ?, ?)',
      [recordIds[a.recordIdx], a.fileName, a.filePath, a.size, a.type, a.uploadedBy]
    );
  });

  seedAuditNotes.forEach(a => {
    runSql(
      'INSERT INTO audit_notes (checkin_record_id, note, operator, operator_role) VALUES (?, ?, ?, ?)',
      [recordIds[a.recordIdx], a.note, a.operator, a.operatorRole]
    );
  });

  console.log('Seed 数据插入完成');
  console.log(`  用户: ${seedUsers.length} 个`);
  console.log(`  值机记录: ${seedRecords.length} 条`);
  console.log(`  行李记录: ${seedBaggage.length} 条`);
  console.log(`  处理记录: ${seedProcessing.length} 条`);
  console.log(`  附件: ${seedAttachments.length} 个`);
  console.log(`  审计备注: ${seedAuditNotes.length} 条`);
}

seed();

process.exit(0);

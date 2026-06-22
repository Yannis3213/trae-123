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
    lastHandler: '张三',
    lastOpinion: '仅补正了部分信息，座位号和登机口仍缺失',
    version: 3,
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
    lastOpinion: '已办理值机，行李托运缺项待行李主管补正',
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
    lastOpinion: '复核发现座位号有误，退回值机员重新补正',
    version: 3,
  },
  {
    recordNo: 'CI20260622007',
    passengerName: '林志强',
    idCardNo: '350101198812125678',
    flightNo: 'MF8866',
    departure: '厦门高崎',
    destination: '重庆江北',
    departureDate: '2026-06-22',
    seatNo: '22E',
    gate: 'F03',
    boardingTime: '2026-06-22 07:45:00',
    checkinStatus: 'completed',
    baggageStatus: 'pending',
    overallStatus: 'pending_baggage_verify',
    currentHandlerRole: 'baggage_supervisor',
    lastHandler: '张三',
    lastOpinion: '新增值机记录，信息完整，待行李主管核对托运',
    version: 1,
  },
  {
    recordNo: 'CI20260622008',
    passengerName: '黄丽华',
    idCardNo: '420101199104048901',
    flightNo: 'CZ6543',
    departure: '武汉天河',
    destination: '昆明长水',
    departureDate: '2026-06-22',
    seatNo: '17B',
    gate: 'G08',
    boardingTime: '2026-06-22 13:15:00',
    checkinStatus: 'completed',
    baggageStatus: 'missing',
    overallStatus: 'pending_correction',
    currentHandlerRole: 'baggage_supervisor',
    lastHandler: '张三',
    lastOpinion: '值机信息完整但行李缺项，待行李主管补正行李信息',
    version: 1,
  },
  {
    recordNo: 'CI20260622009',
    passengerName: '郑文博',
    idCardNo: '410101198708082345',
    flightNo: 'ZH9321',
    departure: '郑州新郑',
    destination: '深圳宝安',
    departureDate: '2026-06-22',
    seatNo: '14F',
    gate: 'H12',
    boardingTime: '2026-06-22 18:00:00',
    checkinStatus: 'completed',
    baggageStatus: 'verified',
    overallStatus: 'returned_correction',
    currentHandlerRole: 'checkin_staff',
    lastHandler: '王五',
    lastOpinion: '复核退回：值机信息存在异常，请值机员重新补正座位号后再次提交',
    version: 8,
  },
  {
    recordNo: 'CI20260622010',
    passengerName: '何小伟',
    idCardNo: '500101199206123456',
    flightNo: 'G58521',
    departure: '重庆江北',
    destination: '杭州萧山',
    departureDate: '2026-06-22',
    seatNo: '09D',
    gate: 'K07',
    boardingTime: '2026-06-22 19:45:00',
    checkinStatus: 'completed',
    baggageStatus: 'verified',
    overallStatus: 'returned_correction',
    currentHandlerRole: 'baggage_supervisor',
    lastHandler: '王五',
    lastOpinion: '复核退回：行李信息异常，行李标签号与系统不符，请行李主管重新补正后再次提交',
    version: 6,
  },
];

const seedBaggage = [
  { recordIdx: 0, tag: 'CA1234001', weight: 20, type: 'checked', verified: 1, verifiedAt: '2026-06-22 13:00:00', verifiedBy: '李四', remark: '一件托运行李' },
  { recordIdx: 1, tag: 'MU5678001', weight: 18.5, type: 'checked', verified: 1, verifiedAt: '2026-06-22 14:30:00', verifiedBy: '李四', remark: '标准托运行李' },
  { recordIdx: 1, tag: 'MU5678002', weight: 5, type: 'carry_on', verified: 1, verifiedAt: '2026-06-22 14:32:00', verifiedBy: '李四', remark: '随身行李' },
  { recordIdx: 2, tag: 'CZ3456001', weight: 15, type: 'checked', verified: 0, verifiedAt: null, verifiedBy: null, remark: '已登记，待值机信息补正后核对' },
  { recordIdx: 4, tag: 'HO1122001', weight: 25, type: 'checked', verified: 1, verifiedAt: '2026-06-21 18:30:00', verifiedBy: '李四', remark: '超时件' },
  { recordIdx: 5, tag: 'FM9988001', weight: 18, type: 'checked', verified: 1, verifiedAt: '2026-06-22 10:00:00', verifiedBy: '李四', remark: '已核对，复核中发现值机信息问题' },
  { recordIdx: 6, tag: 'MF8866001', weight: 23, type: 'checked', verified: 0, verifiedAt: null, verifiedBy: null, remark: '新增记录，待行李主管核对' },
  { recordIdx: 6, tag: 'MF8866002', weight: 7, type: 'carry_on', verified: 0, verifiedAt: null, verifiedBy: null, remark: '随身行李待核对' },
  { recordIdx: 8, tag: 'ZH9321001', weight: 16, type: 'checked', verified: 1, verifiedAt: '2026-06-22 16:30:00', verifiedBy: '李四', remark: '行李已核对，值机缺座位号退回补正' },
  { recordIdx: 9, tag: 'G58521001', weight: 22, type: 'checked', verified: 1, verifiedAt: '2026-06-22 18:10:00', verifiedBy: '李四', remark: '行李已核对，后复核退回行李信息异常' },
];

const seedProcessing = [
  { recordIdx: 0, action: 'create', fromStatus: null, toStatus: 'pending_baggage_verify', handler: '张三', handlerRole: 'checkin_staff', opinion: '旅客值机办理完成，信息完整', evidence: '值机凭证扫描件', exceptionReason: '' },
  { recordIdx: 0, action: 'process', fromStatus: 'pending_baggage_verify', toStatus: 'pending_review', handler: '李四', handlerRole: 'baggage_supervisor', opinion: '行李核对无误，1件20kg', evidence: '行李称重单', exceptionReason: '' },
  { recordIdx: 0, action: 'review', fromStatus: 'pending_review', toStatus: 'reviewing', handler: '王五', handlerRole: 'station_manager', opinion: '开始复核', evidence: '', exceptionReason: '' },
  { recordIdx: 0, action: 'complete', fromStatus: 'reviewing', toStatus: 'completed', handler: '王五', handlerRole: 'station_manager', opinion: '信息完整，行李核对无误，同意办结', evidence: '最终审核单', exceptionReason: '' },
  { recordIdx: 1, action: 'create', fromStatus: null, toStatus: 'pending_baggage_verify', handler: '张三', handlerRole: 'checkin_staff', opinion: '旅客值机办理完成', evidence: '', exceptionReason: '' },
  { recordIdx: 1, action: 'process', fromStatus: 'pending_baggage_verify', toStatus: 'pending_review', handler: '李四', handlerRole: 'baggage_supervisor', opinion: '行李已核对完成，请站点经理复核', evidence: '行李条码照片', exceptionReason: '' },
  { recordIdx: 1, action: 'review', fromStatus: 'pending_review', toStatus: 'reviewing', handler: '王五', handlerRole: 'station_manager', opinion: '复核中', evidence: '', exceptionReason: '' },
  { recordIdx: 2, action: 'create', fromStatus: null, toStatus: 'pending_correction', handler: '张三', handlerRole: 'checkin_staff', opinion: '初始录入，值机信息缺项，分配值机员补正', evidence: '', exceptionReason: '座位号和登机口缺失' },
  { recordIdx: 2, action: 'correction', fromStatus: 'pending_correction', toStatus: 'pending_correction', handler: '张三', handlerRole: 'checkin_staff', opinion: '仅补正了部分信息，座位号和登机口仍缺失', evidence: '', exceptionReason: '值机信息仍缺项' },
  { recordIdx: 3, action: 'create', fromStatus: null, toStatus: 'pending_correction', handler: '张三', handlerRole: 'checkin_staff', opinion: '值机信息完整，行李缺项，分配行李主管补正', evidence: '', exceptionReason: '行李托运信息缺项' },
  { recordIdx: 4, action: 'create', fromStatus: null, toStatus: 'pending_baggage_verify', handler: '张三', handlerRole: 'checkin_staff', opinion: '值机办理', evidence: '', exceptionReason: '' },
  { recordIdx: 4, action: 'process', fromStatus: 'pending_baggage_verify', toStatus: 'pending_review', handler: '李四', handlerRole: 'baggage_supervisor', opinion: '行李核对完成', evidence: '', exceptionReason: '' },
  { recordIdx: 4, action: 'review', fromStatus: 'pending_review', toStatus: 'timeout', handler: '王五', handlerRole: 'station_manager', opinion: '航班已起飞超过24小时，超时未办结', evidence: '航班动态截图', exceptionReason: '超过办结时限' },
  { recordIdx: 5, action: 'create', fromStatus: null, toStatus: 'pending_baggage_verify', handler: '张三', handlerRole: 'checkin_staff', opinion: '值机办理完成', evidence: '', exceptionReason: '' },
  { recordIdx: 5, action: 'process', fromStatus: 'pending_baggage_verify', toStatus: 'pending_review', handler: '李四', handlerRole: 'baggage_supervisor', opinion: '行李核对完成', evidence: '', exceptionReason: '' },
  { recordIdx: 5, action: 'return', fromStatus: 'pending_review', toStatus: 'returned_correction', handler: '王五', handlerRole: 'station_manager', opinion: '复核发现座位号有误，退回值机员重新补正', evidence: '座位号系统比对截图', exceptionReason: '值机信息座位号与系统不一致' },
  { recordIdx: 6, action: 'create', fromStatus: null, toStatus: 'pending_baggage_verify', handler: '张三', handlerRole: 'checkin_staff', opinion: '新增值机记录，信息完整，直接流转到行李主管队列', evidence: '值机凭证、身份证扫描件', exceptionReason: '' },
  { recordIdx: 7, action: 'create', fromStatus: null, toStatus: 'pending_correction', handler: '张三', handlerRole: 'checkin_staff', opinion: '值机信息完整但行李缺项，分配行李主管补正', evidence: '值机凭证', exceptionReason: '行李托运信息未登记' },
  { recordIdx: 8, action: 'create', fromStatus: null, toStatus: 'pending_correction', handler: '张三', handlerRole: 'checkin_staff', opinion: '初始录入，座位号缺失，分配值机员补正', evidence: '', exceptionReason: '座位号未填写' },
  { recordIdx: 8, action: 'correction', fromStatus: 'pending_correction', toStatus: 'pending_correction', handler: '张三', handlerRole: 'checkin_staff', opinion: '第一次补正，座位号仍缺，继续值机员处理', evidence: '', exceptionReason: '值机信息仍缺项，座位号未填写' },
  { recordIdx: 8, action: 'correction', fromStatus: 'pending_correction', toStatus: 'pending_correction', handler: '张三', handlerRole: 'checkin_staff', opinion: '补正了登机口和登机时间，座位号仍缺，继续值机员处理', evidence: '值机系统截图', exceptionReason: '值机信息仍缺项，座位号未填写' },
  { recordIdx: 8, action: 'correction', fromStatus: 'pending_correction', toStatus: 'pending_baggage_verify', handler: '张三', handlerRole: 'checkin_staff', opinion: '第三次补正，补全了座位号，值机信息完整，流转行李主管核对', evidence: '登机牌补打记录', exceptionReason: '' },
  { recordIdx: 8, action: 'process', fromStatus: 'pending_baggage_verify', toStatus: 'pending_review', handler: '李四', handlerRole: 'baggage_supervisor', opinion: '行李核对完成，值机信息和行李信息均完整，流转复核', evidence: '行李称重单、扫描单', exceptionReason: '' },
  { recordIdx: 8, action: 'review', fromStatus: 'pending_review', toStatus: 'reviewing', handler: '王五', handlerRole: 'station_manager', opinion: '开始复核', evidence: '', exceptionReason: '' },
  { recordIdx: 8, action: 'return', fromStatus: 'reviewing', toStatus: 'returned_correction', handler: '王五', handlerRole: 'station_manager', opinion: '复核退回：值机信息存在异常，请值机员重新补正座位号后再次提交', evidence: '座位号复核比对清单', exceptionReason: '值机信息座位号与离港系统记录不一致' },
  { recordIdx: 9, action: 'create', fromStatus: null, toStatus: 'pending_baggage_verify', handler: '张三', handlerRole: 'checkin_staff', opinion: '初始录入，信息完整', evidence: '值机凭证、身份证', exceptionReason: '' },
  { recordIdx: 9, action: 'correction', fromStatus: 'pending_baggage_verify', toStatus: 'pending_baggage_verify', handler: '张三', handlerRole: 'checkin_staff', opinion: '补充了登机时间信息', evidence: '值机系统截图', exceptionReason: '' },
  { recordIdx: 9, action: 'process', fromStatus: 'pending_baggage_verify', toStatus: 'pending_review', handler: '李四', handlerRole: 'baggage_supervisor', opinion: '行李核对完成，1件22kg，标签扫描通过', evidence: '行李称重单、条码扫描记录', exceptionReason: '' },
  { recordIdx: 9, action: 'review', fromStatus: 'pending_review', toStatus: 'reviewing', handler: '王五', handlerRole: 'station_manager', opinion: '开始复核', evidence: '', exceptionReason: '' },
  { recordIdx: 9, action: 'return', fromStatus: 'reviewing', toStatus: 'returned_correction', handler: '王五', handlerRole: 'station_manager', opinion: '复核退回：行李信息异常，行李标签号与系统不符，请行李主管重新补正后再次提交', evidence: '行李系统比对记录', exceptionReason: '行李标签号 G58521001 在离港系统未找到匹配记录' },
];

const seedAttachments = [
  { recordIdx: 0, processingRecordIdx: 0, fileName: '值机凭证.pdf', filePath: '/attachments/ci001_1.pdf', size: 102400, type: 'application/pdf', uploadedBy: '张三' },
  { recordIdx: 0, processingRecordIdx: 1, fileName: '行李称重单.jpg', filePath: '/attachments/ci001_2.jpg', size: 204800, type: 'image/jpeg', uploadedBy: '李四' },
  { recordIdx: 1, processingRecordIdx: 0, fileName: '身份证扫描件.jpg', filePath: '/attachments/ci002_1.jpg', size: 153600, type: 'image/jpeg', uploadedBy: '张三' },
  { recordIdx: 2, processingRecordIdx: 1, fileName: '补正说明.docx', filePath: '/attachments/ci003_1.docx', size: 51200, type: 'application/docx', uploadedBy: '张三' },
  { recordIdx: 3, processingRecordIdx: 0, fileName: '值机凭证.jpg', filePath: '/attachments/ci004_1.jpg', size: 128000, type: 'image/jpeg', uploadedBy: '张三' },
  { recordIdx: 4, processingRecordIdx: 2, fileName: '超时说明.pdf', filePath: '/attachments/ci005_1.pdf', size: 81920, type: 'application/pdf', uploadedBy: '王五' },
  { recordIdx: 5, processingRecordIdx: 2, fileName: '座位号比对截图.png', filePath: '/attachments/ci006_1.png', size: 307200, type: 'image/png', uploadedBy: '王五' },
  { recordIdx: 6, processingRecordIdx: 0, fileName: '值机凭证.pdf', filePath: '/attachments/ci007_1.pdf', size: 92160, type: 'application/pdf', uploadedBy: '张三' },
  { recordIdx: 6, processingRecordIdx: 0, fileName: '身份证扫描件.jpg', filePath: '/attachments/ci007_2.jpg', size: 143360, type: 'image/jpeg', uploadedBy: '张三' },
  { recordIdx: 7, processingRecordIdx: 0, fileName: '值机系统截图.png', filePath: '/attachments/ci008_1.png', size: 256000, type: 'image/png', uploadedBy: '张三' },
  { recordIdx: 8, processingRecordIdx: 4, fileName: '行李称重单.jpg', filePath: '/attachments/ci009_1.jpg', size: 184320, type: 'image/jpeg', uploadedBy: '李四' },
  { recordIdx: 8, processingRecordIdx: 6, fileName: '复核退回说明.pdf', filePath: '/attachments/ci009_2.pdf', size: 71680, type: 'application/pdf', uploadedBy: '王五' },
  { recordIdx: 8, processingRecordIdx: 6, fileName: '座位号比对截图.png', filePath: '/attachments/ci009_3.png', size: 204800, type: 'image/png', uploadedBy: '王五' },
  { recordIdx: 9, processingRecordIdx: 0, fileName: '值机凭证.pdf', filePath: '/attachments/ci010_1.pdf', size: 97280, type: 'application/pdf', uploadedBy: '张三' },
  { recordIdx: 9, processingRecordIdx: 1, fileName: '登机时间补正截图.png', filePath: '/attachments/ci010_2.png', size: 215040, type: 'image/png', uploadedBy: '张三' },
  { recordIdx: 9, processingRecordIdx: 2, fileName: '行李称重单.jpg', filePath: '/attachments/ci010_3.jpg', size: 174592, type: 'image/jpeg', uploadedBy: '李四' },
  { recordIdx: 9, processingRecordIdx: 2, fileName: '行李条码扫描记录.jpg', filePath: '/attachments/ci010_4.jpg', size: 168960, type: 'image/jpeg', uploadedBy: '李四' },
  { recordIdx: 9, processingRecordIdx: 2, fileName: '行李核对确认单.pdf', filePath: '/attachments/ci010_5.pdf', size: 112640, type: 'application/pdf', uploadedBy: '李四' },
  { recordIdx: 9, processingRecordIdx: 4, fileName: '行李系统比对报告.pdf', filePath: '/attachments/ci010_6.pdf', size: 235520, type: 'application/pdf', uploadedBy: '王五' },
  { recordIdx: 9, processingRecordIdx: 4, fileName: '行李标签异常说明.docx', filePath: '/attachments/ci010_7.docx', size: 61440, type: 'application/docx', uploadedBy: '王五' },
  { recordIdx: 9, processingRecordIdx: 4, fileName: '行李标签截图.png', filePath: '/attachments/ci010_8.png', size: 194560, type: 'image/png', uploadedBy: '王五' },
];

const seedAuditNotes = [
  { recordIdx: 0, note: '首次录入系统，信息完整', operator: '张三', operatorRole: 'checkin_staff' },
  { recordIdx: 0, note: '复核通过，办结归档', operator: '王五', operatorRole: 'station_manager' },
  { recordIdx: 2, note: '值机信息缺项，值机员首次补正仍不完整', operator: '张三', operatorRole: 'checkin_staff' },
  { recordIdx: 3, note: '行李缺项，分配行李主管处理', operator: '张三', operatorRole: 'checkin_staff' },
  { recordIdx: 4, note: '航班超时，标记为超时状态', operator: '王五', operatorRole: 'station_manager' },
  { recordIdx: 5, note: '复核发现座位号与系统不一致，退回值机员补正', operator: '王五', operatorRole: 'station_manager' },
  { recordIdx: 6, note: '新增记录，信息完整，直接流转行李主管队列', operator: '张三', operatorRole: 'checkin_staff' },
  { recordIdx: 7, note: '值机完整但行李缺项，分配行李主管补正', operator: '张三', operatorRole: 'checkin_staff' },
  { recordIdx: 8, note: '值机信息缺项，值机员第一次补正仍不完整', operator: '张三', operatorRole: 'checkin_staff' },
  { recordIdx: 8, note: '值机员第二次补正，座位号仍缺，继续值机员队列', operator: '张三', operatorRole: 'checkin_staff' },
  { recordIdx: 8, note: '值机员第三次补正完成，座位号补全后流转行李主管', operator: '张三', operatorRole: 'checkin_staff' },
  { recordIdx: 8, note: '行李主管核对行李通过，流转站点经理复核', operator: '李四', operatorRole: 'baggage_supervisor' },
  { recordIdx: 8, note: '复核退回：座位号与离港系统记录不符，请值机员重新核实', operator: '王五', operatorRole: 'station_manager' },
];

function seed() {
  const existing = queryOne('SELECT COUNT(*) as count FROM users') as { count: number } | undefined;
  if (existing && existing.count > 0) {
    console.log('数据库已存在数据，跳过 seed');
    return;
  }

  const recordIds: number[] = [];
  const processingRecordIdsByRecord: number[][] = seedRecords.map(() => []);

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
    const result = runSql(
      'INSERT INTO processing_records (checkin_record_id, action, from_status, to_status, handler, handler_role, opinion, evidence, exception_reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [recordIds[p.recordIdx], p.action, p.fromStatus, p.toStatus, p.handler, p.handlerRole, p.opinion, p.evidence, p.exceptionReason]
    );
    processingRecordIdsByRecord[p.recordIdx].push(result.lastInsertRowid);
  });

  seedAttachments.forEach(a => {
    const procId = processingRecordIdsByRecord[a.recordIdx]?.[a.processingRecordIdx] ?? null;
    runSql(
      'INSERT INTO attachments (checkin_record_id, processing_record_id, file_name, file_path, file_size, file_type, uploaded_by) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [recordIds[a.recordIdx], procId, a.fileName, a.filePath, a.size, a.type, a.uploadedBy]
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

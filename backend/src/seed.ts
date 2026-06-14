import 'reflect-metadata';
import { DataSource } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import * as path from 'path';
import * as fs from 'fs';
import { config } from 'dotenv';
import {
  User,
  UserRole,
  HarvestRecord,
  HarvestStatus,
  Attachment,
  AttachmentCategory,
  ProcessingLog,
  AuditNote,
  ExceptionReason,
  ExceptionType,
  ImportBatch,
  BatchStatus,
  ImportRecord,
  ImportRecordStatus,
} from './entities';

config();

const dbPath = path.resolve(process.cwd(), process.env.DB_PATH || 'data/harvest.db');
const dbDir = path.dirname(dbPath);

if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

const dataSource = new DataSource({
  type: 'better-sqlite3',
  database: dbPath,
  entities: [
    User,
    HarvestRecord,
    Attachment,
    ProcessingLog,
    AuditNote,
    ExceptionReason,
    ImportBatch,
    ImportRecord,
  ],
  synchronize: true,
});

async function seed() {
  await dataSource.initialize();
  console.log('Database connected');

  const userRepository = dataSource.getRepository(User);
  const harvestRepository = dataSource.getRepository(HarvestRecord);
  const attachmentRepository = dataSource.getRepository(Attachment);
  const logRepository = dataSource.getRepository(ProcessingLog);
  const auditNoteRepository = dataSource.getRepository(AuditNote);
  const exceptionReasonRepository = dataSource.getRepository(ExceptionReason);
  const batchRepository = dataSource.getRepository(ImportBatch);
  const importRecordRepository = dataSource.getRepository(ImportRecord);

  const hashedPassword = await bcrypt.hash('123456', 10);

  const user1 = userRepository.create({
    username: 'field_admin',
    name: '张三',
    role: UserRole.FIELD_ADMIN,
    password: hashedPassword,
  });
  const user2 = userRepository.create({
    username: 'agronomist',
    name: '李四',
    role: UserRole.AGRONOMIST,
    password: hashedPassword,
  });
  const user3 = userRepository.create({
    username: 'director',
    name: '王五',
    role: UserRole.DIRECTOR,
    password: hashedPassword,
  });

  await userRepository.save([user1, user2, user3]);
  console.log('Users created');

  const harvestRecords: HarvestRecord[] = [];

  const record1 = harvestRepository.create({
    recordNo: 'HS202406010001',
    title: '东一号田小麦采收',
    cropType: '小麦',
    quantity: 5000,
    unit: '公斤',
    harvestDate: '2024-06-01',
    fieldLocation: '东一号田',
    status: HarvestStatus.REVIEWED,
    currentHandler: '王五',
    version: 4,
    createdBy: '张三',
    remark: '品质优良',
  });
  harvestRecords.push(record1);

  const record2 = harvestRepository.create({
    recordNo: 'HS202406020002',
    title: '西二号田水稻采收',
    cropType: '水稻',
    quantity: 8000,
    unit: '公斤',
    harvestDate: '2024-06-02',
    fieldLocation: '西二号田',
    status: HarvestStatus.PASSED,
    currentHandler: '李四',
    version: 3,
    createdBy: '张三',
    remark: '待复核',
  });
  harvestRecords.push(record2);

  const record3 = harvestRepository.create({
    recordNo: 'HS202406030003',
    title: '南三号田玉米采收',
    cropType: '玉米',
    quantity: 3000,
    unit: '公斤',
    harvestDate: '2024-06-03',
    fieldLocation: '南三号田',
    status: HarvestStatus.LACK_OF_MATERIAL,
    currentHandler: '李四',
    version: 2,
    createdBy: '张三',
    remark: '缺少质量检测报告',
  });
  harvestRecords.push(record3);

  const record4 = harvestRepository.create({
    recordNo: 'HS202406040004',
    title: '北四号田大豆采收',
    cropType: '大豆',
    quantity: 2000,
    unit: '公斤',
    harvestDate: '2024-06-04',
    fieldLocation: '北四号田',
    status: HarvestStatus.LACK_OF_MATERIAL,
    currentHandler: '李四',
    version: 2,
    createdBy: '张三',
    remark: '缺少产地证明',
  });
  harvestRecords.push(record4);

  const record5 = harvestRepository.create({
    recordNo: 'HS202405200005',
    title: '东五号田蔬菜采收',
    cropType: '蔬菜',
    quantity: 1500,
    unit: '公斤',
    harvestDate: '2024-05-20',
    fieldLocation: '东五号田',
    status: HarvestStatus.OVERDUE,
    currentHandler: '李四',
    version: 2,
    createdBy: '张三',
    remark: '逾期未验收',
  });
  harvestRecords.push(record5);

  const record6 = harvestRepository.create({
    recordNo: 'HS202405250006',
    title: '西六号田棉花采收',
    cropType: '棉花',
    quantity: 500,
    unit: '公斤',
    harvestDate: '2024-05-25',
    fieldLocation: '西六号田',
    status: HarvestStatus.OVERDUE,
    currentHandler: '李四',
    version: 2,
    createdBy: '张三',
    remark: '逾期未处理',
  });
  harvestRecords.push(record6);

  const record7 = harvestRepository.create({
    recordNo: 'HS202406050007',
    title: '南七号田花生采收',
    cropType: '花生',
    quantity: 2500,
    unit: '公斤',
    harvestDate: '2024-06-05',
    fieldLocation: '南七号田',
    status: HarvestStatus.RETURNED,
    currentHandler: '张三',
    version: 3,
    createdBy: '张三',
    remark: '质量不达标，需重新采收',
  });
  harvestRecords.push(record7);

  const record8 = harvestRepository.create({
    recordNo: 'HS202406060008',
    title: '北八号田芝麻采收',
    cropType: '芝麻',
    quantity: 800,
    unit: '公斤',
    harvestDate: '2024-06-06',
    fieldLocation: '北八号田',
    status: HarvestStatus.RETURNED,
    currentHandler: '张三',
    version: 3,
    createdBy: '张三',
    remark: '水分超标，需晾晒后重新提交',
  });
  harvestRecords.push(record8);

  await harvestRepository.save(harvestRecords);
  console.log('Harvest records created');

  const attachments: Attachment[] = [];

  const attach1 = attachmentRepository.create({
    recordId: 1,
    fileName: '小麦验收报告.pdf',
    fileType: 'application/pdf',
    fileSize: 1024000,
    fileUrl: '/uploads/HS202406010001/report.pdf',
    uploadedBy: '李四',
    category: AttachmentCategory.EVIDENCE,
  });
  attachments.push(attach1);

  const attach2 = attachmentRepository.create({
    recordId: 1,
    fileName: '田间照片1.jpg',
    fileType: 'image/jpeg',
    fileSize: 2048000,
    fileUrl: '/uploads/HS202406010001/photo1.jpg',
    uploadedBy: '李四',
    category: AttachmentCategory.EVIDENCE,
  });
  attachments.push(attach2);

  const attach3 = attachmentRepository.create({
    recordId: 1,
    fileName: '收据凭证.xlsx',
    fileType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    fileSize: 512000,
    fileUrl: '/uploads/HS202406010001/receipt.xlsx',
    uploadedBy: '张三',
    category: AttachmentCategory.RECEIPT,
  });
  attachments.push(attach3);

  const attach4 = attachmentRepository.create({
    recordId: 2,
    fileName: '水稻验收报告.pdf',
    fileType: 'application/pdf',
    fileSize: 1536000,
    fileUrl: '/uploads/HS202406020002/report.pdf',
    uploadedBy: '李四',
    category: AttachmentCategory.EVIDENCE,
  });
  attachments.push(attach4);

  const attach5 = attachmentRepository.create({
    recordId: 2,
    fileName: '田间照片.jpg',
    fileType: 'image/jpeg',
    fileSize: 3072000,
    fileUrl: '/uploads/HS202406020002/photo.jpg',
    uploadedBy: '李四',
    category: AttachmentCategory.EVIDENCE,
  });
  attachments.push(attach5);

  const attach6 = attachmentRepository.create({
    recordId: 7,
    fileName: '退回说明.pdf',
    fileType: 'application/pdf',
    fileSize: 512000,
    fileUrl: '/uploads/HS202406050007/reject.pdf',
    uploadedBy: '李四',
    category: AttachmentCategory.OTHER,
  });
  attachments.push(attach6);

  const attach7 = attachmentRepository.create({
    recordId: 8,
    fileName: '质量检测报告.pdf',
    fileType: 'application/pdf',
    fileSize: 768000,
    fileUrl: '/uploads/HS202406060008/quality.pdf',
    uploadedBy: '李四',
    category: AttachmentCategory.OTHER,
  });
  attachments.push(attach7);

  await attachmentRepository.save(attachments);
  console.log('Attachments created');

  const logs: ProcessingLog[] = [];

  logs.push(logRepository.create({
    recordId: 1,
    action: '创建',
    fromStatus: null,
    toStatus: HarvestStatus.PENDING,
    operatorId: 1,
    operatorName: '张三',
    remark: '创建采收记录',
  }));
  logs.push(logRepository.create({
    recordId: 1,
    action: '接单',
    fromStatus: HarvestStatus.PENDING,
    toStatus: HarvestStatus.ACCEPTED,
    operatorId: 2,
    operatorName: '李四',
    remark: '农技员接单',
  }));
  logs.push(logRepository.create({
    recordId: 1,
    action: '验收通过',
    fromStatus: HarvestStatus.ACCEPTED,
    toStatus: HarvestStatus.PASSED,
    operatorId: 2,
    operatorName: '李四',
    remark: '验收通过，品质优良',
    evidenceIds: [1, 2],
  }));
  logs.push(logRepository.create({
    recordId: 1,
    action: '复核通过',
    fromStatus: HarvestStatus.PASSED,
    toStatus: HarvestStatus.REVIEWED,
    operatorId: 3,
    operatorName: '王五',
    remark: '主任复核通过',
  }));

  logs.push(logRepository.create({
    recordId: 2,
    action: '创建',
    fromStatus: null,
    toStatus: HarvestStatus.PENDING,
    operatorId: 1,
    operatorName: '张三',
    remark: '创建采收记录',
  }));
  logs.push(logRepository.create({
    recordId: 2,
    action: '接单',
    fromStatus: HarvestStatus.PENDING,
    toStatus: HarvestStatus.ACCEPTED,
    operatorId: 2,
    operatorName: '李四',
    remark: '农技员接单',
  }));
  logs.push(logRepository.create({
    recordId: 2,
    action: '验收通过',
    fromStatus: HarvestStatus.ACCEPTED,
    toStatus: HarvestStatus.PASSED,
    operatorId: 2,
    operatorName: '李四',
    remark: '验收通过',
    evidenceIds: [4, 5],
  }));

  logs.push(logRepository.create({
    recordId: 3,
    action: '创建',
    fromStatus: null,
    toStatus: HarvestStatus.PENDING,
    operatorId: 1,
    operatorName: '张三',
    remark: '创建采收记录',
  }));
  logs.push(logRepository.create({
    recordId: 3,
    action: '接单',
    fromStatus: HarvestStatus.PENDING,
    toStatus: HarvestStatus.ACCEPTED,
    operatorId: 2,
    operatorName: '李四',
    remark: '农技员接单',
  }));
  logs.push(logRepository.create({
    recordId: 3,
    action: '标记缺材料',
    fromStatus: HarvestStatus.ACCEPTED,
    toStatus: HarvestStatus.LACK_OF_MATERIAL,
    operatorId: 2,
    operatorName: '李四',
    remark: '缺少质量检测报告',
  }));

  logs.push(logRepository.create({
    recordId: 5,
    action: '创建',
    fromStatus: null,
    toStatus: HarvestStatus.PENDING,
    operatorId: 1,
    operatorName: '张三',
    remark: '创建采收记录',
  }));
  logs.push(logRepository.create({
    recordId: 5,
    action: '接单',
    fromStatus: HarvestStatus.PENDING,
    toStatus: HarvestStatus.ACCEPTED,
    operatorId: 2,
    operatorName: '李四',
    remark: '农技员接单',
  }));
  logs.push(logRepository.create({
    recordId: 5,
    action: '逾期标记',
    fromStatus: HarvestStatus.ACCEPTED,
    toStatus: HarvestStatus.OVERDUE,
    operatorId: 2,
    operatorName: '李四',
    remark: '逾期未验收',
  }));

  logs.push(logRepository.create({
    recordId: 7,
    action: '创建',
    fromStatus: null,
    toStatus: HarvestStatus.PENDING,
    operatorId: 1,
    operatorName: '张三',
    remark: '创建采收记录',
  }));
  logs.push(logRepository.create({
    recordId: 7,
    action: '接单',
    fromStatus: HarvestStatus.PENDING,
    toStatus: HarvestStatus.ACCEPTED,
    operatorId: 2,
    operatorName: '李四',
    remark: '农技员接单',
  }));
  logs.push(logRepository.create({
    recordId: 7,
    action: '退回',
    fromStatus: HarvestStatus.ACCEPTED,
    toStatus: HarvestStatus.RETURNED,
    operatorId: 2,
    operatorName: '李四',
    remark: '质量问题: 花生质量不达标，需重新采收',
  }));

  logs.push(logRepository.create({
    recordId: 8,
    action: '创建',
    fromStatus: null,
    toStatus: HarvestStatus.PENDING,
    operatorId: 1,
    operatorName: '张三',
    remark: '创建采收记录',
  }));
  logs.push(logRepository.create({
    recordId: 8,
    action: '接单',
    fromStatus: HarvestStatus.PENDING,
    toStatus: HarvestStatus.ACCEPTED,
    operatorId: 2,
    operatorName: '李四',
    remark: '农技员接单',
  }));
  logs.push(logRepository.create({
    recordId: 8,
    action: '退回',
    fromStatus: HarvestStatus.ACCEPTED,
    toStatus: HarvestStatus.RETURNED,
    operatorId: 2,
    operatorName: '李四',
    remark: '质量问题: 芝麻水分超标，需晾晒后重新提交',
  }));

  await logRepository.save(logs);
  console.log('Processing logs created');

  const auditNotes: AuditNote[] = [];

  auditNotes.push(auditNoteRepository.create({
    recordId: 1,
    note: '该批次小麦品质优良，符合收购标准',
    authorId: 3,
    authorName: '王五',
  }));
  auditNotes.push(auditNoteRepository.create({
    recordId: 2,
    note: '请尽快安排复核',
    authorId: 2,
    authorName: '李四',
  }));
  auditNotes.push(auditNoteRepository.create({
    recordId: 7,
    note: '请尽快整改后重新提交',
    authorId: 3,
    authorName: '王五',
  }));

  await auditNoteRepository.save(auditNotes);
  console.log('Audit notes created');

  const exceptionReasons: ExceptionReason[] = [];

  exceptionReasons.push(exceptionReasonRepository.create({
    recordId: 7,
    type: ExceptionType.QUALITY,
    reason: '花生质量不达标，杂质过多，需重新采收筛选',
    operatorId: 2,
  }));
  exceptionReasons.push(exceptionReasonRepository.create({
    recordId: 8,
    type: ExceptionType.QUALITY,
    reason: '芝麻水分超标，不符合收购标准，需晾晒后重新提交',
    operatorId: 2,
  }));
  exceptionReasons.push(exceptionReasonRepository.create({
    recordId: 3,
    type: ExceptionType.MATERIAL,
    reason: '缺少质量检测报告，需补充材料后继续审核',
    operatorId: 2,
  }));
  exceptionReasons.push(exceptionReasonRepository.create({
    recordId: 4,
    type: ExceptionType.MATERIAL,
    reason: '缺少产地证明文件，需补充后重新提交',
    operatorId: 2,
  }));

  await exceptionReasonRepository.save(exceptionReasons);
  console.log('Exception reasons created');

  const batch1 = batchRepository.create({
    batchNo: 'BATCH202406010001',
    source: 'Excel批量导入',
    totalCount: 3,
    successCount: 3,
    failCount: 0,
    status: BatchStatus.COMPLETED,
    importedBy: '张三',
    remark: '第一批批量导入，全部成功',
  });
  await batchRepository.save(batch1);

  const batch2 = batchRepository.create({
    batchNo: 'BATCH202406020002',
    source: 'Excel批量导入',
    totalCount: 3,
    successCount: 1,
    failCount: 2,
    status: BatchStatus.FAILED,
    importedBy: '张三',
    remark: '第二批批量导入，部分失败',
  });
  await batchRepository.save(batch2);
  console.log('Import batches created');

  const importRecords: ImportRecord[] = [];

  importRecords.push(importRecordRepository.create({
    batchId: 1,
    rowNo: 1,
    recordNo: 'HS202406010001',
    rawData: JSON.stringify({ title: '东一号田小麦采收', cropType: '小麦', quantity: 5000, unit: '公斤', harvestDate: '2024-06-01', fieldLocation: '东一号田' }),
    status: ImportRecordStatus.SUCCESS,
    recordId: 1,
  }));
  importRecords.push(importRecordRepository.create({
    batchId: 1,
    rowNo: 2,
    recordNo: 'HS202406020002',
    rawData: JSON.stringify({ title: '西二号田水稻采收', cropType: '水稻', quantity: 8000, unit: '公斤', harvestDate: '2024-06-02', fieldLocation: '西二号田' }),
    status: ImportRecordStatus.SUCCESS,
    recordId: 2,
  }));
  importRecords.push(importRecordRepository.create({
    batchId: 1,
    rowNo: 3,
    recordNo: 'HS202406030003',
    rawData: JSON.stringify({ title: '南三号田玉米采收', cropType: '玉米', quantity: 3000, unit: '公斤', harvestDate: '2024-06-03', fieldLocation: '南三号田' }),
    status: ImportRecordStatus.SUCCESS,
    recordId: 3,
  }));

  importRecords.push(importRecordRepository.create({
    batchId: 2,
    rowNo: 1,
    recordNo: 'HS202406040004',
    rawData: JSON.stringify({ title: '北四号田大豆采收', cropType: '大豆', quantity: 2000, unit: '公斤', harvestDate: '2024-06-04', fieldLocation: '北四号田' }),
    status: ImportRecordStatus.SUCCESS,
    recordId: 4,
  }));
  importRecords.push(importRecordRepository.create({
    batchId: 2,
    rowNo: 2,
    recordNo: '',
    rawData: JSON.stringify({ title: '错误记录1', cropType: '未知', quantity: 'abc', unit: '公斤', harvestDate: 'invalid', fieldLocation: '' }),
    status: ImportRecordStatus.FAILED,
    errorMessage: '数量格式错误，必填字段缺失',
  }));
  importRecords.push(importRecordRepository.create({
    batchId: 2,
    rowNo: 3,
    recordNo: 'HS202406010001',
    rawData: JSON.stringify({ title: '重复记录', cropType: '小麦', quantity: 100, unit: '公斤', harvestDate: '2024-06-01', fieldLocation: '测试田' }),
    status: ImportRecordStatus.FAILED,
    errorMessage: '记录编号已存在',
  }));

  await importRecordRepository.save(importRecords);
  console.log('Import records created');

  console.log('Seed data completed successfully!');
  console.log('Users:');
  console.log('  - field_admin / 123456 (张三 - 田间管理员)');
  console.log('  - agronomist / 123456 (李四 - 农技员)');
  console.log('  - director / 123456 (王五 - 合作社主任)');

  await dataSource.destroy();
}

seed().catch((error) => {
  console.error('Seed failed:', error);
  process.exit(1);
});

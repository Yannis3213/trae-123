import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { User, UserRole, UserTitle } from '../entities/user.entity';
import { InspectionOrder, InspectionStatus, WarningLevel, SourceModule } from '../entities/inspection-order.entity';
import { ProcessingRecord } from '../entities/processing-record.entity';
import { Attachment } from '../entities/attachment.entity';
import { AuditNote } from '../entities/audit-note.entity';
import * as fs from 'fs';
import * as path from 'path';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dataSource = new DataSource({
  type: 'better-sqlite3',
  database: './data/cold_chain.db',
  entities: [User, InspectionOrder, ProcessingRecord, Attachment, AuditNote],
  synchronize: true,
});

async function seed() {
  await dataSource.initialize();
  console.log('DataSource initialized');

  const userRepo = dataSource.getRepository(User);
  const orderRepo = dataSource.getRepository(InspectionOrder);
  const recordRepo = dataSource.getRepository(ProcessingRecord);
  const attRepo = dataSource.getRepository(Attachment);
  const noteRepo = dataSource.getRepository(AuditNote);

  await recordRepo.clear();
  await attRepo.clear();
  await noteRepo.clear();
  await orderRepo.clear();
  await userRepo.clear();
  console.log('Cleared existing data');

  const registrar = userRepo.create({
    username: 'registrar',
    password: '123456',
    name: '张登记',
    role: UserRole.WAREHOUSE_KEEPER,
    title: UserTitle.REGISTRAR,
  });
  const auditor = userRepo.create({
    username: 'auditor',
    password: '123456',
    name: '李主管',
    role: UserRole.TEMPERATURE_SUPERVISOR,
    title: UserTitle.AUDITOR,
  });
  const reviewer = userRepo.create({
    username: 'reviewer',
    password: '123456',
    name: '王经理',
    role: UserRole.WAREHOUSE_MANAGER,
    title: UserTitle.REVIEWER,
  });
  await userRepo.save([registrar, auditor, reviewer]);
  console.log('Users created');

  const today = new Date('2026-06-19');
  const addDays = (base: Date, days: number) => {
    const d = new Date(base);
    d.setDate(d.getDate() + days);
    return d;
  };

  const orders: InspectionOrder[] = [];

  orders.push(orderRepo.create({
    orderNo: 'WK202606150001',
    status: InspectionStatus.PENDING_REVIEW,
    inspectionDate: '2026-06-15',
    warehouseName: '冷链A仓',
    temperatureZone: '冷藏区(2-8℃)',
    targetTemperature: 5,
    actualTemperature: 5.2,
    warningLevel: WarningLevel.NORMAL,
    dueDate: addDays(today, 7),
    hasEvidence: true,
    temperatureInspectionMatched: true,
    deviationHandlingMatched: true,
    registrationMatched: true,
    hasStatusConflict: false,
    createdBy: registrar,
    createdById: registrar.id,
    attachments: [
      {
        fileName: '温度记录_20260615.jpg',
        fileType: 'image/jpeg',
        fileUrl: '/uploads/evidence/WK202606150001_temp.jpg',
        sourceModule: SourceModule.TEMPERATURE_INSPECTION,
        uploadedBy: registrar.name,
      },
    ],
    processingRecords: [
      {
        sourceModule: SourceModule.INSPECTION_REGISTRATION,
        fromStatus: InspectionStatus.PENDING_REVIEW,
        toStatus: InspectionStatus.PENDING_REVIEW,
        remark: '温控巡检单登记完成，三方数据匹配',
        operatorId: registrar.id,
        operatorName: registrar.name,
      },
    ],
    auditNotes: [],
  }));

  orders.push(orderRepo.create({
    orderNo: 'WK202606150002',
    status: InspectionStatus.PENDING_REVIEW,
    inspectionDate: '2026-06-15',
    warehouseName: '冷链B仓',
    temperatureZone: '冷冻区(-18℃以下)',
    targetTemperature: -20,
    actualTemperature: -19.5,
    warningLevel: WarningLevel.NEAR_DUE,
    dueDate: addDays(today, 2),
    hasEvidence: false,
    temperatureInspectionMatched: true,
    deviationHandlingMatched: true,
    registrationMatched: true,
    hasStatusConflict: false,
    createdBy: registrar,
    createdById: registrar.id,
    attachments: [],
    processingRecords: [
      {
        sourceModule: SourceModule.INSPECTION_REGISTRATION,
        fromStatus: InspectionStatus.PENDING_REVIEW,
        toStatus: InspectionStatus.PENDING_REVIEW,
        remark: '温控巡检单登记完成，等待补充证据材料',
        operatorId: registrar.id,
        operatorName: registrar.name,
      },
    ],
    auditNotes: [
      {
        content: '注意临期，请尽快补充温度证据后提交审核',
        operatorId: auditor.id,
        operatorName: auditor.name,
        noteType: 'warning',
      },
    ],
  }));

  orders.push(orderRepo.create({
    orderNo: 'WK202606150003',
    status: InspectionStatus.PENDING_REVIEW,
    inspectionDate: '2026-06-15',
    warehouseName: '冷链A仓',
    temperatureZone: '冷藏区(2-8℃)',
    targetTemperature: 5,
    actualTemperature: 6.8,
    abnormalReason: '制冷设备短暂停机导致温度波动',
    warningLevel: WarningLevel.OVERDUE,
    dueDate: addDays(today, -3),
    responsiblePerson: '张登记',
    hasEvidence: true,
    temperatureInspectionMatched: true,
    deviationHandlingMatched: false,
    registrationMatched: true,
    hasStatusConflict: true,
    createdBy: registrar,
    createdById: registrar.id,
    attachments: [
      {
        fileName: '异常说明.pdf',
        fileType: 'application/pdf',
        fileUrl: '/uploads/evidence/WK202606150003_deviation.pdf',
        sourceModule: SourceModule.DEVIATION_HANDLING,
        uploadedBy: registrar.name,
      },
    ],
    processingRecords: [
      {
        sourceModule: SourceModule.TEMPERATURE_INSPECTION,
        fromStatus: InspectionStatus.PENDING_REVIEW,
        toStatus: InspectionStatus.PENDING_REVIEW,
        remark: '温度巡检数据已上传',
        operatorId: registrar.id,
        operatorName: registrar.name,
      },
      {
        sourceModule: SourceModule.INSPECTION_REGISTRATION,
        fromStatus: InspectionStatus.PENDING_REVIEW,
        toStatus: InspectionStatus.PENDING_REVIEW,
        remark: '巡检单已登记，检测到状态冲突：偏差处置数据未匹配',
        abnormalReason: '制冷设备短暂停机导致温度波动',
        operatorId: registrar.id,
        operatorName: registrar.name,
      },
    ],
    auditNotes: [
      {
        content: '逾期未处理，请责任人张登记尽快核实偏差处置数据匹配问题',
        operatorId: reviewer.id,
        operatorName: reviewer.name,
        noteType: 'overdue',
      },
    ],
  }));

  orders.push(orderRepo.create({
    orderNo: 'WK202606100004',
    status: InspectionStatus.REVIEW_PASSED,
    inspectionDate: '2026-06-10',
    warehouseName: '冷链B仓',
    temperatureZone: '冷藏区(2-8℃)',
    targetTemperature: 5,
    actualTemperature: 5.2,
    warningLevel: WarningLevel.NORMAL,
    dueDate: addDays(today, -5),
    hasEvidence: true,
    temperatureInspectionMatched: true,
    deviationHandlingMatched: true,
    registrationMatched: true,
    hasStatusConflict: false,
    createdBy: registrar,
    createdById: registrar.id,
    attachments: [
      {
        fileName: '温度记录_20260610.jpg',
        fileType: 'image/jpeg',
        fileUrl: '/uploads/evidence/WK202606100004_temp.jpg',
        sourceModule: SourceModule.TEMPERATURE_INSPECTION,
        uploadedBy: registrar.name,
      },
    ],
    processingRecords: [
      {
        sourceModule: SourceModule.INSPECTION_REGISTRATION,
        fromStatus: InspectionStatus.PENDING_REVIEW,
        toStatus: InspectionStatus.PENDING_REVIEW,
        remark: '温控巡检单登记完成',
        operatorId: registrar.id,
        operatorName: registrar.name,
      },
      {
        sourceModule: SourceModule.TEMPERATURE_INSPECTION,
        fromStatus: InspectionStatus.PENDING_REVIEW,
        toStatus: InspectionStatus.REVIEW_PASSED,
        remark: '温控主管审核通过，三方数据一致',
        evidenceUrl: '/uploads/evidence/WK202606100004_temp.jpg',
        operatorId: auditor.id,
        operatorName: auditor.name,
      },
    ],
    auditNotes: [
      {
        content: '审核通过，数据完整，待归档同步',
        operatorId: auditor.id,
        operatorName: auditor.name,
        noteType: 'approval',
      },
    ],
  }));

  orders.push(orderRepo.create({
    orderNo: 'WK202606100005',
    status: InspectionStatus.REVIEW_PASSED,
    inspectionDate: '2026-06-10',
    warehouseName: '冷链A仓',
    temperatureZone: '冷冻区(-18℃以下)',
    targetTemperature: -20,
    actualTemperature: -19.5,
    warningLevel: WarningLevel.NORMAL,
    dueDate: addDays(today, -5),
    hasEvidence: true,
    temperatureInspectionMatched: true,
    deviationHandlingMatched: true,
    registrationMatched: true,
    hasStatusConflict: false,
    createdBy: registrar,
    createdById: registrar.id,
    attachments: [
      {
        fileName: '温度记录_20260610_冷冻区.png',
        fileType: 'image/png',
        fileUrl: '/uploads/evidence/WK202606100005_frozen.png',
        sourceModule: SourceModule.TEMPERATURE_INSPECTION,
        uploadedBy: registrar.name,
      },
      {
        fileName: '巡检签字确认.pdf',
        fileType: 'application/pdf',
        fileUrl: '/uploads/evidence/WK202606100005_sign.pdf',
        sourceModule: SourceModule.INSPECTION_REGISTRATION,
        uploadedBy: registrar.name,
      },
    ],
    processingRecords: [
      {
        sourceModule: SourceModule.INSPECTION_REGISTRATION,
        fromStatus: InspectionStatus.PENDING_REVIEW,
        toStatus: InspectionStatus.PENDING_REVIEW,
        remark: '温控巡检单登记完成，附件已上传',
        operatorId: registrar.id,
        operatorName: registrar.name,
      },
      {
        sourceModule: SourceModule.DEVIATION_HANDLING,
        fromStatus: InspectionStatus.PENDING_REVIEW,
        toStatus: InspectionStatus.REVIEW_PASSED,
        remark: '偏差处置模块审核通过，无异常',
        operatorId: auditor.id,
        operatorName: auditor.name,
      },
    ],
    auditNotes: [
      {
        content: '冷冻区温度正常，附件齐全，审核通过',
        operatorId: auditor.id,
        operatorName: auditor.name,
        noteType: 'approval',
      },
    ],
  }));

  orders.push(orderRepo.create({
    orderNo: 'WK202606050006',
    status: InspectionStatus.SYNCED,
    inspectionDate: '2026-06-05',
    warehouseName: '冷链A仓',
    temperatureZone: '冷藏区(2-8℃)',
    targetTemperature: 5,
    actualTemperature: 5.2,
    warningLevel: WarningLevel.NORMAL,
    dueDate: addDays(today, -10),
    hasEvidence: true,
    temperatureInspectionMatched: true,
    deviationHandlingMatched: true,
    registrationMatched: true,
    hasStatusConflict: false,
    createdBy: registrar,
    createdById: registrar.id,
    attachments: [
      {
        fileName: '温度记录_20260605.jpg',
        fileType: 'image/jpeg',
        fileUrl: '/uploads/evidence/WK202606050006_temp.jpg',
        sourceModule: SourceModule.TEMPERATURE_INSPECTION,
        uploadedBy: registrar.name,
      },
    ],
    processingRecords: [
      {
        sourceModule: SourceModule.INSPECTION_REGISTRATION,
        fromStatus: InspectionStatus.PENDING_REVIEW,
        toStatus: InspectionStatus.PENDING_REVIEW,
        remark: '温控巡检单登记完成',
        operatorId: registrar.id,
        operatorName: registrar.name,
      },
      {
        sourceModule: SourceModule.TEMPERATURE_INSPECTION,
        fromStatus: InspectionStatus.PENDING_REVIEW,
        toStatus: InspectionStatus.REVIEW_PASSED,
        remark: '温控主管审核通过',
        operatorId: auditor.id,
        operatorName: auditor.name,
      },
      {
        sourceModule: SourceModule.DEVIATION_HANDLING,
        fromStatus: InspectionStatus.REVIEW_PASSED,
        toStatus: InspectionStatus.REVIEW_PASSED,
        remark: '偏差处置模块复核确认无异常',
        operatorId: auditor.id,
        operatorName: auditor.name,
      },
      {
        sourceModule: SourceModule.INSPECTION_REGISTRATION,
        fromStatus: InspectionStatus.REVIEW_PASSED,
        toStatus: InspectionStatus.SYNCED,
        remark: '冷链物流仓复核负责人确认，已完成归档同步',
        operatorId: reviewer.id,
        operatorName: reviewer.name,
      },
    ],
    auditNotes: [
      {
        content: '温控巡检单审核通过',
        operatorId: auditor.id,
        operatorName: auditor.name,
        noteType: 'approval',
      },
      {
        content: '冷链物流仓复核确认，已同步归档',
        operatorId: reviewer.id,
        operatorName: reviewer.name,
        noteType: 'sync',
      },
    ],
  }));

  orders.push(orderRepo.create({
    orderNo: 'WK202606180007',
    status: InspectionStatus.NEEDS_CORRECTION,
    inspectionDate: '2026-06-18',
    warehouseName: '冷链B仓',
    temperatureZone: '冷藏区(2-8℃)',
    targetTemperature: 5,
    actualTemperature: 6.8,
    abnormalReason: '温度略高于上限，需核实原因',
    warningLevel: WarningLevel.NEAR_DUE,
    dueDate: addDays(today, 1),
    hasEvidence: false,
    temperatureInspectionMatched: true,
    deviationHandlingMatched: true,
    registrationMatched: true,
    hasStatusConflict: false,
    correctionNote: '温度读数证据缺失，请补充上传',
    createdBy: registrar,
    createdById: registrar.id,
    attachments: [],
    processingRecords: [
      {
        sourceModule: SourceModule.INSPECTION_REGISTRATION,
        fromStatus: InspectionStatus.PENDING_REVIEW,
        toStatus: InspectionStatus.PENDING_REVIEW,
        remark: '温控巡检单登记完成',
        abnormalReason: '温度略高于上限，需核实原因',
        operatorId: registrar.id,
        operatorName: registrar.name,
      },
      {
        sourceModule: SourceModule.TEMPERATURE_INSPECTION,
        fromStatus: InspectionStatus.PENDING_REVIEW,
        toStatus: InspectionStatus.NEEDS_CORRECTION,
        remark: '退回补正：温度读数证据缺失，请补充上传后重新提交',
        operatorId: auditor.id,
        operatorName: auditor.name,
      },
    ],
    auditNotes: [
      {
        content: '温度读数证据缺失，请补充上传完整的温度记录截图或照片',
        operatorId: auditor.id,
        operatorName: auditor.name,
        noteType: 'correction',
      },
    ],
  }));

  for (const order of orders) {
    const saved = await orderRepo.save(order);
    console.log(`Saved order: ${saved.orderNo} (${saved.status})`);
  }

  console.log('Seed completed successfully!');
  await dataSource.destroy();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});

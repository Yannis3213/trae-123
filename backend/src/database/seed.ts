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
  console.log('Users created: registrar/auditor/reviewer (密码均为 123456)');

  const today = new Date('2026-06-19');
  const addDays = (base: Date, days: number) => {
    const d = new Date(base);
    d.setDate(d.getDate() + days);
    return d;
  };
  const fmtDate = (d: Date) => d.toISOString().split('T')[0];

  const createdRecords: { order: InspectionOrder; records: any[]; atts: any[]; notes: any[] }[] = [];

  // ============================================================
  // 场景 1: 【可审核】待审核 - 完整三方匹配，有证据，正常预警
  // 用途：auditor登录后可直接点击"审核通过"测试审核流程
  // ============================================================
  {
    const due = addDays(today, 7);
    const order = orderRepo.create({
      orderNo: 'WK202606150001',
      status: InspectionStatus.PENDING_REVIEW,
      inspectionDate: '2026-06-15',
      warehouseName: '冷链A仓',
      temperatureZone: '冷藏区(2-8℃)',
      targetTemperature: 5,
      actualTemperature: 5.2,
      warningLevel: WarningLevel.NORMAL,
      dueDate: due,
      responsiblePerson: registrar.name,
      hasEvidence: true,
      temperatureInspectionMatched: true,
      deviationHandlingMatched: true,
      registrationMatched: true,
      hasStatusConflict: false,
      createdBy: registrar,
      createdById: registrar.id,
    });
    const saved = await orderRepo.save(order);

    const records = [
      recordRepo.create({
        sourceModule: SourceModule.TEMPERATURE_INSPECTION,
        fromStatus: InspectionStatus.PENDING_REVIEW,
        toStatus: InspectionStatus.PENDING_REVIEW,
        remark: '温度巡检模块登记完成，温度读数 5.2℃，在正常范围内',
        evidenceUrl: '/uploads/evidence/WK202606150001_temp.jpg',
        operatorId: registrar.id,
        operatorName: registrar.name,
        inspectionOrderId: saved.id,
      }),
      recordRepo.create({
        sourceModule: SourceModule.DEVIATION_HANDLING,
        fromStatus: InspectionStatus.PENDING_REVIEW,
        toStatus: InspectionStatus.PENDING_REVIEW,
        remark: '偏差处置模块核对：无异常偏差，数据匹配',
        operatorId: registrar.id,
        operatorName: registrar.name,
        inspectionOrderId: saved.id,
      }),
      recordRepo.create({
        sourceModule: SourceModule.INSPECTION_REGISTRATION,
        fromStatus: InspectionStatus.PENDING_REVIEW,
        toStatus: InspectionStatus.PENDING_REVIEW,
        remark: '温控巡检单登记完成，等待温控主管审核',
        operatorId: registrar.id,
        operatorName: registrar.name,
        inspectionOrderId: saved.id,
      }),
    ];
    await recordRepo.save(records);

    const atts = [
      attRepo.create({
        fileName: '温度记录仪截图_20260615.jpg',
        fileType: 'image/jpeg',
        fileUrl: 'https://example.com/evidence/WK202606150001_temp.jpg',
        sourceModule: SourceModule.TEMPERATURE_INSPECTION,
        uploadedBy: registrar.name,
        inspectionOrderId: saved.id,
      }),
      attRepo.create({
        fileName: '巡检登记签字.pdf',
        fileType: 'application/pdf',
        fileUrl: 'https://example.com/evidence/WK202606150001_reg.pdf',
        sourceModule: SourceModule.INSPECTION_REGISTRATION,
        uploadedBy: registrar.name,
        inspectionOrderId: saved.id,
      }),
    ];
    await attRepo.save(atts);

    const notes = [
      noteRepo.create({
        content: '[温控巡检单登记] 张登记发起巡检单，三方数据匹配完整，已上传证据',
        operatorId: registrar.id,
        operatorName: registrar.name,
        noteType: 'system',
        inspectionOrderId: saved.id,
      }),
    ];
    await noteRepo.save(notes);

    createdRecords.push({ order: saved, records, atts, notes });
    console.log('✅ [可审核] WK202606150001 待审核-正常 已创建 (auditor可直接审核通过)');
  }

  // ============================================================
  // 场景 2: 【可审核】待审核 - 缺证据，临期
  // 用途：演示审核通过前的证据检查拦截
  // ============================================================
  {
    const due = addDays(today, 2);
    const order = orderRepo.create({
      orderNo: 'WK202606150002',
      status: InspectionStatus.PENDING_REVIEW,
      inspectionDate: '2026-06-15',
      warehouseName: '冷链A仓',
      temperatureZone: '冷冻区(-18℃以下)',
      targetTemperature: -20,
      actualTemperature: -19.5,
      warningLevel: WarningLevel.NEAR_DUE,
      dueDate: due,
      responsiblePerson: registrar.name,
      hasEvidence: false,
      temperatureInspectionMatched: true,
      deviationHandlingMatched: true,
      registrationMatched: true,
      hasStatusConflict: false,
      createdBy: registrar,
      createdById: registrar.id,
    });
    const saved = await orderRepo.save(order);

    const records = [
      recordRepo.create({
        sourceModule: SourceModule.INSPECTION_REGISTRATION,
        fromStatus: InspectionStatus.PENDING_REVIEW,
        toStatus: InspectionStatus.PENDING_REVIEW,
        remark: '温控巡检单登记完成，证据待补充上传',
        operatorId: registrar.id,
        operatorName: registrar.name,
        inspectionOrderId: saved.id,
      }),
    ];
    await recordRepo.save(records);

    const notes = [
      noteRepo.create({
        content: '登记完成但尚未上传证据材料，临期预警（距到期2天）',
        operatorId: registrar.id,
        operatorName: registrar.name,
        noteType: 'warning',
        inspectionOrderId: saved.id,
      }),
    ];
    await noteRepo.save(notes);

    createdRecords.push({ order: saved, records, atts: [], notes });
    console.log('⚠️ [可审核-拦截测试] WK202606150002 待审核-缺证据-临期 已创建 (审核通过会被拦截)');
  }

  // ============================================================
  // 场景 3: 【可审核】待审核 - 状态冲突（偏差处置未匹配），逾期
  // 用途：演示三方核对不匹配时无法推进状态
  // ============================================================
  {
    const due = addDays(today, -3);
    const order = orderRepo.create({
      orderNo: 'WK202606150003',
      status: InspectionStatus.PENDING_REVIEW,
      inspectionDate: '2026-06-15',
      warehouseName: '冷链B仓',
      temperatureZone: '冷藏区(2-8℃)',
      targetTemperature: 5,
      actualTemperature: 6.8,
      abnormalReason: '制冷设备短暂停机2小时，温度回升至6.8℃，恢复后正常',
      warningLevel: WarningLevel.OVERDUE,
      dueDate: due,
      responsiblePerson: registrar.name,
      hasEvidence: true,
      temperatureInspectionMatched: true,
      deviationHandlingMatched: false,
      registrationMatched: true,
      hasStatusConflict: true,
      createdBy: registrar,
      createdById: registrar.id,
    });
    const saved = await orderRepo.save(order);

    const records = [
      recordRepo.create({
        sourceModule: SourceModule.TEMPERATURE_INSPECTION,
        fromStatus: InspectionStatus.PENDING_REVIEW,
        toStatus: InspectionStatus.PENDING_REVIEW,
        remark: '温度巡检：检测到温度异常 6.8℃，已标记异常',
        abnormalReason: '制冷设备短暂停机导致温度波动',
        operatorId: registrar.id,
        operatorName: registrar.name,
        inspectionOrderId: saved.id,
      }),
      recordRepo.create({
        sourceModule: SourceModule.INSPECTION_REGISTRATION,
        fromStatus: InspectionStatus.PENDING_REVIEW,
        toStatus: InspectionStatus.PENDING_REVIEW,
        remark: '温控巡检单登记完成',
        operatorId: registrar.id,
        operatorName: registrar.name,
        inspectionOrderId: saved.id,
      }),
    ];
    await recordRepo.save(records);

    const atts = [
      attRepo.create({
        fileName: '异常温度曲线.png',
        fileType: 'image/png',
        fileUrl: 'https://example.com/evidence/WK202606150003_chart.png',
        sourceModule: SourceModule.TEMPERATURE_INSPECTION,
        uploadedBy: registrar.name,
        inspectionOrderId: saved.id,
      }),
    ];
    await attRepo.save(atts);

    const notes = [
      noteRepo.create({
        content: '状态冲突：偏差处置模块未完成核对，请先完成三方核对。节点已逾期3天，责任人：张登记',
        operatorId: auditor.id,
        operatorName: auditor.name,
        noteType: 'warning',
        inspectionOrderId: saved.id,
      }),
    ];
    await noteRepo.save(notes);

    createdRecords.push({ order: saved, records, atts, notes });
    console.log('❌ [可审核-冲突拦截] WK202606150003 待审核-状态冲突-逾期 已创建 (审核通过会被拦截，需先标记偏差处置匹配)');
  }

  // ============================================================
  // 场景 4: 【可归档】审核通过 - 三方匹配，有证据
  // 用途：reviewer登录后可直接点击"复核归档同步"
  // ============================================================
  {
    const due = addDays(today, 5);
    const order = orderRepo.create({
      orderNo: 'WK202606100004',
      status: InspectionStatus.REVIEW_PASSED,
      inspectionDate: '2026-06-10',
      warehouseName: '冷链A仓',
      temperatureZone: '冷藏区(2-8℃)',
      targetTemperature: 5,
      actualTemperature: 4.9,
      warningLevel: WarningLevel.NORMAL,
      dueDate: due,
      responsiblePerson: registrar.name,
      hasEvidence: true,
      temperatureInspectionMatched: true,
      deviationHandlingMatched: true,
      registrationMatched: true,
      hasStatusConflict: false,
      createdBy: registrar,
      createdById: registrar.id,
    });
    const saved = await orderRepo.save(order);

    const records = [
      recordRepo.create({
        sourceModule: SourceModule.INSPECTION_REGISTRATION,
        fromStatus: InspectionStatus.PENDING_REVIEW,
        toStatus: InspectionStatus.PENDING_REVIEW,
        remark: '温控巡检单登记完成',
        operatorId: registrar.id,
        operatorName: registrar.name,
        inspectionOrderId: saved.id,
      }),
      recordRepo.create({
        sourceModule: SourceModule.TEMPERATURE_INSPECTION,
        fromStatus: InspectionStatus.PENDING_REVIEW,
        toStatus: InspectionStatus.REVIEW_PASSED,
        remark: '温控主管审核：温度数据正常，三方核对一致，审核通过',
        evidenceUrl: 'https://example.com/evidence/WK202606100004_sign.jpg',
        operatorId: auditor.id,
        operatorName: auditor.name,
        inspectionOrderId: saved.id,
      }),
    ];
    await recordRepo.save(records);

    const atts = [
      attRepo.create({
        fileName: '温度记录报告.pdf',
        fileType: 'application/pdf',
        fileUrl: 'https://example.com/evidence/WK202606100004_report.pdf',
        sourceModule: SourceModule.TEMPERATURE_INSPECTION,
        uploadedBy: registrar.name,
        inspectionOrderId: saved.id,
      }),
    ];
    await attRepo.save(atts);

    const notes = [
      noteRepo.create({
        content: '[温控巡检单登记] 张登记发起巡检单',
        operatorId: registrar.id,
        operatorName: registrar.name,
        noteType: 'system',
        inspectionOrderId: saved.id,
      }),
      noteRepo.create({
        content: '[温度巡检] 李主管审核通过：三方数据匹配，证据齐全，温度正常',
        operatorId: auditor.id,
        operatorName: auditor.name,
        noteType: 'approval',
        inspectionOrderId: saved.id,
      }),
    ];
    await noteRepo.save(notes);

    createdRecords.push({ order: saved, records, atts, notes });
    console.log('📦 [可归档] WK202606100004 审核通过 已创建 (reviewer可直接复核归档同步)');
  }

  // ============================================================
  // 场景 5: 【可归档】审核通过 - 证据齐全
  // 用途：reviewer的第二个归档样例
  // ============================================================
  {
    const due = addDays(today, 3);
    const order = orderRepo.create({
      orderNo: 'WK202606100005',
      status: InspectionStatus.REVIEW_PASSED,
      inspectionDate: '2026-06-10',
      warehouseName: '冷链B仓',
      temperatureZone: '冷冻区(-18℃以下)',
      targetTemperature: -20,
      actualTemperature: -20.3,
      warningLevel: WarningLevel.NEAR_DUE,
      dueDate: due,
      responsiblePerson: registrar.name,
      hasEvidence: true,
      temperatureInspectionMatched: true,
      deviationHandlingMatched: true,
      registrationMatched: true,
      hasStatusConflict: false,
      createdBy: registrar,
      createdById: registrar.id,
    });
    const saved = await orderRepo.save(order);

    const records = [
      recordRepo.create({
        sourceModule: SourceModule.INSPECTION_REGISTRATION,
        fromStatus: InspectionStatus.PENDING_REVIEW,
        toStatus: InspectionStatus.PENDING_REVIEW,
        remark: '温控巡检单登记完成',
        operatorId: registrar.id,
        operatorName: registrar.name,
        inspectionOrderId: saved.id,
      }),
      recordRepo.create({
        sourceModule: SourceModule.DEVIATION_HANDLING,
        fromStatus: InspectionStatus.PENDING_REVIEW,
        toStatus: InspectionStatus.REVIEW_PASSED,
        remark: '审核通过：冷冻区温度稳定在-20.3℃，符合要求',
        operatorId: auditor.id,
        operatorName: auditor.name,
        inspectionOrderId: saved.id,
      }),
    ];
    await recordRepo.save(records);

    const atts = [
      attRepo.create({
        fileName: '冷冻区温度记录.jpg',
        fileType: 'image/jpeg',
        fileUrl: 'https://example.com/evidence/WK202606100005_temp.jpg',
        sourceModule: SourceModule.TEMPERATURE_INSPECTION,
        uploadedBy: registrar.name,
        inspectionOrderId: saved.id,
      }),
      attRepo.create({
        fileName: '巡检员签字确认.jpg',
        fileType: 'image/jpeg',
        fileUrl: 'https://example.com/evidence/WK202606100005_sign.jpg',
        sourceModule: SourceModule.INSPECTION_REGISTRATION,
        uploadedBy: registrar.name,
        inspectionOrderId: saved.id,
      }),
    ];
    await attRepo.save(atts);

    const notes = [
      noteRepo.create({
        content: '[偏差处置] 李主管审核通过：冷冻区温控正常，数据核对无误',
        operatorId: auditor.id,
        operatorName: auditor.name,
        noteType: 'approval',
        inspectionOrderId: saved.id,
      }),
    ];
    await noteRepo.save(notes);

    createdRecords.push({ order: saved, records, atts, notes });
    console.log('📦 [可归档] WK202606100005 审核通过-临期 已创建');
  }

  // ============================================================
  // 场景 6: 【已完成闭环样例】已同步 - 完整处理链
  // 用途：展示完整闭环流程，供参考历史数据
  // ============================================================
  {
    const due = addDays(today, -5);
    const order = orderRepo.create({
      orderNo: 'WK202606050006',
      status: InspectionStatus.SYNCED,
      inspectionDate: '2026-06-05',
      warehouseName: '冷链A仓',
      temperatureZone: '冷藏区(2-8℃)',
      targetTemperature: 5,
      actualTemperature: 5.1,
      warningLevel: WarningLevel.NORMAL,
      dueDate: due,
      responsiblePerson: registrar.name,
      hasEvidence: true,
      temperatureInspectionMatched: true,
      deviationHandlingMatched: true,
      registrationMatched: true,
      hasStatusConflict: false,
      createdBy: registrar,
      createdById: registrar.id,
    });
    const saved = await orderRepo.save(order);

    const records = [
      recordRepo.create({
        sourceModule: SourceModule.INSPECTION_REGISTRATION,
        fromStatus: InspectionStatus.PENDING_REVIEW,
        toStatus: InspectionStatus.PENDING_REVIEW,
        remark: '温控巡检单登记完成，三方匹配，已上传证据',
        evidenceUrl: 'https://example.com/evidence/WK202606050006_reg.jpg',
        operatorId: registrar.id,
        operatorName: registrar.name,
        inspectionOrderId: saved.id,
      }),
      recordRepo.create({
        sourceModule: SourceModule.TEMPERATURE_INSPECTION,
        fromStatus: InspectionStatus.PENDING_REVIEW,
        toStatus: InspectionStatus.REVIEW_PASSED,
        remark: '温控主管审核通过：冷藏区温度 5.1℃ 正常，三方核对一致',
        evidenceUrl: 'https://example.com/evidence/WK202606050006_audit.jpg',
        operatorId: auditor.id,
        operatorName: auditor.name,
        inspectionOrderId: saved.id,
      }),
      recordRepo.create({
        sourceModule: SourceModule.DEVIATION_HANDLING,
        fromStatus: InspectionStatus.REVIEW_PASSED,
        toStatus: InspectionStatus.REVIEW_PASSED,
        remark: '偏差处置模块复核：无异常偏差记录',
        operatorId: auditor.id,
        operatorName: auditor.name,
        inspectionOrderId: saved.id,
      }),
      recordRepo.create({
        sourceModule: SourceModule.INSPECTION_REGISTRATION,
        fromStatus: InspectionStatus.REVIEW_PASSED,
        toStatus: InspectionStatus.SYNCED,
        remark: '仓储经理复核：资料齐全，归档同步至冷链管理系统',
        evidenceUrl: 'https://example.com/evidence/WK202606050006_sync.pdf',
        operatorId: reviewer.id,
        operatorName: reviewer.name,
        inspectionOrderId: saved.id,
      }),
    ];
    await recordRepo.save(records);

    const atts = [
      attRepo.create({
        fileName: '温度记录_20260605.jpg',
        fileType: 'image/jpeg',
        fileUrl: 'https://example.com/evidence/WK202606050006_temp.jpg',
        sourceModule: SourceModule.TEMPERATURE_INSPECTION,
        uploadedBy: registrar.name,
        inspectionOrderId: saved.id,
      }),
      attRepo.create({
        fileName: '归档同步凭证.pdf',
        fileType: 'application/pdf',
        fileUrl: 'https://example.com/evidence/WK202606050006_sync.pdf',
        sourceModule: SourceModule.INSPECTION_REGISTRATION,
        uploadedBy: reviewer.name,
        inspectionOrderId: saved.id,
      }),
    ];
    await attRepo.save(atts);

    const notes = [
      noteRepo.create({
        content: '[温控巡检单登记] 张登记发起巡检单',
        operatorId: registrar.id,
        operatorName: registrar.name,
        noteType: 'system',
        inspectionOrderId: saved.id,
      }),
      noteRepo.create({
        content: '[温度巡检] 李主管审核通过：三方数据匹配完整，温度正常',
        operatorId: auditor.id,
        operatorName: auditor.name,
        noteType: 'approval',
        inspectionOrderId: saved.id,
      }),
      noteRepo.create({
        content: '[温控巡检单登记] 王经理复核归档同步完成，巡检单闭环',
        operatorId: reviewer.id,
        operatorName: reviewer.name,
        noteType: 'sync',
        inspectionOrderId: saved.id,
      }),
    ];
    await noteRepo.save(notes);

    createdRecords.push({ order: saved, records, atts, notes });
    console.log('✅ [完整闭环参考] WK202606050006 已同步 已创建 (包含完整处理链+审计备注)');
  }

  // ============================================================
  // 场景 7: 【可补正】退回补正 - 有补正说明，证据待补充
  // 用途：registrar登录后"我的队列-待处理"可见，可提交补正
  // ============================================================
  {
    const due = addDays(today, 1);
    const order = orderRepo.create({
      orderNo: 'WK202606180007',
      status: InspectionStatus.NEEDS_CORRECTION,
      inspectionDate: '2026-06-18',
      warehouseName: '冷链B仓',
      temperatureZone: '冷藏区(2-8℃)',
      targetTemperature: 5,
      actualTemperature: 6.2,
      abnormalReason: '冷藏区温度短暂偏高',
      warningLevel: WarningLevel.NEAR_DUE,
      dueDate: due,
      responsiblePerson: registrar.name,
      correctionNote: '温度读数证据缺失，请补充上传温度记录仪截图；同时偏差处置模块说明未填写，请补充异常原因详情。',
      hasEvidence: false,
      temperatureInspectionMatched: true,
      deviationHandlingMatched: false,
      registrationMatched: true,
      hasStatusConflict: true,
      createdBy: registrar,
      createdById: registrar.id,
    });
    const saved = await orderRepo.save(order);

    const records = [
      recordRepo.create({
        sourceModule: SourceModule.INSPECTION_REGISTRATION,
        fromStatus: InspectionStatus.PENDING_REVIEW,
        toStatus: InspectionStatus.PENDING_REVIEW,
        remark: '温控巡检单登记完成，等待审核',
        operatorId: registrar.id,
        operatorName: registrar.name,
        inspectionOrderId: saved.id,
      }),
      recordRepo.create({
        sourceModule: SourceModule.TEMPERATURE_INSPECTION,
        fromStatus: InspectionStatus.PENDING_REVIEW,
        toStatus: InspectionStatus.NEEDS_CORRECTION,
        remark: '退回补正：温度读数证据缺失，偏差处置说明不完整',
        operatorId: auditor.id,
        operatorName: auditor.name,
        inspectionOrderId: saved.id,
      }),
    ];
    await recordRepo.save(records);

    const notes = [
      noteRepo.create({
        content: '[温控巡检单登记] 张登记发起巡检单',
        operatorId: registrar.id,
        operatorName: registrar.name,
        noteType: 'system',
        inspectionOrderId: saved.id,
      }),
      noteRepo.create({
        content: '[温度巡检] 李主管退回补正：温度读数证据缺失，请补充上传温度记录仪截图；同时偏差处置模块说明未填写，请补充异常原因详情。',
        operatorId: auditor.id,
        operatorName: auditor.name,
        noteType: 'correction',
        inspectionOrderId: saved.id,
      }),
    ];
    await noteRepo.save(notes);

    createdRecords.push({ order: saved, records, atts: [], notes });
    console.log('🔧 [可补正] WK202606180007 退回补正 已创建 (registrar在"我的队列-待处理"可见，可提交补正)');
  }

  // ============================================================
  // 场景 8: 【可发起参考】另一个退回补正 - 不同仓库，多种场景
  // ============================================================
  {
    const due = addDays(today, 4);
    const order = orderRepo.create({
      orderNo: 'WK202606170008',
      status: InspectionStatus.NEEDS_CORRECTION,
      inspectionDate: '2026-06-17',
      warehouseName: '冷链A仓',
      temperatureZone: '冷冻区(-18℃以下)',
      targetTemperature: -20,
      actualTemperature: -17.5,
      abnormalReason: '冷冻区除霜期间温度波动',
      warningLevel: WarningLevel.NORMAL,
      dueDate: due,
      responsiblePerson: registrar.name,
      correctionNote: '冷冻区实际温度 -17.5℃ 高于目标 -20℃，请补充说明除霜作业记录及温度恢复证据，并标记偏差处置模块。',
      hasEvidence: true,
      temperatureInspectionMatched: true,
      deviationHandlingMatched: false,
      registrationMatched: true,
      hasStatusConflict: true,
      createdBy: registrar,
      createdById: registrar.id,
    });
    const saved = await orderRepo.save(order);

    const records = [
      recordRepo.create({
        sourceModule: SourceModule.TEMPERATURE_INSPECTION,
        fromStatus: InspectionStatus.PENDING_REVIEW,
        toStatus: InspectionStatus.PENDING_REVIEW,
        remark: '温度巡检：除霜期间温度 -17.5℃，偏高',
        abnormalReason: '冷冻区除霜作业导致短暂温度波动',
        evidenceUrl: 'https://example.com/evidence/WK202606170008_temp.jpg',
        operatorId: registrar.id,
        operatorName: registrar.name,
        inspectionOrderId: saved.id,
      }),
      recordRepo.create({
        sourceModule: SourceModule.DEVIATION_HANDLING,
        fromStatus: InspectionStatus.PENDING_REVIEW,
        toStatus: InspectionStatus.NEEDS_CORRECTION,
        remark: '退回补正：需补充除霜作业记录，偏差处置模块未完成核对',
        operatorId: auditor.id,
        operatorName: auditor.name,
        inspectionOrderId: saved.id,
      }),
    ];
    await recordRepo.save(records);

    const atts = [
      attRepo.create({
        fileName: '除霜温度记录.jpg',
        fileType: 'image/jpeg',
        fileUrl: 'https://example.com/evidence/WK202606170008_temp.jpg',
        sourceModule: SourceModule.TEMPERATURE_INSPECTION,
        uploadedBy: registrar.name,
        inspectionOrderId: saved.id,
      }),
    ];
    await attRepo.save(atts);

    const notes = [
      noteRepo.create({
        content: '[偏差处置] 李主管退回补正：需补充除霜作业记录，偏差处置模块未完成核对',
        operatorId: auditor.id,
        operatorName: auditor.name,
        noteType: 'correction',
        inspectionOrderId: saved.id,
      }),
    ];
    await noteRepo.save(notes);

    createdRecords.push({ order: saved, records, atts, notes });
    console.log('🔧 [可补正] WK202606170008 退回补正-除霜场景 已创建');
  }

  console.log('\n========================================');
  console.log(`🎉 Seed 完成！共创建：`);
  console.log(`   👤 用户：3 个 (registrar/auditor/reviewer)`);
  console.log(`   📋 巡检单：${createdRecords.length} 张`);
  console.log(`\n各岗位登录后可执行操作：`);
  console.log(`   🔐 registrar / 123456 (温控巡检登记员-仓管员)`);
  console.log(`      • 「新建巡检单」Tab: 发起新巡检单`);
  console.log(`      • 「我的队列-待处理」: WK202606180007、WK202606170008 → 提交补正`);
  console.log(`      • 「我的队列-处理中」: WK202606150001~0003 → 查看详情`);
  console.log(`   🔐 auditor / 123456 (温控巡检审核主管-温控主管)`);
  console.log(`      • 「我的队列-待处理」: WK202606150001~0003 → 审核通过 / 退回补正`);
  console.log(`      • 「我的队列-处理中」: WK202606180007、WK202606170008 (退回补正中)`);
  console.log(`      • 「我的队列-已完成」: WK202606100004~0005 (已审核通过)`);
  console.log(`   🔐 reviewer / 123456 (冷链物流仓复核负责人-仓储经理)`);
  console.log(`      • 「我的队列-待处理」: WK202606100004~0005 → 复核归档同步`);
  console.log(`      • 「我的队列-已完成」: WK202606050006 (已同步归档)`);
  console.log('========================================\n');

  await dataSource.destroy();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});

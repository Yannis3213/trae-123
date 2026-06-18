import 'reflect-metadata';
import { DataSource } from 'typeorm';
import * as bcrypt from 'bcrypt';
import * as path from 'path';
import * as fs from 'fs';
import { UserRole } from '../common/enums/role.enum';
import {
  ActionType,
  ApplicationStatus,
  AttachmentRequiredType,
  ImportRecordStatus,
  ExceptionType,
  AuditType,
} from '../common/enums/application.enum';
import { User } from '../modules/user/user.entity';
import { SlaughterApplication } from '../modules/application/application.entity';
import { ApplicationAttachment } from '../modules/application/attachment.entity';
import { ApplicationLog } from '../modules/application/log.entity';
import { ImportBatch, ImportRecord, AuditLog } from '../modules/import/import.entity';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dataSource = new DataSource({
  type: 'better-sqlite3',
  database: path.join(dataDir, 'livestock.db'),
  entities: [User, SlaughterApplication, ApplicationAttachment, ApplicationLog, ImportBatch, ImportRecord, AuditLog],
  synchronize: true,
  logging: true,
});

async function bootstrap() {
  await dataSource.initialize();
  console.log('✅ 数据库连接成功');

  const userRepo = dataSource.getRepository(User);
  const appRepo = dataSource.getRepository(SlaughterApplication);
  const attRepo = dataSource.getRepository(ApplicationAttachment);
  const logRepo = dataSource.getRepository(ApplicationLog);
  const batchRepo = dataSource.getRepository(ImportBatch);
  const recordRepo = dataSource.getRepository(ImportRecord);
  const auditRepo = dataSource.getRepository(AuditLog);

  const existingUsers = await userRepo.count();
  if (existingUsers === 0) {
    console.log('🔄 初始化演示账号...');
    const saltRounds = 10;
    const users: Partial<User>[] = [
      {
        username: 'feeder',
        password: await bcrypt.hash('feeder123', saltRounds),
        realName: '张饲养',
        role: UserRole.FEEDER,
        isActive: true,
      },
      {
        username: 'vet',
        password: await bcrypt.hash('vet123', saltRounds),
        realName: '李兽医',
        role: UserRole.VET_SUPERVISOR,
        isActive: true,
      },
      {
        username: 'manager',
        password: await bcrypt.hash('manager123', saltRounds),
        realName: '王场长',
        role: UserRole.FARM_MANAGER,
        isActive: true,
      },
    ];
    const savedUsers = await userRepo.save(users);
    console.log('✅ 演示账号创建完成:', savedUsers.map((u) => `${u.username}/${u.realName}`));

    const feeder = savedUsers.find((u) => u.role === UserRole.FEEDER)!;
    const vet = savedUsers.find((u) => u.role === UserRole.VET_SUPERVISOR)!;
    const manager = savedUsers.find((u) => u.role === UserRole.FARM_MANAGER)!;

    console.log('🔄 初始化演示出栏申请单...');
    const now = new Date();
    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const dayBefore = new Date(now.getTime() - 48 * 60 * 60 * 1000);
    const overdueDate = new Date(now.getTime() - 72 * 60 * 60 * 1000);

    const demoApps: Partial<SlaughterApplication>[] = [
      {
        applicationNo: 'CL20240001',
        farmName: '第一养殖场',
        livestockType: '生猪',
        quantity: 100,
        totalWeight: 12500,
        barnNo: 'A栋-01',
        batchNo: 'PZ202401',
        plannedDate: '2024-06-25',
        remark: '正常出栏批次',
        status: ApplicationStatus.IMPORTED,
        createdBy: feeder.id,
        correctionCount: 0,
        deadline: new Date(now.getTime() + 24 * 60 * 60 * 1000),
      },
      {
        applicationNo: 'CL20240002',
        farmName: '第一养殖场',
        livestockType: '生猪',
        quantity: 80,
        totalWeight: 9600,
        barnNo: 'A栋-02',
        batchNo: 'PZ202402',
        plannedDate: '2024-06-25',
        remark: '',
        status: ApplicationStatus.PENDING_CORRECTION,
        exceptionReason: '缺少养殖场健康证明，请补充上传',
        hasException: true,
        createdBy: feeder.id,
        correctionCount: 1,
        deadline: new Date(now.getTime() + 12 * 60 * 60 * 1000),
      },
      {
        applicationNo: 'CL20240003',
        farmName: '第二养殖场',
        livestockType: '肉牛',
        quantity: 30,
        totalWeight: 18000,
        barnNo: 'B栋-05',
        batchNo: 'NZ202405',
        plannedDate: '2024-06-26',
        remark: '已提交饲养员核验',
        status: ApplicationStatus.FEEDER_SUBMITTED,
        currentHandler: vet.realName,
        createdBy: feeder.id,
        updatedBy: feeder.id,
        correctionCount: 0,
        deadline: new Date(now.getTime() + 36 * 60 * 60 * 1000),
      },
      {
        applicationNo: 'CL20240004',
        farmName: '第二养殖场',
        livestockType: '肉牛',
        quantity: 25,
        totalWeight: 15000,
        barnNo: 'B栋-06',
        batchNo: 'NZ202406',
        plannedDate: '2024-06-24',
        remark: '兽医正在核验检疫材料',
        status: ApplicationStatus.VET_REVIEWING,
        currentHandler: vet.realName,
        createdBy: feeder.id,
        updatedBy: vet.id,
        correctionCount: 0,
        deadline: new Date(now.getTime() + 6 * 60 * 60 * 1000),
      },
      {
        applicationNo: 'CL20240005',
        farmName: '第一养殖场',
        livestockType: '生猪',
        quantity: 120,
        totalWeight: 14400,
        barnNo: 'A栋-03',
        batchNo: 'PZ202403',
        plannedDate: '2024-06-23',
        remark: '检疫通过，待场长复核销售确认',
        status: ApplicationStatus.VET_QUARANTINE_PASS,
        currentHandler: manager.realName,
        createdBy: feeder.id,
        updatedBy: vet.id,
        correctionCount: 0,
        deadline: new Date(now.getTime() + 48 * 60 * 60 * 1000),
      },
      {
        applicationNo: 'CL20240006',
        farmName: '第三养殖场',
        livestockType: '肉羊',
        quantity: 200,
        totalWeight: 9000,
        barnNo: 'C栋-01',
        batchNo: 'YZ202401',
        plannedDate: '2024-06-22',
        remark: '',
        status: ApplicationStatus.VET_RETURNED,
        rejectReason: '检疫检测出异常指标，请重新送检或调整出栏数量',
        createdBy: feeder.id,
        updatedBy: vet.id,
        correctionCount: 2,
        deadline: new Date(now.getTime() + 24 * 60 * 60 * 1000),
      },
      {
        applicationNo: 'CL20240007',
        farmName: '第三养殖场',
        livestockType: '肉羊',
        quantity: 150,
        totalWeight: 6750,
        barnNo: 'C栋-02',
        batchNo: 'YZ202402',
        plannedDate: '2024-06-21',
        remark: '',
        status: ApplicationStatus.OVERDUE,
        isOverdue: true,
        exceptionReason: '逾期未处理，超过办理时限48小时',
        hasException: true,
        createdBy: feeder.id,
        updatedBy: feeder.id,
        correctionCount: 0,
        deadline: overdueDate,
      },
      {
        applicationNo: 'CL20240008',
        farmName: '第一养殖场',
        livestockType: '生猪',
        quantity: 90,
        totalWeight: 10800,
        barnNo: 'A栋-04',
        batchNo: 'PZ202404',
        plannedDate: '2024-06-20',
        remark: '销售确认，待出库交接',
        status: ApplicationStatus.MANAGER_REVIEWING,
        currentHandler: manager.realName,
        createdBy: feeder.id,
        updatedBy: manager.id,
        correctionCount: 0,
        deadline: new Date(now.getTime() + 18 * 60 * 60 * 1000),
      },
      {
        applicationNo: 'CL20240009',
        farmName: '第一养殖场',
        livestockType: '生猪',
        quantity: 110,
        totalWeight: 13200,
        barnNo: 'A栋-05',
        batchNo: 'PZ202405',
        plannedDate: '2024-06-19',
        remark: '销售确认完成',
        status: ApplicationStatus.MANAGER_SALES_CONFIRMED,
        currentHandler: manager.realName,
        createdBy: feeder.id,
        updatedBy: manager.id,
        correctionCount: 0,
        deadline: new Date(now.getTime() + 36 * 60 * 60 * 1000),
      },
      {
        applicationNo: 'CL20240010',
        farmName: '第二养殖场',
        livestockType: '肉牛',
        quantity: 40,
        totalWeight: 24000,
        barnNo: 'B栋-01',
        batchNo: 'NZ202401',
        plannedDate: '2024-06-15',
        remark: '全部流程完成',
        status: ApplicationStatus.COMPLETED,
        createdBy: feeder.id,
        updatedBy: manager.id,
        correctionCount: 0,
      },
      {
        applicationNo: 'CL20240011',
        farmName: '第三养殖场',
        livestockType: '肉羊',
        quantity: 180,
        totalWeight: 8100,
        barnNo: 'C栋-03',
        batchNo: 'YZ202403',
        plannedDate: '2024-06-18',
        remark: '',
        status: ApplicationStatus.MANAGER_RETURNED,
        rejectReason: '销售合同条款不清晰，请补充合同附件和出库单',
        createdBy: feeder.id,
        updatedBy: manager.id,
        correctionCount: 1,
        deadline: new Date(now.getTime() + 24 * 60 * 60 * 1000),
      },
    ];

    const savedApps = await appRepo.save(demoApps);
    console.log(`✅ 初始化 ${savedApps.length} 条出栏申请单`);

    console.log('🔄 初始化示例附件...');
    const app4 = savedApps.find((a) => a.applicationNo === 'CL20240004')!;
    const app5 = savedApps.find((a) => a.applicationNo === 'CL20240005')!;
    const app8 = savedApps.find((a) => a.applicationNo === 'CL20240008')!;
    const app9 = savedApps.find((a) => a.applicationNo === 'CL20240009')!;
    const app10 = savedApps.find((a) => a.applicationNo === 'CL20240010')!;

    const attachments: Partial<ApplicationAttachment>[] = [
      { applicationId: app4.id, attachmentType: AttachmentRequiredType.FEEDER_LIVESTOCK_RECORD, fileName: '养殖记录-CL20240004.pdf', filePath: '/uploads/attachments/CL20240004_record.pdf', fileSize: 234567, uploadedBy: feeder.id },
      { applicationId: app4.id, attachmentType: AttachmentRequiredType.FEEDER_HEALTH_CERT, fileName: '健康证明-CL20240004.jpg', filePath: '/uploads/attachments/CL20240004_health.jpg', fileSize: 567890, uploadedBy: feeder.id },
      { applicationId: app5.id, attachmentType: AttachmentRequiredType.FEEDER_LIVESTOCK_RECORD, fileName: '养殖记录-CL20240005.pdf', filePath: '/uploads/attachments/CL20240005_record.pdf', fileSize: 245678, uploadedBy: feeder.id },
      { applicationId: app5.id, attachmentType: AttachmentRequiredType.FEEDER_HEALTH_CERT, fileName: '健康证明-CL20240005.jpg', filePath: '/uploads/attachments/CL20240005_health.jpg', fileSize: 556789, uploadedBy: feeder.id },
      { applicationId: app5.id, attachmentType: AttachmentRequiredType.VET_QUARANTINE_REPORT, fileName: '检疫报告-CL20240005.pdf', filePath: '/uploads/attachments/CL20240005_quarantine.pdf', fileSize: 789012, uploadedBy: vet.id },
      { applicationId: app5.id, attachmentType: AttachmentRequiredType.VET_INSPECTION_PHOTO, fileName: '现场照片-CL20240005.zip', filePath: '/uploads/attachments/CL20240005_photos.zip', fileSize: 1234567, uploadedBy: vet.id },
      { applicationId: app8.id, attachmentType: AttachmentRequiredType.FEEDER_LIVESTOCK_RECORD, fileName: '养殖记录-CL20240008.pdf', filePath: '/uploads/attachments/CL20240008_record.pdf', fileSize: 223456, uploadedBy: feeder.id },
      { applicationId: app8.id, attachmentType: AttachmentRequiredType.FEEDER_HEALTH_CERT, fileName: '健康证明-CL20240008.jpg', filePath: '/uploads/attachments/CL20240008_health.jpg', fileSize: 545678, uploadedBy: feeder.id },
      { applicationId: app8.id, attachmentType: AttachmentRequiredType.VET_QUARANTINE_REPORT, fileName: '检疫报告-CL20240008.pdf', filePath: '/uploads/attachments/CL20240008_quarantine.pdf', fileSize: 778901, uploadedBy: vet.id },
      { applicationId: app8.id, attachmentType: AttachmentRequiredType.VET_INSPECTION_PHOTO, fileName: '现场照片-CL20240008.zip', filePath: '/uploads/attachments/CL20240008_photos.zip', fileSize: 1123456, uploadedBy: vet.id },
      { applicationId: app9.id, attachmentType: AttachmentRequiredType.FEEDER_LIVESTOCK_RECORD, fileName: '养殖记录-CL20240009.pdf', filePath: '/uploads/attachments/CL20240009_record.pdf', fileSize: 256789, uploadedBy: feeder.id },
      { applicationId: app9.id, attachmentType: AttachmentRequiredType.FEEDER_HEALTH_CERT, fileName: '健康证明-CL20240009.jpg', filePath: '/uploads/attachments/CL20240009_health.jpg', fileSize: 589012, uploadedBy: feeder.id },
      { applicationId: app9.id, attachmentType: AttachmentRequiredType.VET_QUARANTINE_REPORT, fileName: '检疫报告-CL20240009.pdf', filePath: '/uploads/attachments/CL20240009_quarantine.pdf', fileSize: 801234, uploadedBy: vet.id },
      { applicationId: app9.id, attachmentType: AttachmentRequiredType.VET_INSPECTION_PHOTO, fileName: '现场照片-CL20240009.zip', filePath: '/uploads/attachments/CL20240009_photos.zip', fileSize: 1345678, uploadedBy: vet.id },
      { applicationId: app9.id, attachmentType: AttachmentRequiredType.MANAGER_SALES_CONTRACT, fileName: '销售合同-CL20240009.pdf', filePath: '/uploads/attachments/CL20240009_contract.pdf', fileSize: 456789, uploadedBy: manager.id },
      { applicationId: app10.id, attachmentType: AttachmentRequiredType.FEEDER_LIVESTOCK_RECORD, fileName: '养殖记录-CL20240010.pdf', filePath: '/uploads/attachments/CL20240010_record.pdf', fileSize: 234567, uploadedBy: feeder.id },
      { applicationId: app10.id, attachmentType: AttachmentRequiredType.FEEDER_HEALTH_CERT, fileName: '健康证明-CL20240010.jpg', filePath: '/uploads/attachments/CL20240010_health.jpg', fileSize: 567890, uploadedBy: feeder.id },
      { applicationId: app10.id, attachmentType: AttachmentRequiredType.VET_QUARANTINE_REPORT, fileName: '检疫报告-CL20240010.pdf', filePath: '/uploads/attachments/CL20240010_quarantine.pdf', fileSize: 789012, uploadedBy: vet.id },
      { applicationId: app10.id, attachmentType: AttachmentRequiredType.VET_INSPECTION_PHOTO, fileName: '现场照片-CL20240010.zip', filePath: '/uploads/attachments/CL20240010_photos.zip', fileSize: 1234567, uploadedBy: vet.id },
      { applicationId: app10.id, attachmentType: AttachmentRequiredType.MANAGER_SALES_CONTRACT, fileName: '销售合同-CL20240010.pdf', filePath: '/uploads/attachments/CL20240010_contract.pdf', fileSize: 456789, uploadedBy: manager.id },
      { applicationId: app10.id, attachmentType: AttachmentRequiredType.MANAGER_DELIVERY_ORDER, fileName: '出库单-CL20240010.pdf', filePath: '/uploads/attachments/CL20240010_delivery.pdf', fileSize: 234567, uploadedBy: manager.id },
    ];
    await attRepo.save(attachments);
    console.log(`✅ 初始化 ${attachments.length} 条附件记录`);

    console.log('🔄 初始化演示批量导入批次...');
    const demoBatch: Partial<ImportBatch> = {
      batchNo: 'IMP20240601001',
      fileName: '出栏申请单导入模板_20240601.xlsx',
      totalCount: 12,
      successCount: 10,
      failedCount: 2,
      status: ImportRecordStatus.PARTIAL,
      importedBy: feeder.id,
      importedByName: feeder.realName,
      remark: '6月第一批出栏申请单导入，2条因缺少必填字段失败',
    };
    const savedBatch = await batchRepo.save(demoBatch);

    const demoRecords: Partial<ImportRecord>[] = [
      { batchId: savedBatch.id, rowIndex: 1, applicationNo: 'CL20240001', isSuccess: true, generatedApplicationId: savedApps.find(a=>a.applicationNo==='CL20240001')?.id, rowData: { farmName: '第一养殖场', livestockType: '生猪', quantity: 100 } },
      { batchId: savedBatch.id, rowIndex: 2, applicationNo: 'CL20240002', isSuccess: true, generatedApplicationId: savedApps.find(a=>a.applicationNo==='CL20240002')?.id, rowData: { farmName: '第一养殖场', livestockType: '生猪', quantity: 80 } },
      { batchId: savedBatch.id, rowIndex: 3, applicationNo: '', isSuccess: false, errorMessage: '缺少必填字段: applicationNo (申请单号)', rowData: { farmName: '第二养殖场', livestockType: '肉牛' } },
      { batchId: savedBatch.id, rowIndex: 4, applicationNo: 'CL20240003', isSuccess: true, generatedApplicationId: savedApps.find(a=>a.applicationNo==='CL20240003')?.id, rowData: { farmName: '第二养殖场', livestockType: '肉牛', quantity: 30 } },
      { batchId: savedBatch.id, rowIndex: 5, applicationNo: 'CL20240004', isSuccess: true, generatedApplicationId: savedApps.find(a=>a.applicationNo==='CL20240004')?.id, rowData: { farmName: '第二养殖场', livestockType: '肉牛', quantity: 25 } },
      { batchId: savedBatch.id, rowIndex: 6, applicationNo: 'CL20240005', isSuccess: true, generatedApplicationId: savedApps.find(a=>a.applicationNo==='CL20240005')?.id, rowData: { farmName: '第一养殖场', livestockType: '生猪', quantity: 120 } },
      { batchId: savedBatch.id, rowIndex: 7, applicationNo: 'CL20240006', isSuccess: true, generatedApplicationId: savedApps.find(a=>a.applicationNo==='CL20240006')?.id, rowData: { farmName: '第三养殖场', livestockType: '肉羊', quantity: 200 } },
      { batchId: savedBatch.id, rowIndex: 8, applicationNo: 'INVALID_NUM', isSuccess: false, errorMessage: '字段数量 (quantity) 必须为正整数，且不超过500，当前值: -5', rowData: { farmName: '第一养殖场', livestockType: '生猪', quantity: -5 } },
      { batchId: savedBatch.id, rowIndex: 9, applicationNo: 'CL20240007', isSuccess: true, generatedApplicationId: savedApps.find(a=>a.applicationNo==='CL20240007')?.id, rowData: { farmName: '第三养殖场', livestockType: '肉羊', quantity: 150 } },
      { batchId: savedBatch.id, rowIndex: 10, applicationNo: 'CL20240008', isSuccess: true, generatedApplicationId: savedApps.find(a=>a.applicationNo==='CL20240008')?.id, rowData: { farmName: '第一养殖场', livestockType: '生猪', quantity: 90 } },
      { batchId: savedBatch.id, rowIndex: 11, applicationNo: 'CL20240009', isSuccess: true, generatedApplicationId: savedApps.find(a=>a.applicationNo==='CL20240009')?.id, rowData: { farmName: '第一养殖场', livestockType: '生猪', quantity: 110 } },
      { batchId: savedBatch.id, rowIndex: 12, applicationNo: 'CL20240010', isSuccess: true, generatedApplicationId: savedApps.find(a=>a.applicationNo==='CL20240010')?.id, rowData: { farmName: '第二养殖场', livestockType: '肉牛', quantity: 40 } },
    ];
    await recordRepo.save(demoRecords);
    console.log('✅ 初始化演示导入批次完成');

    console.log('🔄 初始化操作日志样例...');
    const app1 = savedApps.find((a) => a.applicationNo === 'CL20240001')!;
    const app2 = savedApps.find((a) => a.applicationNo === 'CL20240002')!;
    const app3 = savedApps.find((a) => a.applicationNo === 'CL20240003')!;
    const app6 = savedApps.find((a) => a.applicationNo === 'CL20240006')!;
    const app7 = savedApps.find((a) => a.applicationNo === 'CL20240007')!;
    const app11 = savedApps.find((a) => a.applicationNo === 'CL20240011')!;

    const demoLogs: Partial<ApplicationLog>[] = [
      // === CL20240001: 已导入（正常，待饲养员提交） ===
      { applicationId: app1.id, actionType: ActionType.IMPORT, fromStatus: null, toStatus: ApplicationStatus.IMPORTED, operatorRole: UserRole.FEEDER, operatorId: feeder.id, operatorName: feeder.realName, remark: '通过批量导入创建申请单', createdAt: dayBefore },

      // === CL20240002: 待补正（缺附件异常 → 补正尝试失败） ===
      { applicationId: app2.id, actionType: ActionType.IMPORT, fromStatus: null, toStatus: ApplicationStatus.PENDING_CORRECTION, operatorRole: UserRole.FEEDER, operatorId: feeder.id, operatorName: feeder.realName, remark: '批量导入（待补正）', exceptionDetail: '[ATTACHMENT_MISSING] 缺少必填字段: 场名为空', createdAt: dayBefore },
      { applicationId: app2.id, actionType: ActionType.FEEDER_SUBMIT, fromStatus: ApplicationStatus.PENDING_CORRECTION, toStatus: null, operatorRole: UserRole.FEEDER, operatorId: feeder.id, operatorName: feeder.realName, remark: '饲养员尝试提交但缺少健康证明附件', exceptionDetail: '[ATTACHMENT_MISSING] 缺少必填附件: 健康证明', createdAt: new Date(dayBefore.getTime() + 6 * 60 * 60 * 1000) },

      // === CL20240003: 饲养员已提交（正常流转中） ===
      { applicationId: app3.id, actionType: ActionType.IMPORT, fromStatus: null, toStatus: ApplicationStatus.IMPORTED, operatorRole: UserRole.FEEDER, operatorId: feeder.id, operatorName: feeder.realName, remark: '通过批量导入创建申请单', createdAt: dayBefore },
      { applicationId: app3.id, actionType: ActionType.FEEDER_SUBMIT, fromStatus: ApplicationStatus.IMPORTED, toStatus: ApplicationStatus.FEEDER_SUBMITTED, operatorRole: UserRole.FEEDER, operatorId: feeder.id, operatorName: feeder.realName, remark: '补正第1次并提交', createdAt: yesterday },

      // === CL20240004: 兽医复核中（完整流转链路） ===
      { applicationId: app4.id, actionType: ActionType.IMPORT, fromStatus: null, toStatus: ApplicationStatus.IMPORTED, operatorRole: UserRole.FEEDER, operatorId: feeder.id, operatorName: feeder.realName, remark: '通过批量导入创建申请单', createdAt: dayBefore },
      { applicationId: app4.id, actionType: ActionType.FEEDER_SUBMIT, fromStatus: ApplicationStatus.IMPORTED, toStatus: ApplicationStatus.FEEDER_SUBMITTED, operatorRole: UserRole.FEEDER, operatorId: feeder.id, operatorName: feeder.realName, remark: '补正第1次并提交', createdAt: dayBefore },
      { applicationId: app4.id, actionType: ActionType.VET_PICKUP, fromStatus: ApplicationStatus.FEEDER_SUBMITTED, toStatus: ApplicationStatus.VET_REVIEWING, operatorRole: UserRole.VET_SUPERVISOR, operatorId: vet.id, operatorName: vet.realName, remark: '兽医主管领取任务', createdAt: yesterday },

      // === CL20240005: 检疫通过（待场长领取） ===
      { applicationId: app5.id, actionType: ActionType.IMPORT, fromStatus: null, toStatus: ApplicationStatus.IMPORTED, operatorRole: UserRole.FEEDER, operatorId: feeder.id, operatorName: feeder.realName, remark: '通过批量导入创建申请单', createdAt: dayBefore },
      { applicationId: app5.id, actionType: ActionType.FEEDER_SUBMIT, fromStatus: ApplicationStatus.IMPORTED, toStatus: ApplicationStatus.FEEDER_SUBMITTED, operatorRole: UserRole.FEEDER, operatorId: feeder.id, operatorName: feeder.realName, remark: '补正第1次并提交', createdAt: dayBefore },
      { applicationId: app5.id, actionType: ActionType.VET_PICKUP, fromStatus: ApplicationStatus.FEEDER_SUBMITTED, toStatus: ApplicationStatus.VET_REVIEWING, operatorRole: UserRole.VET_SUPERVISOR, operatorId: vet.id, operatorName: vet.realName, remark: '兽医主管领取任务', createdAt: yesterday },
      { applicationId: app5.id, actionType: ActionType.VET_QUARANTINE_PASS, fromStatus: ApplicationStatus.VET_REVIEWING, toStatus: ApplicationStatus.VET_QUARANTINE_PASS, operatorRole: UserRole.VET_SUPERVISOR, operatorId: vet.id, operatorName: vet.realName, remark: '检疫检测通过，上传检疫报告和现场照片', createdAt: yesterday },

      // === CL20240006: 兽医退回（第2次退回，2次补正） ===
      { applicationId: app6.id, actionType: ActionType.IMPORT, fromStatus: null, toStatus: ApplicationStatus.IMPORTED, operatorRole: UserRole.FEEDER, operatorId: feeder.id, operatorName: feeder.realName, remark: '通过批量导入创建申请单', createdAt: dayBefore },
      { applicationId: app6.id, actionType: ActionType.FEEDER_SUBMIT, fromStatus: ApplicationStatus.IMPORTED, toStatus: ApplicationStatus.FEEDER_SUBMITTED, operatorRole: UserRole.FEEDER, operatorId: feeder.id, operatorName: feeder.realName, remark: '补正第1次并提交', createdAt: dayBefore },
      { applicationId: app6.id, actionType: ActionType.VET_PICKUP, fromStatus: ApplicationStatus.FEEDER_SUBMITTED, toStatus: ApplicationStatus.VET_REVIEWING, operatorRole: UserRole.VET_SUPERVISOR, operatorId: vet.id, operatorName: vet.realName, remark: '兽医主管领取任务', createdAt: dayBefore },
      { applicationId: app6.id, actionType: ActionType.VET_RETURN, fromStatus: ApplicationStatus.VET_REVIEWING, toStatus: ApplicationStatus.VET_RETURNED, operatorRole: UserRole.VET_SUPERVISOR, operatorId: vet.id, operatorName: vet.realName, remark: '兽医退回: 检疫检测出异常指标，需重新送检', exceptionDetail: '[RETURN] 检疫检测出异常指标，请重新送检或调整出栏数量', createdAt: new Date(dayBefore.getTime() + 10 * 60 * 60 * 1000) },
      { applicationId: app6.id, actionType: ActionType.FEEDER_SUBMIT, fromStatus: ApplicationStatus.VET_RETURNED, toStatus: ApplicationStatus.FEEDER_SUBMITTED, operatorRole: UserRole.FEEDER, operatorId: feeder.id, operatorName: feeder.realName, remark: '补正第2次并提交', createdAt: yesterday },
      { applicationId: app6.id, actionType: ActionType.VET_PICKUP, fromStatus: ApplicationStatus.FEEDER_SUBMITTED, toStatus: ApplicationStatus.VET_REVIEWING, operatorRole: UserRole.VET_SUPERVISOR, operatorId: vet.id, operatorName: vet.realName, remark: '兽医主管再次领取', createdAt: yesterday },
      { applicationId: app6.id, actionType: ActionType.VET_RETURN, fromStatus: ApplicationStatus.VET_REVIEWING, toStatus: ApplicationStatus.VET_RETURNED, operatorRole: UserRole.VET_SUPERVISOR, operatorId: vet.id, operatorName: vet.realName, remark: '兽医退回: 检疫检测出异常指标，请重新送检或调整出栏数量', exceptionDetail: '[RETURN] 检疫检测出异常指标，请重新送检或调整出栏数量', createdAt: new Date(yesterday.getTime() + 8 * 60 * 60 * 1000) },

      // === CL20240007: 逾期（超期未处理） ===
      { applicationId: app7.id, actionType: ActionType.IMPORT, fromStatus: null, toStatus: ApplicationStatus.IMPORTED, operatorRole: UserRole.FEEDER, operatorId: feeder.id, operatorName: feeder.realName, remark: '通过批量导入创建申请单', createdAt: new Date(now.getTime() - 96 * 60 * 60 * 1000) },
      { applicationId: app7.id, actionType: ActionType.FEEDER_SUBMIT, fromStatus: ApplicationStatus.IMPORTED, toStatus: ApplicationStatus.FEEDER_SUBMITTED, operatorRole: UserRole.FEEDER, operatorId: feeder.id, operatorName: feeder.realName, remark: '补正第1次并提交', createdAt: new Date(now.getTime() - 90 * 60 * 60 * 1000) },
      { applicationId: app7.id, actionType: ActionType.VET_PICKUP, fromStatus: ApplicationStatus.FEEDER_SUBMITTED, toStatus: ApplicationStatus.VET_REVIEWING, operatorRole: UserRole.VET_SUPERVISOR, operatorId: vet.id, operatorName: vet.realName, remark: '兽医主管领取任务', createdAt: new Date(now.getTime() - 80 * 60 * 60 * 1000) },
      { applicationId: app7.id, actionType: ActionType.OVERDUE_MARK, fromStatus: ApplicationStatus.VET_REVIEWING, toStatus: ApplicationStatus.OVERDUE, operatorRole: UserRole.FARM_MANAGER, operatorId: 'system', operatorName: '系统', remark: '逾期未处理，超过办理时限48小时', exceptionDetail: '[OVERDUE] 逾期未处理，超过办理时限48小时', createdAt: overdueDate },

      // === CL20240008: 场长复核中 ===
      { applicationId: app8.id, actionType: ActionType.IMPORT, fromStatus: null, toStatus: ApplicationStatus.IMPORTED, operatorRole: UserRole.FEEDER, operatorId: feeder.id, operatorName: feeder.realName, remark: '通过批量导入创建申请单', createdAt: dayBefore },
      { applicationId: app8.id, actionType: ActionType.FEEDER_SUBMIT, fromStatus: ApplicationStatus.IMPORTED, toStatus: ApplicationStatus.FEEDER_SUBMITTED, operatorRole: UserRole.FEEDER, operatorId: feeder.id, operatorName: feeder.realName, remark: '补正第1次并提交', createdAt: dayBefore },
      { applicationId: app8.id, actionType: ActionType.VET_PICKUP, fromStatus: ApplicationStatus.FEEDER_SUBMITTED, toStatus: ApplicationStatus.VET_REVIEWING, operatorRole: UserRole.VET_SUPERVISOR, operatorId: vet.id, operatorName: vet.realName, remark: '兽医主管领取任务', createdAt: yesterday },
      { applicationId: app8.id, actionType: ActionType.VET_QUARANTINE_PASS, fromStatus: ApplicationStatus.VET_REVIEWING, toStatus: ApplicationStatus.VET_QUARANTINE_PASS, operatorRole: UserRole.VET_SUPERVISOR, operatorId: vet.id, operatorName: vet.realName, remark: '检疫通过', createdAt: yesterday },
      { applicationId: app8.id, actionType: ActionType.MANAGER_PICKUP, fromStatus: ApplicationStatus.VET_QUARANTINE_PASS, toStatus: ApplicationStatus.MANAGER_REVIEWING, operatorRole: UserRole.FARM_MANAGER, operatorId: manager.id, operatorName: manager.realName, remark: '场长领取任务', createdAt: new Date(now.getTime() - 12 * 60 * 60 * 1000) },

      // === CL20240009: 销售确认（待办结） ===
      { applicationId: app9.id, actionType: ActionType.IMPORT, fromStatus: null, toStatus: ApplicationStatus.IMPORTED, operatorRole: UserRole.FEEDER, operatorId: feeder.id, operatorName: feeder.realName, remark: '通过批量导入创建申请单', createdAt: dayBefore },
      { applicationId: app9.id, actionType: ActionType.FEEDER_SUBMIT, fromStatus: ApplicationStatus.IMPORTED, toStatus: ApplicationStatus.FEEDER_SUBMITTED, operatorRole: UserRole.FEEDER, operatorId: feeder.id, operatorName: feeder.realName, remark: '补正第1次并提交', createdAt: dayBefore },
      { applicationId: app9.id, actionType: ActionType.VET_PICKUP, fromStatus: ApplicationStatus.FEEDER_SUBMITTED, toStatus: ApplicationStatus.VET_REVIEWING, operatorRole: UserRole.VET_SUPERVISOR, operatorId: vet.id, operatorName: vet.realName, remark: '兽医主管领取任务', createdAt: yesterday },
      { applicationId: app9.id, actionType: ActionType.VET_QUARANTINE_PASS, fromStatus: ApplicationStatus.VET_REVIEWING, toStatus: ApplicationStatus.VET_QUARANTINE_PASS, operatorRole: UserRole.VET_SUPERVISOR, operatorId: vet.id, operatorName: vet.realName, remark: '检疫通过', createdAt: yesterday },
      { applicationId: app9.id, actionType: ActionType.MANAGER_PICKUP, fromStatus: ApplicationStatus.VET_QUARANTINE_PASS, toStatus: ApplicationStatus.MANAGER_REVIEWING, operatorRole: UserRole.FARM_MANAGER, operatorId: manager.id, operatorName: manager.realName, remark: '场长领取任务', createdAt: new Date(now.getTime() - 10 * 60 * 60 * 1000) },
      { applicationId: app9.id, actionType: ActionType.MANAGER_SALES_CONFIRM, fromStatus: ApplicationStatus.MANAGER_REVIEWING, toStatus: ApplicationStatus.MANAGER_SALES_CONFIRMED, operatorRole: UserRole.FARM_MANAGER, operatorId: manager.id, operatorName: manager.realName, remark: '销售合同确认完成', createdAt: new Date(now.getTime() - 6 * 60 * 60 * 1000) },

      // === CL20240010: 完整办结（全链路7步） ===
      { applicationId: app10.id, actionType: ActionType.IMPORT, fromStatus: null, toStatus: ApplicationStatus.IMPORTED, operatorRole: UserRole.FEEDER, operatorId: feeder.id, operatorName: feeder.realName, remark: '通过批量导入创建申请单', createdAt: dayBefore },
      { applicationId: app10.id, actionType: ActionType.FEEDER_SUBMIT, fromStatus: ApplicationStatus.IMPORTED, toStatus: ApplicationStatus.FEEDER_SUBMITTED, operatorRole: UserRole.FEEDER, operatorId: feeder.id, operatorName: feeder.realName, remark: '饲养员提交材料', createdAt: dayBefore },
      { applicationId: app10.id, actionType: ActionType.VET_PICKUP, fromStatus: ApplicationStatus.FEEDER_SUBMITTED, toStatus: ApplicationStatus.VET_REVIEWING, operatorRole: UserRole.VET_SUPERVISOR, operatorId: vet.id, operatorName: vet.realName, remark: '兽医主管领取任务', createdAt: yesterday },
      { applicationId: app10.id, actionType: ActionType.VET_QUARANTINE_PASS, fromStatus: ApplicationStatus.VET_REVIEWING, toStatus: ApplicationStatus.VET_QUARANTINE_PASS, operatorRole: UserRole.VET_SUPERVISOR, operatorId: vet.id, operatorName: vet.realName, remark: '检疫检测通过，上传检疫报告和现场照片', createdAt: yesterday },
      { applicationId: app10.id, actionType: ActionType.MANAGER_PICKUP, fromStatus: ApplicationStatus.VET_QUARANTINE_PASS, toStatus: ApplicationStatus.MANAGER_REVIEWING, operatorRole: UserRole.FARM_MANAGER, operatorId: manager.id, operatorName: manager.realName, remark: '场长领取任务', createdAt: new Date(yesterday.getTime() + 12 * 60 * 60 * 1000) },
      { applicationId: app10.id, actionType: ActionType.MANAGER_SALES_CONFIRM, fromStatus: ApplicationStatus.MANAGER_REVIEWING, toStatus: ApplicationStatus.MANAGER_SALES_CONFIRMED, operatorRole: UserRole.FARM_MANAGER, operatorId: manager.id, operatorName: manager.realName, remark: '销售合同确认完成', createdAt: new Date(now.getTime() - 6 * 60 * 60 * 1000) },
      { applicationId: app10.id, actionType: ActionType.MANAGER_COMPLETE, fromStatus: ApplicationStatus.MANAGER_SALES_CONFIRMED, toStatus: ApplicationStatus.COMPLETED, operatorRole: UserRole.FARM_MANAGER, operatorId: manager.id, operatorName: manager.realName, remark: '出库交接完成，申请单办结', createdAt: now },

      // === CL20240011: 场长退回 ===
      { applicationId: app11.id, actionType: ActionType.IMPORT, fromStatus: null, toStatus: ApplicationStatus.IMPORTED, operatorRole: UserRole.FEEDER, operatorId: feeder.id, operatorName: feeder.realName, remark: '通过批量导入创建申请单', createdAt: dayBefore },
      { applicationId: app11.id, actionType: ActionType.FEEDER_SUBMIT, fromStatus: ApplicationStatus.IMPORTED, toStatus: ApplicationStatus.FEEDER_SUBMITTED, operatorRole: UserRole.FEEDER, operatorId: feeder.id, operatorName: feeder.realName, remark: '补正第1次并提交', createdAt: dayBefore },
      { applicationId: app11.id, actionType: ActionType.VET_PICKUP, fromStatus: ApplicationStatus.FEEDER_SUBMITTED, toStatus: ApplicationStatus.VET_REVIEWING, operatorRole: UserRole.VET_SUPERVISOR, operatorId: vet.id, operatorName: vet.realName, remark: '兽医主管领取任务', createdAt: yesterday },
      { applicationId: app11.id, actionType: ActionType.VET_QUARANTINE_PASS, fromStatus: ApplicationStatus.VET_REVIEWING, toStatus: ApplicationStatus.VET_QUARANTINE_PASS, operatorRole: UserRole.VET_SUPERVISOR, operatorId: vet.id, operatorName: vet.realName, remark: '检疫通过', createdAt: yesterday },
      { applicationId: app11.id, actionType: ActionType.MANAGER_PICKUP, fromStatus: ApplicationStatus.VET_QUARANTINE_PASS, toStatus: ApplicationStatus.MANAGER_REVIEWING, operatorRole: UserRole.FARM_MANAGER, operatorId: manager.id, operatorName: manager.realName, remark: '场长领取任务', createdAt: new Date(yesterday.getTime() + 4 * 60 * 60 * 1000) },
      { applicationId: app11.id, actionType: ActionType.MANAGER_RETURN, fromStatus: ApplicationStatus.MANAGER_REVIEWING, toStatus: ApplicationStatus.MANAGER_RETURNED, operatorRole: UserRole.FARM_MANAGER, operatorId: manager.id, operatorName: manager.realName, remark: '场长退回: 销售合同条款不清晰，请补充合同附件和出库单', exceptionDetail: '[RETURN] 销售合同条款不清晰，请补充合同附件和出库单', createdAt: new Date(yesterday.getTime() + 8 * 60 * 60 * 1000) },

      // === 并发冲突样例日志 ===
      { applicationId: app4.id, actionType: ActionType.CONFLICT_DETECTED, fromStatus: ApplicationStatus.VET_REVIEWING, toStatus: null, operatorRole: UserRole.VET_SUPERVISOR, operatorId: vet.id, operatorName: vet.realName, remark: '并发冲突检测', exceptionDetail: '[CONFLICT] 数据已被其他用户修改，请刷新后重试 (version mismatch)', createdAt: new Date(yesterday.getTime() + 2 * 60 * 60 * 1000) },
    ];
    await logRepo.save(demoLogs);
    console.log(`✅ 初始化 ${demoLogs.length} 条操作日志`);

    console.log('🔄 初始化审计日志...');
    const demoAudits: Partial<AuditLog>[] = [
      { auditType: AuditType.IMPORT, relatedBatchId: savedBatch.id, actionDetail: `批量导入${savedBatch.fileName}，成功${savedBatch.successCount}条，失败${savedBatch.failedCount}条`, changedData: { total: savedBatch.totalCount, success: savedBatch.successCount, failed: savedBatch.failedCount }, operatorId: feeder.id, operatorName: feeder.realName, operatorRole: UserRole.FEEDER, ipAddress: '192.168.1.100', createdAt: dayBefore },

      // === 状态变更样例：CL20240003 饲养员补正并提交 ===
      { auditType: AuditType.STATUS_CHANGE, relatedId: app3.id, relatedBatchId: savedBatch.id, actionDetail: `申请单 CL20240003 状态变更: IMPORTED → FEEDER_SUBMITTED（饲养员补正提交）`, changedData: { applicationNo: 'CL20240003', fromStatus: 'IMPORTED', toStatus: 'FEEDER_SUBMITTED', actionType: ActionType.FEEDER_SUBMIT, remark: '补正第1次并提交' }, operatorId: feeder.id, operatorName: feeder.realName, operatorRole: UserRole.FEEDER, ipAddress: '192.168.1.100', createdAt: new Date(dayBefore.getTime() + 3 * 60 * 60 * 1000) },

      // === 状态变更样例：CL20240004 兽医领取 ===
      { auditType: AuditType.STATUS_CHANGE, relatedId: app4.id, relatedBatchId: savedBatch.id, actionDetail: `申请单 CL20240004 状态变更: FEEDER_SUBMITTED → VET_REVIEWING（兽医领取）`, changedData: { applicationNo: 'CL20240004', fromStatus: 'FEEDER_SUBMITTED', toStatus: 'VET_REVIEWING', actionType: ActionType.VET_PICKUP, remark: '兽医领取' }, operatorId: vet.id, operatorName: vet.realName, operatorRole: UserRole.VET_SUPERVISOR, ipAddress: '192.168.1.102', createdAt: new Date(dayBefore.getTime() + 4 * 60 * 60 * 1000) },

      // === 状态变更样例：CL20240005 饲养员提交 + 兽医领取 + 检疫通过 ===
      { auditType: AuditType.STATUS_CHANGE, relatedId: app5.id, relatedBatchId: savedBatch.id, actionDetail: `申请单 CL20240005 状态变更: IMPORTED → FEEDER_SUBMITTED（饲养员补正提交）`, changedData: { applicationNo: 'CL20240005', fromStatus: 'IMPORTED', toStatus: 'FEEDER_SUBMITTED', actionType: ActionType.FEEDER_SUBMIT, remark: '补正第1次并提交' }, operatorId: feeder.id, operatorName: feeder.realName, operatorRole: UserRole.FEEDER, ipAddress: '192.168.1.100', createdAt: new Date(dayBefore.getTime() + 3.2 * 60 * 60 * 1000) },
      { auditType: AuditType.STATUS_CHANGE, relatedId: app5.id, relatedBatchId: savedBatch.id, actionDetail: `申请单 CL20240005 状态变更: FEEDER_SUBMITTED → VET_REVIEWING（兽医领取）`, changedData: { applicationNo: 'CL20240005', fromStatus: 'FEEDER_SUBMITTED', toStatus: 'VET_REVIEWING', actionType: ActionType.VET_PICKUP, remark: '兽医领取' }, operatorId: vet.id, operatorName: vet.realName, operatorRole: UserRole.VET_SUPERVISOR, ipAddress: '192.168.1.102', createdAt: new Date(dayBefore.getTime() + 4.5 * 60 * 60 * 1000) },
      { auditType: AuditType.STATUS_CHANGE, relatedId: app5.id, relatedBatchId: savedBatch.id, actionDetail: `申请单 CL20240005 状态变更: VET_REVIEWING → VET_QUARANTINE_PASS（检疫通过）`, changedData: { applicationNo: 'CL20240005', fromStatus: 'VET_REVIEWING', toStatus: 'VET_QUARANTINE_PASS', actionType: ActionType.VET_QUARANTINE_PASS, remark: '检疫通过' }, operatorId: vet.id, operatorName: vet.realName, operatorRole: UserRole.VET_SUPERVISOR, ipAddress: '192.168.1.102', createdAt: new Date(dayBefore.getTime() + 5.5 * 60 * 60 * 1000) },

      // === 状态变更样例：CL20240006 兽医退回 ===
      { auditType: AuditType.STATUS_CHANGE, relatedId: app6.id, relatedBatchId: savedBatch.id, actionDetail: `申请单 CL20240006 状态变更: VET_REVIEWING → VET_RETURNED（兽医退回）`, changedData: { applicationNo: 'CL20240006', fromStatus: 'VET_REVIEWING', toStatus: 'VET_RETURNED', actionType: ActionType.VET_RETURN, remark: '兽医退回: 检疫检测出异常指标，请重新送检或调整出栏数量' }, operatorId: vet.id, operatorName: vet.realName, operatorRole: UserRole.VET_SUPERVISOR, ipAddress: '192.168.1.102', createdAt: new Date(dayBefore.getTime() + 9.5 * 60 * 60 * 1000) },

      // === 状态变更样例：CL20240008 场长领取 ===
      { auditType: AuditType.STATUS_CHANGE, relatedId: app8.id, relatedBatchId: savedBatch.id, actionDetail: `申请单 CL20240008 状态变更: VET_QUARANTINE_PASS → MANAGER_REVIEWING（场长领取）`, changedData: { applicationNo: 'CL20240008', fromStatus: 'VET_QUARANTINE_PASS', toStatus: 'MANAGER_REVIEWING', actionType: ActionType.MANAGER_PICKUP, remark: '场长领取' }, operatorId: manager.id, operatorName: manager.realName, operatorRole: UserRole.FARM_MANAGER, ipAddress: '192.168.1.101', createdAt: new Date(dayBefore.getTime() + 8 * 60 * 60 * 1000) },

      // === 状态变更样例：CL20240010 完整链路（补正提交→兽医领取→检疫通过→场长领取→销售确认→办结）===
      { auditType: AuditType.STATUS_CHANGE, relatedId: app10.id, relatedBatchId: savedBatch.id, actionDetail: `申请单 CL20240010 状态变更: IMPORTED → FEEDER_SUBMITTED（饲养员补正提交）`, changedData: { applicationNo: 'CL20240010', fromStatus: 'IMPORTED', toStatus: 'FEEDER_SUBMITTED', actionType: ActionType.FEEDER_SUBMIT, remark: '补正第1次并提交' }, operatorId: feeder.id, operatorName: feeder.realName, operatorRole: UserRole.FEEDER, ipAddress: '192.168.1.100', createdAt: new Date(dayBefore.getTime() + 2 * 60 * 60 * 1000) },
      { auditType: AuditType.STATUS_CHANGE, relatedId: app10.id, relatedBatchId: savedBatch.id, actionDetail: `申请单 CL20240010 状态变更: FEEDER_SUBMITTED → VET_REVIEWING（兽医领取）`, changedData: { applicationNo: 'CL20240010', fromStatus: 'FEEDER_SUBMITTED', toStatus: 'VET_REVIEWING', actionType: ActionType.VET_PICKUP, remark: '兽医领取' }, operatorId: vet.id, operatorName: vet.realName, operatorRole: UserRole.VET_SUPERVISOR, ipAddress: '192.168.1.102', createdAt: new Date(dayBefore.getTime() + 3 * 60 * 60 * 1000) },
      { auditType: AuditType.STATUS_CHANGE, relatedId: app10.id, relatedBatchId: savedBatch.id, actionDetail: `申请单 CL20240010 状态变更: VET_REVIEWING → VET_QUARANTINE_PASS（检疫通过）`, changedData: { applicationNo: 'CL20240010', fromStatus: 'VET_REVIEWING', toStatus: 'VET_QUARANTINE_PASS', actionType: ActionType.VET_QUARANTINE_PASS, remark: '检疫通过' }, operatorId: vet.id, operatorName: vet.realName, operatorRole: UserRole.VET_SUPERVISOR, ipAddress: '192.168.1.102', createdAt: new Date(dayBefore.getTime() + 4 * 60 * 60 * 1000) },
      { auditType: AuditType.STATUS_CHANGE, relatedId: app10.id, relatedBatchId: savedBatch.id, actionDetail: `申请单 CL20240010 状态变更: VET_QUARANTINE_PASS → MANAGER_REVIEWING（场长领取）`, changedData: { applicationNo: 'CL20240010', fromStatus: 'VET_QUARANTINE_PASS', toStatus: 'MANAGER_REVIEWING', actionType: ActionType.MANAGER_PICKUP, remark: '场长领取' }, operatorId: manager.id, operatorName: manager.realName, operatorRole: UserRole.FARM_MANAGER, ipAddress: '192.168.1.101', createdAt: new Date(dayBefore.getTime() + 5 * 60 * 60 * 1000) },
      { auditType: AuditType.STATUS_CHANGE, relatedId: app10.id, relatedBatchId: savedBatch.id, actionDetail: `申请单 CL20240010 状态变更: MANAGER_REVIEWING → MANAGER_SALES_CONFIRMED（销售确认）`, changedData: { applicationNo: 'CL20240010', fromStatus: 'MANAGER_REVIEWING', toStatus: 'MANAGER_SALES_CONFIRMED', actionType: ActionType.MANAGER_SALES_CONFIRM, remark: '销售确认完成' }, operatorId: manager.id, operatorName: manager.realName, operatorRole: UserRole.FARM_MANAGER, ipAddress: '192.168.1.101', createdAt: new Date(dayBefore.getTime() + 6 * 60 * 60 * 1000) },
      { auditType: AuditType.STATUS_CHANGE, relatedId: app10.id, relatedBatchId: savedBatch.id, actionDetail: `申请单 CL20240010 状态变更: MANAGER_SALES_CONFIRMED → COMPLETED（办结）`, changedData: { applicationNo: 'CL20240010', fromStatus: 'MANAGER_SALES_CONFIRMED', toStatus: 'COMPLETED', actionType: ActionType.MANAGER_COMPLETE, remark: '申请单办结' }, operatorId: manager.id, operatorName: manager.realName, operatorRole: UserRole.FARM_MANAGER, ipAddress: '192.168.1.101', createdAt: yesterday },

      // === 状态变更样例：CL20240011 场长退回 ===
      { auditType: AuditType.STATUS_CHANGE, relatedId: app11.id, relatedBatchId: savedBatch.id, actionDetail: `申请单 CL20240011 状态变更: MANAGER_REVIEWING → MANAGER_RETURNED（场长退回）`, changedData: { applicationNo: 'CL20240011', fromStatus: 'MANAGER_REVIEWING', toStatus: 'MANAGER_RETURNED', actionType: ActionType.MANAGER_RETURN, remark: '场长退回: 销售合同条款不清晰，请补充合同附件和出库单' }, operatorId: manager.id, operatorName: manager.realName, operatorRole: UserRole.FARM_MANAGER, ipAddress: '192.168.1.101', createdAt: new Date(yesterday.getTime() + 7.5 * 60 * 60 * 1000) },

      // === 批量推进成功样例 ===
      { auditType: AuditType.BATCH_ADVANCE, actionDetail: '批量推进5张申请单: CL20240004-CL20240008', changedData: { advancedIds: [app4.id, app5.id, app8.id, app9.id] }, operatorId: vet.id, operatorName: vet.realName, operatorRole: UserRole.VET_SUPERVISOR, ipAddress: '192.168.1.102', createdAt: yesterday },

      // 异常审计日志
      { auditType: AuditType.EXCEPTION, relatedId: app2.id, actionDetail: `申请单 CL20240002 异常: [ATTACHMENT_MISSING] 缺少必填附件: 健康证明`, changedData: { actionType: 'FEEDER_SUBMIT', exceptionType: ExceptionType.ATTACHMENT_MISSING, reason: '缺少必填附件: 健康证明' }, operatorId: feeder.id, operatorName: feeder.realName, operatorRole: UserRole.FEEDER, ipAddress: '192.168.1.100', createdAt: new Date(dayBefore.getTime() + 6 * 60 * 60 * 1000) },
      { auditType: AuditType.EXCEPTION, relatedId: app6.id, actionDetail: `申请单 CL20240006 兽医退回: 检疫检测出异常指标，请重新送检或调整出栏数量`, changedData: { actionType: 'VET_RETURN', fromStatus: 'VET_REVIEWING', toStatus: 'VET_RETURNED', exceptionType: ExceptionType.RETURN, reason: '检疫检测出异常指标，请重新送检或调整出栏数量' }, operatorId: vet.id, operatorName: vet.realName, operatorRole: UserRole.VET_SUPERVISOR, ipAddress: '192.168.1.102', createdAt: new Date(dayBefore.getTime() + 10 * 60 * 60 * 1000) },
      { auditType: AuditType.EXCEPTION, relatedId: app7.id, actionDetail: `申请单 CL20240007 逾期自动标记: 逾期未处理，超过办理时限48小时`, changedData: { fromStatus: 'VET_REVIEWING', toStatus: 'OVERDUE', exceptionType: ExceptionType.OVERDUE, deadline: overdueDate.toISOString() }, operatorId: 'system', operatorName: '系统', operatorRole: UserRole.FARM_MANAGER, ipAddress: '127.0.0.1', createdAt: overdueDate },
      { auditType: AuditType.EXCEPTION, relatedId: app11.id, actionDetail: `申请单 CL20240011 场长退回: 销售合同条款不清晰，请补充合同附件和出库单`, changedData: { actionType: 'MANAGER_RETURN', fromStatus: 'MANAGER_REVIEWING', toStatus: 'MANAGER_RETURNED', exceptionType: ExceptionType.RETURN, reason: '销售合同条款不清晰，请补充合同附件和出库单' }, operatorId: manager.id, operatorName: manager.realName, operatorRole: UserRole.FARM_MANAGER, ipAddress: '192.168.1.101', createdAt: new Date(yesterday.getTime() + 8 * 60 * 60 * 1000) },
      { auditType: AuditType.EXCEPTION, relatedId: app4.id, actionDetail: `申请单 CL20240004 并发冲突: version mismatch`, changedData: { actionType: 'CONFLICT_DETECTED', exceptionType: ExceptionType.CONFLICT, reason: '数据已被其他用户修改，请刷新后重试' }, operatorId: vet.id, operatorName: vet.realName, operatorRole: UserRole.VET_SUPERVISOR, ipAddress: '192.168.1.102', createdAt: new Date(yesterday.getTime() + 2 * 60 * 60 * 1000) },

      // 批量推进失败样例审计
      { auditType: AuditType.BATCH_ADVANCE, relatedId: app2.id, actionDetail: `批量推进失败 - ${ActionType.FEEDER_SUBMIT}: 缺少必填附件: 健康证明`, changedData: { action: ActionType.FEEDER_SUBMIT, exceptionType: ExceptionType.ATTACHMENT_MISSING, reason: '缺少必填附件: 健康证明' }, operatorId: feeder.id, operatorName: feeder.realName, operatorRole: UserRole.FEEDER, ipAddress: '192.168.1.100', createdAt: new Date(dayBefore.getTime() + 7 * 60 * 60 * 1000) },
    ];
    await auditRepo.save(demoAudits);
    console.log('✅ 初始化审计日志完成');
  } else {
    console.log('ℹ️  数据库已存在演示数据，跳过初始化');
  }

  await dataSource.destroy();
  console.log('\n🎉 数据库初始化全部完成！');
  console.log('📌 演示账号：');
  console.log('   - 饲养员: feeder / feeder123');
  console.log('   - 兽医主管: vet / vet123');
  console.log('   - 场长: manager / manager123');
}

bootstrap().catch((err) => {
  console.error('❌ 初始化失败:', err);
  process.exit(1);
});

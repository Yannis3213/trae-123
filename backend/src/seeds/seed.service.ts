import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import * as bcrypt from 'bcrypt';
import * as fs from 'fs';
import * as path from 'path';
import { User } from '../entities/user.entity';
import { CertReceipt } from '../entities/cert-receipt.entity';
import { ProcessRecord } from '../entities/process-record.entity';
import { AuditNote } from '../entities/audit-note.entity';
import { Attachment } from '../entities/attachment.entity';
import { ExceptionReason } from '../entities/exception-reason.entity';
import { ImportBatch } from '../entities/import-batch.entity';
import { ImportBatchItem } from '../entities/import-batch-item.entity';
import { UserRole } from '../common/enums/role.enum';
import { CertStatus } from '../common/enums/cert-status.enum';
import { Priority } from '../common/enums/priority.enum';
import { Source } from '../common/enums/source.enum';
import { ActionType } from '../common/enums/action-type.enum';
import { ExceptionType } from '../common/enums/exception-type.enum';
import { ImportBatchSource } from '../common/enums/import-batch-source.enum';
import { ImportBatchStatus } from '../common/enums/import-batch-status.enum';

@Injectable()
export class SeedService {
  private readonly logger = new Logger(SeedService.name);

  constructor(
    @InjectRepository(User) private userRepository: Repository<User>,
    @InjectRepository(CertReceipt) private certReceiptRepository: Repository<CertReceipt>,
    @InjectRepository(ProcessRecord) private processRecordRepository: Repository<ProcessRecord>,
    @InjectRepository(AuditNote) private auditNoteRepository: Repository<AuditNote>,
    @InjectRepository(Attachment) private attachmentRepository: Repository<Attachment>,
    @InjectRepository(ExceptionReason) private exceptionReasonRepository: Repository<ExceptionReason>,
    @InjectRepository(ImportBatch) private importBatchRepository: Repository<ImportBatch>,
    @InjectRepository(ImportBatchItem) private importBatchItemRepository: Repository<ImportBatchItem>,
    private dataSource: DataSource,
  ) {}

  async run() {
    const dataDir = path.resolve(process.cwd(), 'data');
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }

    const userCount = await this.userRepository.count();
    if (userCount > 0) {
      this.logger.log('种子数据已存在，跳过初始化');
      return;
    }

    this.logger.log('开始初始化种子数据...');

    try {
      const users = await this.seedUsers();
      const importBatches = await this.seedImportBatches(users);
      await this.seedCertReceipts(users, importBatches);
      this.logger.log('种子数据初始化完成！');
    } catch (e) {
      this.logger.error('种子数据初始化失败:', e);
    }
  }

  private async seedUsers(): Promise<Record<string, User>> {
    const usersMap: Record<string, User> = {};

    const clerk = new User();
    clerk.username = 'clerk01';
    clerk.password = await bcrypt.hash('123456', 10);
    clerk.realName = '张晓华';
    clerk.role = UserRole.WINDOW_CLERK;
    clerk.dept = '综合受理窗口';
    clerk.phone = '13800000001';
    usersMap.clerk = await this.userRepository.save(clerk);

    const officer = new User();
    officer.username = 'officer01';
    officer.password = await bcrypt.hash('123456', 10);
    officer.realName = '李明远';
    officer.role = UserRole.APPROVAL_OFFICER;
    officer.dept = '证照审批科';
    officer.phone = '13800000002';
    usersMap.officer = await this.userRepository.save(officer);

    const manager = new User();
    manager.username = 'manager01';
    manager.password = await bcrypt.hash('123456', 10);
    manager.realName = '王国栋';
    manager.role = UserRole.HALL_MANAGER;
    manager.dept = '政务服务大厅';
    manager.phone = '13800000003';
    usersMap.manager = await this.userRepository.save(manager);

    this.logger.log(`已创建3个用户: clerk01, officer01, manager01`);
    return usersMap;
  }

  private async seedImportBatches(users: Record<string, User>): Promise<Record<string, ImportBatch>> {
    const batches: Record<string, ImportBatch> = {};
    const clerk = users.clerk;

    const batch1Data = [
      {
        receiptNo: 'ZZ20260615001',
        certType: '营业执照',
        certName: '个体工商户营业执照',
        certNo: '91310000MA1FL0A1XX',
        recipientName: '陈大志',
        recipientIdCard: '310101198501011234',
        recipientPhone: '13900000001',
        receiveAddress: '上海市黄浦区南京东路100号',
        priority: Priority.HIGH,
        deadline: '2026-06-20',
        currentHandlerId: users.officer.id,
      },
      {
        receiptNo: 'ZZ20260615002',
        certType: '不动产权证',
        certName: '中华人民共和国不动产权证',
        certNo: '沪(2026)黄字不动产权第000123号',
        recipientName: '林小芳',
        recipientIdCard: '310101199003032234',
        recipientPhone: '13900000002',
        receiveAddress: '上海市黄浦区淮海中路200号',
        priority: Priority.URGENT,
        deadline: '2026-06-18',
        currentHandlerId: users.officer.id,
      },
      {
        receiptNo: 'ZZ20260615003',
        certType: '营业执照',
        certName: '有限责任公司营业执照',
        certNo: '91310000MA1FL0B2YY',
        recipientName: '王建军',
        recipientIdCard: '310101197807073344',
        recipientPhone: '13900000003',
        receiveAddress: '上海市徐汇区漕河泾开发区',
        priority: Priority.MEDIUM,
        deadline: '2026-06-25',
        currentHandlerId: users.officer.id,
      },
      {
        receiptNo: 'ZZ20260615004',
        certType: '身份证',
        certName: '居民身份证',
        certNo: '310101200001010011',
        recipientName: '赵小明',
        recipientIdCard: '310101200001010011',
        recipientPhone: '13900000004',
        receiveAddress: '上海市静安区南京西路1266号',
        priority: Priority.LOW,
        deadline: '2026-07-01',
        currentHandlerId: users.officer.id,
      },
      {
        receiptNo: 'ZZ20260615005',
        certType: '驾驶证',
        certName: '机动车驾驶证',
        certNo: '310101198812120022',
        recipientName: '孙丽娜',
        recipientIdCard: '310101198812120022',
        recipientPhone: '13900000005',
        receiveAddress: '上海市长宁区虹桥路1111号',
        priority: Priority.MEDIUM,
        deadline: '2026-06-30',
        currentHandlerId: users.officer.id,
      },
    ];

    const batch1 = new ImportBatch();
    batch1.batchNo = 'BATCH2026061501';
    batch1.source = ImportBatchSource.OFFLINE_LEDGER;
    batch1.fileName = '台账第一批_20260615.xlsx';
    batch1.totalCount = batch1Data.length;
    batch1.successCount = 0;
    batch1.failCount = 0;
    batch1.importedBy = clerk.id;
    batch1.remark = '6月15日第一批离线台账导入';
    batch1.status = ImportBatchStatus.PROCESSING;
    const savedBatch1 = await this.importBatchRepository.save(batch1);

    for (let i = 0; i < batch1Data.length; i++) {
      const data = batch1Data[i];
      const cr = new CertReceipt();
      cr.receiptNo = data.receiptNo;
      cr.certType = data.certType;
      cr.certName = data.certName;
      cr.certNo = data.certNo;
      cr.recipientName = data.recipientName;
      cr.recipientIdCard = data.recipientIdCard;
      cr.recipientPhone = data.recipientPhone;
      cr.receiveAddress = data.receiveAddress;
      cr.status = CertStatus.DRAFT;
      cr.priority = data.priority;
      cr.deadline = new Date(data.deadline);
      cr.responsiblePersonId = clerk.id;
      cr.currentHandlerId = data.currentHandlerId;
      cr.setExceptionTagsList([]);
      cr.importBatchId = savedBatch1.id;
      cr.source = Source.IMPORT_OFFLINE;
      cr.version = 1;
      const savedCr = await this.certReceiptRepository.save(cr);

      const pr = new ProcessRecord();
      pr.certReceiptId = savedCr.id;
      pr.actionType = ActionType.CREATE;
      pr.fromStatus = null;
      pr.toStatus = CertStatus.DRAFT;
      pr.operatorId = clerk.id;
      pr.operatorName = clerk.realName;
      pr.processResult = `离线导入创建（批次:${savedBatch1.batchNo}）`;
      pr.version = 1;
      await this.processRecordRepository.save(pr);

      const bi = new ImportBatchItem();
      bi.batchId = savedBatch1.id;
      bi.rowIndex = i + 1;
      bi.setOriginalDataObj(data);
      bi.certReceiptId = savedCr.id;
      bi.success = true;
      bi.processedAt = new Date();
      await this.importBatchItemRepository.save(bi);
    }

    savedBatch1.successCount = batch1Data.length;
    savedBatch1.status = ImportBatchStatus.COMPLETED;
    await this.importBatchRepository.save(savedBatch1);
    batches.batch1 = savedBatch1;

    const batch2Data = [
      {
        receiptNo: 'ZZ20260615006',
        certType: '营业执照',
        certName: '合伙企业营业执照',
        certNo: '91310000MA1FL0C3ZZ',
        recipientName: '周伟强',
        recipientIdCard: '310101198204044455',
        recipientPhone: '13900000006',
        receiveAddress: '上海市浦东新区陆家嘴环路1000号',
        priority: Priority.HIGH,
        deadline: '2026-06-22',
        currentHandlerId: users.officer.id,
      },
      {
        receiptNo: 'ZZ20260615001',
        certType: '营业执照',
        certName: '个体工商户营业执照',
        certNo: '91310000MA1FL0A1XX',
        recipientName: '陈大志',
        recipientIdCard: '310101198501011234',
        recipientPhone: '13900000001',
        receiveAddress: '上海市黄浦区南京东路100号',
        priority: Priority.HIGH,
        deadline: '2026-06-20',
        currentHandlerId: users.officer.id,
      },
      {
        receiptNo: 'ZZ20260615007',
        certType: '社保卡',
        certName: '上海市社会保障卡',
        certNo: 'SH20260000012345',
        recipientName: '吴雅琴',
        recipientIdCard: '310101199505055566',
        recipientPhone: '13900000007',
        receiveAddress: '上海市虹口区四川北路500号',
        priority: Priority.MEDIUM,
        deadline: '2026-06-28',
        currentHandlerId: users.officer.id,
      },
      {
        receiptNo: 'ZZ20260615008',
        certType: '护照',
        certName: '中华人民共和国护照',
        certNo: 'E12345678',
        recipientName: '郑海涛',
        recipientIdCard: '310101199109096677',
        recipientPhone: '13900000008',
        receiveAddress: '上海市杨浦区五角场100号',
        priority: Priority.URGENT,
        deadline: '2026-06-17',
        currentHandlerId: users.officer.id,
      },
      {
        receiptNo: 'ZZ20260615009',
        certType: '不动产权证',
        certName: '中华人民共和国不动产权证',
        certNo: '沪(2026)浦字不动产权第000456号',
        recipientName: '钱美玲',
        recipientIdCard: '310101198707077788',
        recipientPhone: '13900000009',
        receiveAddress: '上海市浦东新区张江高科技园区',
        priority: Priority.HIGH,
        deadline: '2026-06-23',
        currentHandlerId: users.officer.id,
      },
    ];

    const batch2 = new ImportBatch();
    batch2.batchNo = 'BATCH2026061502';
    batch2.source = ImportBatchSource.OFFLINE_LEDGER;
    batch2.fileName = '台账第二批_20260615.xlsx';
    batch2.totalCount = batch2Data.length;
    batch2.successCount = 0;
    batch2.failCount = 0;
    batch2.importedBy = clerk.id;
    batch2.remark = '6月15日第二批离线台账导入（含重复/冲突数据）';
    batch2.status = ImportBatchStatus.PROCESSING;
    const savedBatch2 = await this.importBatchRepository.save(batch2);

    for (let i = 0; i < batch2Data.length; i++) {
      const data = batch2Data[i];
      const existing = await this.certReceiptRepository.findOne({
        where: { receiptNo: data.receiptNo },
      });

      const bi = new ImportBatchItem();
      bi.batchId = savedBatch2.id;
      bi.rowIndex = i + 1;
      bi.setOriginalDataObj(data);

      if (existing) {
        if (existing.receiptNo === 'ZZ20260615001') {
          bi.success = false;
          bi.errorMessage = '单据号已存在，需确认覆盖';
          savedBatch2.failCount++;
        } else {
          bi.success = false;
          bi.errorMessage = `线上线下状态冲突（线上:${existing.status}），需确认覆盖`;
          savedBatch2.failCount++;
        }
      } else {
        const cr = new CertReceipt();
        cr.receiptNo = data.receiptNo;
        cr.certType = data.certType;
        cr.certName = data.certName;
        cr.certNo = data.certNo;
        cr.recipientName = data.recipientName;
        cr.recipientIdCard = data.recipientIdCard;
        cr.recipientPhone = data.recipientPhone;
        cr.receiveAddress = data.receiveAddress;
        cr.status = CertStatus.DRAFT;
        cr.priority = data.priority;
        cr.deadline = new Date(data.deadline);
        cr.responsiblePersonId = clerk.id;
        cr.currentHandlerId = data.currentHandlerId;
        cr.setExceptionTagsList([]);
        cr.importBatchId = savedBatch2.id;
        cr.source = Source.IMPORT_OFFLINE;
        cr.version = 1;
        const savedCr = await this.certReceiptRepository.save(cr);

        const pr = new ProcessRecord();
        pr.certReceiptId = savedCr.id;
        pr.actionType = ActionType.CREATE;
        pr.fromStatus = null;
        pr.toStatus = CertStatus.DRAFT;
        pr.operatorId = clerk.id;
        pr.operatorName = clerk.realName;
        pr.processResult = `离线导入创建（批次:${savedBatch2.batchNo}）`;
        pr.version = 1;
        await this.processRecordRepository.save(pr);

        bi.certReceiptId = savedCr.id;
        bi.success = true;
        savedBatch2.successCount++;
      }
      await this.importBatchItemRepository.save(bi);
    }

    if (savedBatch2.failCount === 0) {
      savedBatch2.status = ImportBatchStatus.COMPLETED;
    } else if (savedBatch2.successCount > 0) {
      savedBatch2.status = ImportBatchStatus.PARTIAL_SUCCESS;
    }
    await this.importBatchRepository.save(savedBatch2);
    batches.batch2 = savedBatch2;

    this.logger.log(`已创建2个导入批次: BATCH2026061501, BATCH2026061502`);
    return batches;
  }

  private async seedCertReceipts(
    users: Record<string, User>,
    batches: Record<string, ImportBatch>,
  ) {
    const clerk = users.clerk;
    const officer = users.officer;
    const manager = users.manager;

    const scenario1 = await this.createScenario1(clerk, officer, manager);
    const scenario2 = await this.createScenario2(clerk, officer);
    const scenario3 = await this.createScenario3(clerk, officer);
    const scenario4 = await this.createScenario4(clerk, officer);
    const scenario5 = await this.createScenario5(clerk, officer);
    const scenario6 = await this.createScenario6(clerk, officer);
    const scenario7 = await this.createScenario7(clerk, officer);
    const scenario8 = await this.createScenario8(clerk, officer, manager);
    const scenario9 = await this.createScenario9(clerk, officer);
    const scenario10 = await this.createScenario10(clerk, officer);

    this.logger.log(`已创建15张证照领取单，覆盖各种业务场景`);
  }

  private async createFullFlowReceipt(
    clerk: User,
    officer: User,
    manager: User,
    data: any,
  ): Promise<CertReceipt> {
    const cr = new CertReceipt();
    Object.assign(cr, data);
    cr.status = CertStatus.DRAFT;
    cr.source = Source.ONLINE;
    cr.responsiblePersonId = clerk.id;
    cr.currentHandlerId = officer.id;
    cr.version = 1;
    cr.createdAt = new Date(Date.now() - 86400000 * 5);
    const saved = await this.certReceiptRepository.save(cr);

    await this.addProcessRecord(saved, ActionType.CREATE, null, CertStatus.DRAFT, clerk, '创建单据', 1);
    await this.addProcessRecord(saved, ActionType.SUBMIT, CertStatus.DRAFT, CertStatus.PENDING_SIGN, clerk, '提交待签收', 2);
    cr.status = CertStatus.PENDING_SIGN;
    cr.version = 2;
    await this.certReceiptRepository.save(cr);

    const att = new Attachment();
    att.certReceiptId = saved.id;
    att.fileName = '签收凭证.pdf';
    att.fileType = 'application/pdf';
    att.fileSize = 102400;
    att.fileUrl = '/uploads/sign-receipt-1.pdf';
    att.uploadedBy = officer.id;
    await this.attachmentRepository.save(att);

    await this.addProcessRecord(saved, ActionType.APPROVE, CertStatus.PENDING_SIGN, CertStatus.SIGN_COMPLETED, officer, '核验通过，签收完成', 3, null, ['/uploads/sign-receipt-1.pdf']);
    cr.status = CertStatus.SIGN_COMPLETED;
    cr.version = 3;
    await this.certReceiptRepository.save(cr);

    await this.addProcessRecord(saved, ActionType.ARCHIVE, CertStatus.SIGN_COMPLETED, CertStatus.ARCHIVED, manager, '负责人确认归档', 4);
    cr.status = CertStatus.ARCHIVED;
    cr.version = 4;
    await this.certReceiptRepository.save(cr);

    const note = new AuditNote();
    note.certReceiptId = saved.id;
    note.operatorId = manager.id;
    note.operatorName = manager.realName;
    note.action = '归档审核';
    note.content = '资料齐全，流程规范，同意归档';
    await this.auditNoteRepository.save(note);

    return cr;
  }

  private async createScenario1(clerk: User, officer: User, manager: User): Promise<CertReceipt> {
    return this.createFullFlowReceipt(clerk, officer, manager, {
      receiptNo: 'ZZ20260610001',
      certType: '营业执照',
      certName: '股份有限公司营业执照',
      certNo: '91310000MA1FL1A1AA',
      recipientName: '马成功',
      recipientIdCard: '310101197010101001',
      recipientPhone: '13900001001',
      receiveAddress: '上海市浦东新区世纪大道100号',
      priority: Priority.HIGH,
      deadline: new Date('2026-06-12'),
      exceptionTags: JSON.stringify([]),
    });
  }

  private async createScenario2(clerk: User, officer: User): Promise<CertReceipt> {
    const cr = new CertReceipt();
    cr.receiptNo = 'ZZ20260612001';
    cr.certType = '不动产权证';
    cr.certName = '房屋所有权证';
    cr.certNo = '沪(2026)徐字不动产权第000789号';
    cr.recipientName = '何志强';
    cr.recipientIdCard = '310101197512121234';
    cr.recipientPhone = '13900001002';
    cr.receiveAddress = '上海市徐汇区衡山路500号';
    cr.status = CertStatus.PENDING_SIGN;
    cr.priority = Priority.HIGH;
    cr.deadline = new Date('2026-06-25');
    cr.responsiblePersonId = clerk.id;
    cr.currentHandlerId = officer.id;
    cr.setExceptionTagsList([ExceptionType.MISSING_MATERIALS]);
    cr.source = Source.ONLINE;
    cr.version = 2;
    cr.createdAt = new Date(Date.now() - 86400000 * 3);
    const saved = await this.certReceiptRepository.save(cr);

    await this.addProcessRecord(saved, ActionType.CREATE, null, CertStatus.DRAFT, clerk, '创建单据', 1);
    await this.addProcessRecord(saved, ActionType.SUBMIT, CertStatus.DRAFT, CertStatus.PENDING_SIGN, clerk, '提交待签收', 2);

    const er = new ExceptionReason();
    er.certReceiptId = saved.id;
    er.type = ExceptionType.MISSING_MATERIALS;
    er.description = '缺少购房发票原件，需补充后再办理';
    er.reportedBy = officer.id;
    er.resolved = false;
    await this.exceptionReasonRepository.save(er);

    return saved;
  }

  private async createScenario3(clerk: User, officer: User): Promise<CertReceipt> {
    const cr = new CertReceipt();
    cr.receiptNo = 'ZZ20260520001';
    cr.certType = '护照';
    cr.certName = '中华人民共和国护照';
    cr.certNo = 'E87654321';
    cr.recipientName = '冯文博';
    cr.recipientIdCard = '310101199911112345';
    cr.recipientPhone = '13900001003';
    cr.receiveAddress = '上海市宝山区牡丹江路100号';
    cr.status = CertStatus.PENDING_SIGN;
    cr.priority = Priority.URGENT;
    cr.deadline = new Date('2026-05-25');
    cr.responsiblePersonId = clerk.id;
    cr.currentHandlerId = officer.id;
    cr.setExceptionTagsList([ExceptionType.TIMEOUT]);
    cr.source = Source.ONLINE;
    cr.version = 2;
    cr.createdAt = new Date(Date.now() - 86400000 * 25);
    const saved = await this.certReceiptRepository.save(cr);

    await this.addProcessRecord(saved, ActionType.CREATE, null, CertStatus.DRAFT, clerk, '创建单据', 1);
    await this.addProcessRecord(saved, ActionType.SUBMIT, CertStatus.DRAFT, CertStatus.PENDING_SIGN, clerk, '提交待签收（已超时）', 2);

    const er = new ExceptionReason();
    er.certReceiptId = saved.id;
    er.type = ExceptionType.TIMEOUT;
    er.description = '超过办理期限，请尽快联系申请人';
    er.reportedBy = officer.id;
    er.resolved = false;
    await this.exceptionReasonRepository.save(er);

    return saved;
  }

  private async createScenario4(clerk: User, officer: User): Promise<CertReceipt> {
    const cr = new CertReceipt();
    cr.receiptNo = 'ZZ20260613001';
    cr.certType = '驾驶证';
    cr.certName = '机动车驾驶证（C1）';
    cr.certNo = '310101199202023456';
    cr.recipientName = '许文杰';
    cr.recipientIdCard = '310101199202023456';
    cr.recipientPhone = '13900001004';
    cr.receiveAddress = '上海市嘉定区安亭镇100号';
    cr.status = CertStatus.EXCEPTION_RETURN;
    cr.priority = Priority.MEDIUM;
    cr.deadline = new Date('2026-06-30');
    cr.responsiblePersonId = clerk.id;
    cr.currentHandlerId = officer.id;
    cr.setExceptionTagsList([ExceptionType.RETURNED_CORRECTION]);
    cr.source = Source.ONLINE;
    cr.version = 3;
    cr.createdAt = new Date(Date.now() - 86400000 * 2);
    const saved = await this.certReceiptRepository.save(cr);

    await this.addProcessRecord(saved, ActionType.CREATE, null, CertStatus.DRAFT, clerk, '创建单据', 1);
    await this.addProcessRecord(saved, ActionType.SUBMIT, CertStatus.DRAFT, CertStatus.PENDING_SIGN, clerk, '提交待签收', 2);
    await this.addProcessRecord(saved, ActionType.REJECT, CertStatus.PENDING_SIGN, CertStatus.EXCEPTION_RETURN, officer, '退回补正', 3, '身份证照片模糊不清，需重新提交清晰扫描件');

    const er = new ExceptionReason();
    er.certReceiptId = saved.id;
    er.type = ExceptionType.RETURNED_CORRECTION;
    er.description = '身份证照片模糊，需重传';
    er.reportedBy = officer.id;
    er.resolved = false;
    await this.exceptionReasonRepository.save(er);

    return saved;
  }

  private async createScenario5(clerk: User, officer: User): Promise<CertReceipt> {
    const cr = new CertReceipt();
    cr.receiptNo = 'ZZ20260611001';
    cr.certType = '营业执照';
    cr.certName = '个人独资企业营业执照';
    cr.certNo = '91310000MA1FL1B2BB';
    cr.recipientName = '曹丽娟';
    cr.recipientIdCard = '310101198806064567';
    cr.recipientPhone = '13900001005';
    cr.receiveAddress = '上海市松江区九亭镇100号';
    cr.status = CertStatus.SIGN_COMPLETED;
    cr.priority = Priority.MEDIUM;
    cr.deadline = new Date('2026-06-20');
    cr.responsiblePersonId = clerk.id;
    cr.currentHandlerId = officer.id;
    cr.setExceptionTagsList([ExceptionType.STATUS_CONFLICT]);
    cr.source = Source.ONLINE;
    cr.version = 5;
    cr.createdAt = new Date(Date.now() - 86400000 * 4);
    const saved = await this.certReceiptRepository.save(cr);

    await this.addProcessRecord(saved, ActionType.CREATE, null, CertStatus.DRAFT, clerk, '创建单据', 1);
    await this.addProcessRecord(saved, ActionType.SUBMIT, CertStatus.DRAFT, CertStatus.PENDING_SIGN, clerk, '提交待签收', 2);

    const att1 = new Attachment();
    att1.certReceiptId = saved.id;
    att1.fileName = '身份核验截图.png';
    att1.fileType = 'image/png';
    att1.fileSize = 204800;
    att1.fileUrl = '/uploads/verify-1.png';
    att1.uploadedBy = officer.id;
    await this.attachmentRepository.save(att1);

    await this.addProcessRecord(saved, ActionType.APPROVE, CertStatus.PENDING_SIGN, CertStatus.SIGN_COMPLETED, officer, '核验通过', 3, null, ['/uploads/verify-1.png']);

    const er = new ExceptionReason();
    er.certReceiptId = saved.id;
    er.type = ExceptionType.STATUS_CONFLICT;
    er.description = '离线台账状态与线上不一致，需人工复核';
    er.reportedBy = officer.id;
    er.resolved = true;
    er.resolvedAt = new Date();
    er.resolverId = officer.id;
    await this.exceptionReasonRepository.save(er);

    return saved;
  }

  private async createScenario6(clerk: User, officer: User): Promise<CertReceipt> {
    const cr = new CertReceipt();
    cr.receiptNo = 'ZZ20260614001';
    cr.certType = '社保卡';
    cr.certName = '上海市社会保障卡（新版）';
    cr.certNo = 'SH20260000099999';
    cr.recipientName = '韩雪梅';
    cr.recipientIdCard = '310101200202025678';
    cr.recipientPhone = '13900001006';
    cr.receiveAddress = '上海市黄浦区人民广场100号';
    cr.status = CertStatus.DRAFT;
    cr.priority = Priority.LOW;
    cr.deadline = new Date('2026-07-15');
    cr.responsiblePersonId = clerk.id;
    cr.currentHandlerId = null;
    cr.setExceptionTagsList([]);
    cr.source = Source.ONLINE;
    cr.version = 1;
    cr.createdAt = new Date(Date.now() - 86400000 * 1);
    const saved = await this.certReceiptRepository.save(cr);

    await this.addProcessRecord(saved, ActionType.CREATE, null, CertStatus.DRAFT, clerk, '创建单据（待补充信息）', 1);

    const note = new AuditNote();
    note.certReceiptId = saved.id;
    note.operatorId = clerk.id;
    note.operatorName = clerk.realName;
    note.action = '创建备注';
    note.content = '申请人电话未核实，需确认后再提交';
    await this.auditNoteRepository.save(note);

    return saved;
  }

  private async createScenario7(clerk: User, officer: User): Promise<CertReceipt> {
    const cr = new CertReceipt();
    cr.receiptNo = 'ZZ20260614002';
    cr.certType = '营业执照';
    cr.certName = '分公司营业执照';
    cr.certNo = '91310000MA1FL1C3CC';
    cr.recipientName = '唐建华';
    cr.recipientIdCard = '310101198303036789';
    cr.recipientPhone = '13900001007';
    cr.receiveAddress = '上海市闵行区莘庄镇100号';
    cr.status = CertStatus.DRAFT;
    cr.priority = Priority.HIGH;
    cr.deadline = new Date('2026-06-28');
    cr.responsiblePersonId = clerk.id;
    cr.currentHandlerId = null;
    cr.setExceptionTagsList([]);
    cr.source = Source.ONLINE;
    cr.version = 1;
    cr.createdAt = new Date(Date.now() - 86400000 * 1);
    const saved = await this.certReceiptRepository.save(cr);

    await this.addProcessRecord(saved, ActionType.CREATE, null, CertStatus.DRAFT, clerk, '创建加急单据', 1);
    return saved;
  }

  private async createScenario8(clerk: User, officer: User, manager: User): Promise<CertReceipt> {
    return this.createFullFlowReceipt(clerk, officer, manager, {
      receiptNo: 'ZZ20260608001',
      certType: '不动产权证',
      certName: '不动产登记证明',
      certNo: '沪(2026)静字不动产权第000111号',
      recipientName: '冯晓东',
      recipientIdCard: '310101199010107890',
      recipientPhone: '13900001008',
      receiveAddress: '上海市静安区南京西路1000号',
      priority: Priority.URGENT,
      deadline: new Date('2026-06-10'),
      exceptionTags: JSON.stringify([]),
    });
  }

  private async createScenario9(clerk: User, officer: User): Promise<CertReceipt> {
    const cr = new CertReceipt();
    cr.receiptNo = 'ZZ20260614003';
    cr.certType = '身份证';
    cr.certName = '临时居民身份证';
    cr.certNo = '310101200101018901';
    cr.recipientName = '沈逸凡';
    cr.recipientIdCard = '310101200101018901';
    cr.recipientPhone = '13900001009';
    cr.receiveAddress = '上海市普陀区长寿路500号';
    cr.status = CertStatus.PENDING_SIGN;
    cr.priority = Priority.URGENT;
    cr.deadline = new Date('2026-06-16');
    cr.responsiblePersonId = clerk.id;
    cr.currentHandlerId = officer.id;
    cr.setExceptionTagsList([]);
    cr.source = Source.IMPORT_MANUAL;
    cr.version = 2;
    cr.createdAt = new Date(Date.now() - 86400000 * 1);
    const saved = await this.certReceiptRepository.save(cr);

    await this.addProcessRecord(saved, ActionType.CREATE, null, CertStatus.DRAFT, clerk, '手工录入导入', 1);
    await this.addProcessRecord(saved, ActionType.SUBMIT, CertStatus.DRAFT, CertStatus.PENDING_SIGN, clerk, '提交待签收', 2);
    return saved;
  }

  private async createScenario10(clerk: User, officer: User): Promise<CertReceipt> {
    const cr = new CertReceipt();
    cr.receiptNo = 'ZZ20260614004';
    cr.certType = '营业执照';
    cr.certName = '农民专业合作社法人营业执照';
    cr.certNo = '91310000MA1FL1D4DD';
    cr.recipientName = '秦卫国';
    cr.recipientIdCard = '310101197606069012';
    cr.recipientPhone = '13900001010';
    cr.receiveAddress = '上海市奉贤区南桥镇100号';
    cr.status = CertStatus.PENDING_SIGN;
    cr.priority = Priority.MEDIUM;
    cr.deadline = new Date('2026-07-05');
    cr.responsiblePersonId = clerk.id;
    cr.currentHandlerId = officer.id;
    cr.setExceptionTagsList([ExceptionType.OTHER]);
    cr.source = Source.ONLINE;
    cr.version = 2;
    cr.createdAt = new Date(Date.now() - 86400000 * 1);
    const saved = await this.certReceiptRepository.save(cr);

    await this.addProcessRecord(saved, ActionType.CREATE, null, CertStatus.DRAFT, clerk, '创建单据', 1);
    await this.addProcessRecord(saved, ActionType.SUBMIT, CertStatus.DRAFT, CertStatus.PENDING_SIGN, clerk, '提交待签收', 2);

    const er = new ExceptionReason();
    er.certReceiptId = saved.id;
    er.type = ExceptionType.OTHER;
    er.description = '申请人联系方式有误，已通过其他渠道核实';
    er.reportedBy = clerk.id;
    er.resolved = true;
    er.resolvedAt = new Date();
    er.resolverId = clerk.id;
    await this.exceptionReasonRepository.save(er);

    return saved;
  }

  private async addProcessRecord(
    cr: CertReceipt,
    actionType: ActionType,
    fromStatus: CertStatus | null,
    toStatus: CertStatus,
    operator: User,
    result: string,
    version: number,
    rejectReason?: string,
    evidenceFiles?: string[],
  ) {
    const pr = new ProcessRecord();
    pr.certReceiptId = cr.id;
    pr.actionType = actionType;
    pr.fromStatus = fromStatus;
    pr.toStatus = toStatus;
    pr.operatorId = operator.id;
    pr.operatorName = operator.realName;
    pr.processResult = result;
    pr.rejectReason = rejectReason || null;
    pr.setEvidenceFilesList(evidenceFiles || []);
    pr.version = version;
    return this.processRecordRepository.save(pr);
  }
}

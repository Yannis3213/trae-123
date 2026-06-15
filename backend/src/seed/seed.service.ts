import { Injectable, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  User,
  UserRole,
  FeedRequisition,
  RequisitionStatus,
  WarningLevel,
  FeedStockIn,
  BatchRequisition,
  ConsumptionCheck,
  CheckResult,
  ProcessingTrace,
  ExceptionLog,
  ExceptionType,
} from '../entities';

@Injectable()
export class SeedService implements OnModuleInit {
  constructor(
    @InjectRepository(User)
    private userRepository: Repository<User>,
    @InjectRepository(FeedRequisition)
    private requisitionRepository: Repository<FeedRequisition>,
    @InjectRepository(FeedStockIn)
    private stockInRepository: Repository<FeedStockIn>,
    @InjectRepository(BatchRequisition)
    private batchRequisitionRepository: Repository<BatchRequisition>,
    @InjectRepository(ConsumptionCheck)
    private consumptionCheckRepository: Repository<ConsumptionCheck>,
    @InjectRepository(ProcessingTrace)
    private traceRepository: Repository<ProcessingTrace>,
    @InjectRepository(ExceptionLog)
    private exceptionRepository: Repository<ExceptionLog>,
  ) {}

  async onModuleInit() {}

  async seed() {
    await this.seedUsers();
    await this.seedRequisitions();
  }

  private async seedUsers() {
    const count = await this.userRepository.count();
    if (count > 0) {
      console.log('用户数据已存在，跳过种子数据');
      return;
    }

    const users = [
      { username: 'feeder', password: '123456', name: '张三', role: UserRole.FEEDER },
      { username: 'carer', password: '123456', name: '李四', role: UserRole.CARER },
      { username: 'vet', password: '123456', name: '王五', role: UserRole.VET_MANAGER },
      { username: 'manager', password: '123456', name: '赵六', role: UserRole.FARM_MANAGER },
    ];

    for (const user of users) {
      const u = this.userRepository.create(user);
      await this.userRepository.save(u);
    }

    console.log('用户种子数据创建完成');
  }

  private async seedRequisitions() {
    const count = await this.requisitionRepository.count();
    if (count > 0) {
      console.log('领用单数据已存在，跳过种子数据');
      return;
    }

    const requisitionsData = [
      {
        requisitionNo: 'FR202401001',
        feedType: '玉米',
        quantity: 500,
        unit: 'kg',
        status: RequisitionStatus.PENDING_VERIFY,
        responsiblePerson: '张三',
        deadline: '2024-02-01',
        warningLevel: WarningLevel.HIGH,
        hasFeedStockIn: true,
        hasBatchRequisition: true,
        hasConsumptionCheck: true,
        remark: '第一批玉米饲料领用',
      },
      {
        requisitionNo: 'FR202401002',
        feedType: '豆粕',
        quantity: 300,
        unit: 'kg',
        status: RequisitionStatus.PENDING_VERIFY,
        responsiblePerson: '张三',
        deadline: '2024-02-05',
        warningLevel: WarningLevel.MEDIUM,
        hasFeedStockIn: true,
        hasBatchRequisition: false,
        hasConsumptionCheck: false,
        remark: '缺少批次领用和消耗核对证据',
      },
      {
        requisitionNo: 'FR202401003',
        feedType: '麸皮',
        quantity: 200,
        unit: 'kg',
        status: RequisitionStatus.VERIFY_FAILED,
        responsiblePerson: '李四',
        deadline: '2024-01-20',
        warningLevel: WarningLevel.LOW,
        hasFeedStockIn: true,
        hasBatchRequisition: true,
        hasConsumptionCheck: true,
        remark: '核验失败，需要重新提交',
      },
      {
        requisitionNo: 'FR202401004',
        feedType: '预混料',
        quantity: 100,
        unit: 'kg',
        status: RequisitionStatus.VERIFY_COMPLETED,
        responsiblePerson: '李四',
        deadline: '2024-01-15',
        warningLevel: WarningLevel.LOW,
        hasFeedStockIn: true,
        hasBatchRequisition: true,
        hasConsumptionCheck: true,
        remark: '已归档的单据',
      },
      {
        requisitionNo: 'FR202401005',
        feedType: '玉米',
        quantity: 800,
        unit: 'kg',
        status: RequisitionStatus.PENDING_VERIFY,
        responsiblePerson: '王五',
        deadline: '2024-02-10',
        warningLevel: WarningLevel.CRITICAL,
        hasFeedStockIn: false,
        hasBatchRequisition: false,
        hasConsumptionCheck: false,
        remark: '紧急需求，所有证据都还没提交',
      },
      {
        requisitionNo: 'FR202401006',
        feedType: '鱼粉',
        quantity: 150,
        unit: 'kg',
        status: RequisitionStatus.PENDING_VERIFY,
        responsiblePerson: '王五',
        deadline: '2024-02-15',
        warningLevel: WarningLevel.HIGH,
        hasFeedStockIn: true,
        hasBatchRequisition: true,
        hasConsumptionCheck: false,
        remark: '缺少消耗核对证据',
      },
      {
        requisitionNo: 'FR202401007',
        feedType: '豆粕',
        quantity: 400,
        unit: 'kg',
        status: RequisitionStatus.VERIFY_FAILED,
        responsiblePerson: '赵六',
        deadline: '2024-01-25',
        warningLevel: WarningLevel.MEDIUM,
        hasFeedStockIn: false,
        hasBatchRequisition: true,
        hasConsumptionCheck: true,
        remark: '缺少入库证据导致核验失败',
      },
      {
        requisitionNo: 'FR202401008',
        feedType: '玉米',
        quantity: 600,
        unit: 'kg',
        status: RequisitionStatus.VERIFY_COMPLETED,
        responsiblePerson: '赵六',
        deadline: '2024-01-10',
        warningLevel: WarningLevel.MEDIUM,
        hasFeedStockIn: true,
        hasBatchRequisition: true,
        hasConsumptionCheck: true,
        remark: '已完成归档',
      },
      {
        requisitionNo: 'FR202401009',
        feedType: '麦麸',
        quantity: 250,
        unit: 'kg',
        status: RequisitionStatus.PENDING_VERIFY,
        responsiblePerson: '张三',
        deadline: '2024-02-20',
        warningLevel: WarningLevel.LOW,
        hasFeedStockIn: true,
        hasBatchRequisition: false,
        hasConsumptionCheck: true,
        remark: '缺少批次领用证据',
      },
      {
        requisitionNo: 'FR202401010',
        feedType: '骨粉',
        quantity: 80,
        unit: 'kg',
        status: RequisitionStatus.PENDING_VERIFY,
        responsiblePerson: '李四',
        deadline: '2024-02-28',
        warningLevel: WarningLevel.HIGH,
        hasFeedStockIn: false,
        hasBatchRequisition: true,
        hasConsumptionCheck: false,
        remark: '缺少入库和消耗核对证据',
      },
    ];

    for (let i = 0; i < requisitionsData.length; i++) {
      const data = requisitionsData[i];
      const requisition = this.requisitionRepository.create({
        ...data,
        vetVerified: data.status === RequisitionStatus.VERIFY_COMPLETED,
      });
      const saved = await this.requisitionRepository.save(requisition);

      if (data.hasFeedStockIn) {
        const stockIn = this.stockInRepository.create({
          requisitionId: saved.id,
          stockInNo: `SI${String(i + 1).padStart(6, '0')}`,
          supplier: '正大饲料供应商',
          batchNo: `BATCH-${20240101 + i}`,
          quantity: data.quantity,
          unit: data.unit,
          stockInDate: '2024-01-05',
          operator: '李四',
          attachmentUrl: i < 5 ? `/attachments/stock-in-00${i + 1}.pdf` : null,
        });
        await this.stockInRepository.save(stockIn);
      }

      if (data.hasBatchRequisition) {
        const batch = this.batchRequisitionRepository.create({
          requisitionId: saved.id,
          batchNo: `PIG-BATCH-${1001 + i}`,
          pens: `第${(i % 5) + 1}栋猪舍`,
          quantity: data.quantity,
          unit: data.unit,
          operator: '李四',
          requisitionDate: '2024-01-06',
          attachmentUrl: i < 6 ? `/attachments/batch-00${i + 1}.pdf` : null,
        });
        await this.batchRequisitionRepository.save(batch);
      }

      if (data.hasConsumptionCheck) {
        const check = this.consumptionCheckRepository.create({
          requisitionId: saved.id,
          checkDate: '2024-01-31',
          actualConsumption: data.quantity * 0.95,
          theoreticalConsumption: data.quantity,
          difference: data.quantity * 0.05,
          checkOperator: '王五',
          checkResult: i % 3 === 0 ? CheckResult.FAIL : CheckResult.PASS,
          remark: i % 3 === 0 ? '消耗差异超过5%' : '消耗正常',
          attachmentUrl: i < 7 ? `/attachments/check-00${i + 1}.pdf` : null,
        });
        await this.consumptionCheckRepository.save(check);
      }

      const traces = [];

      traces.push({
        requisitionId: saved.id,
        operator: '系统',
        operatorRole: UserRole.FARM_MANAGER,
        action: '创建领用单',
        oldStatus: null,
        newStatus: RequisitionStatus.PENDING_VERIFY,
        remark: data.remark,
        createdAt: new Date(Date.now() - (i + 10) * 24 * 60 * 60 * 1000),
      });

      if (data.hasFeedStockIn) {
        traces.push({
          requisitionId: saved.id,
          operator: '李四',
          operatorRole: UserRole.CARER,
          action: '提交入库记录',
          oldStatus: RequisitionStatus.PENDING_VERIFY,
          newStatus: RequisitionStatus.PENDING_VERIFY,
          remark: `入库单号: SI${String(i + 1).padStart(6, '0')}`,
          createdAt: new Date(Date.now() - (i + 8) * 24 * 60 * 60 * 1000),
        });
      }

      if (data.hasBatchRequisition) {
        traces.push({
          requisitionId: saved.id,
          operator: '李四',
          operatorRole: UserRole.CARER,
          action: '提交批次领用记录',
          oldStatus: RequisitionStatus.PENDING_VERIFY,
          newStatus: RequisitionStatus.PENDING_VERIFY,
          remark: `批次号: PIG-BATCH-${1001 + i}`,
          createdAt: new Date(Date.now() - (i + 6) * 24 * 60 * 60 * 1000),
        });
      }

      if (data.hasConsumptionCheck) {
        traces.push({
          requisitionId: saved.id,
          operator: '王五',
          operatorRole: UserRole.VET_MANAGER,
          action: '提交消耗核对记录',
          oldStatus: RequisitionStatus.PENDING_VERIFY,
          newStatus: RequisitionStatus.PENDING_VERIFY,
          remark: `核对结果: ${i % 3 === 0 ? '不通过' : '通过'}`,
          createdAt: new Date(Date.now() - (i + 4) * 24 * 60 * 60 * 1000),
        });
      }

      const failReasons = [
        '饲料入库数量与领用单不符',
        '批次领用记录缺少栏舍签字',
        '消耗核对差异超过5%，需重新核实',
      ];

      if (data.status === RequisitionStatus.VERIFY_FAILED) {
        const failRemark = failReasons[i % failReasons.length];
        traces.push({
          requisitionId: saved.id,
          operator: '王五',
          operatorRole: UserRole.VET_MANAGER,
          action: '核验不通过',
          oldStatus: RequisitionStatus.PENDING_VERIFY,
          newStatus: RequisitionStatus.VERIFY_FAILED,
          remark: failRemark,
          createdAt: new Date(Date.now() - (i + 2) * 24 * 60 * 60 * 1000),
        });

        const exception = this.exceptionRepository.create({
          requisitionId: saved.id,
          type: ExceptionType.VERIFY_ERROR,
          message: failRemark,
          detail: failRemark,
          operator: '王五',
          createdAt: new Date(Date.now() - (i + 2) * 24 * 60 * 60 * 1000),
        });
        await this.exceptionRepository.save(exception);
      }

      if (data.status === RequisitionStatus.VERIFY_COMPLETED) {
        traces.push({
          requisitionId: saved.id,
          operator: '王五',
          operatorRole: UserRole.VET_MANAGER,
          action: '核验通过',
          oldStatus: RequisitionStatus.PENDING_VERIFY,
          newStatus: RequisitionStatus.PENDING_VERIFY,
          remark: '核验通过，待场长归档',
          createdAt: new Date(Date.now() - (i + 3) * 24 * 60 * 60 * 1000),
        });
        traces.push({
          requisitionId: saved.id,
          operator: '赵六',
          operatorRole: UserRole.FARM_MANAGER,
          action: '归档完成',
          oldStatus: RequisitionStatus.PENDING_VERIFY,
          newStatus: RequisitionStatus.VERIFY_COMPLETED,
          remark: '归档完成，流程结束',
          createdAt: new Date(Date.now() - (i + 1) * 24 * 60 * 60 * 1000),
        });
      }

      for (const traceData of traces) {
        const trace = this.traceRepository.create(traceData);
        await this.traceRepository.save(trace);
      }

      const missingTypes = [];
      if (!data.hasFeedStockIn) missingTypes.push('饲料入库证据');
      if (!data.hasBatchRequisition) missingTypes.push('批次领用证据');
      if (!data.hasConsumptionCheck) missingTypes.push('消耗核对证据');

      if (missingTypes.length > 0 && data.status !== RequisitionStatus.VERIFY_COMPLETED) {
        const missingMsg = `缺少证据: ${missingTypes.join('、')}`;
        const exception = this.exceptionRepository.create({
          requisitionId: saved.id,
          type: ExceptionType.EVIDENCE_MISSING,
          message: missingMsg,
          detail: missingMsg,
          operator: '系统',
          createdAt: new Date(Date.now() - (i + 5) * 24 * 60 * 60 * 1000),
        });
        await this.exceptionRepository.save(exception);
      }
    }

    console.log('领用单种子数据创建完成');
  }
}

import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import * as bcrypt from 'bcryptjs';
import { UserService } from '../user/user.service';
import { RoomService } from '../room/room.service';
import { ProcessTraceService } from '../process-trace/process-trace.service';
import { AttachmentService } from '../attachment/attachment.service';
import { LeaseApplication } from '../entities/lease-application.entity';
import { UserRole, LeaseStatus, ProcessStage, ExceptionType } from '../constants/enums';

@Injectable()
export class SeedService implements OnModuleInit {
  private readonly logger = new Logger(SeedService.name);

  constructor(
    private userService: UserService,
    private roomService: RoomService,
    private processTraceService: ProcessTraceService,
    private attachmentService: AttachmentService,
    @InjectRepository(LeaseApplication)
    private leaseRepository: Repository<LeaseApplication>,
  ) {}

  async onModuleInit() {
    this.logger.log('开始初始化演示数据...');

    try {
      await this.seedUsers();
      await this.seedRooms();
      await this.seedLeaseApplications();
      this.logger.log('演示数据初始化完成！');
    } catch (e: any) {
      this.logger.error('演示数据初始化失败:', e.message);
    }
  }

  private async seedUsers() {
    this.logger.log('初始化用户数据...');
    const password = await bcrypt.hash('123456', 10);

    await this.userService.create({
      username: 'admin',
      password: '123456',
      realName: '系统管理员',
      role: UserRole.ADMIN,
      storeName: '-',
    });

    await this.userService.create({
      username: 'zhuwuyuan',
      password: '123456',
      realName: '张专员',
      role: UserRole.RENTAL_CLERK,
      storeName: '朝阳门店',
    });

    await this.userService.create({
      username: 'weixiu',
      password: '123456',
      realName: '李协调',
      role: UserRole.MAINTENANCE_COORDINATOR,
      storeName: '朝阳门店',
    });

    await this.userService.create({
      username: 'jingli',
      password: '123456',
      realName: '王经理',
      role: UserRole.STORE_MANAGER,
      storeName: '朝阳门店',
    });

    this.logger.log('用户数据初始化完成');
  }

  private async seedRooms() {
    this.logger.log('初始化房间数据...');

    const rooms = [
      { roomNo: 'A101', building: 'A栋', floor: '1层', roomType: '一居室', status: '空房', monthlyRent: 2500 },
      { roomNo: 'A102', building: 'A栋', floor: '1层', roomType: '两居室', status: '已租', monthlyRent: 3500 },
      { roomNo: 'A103', building: 'A栋', floor: '1层', roomType: '一居室', status: '维修中', monthlyRent: 2600 },
      { roomNo: 'B201', building: 'B栋', floor: '2层', roomType: '三居室', status: '空房', monthlyRent: 4500 },
      { roomNo: 'B202', building: 'B栋', floor: '2层', roomType: '两居室', status: '空房', monthlyRent: 3600 },
      { roomNo: 'B203', building: 'B栋', floor: '2层', roomType: '一居室', status: '空房', monthlyRent: 2800 },
    ];

    for (const room of rooms) {
      await this.roomService.create(room);
    }

    this.logger.log('房间数据初始化完成');
  }

  private async seedLeaseApplications() {
    this.logger.log('初始化租约申请数据...');

    const admin = await this.userService.findByUsername('admin');
    const zhuwuyuan = await this.userService.findByUsername('zhuwuyuan');
    const weixiu = await this.userService.findByUsername('weixiu');
    const jingli = await this.userService.findByUsername('jingli');

    const now = new Date();
    const fiveDaysAgo = new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000);

    const leases = [
      {
        leaseNo: 'LA2024000001',
        tenantName: '张三',
        idCardNo: '110101199001011234',
        phone: '13800138001',
        roomNo: 'A101',
        roomType: '一居室',
        monthlyRent: 2500,
        leaseMonths: 12,
        startDate: '2024-01-15',
        endDate: '2025-01-14',
        status: LeaseStatus.PENDING,
        currentStage: ProcessStage.CHECKIN_HANDOVER,
        createdBy: zhuwuyuan,
        assignedTo: weixiu,
        reviewedBy: null,
        isOverdue: false,
        overdueHours: 0,
        rejectionReason: null,
        hasMissingDocs: false,
        missingDocList: null,
        version: 1,
        createdAt: now,
      },
      {
        leaseNo: 'LA2024000002',
        tenantName: '李四',
        idCardNo: '110101199002022345',
        phone: '13800138002',
        roomNo: 'B201',
        roomType: '三居室',
        monthlyRent: 4500,
        leaseMonths: 6,
        startDate: '2024-02-01',
        endDate: '2024-07-31',
        status: LeaseStatus.PENDING,
        currentStage: ProcessStage.TENANT_SIGNING,
        createdBy: zhuwuyuan,
        assignedTo: null,
        reviewedBy: null,
        isOverdue: false,
        overdueHours: 0,
        rejectionReason: null,
        hasMissingDocs: true,
        missingDocList: '身份证复印件,收入证明',
        version: 1,
        createdAt: now,
      },
      {
        leaseNo: 'LA2024000003',
        tenantName: '王五',
        idCardNo: '110101199003033456',
        phone: '13800138003',
        roomNo: 'B202',
        roomType: '两居室',
        monthlyRent: 3600,
        leaseMonths: 12,
        startDate: '2024-01-10',
        endDate: '2025-01-09',
        status: LeaseStatus.PENDING,
        currentStage: ProcessStage.ROOM_STATUS_CONFIRM,
        createdBy: zhuwuyuan,
        assignedTo: weixiu,
        reviewedBy: null,
        isOverdue: true,
        overdueHours: 96,
        rejectionReason: null,
        hasMissingDocs: false,
        missingDocList: null,
        version: 1,
        createdAt: fiveDaysAgo,
      },
      {
        leaseNo: 'LA2024000004',
        tenantName: '赵六',
        idCardNo: '110101199004044567',
        phone: '13800138004',
        roomNo: 'B203',
        roomType: '一居室',
        monthlyRent: 2800,
        leaseMonths: 6,
        startDate: '2024-02-15',
        endDate: '2024-08-14',
        status: LeaseStatus.PENDING,
        currentStage: ProcessStage.TENANT_SIGNING,
        createdBy: zhuwuyuan,
        assignedTo: null,
        reviewedBy: null,
        isOverdue: false,
        overdueHours: 0,
        rejectionReason: '收入证明金额不足',
        hasMissingDocs: true,
        missingDocList: '补充收入证明',
        version: 1,
        createdAt: now,
      },
      {
        leaseNo: 'LA2024000005',
        tenantName: '钱七',
        idCardNo: '110101199005055678',
        phone: '13800138005',
        roomNo: 'A101',
        roomType: '一居室',
        monthlyRent: 2500,
        leaseMonths: 12,
        startDate: '2024-01-20',
        endDate: '2025-01-19',
        status: LeaseStatus.APPROVED,
        currentStage: ProcessStage.CHECKIN_HANDOVER,
        createdBy: zhuwuyuan,
        assignedTo: weixiu,
        reviewedBy: jingli,
        isOverdue: false,
        overdueHours: 0,
        rejectionReason: null,
        hasMissingDocs: false,
        missingDocList: null,
        version: 1,
        createdAt: now,
      },
      {
        leaseNo: 'LA2024000006',
        tenantName: '孙八',
        idCardNo: '110101199006066789',
        phone: '13800138006',
        roomNo: 'A101',
        roomType: '一居室',
        monthlyRent: 2500,
        leaseMonths: 6,
        startDate: '2023-12-01',
        endDate: '2024-05-31',
        status: LeaseStatus.SYNCED,
        currentStage: ProcessStage.CHECKIN_HANDOVER,
        createdBy: zhuwuyuan,
        assignedTo: weixiu,
        reviewedBy: jingli,
        isOverdue: false,
        overdueHours: 0,
        rejectionReason: null,
        hasMissingDocs: false,
        missingDocList: null,
        version: 1,
        createdAt: now,
      },
      {
        leaseNo: 'LA2024000007',
        tenantName: '测试重复',
        idCardNo: '110101199007077890',
        phone: '13800138007',
        roomNo: 'A101',
        roomType: '一居室',
        monthlyRent: 2500,
        leaseMonths: 12,
        startDate: '2024-02-01',
        endDate: '2025-01-31',
        status: LeaseStatus.PENDING,
        currentStage: ProcessStage.ROOM_STATUS_CONFIRM,
        createdBy: zhuwuyuan,
        assignedTo: weixiu,
        reviewedBy: null,
        isOverdue: false,
        overdueHours: 0,
        rejectionReason: null,
        hasMissingDocs: false,
        missingDocList: null,
        version: 1,
        createdAt: now,
      },
      {
        leaseNo: 'LA2024000008',
        tenantName: '周九',
        idCardNo: '110101199008088901',
        phone: '13800138008',
        roomNo: 'B201',
        roomType: '三居室',
        monthlyRent: 4500,
        leaseMonths: 12,
        startDate: '2024-01-25',
        endDate: '2025-01-24',
        status: LeaseStatus.PENDING,
        currentStage: ProcessStage.TENANT_SIGNING,
        createdBy: zhuwuyuan,
        assignedTo: null,
        reviewedBy: null,
        isOverdue: false,
        overdueHours: 0,
        rejectionReason: null,
        hasMissingDocs: false,
        missingDocList: null,
        version: 2,
        createdAt: now,
      },
    ];

    const savedLeases: any[] = [];
    for (const leaseData of leases) {
      const existing = await this.leaseRepository.findOne({
        where: { leaseNo: leaseData.leaseNo },
      });
      if (existing) {
        savedLeases.push(existing);
        continue;
      }
      const lease = this.leaseRepository.create({
        id: uuidv4(),
        ...leaseData,
      });
      const saved = await this.leaseRepository.save(lease);
      savedLeases.push(saved);
    }

    for (const lease of savedLeases) {
      await this.processTraceService.create({
        leaseApplicationId: lease.id,
        operatorId: zhuwuyuan?.id,
        operatorName: zhuwuyuan?.realName || '张专员',
        operatorRole: zhuwuyuan?.role || UserRole.RENTAL_CLERK,
        action: '创建租约申请',
        fromStatus: '-',
        toStatus: LeaseStatus.PENDING,
        stage: ProcessStage.TENANT_SIGNING,
        remark: '系统初始化演示数据',
      });

      if (lease.currentStage === ProcessStage.ROOM_STATUS_CONFIRM ||
          lease.currentStage === ProcessStage.CHECKIN_HANDOVER) {
        await this.processTraceService.create({
          leaseApplicationId: lease.id,
          operatorId: zhuwuyuan?.id,
          operatorName: zhuwuyuan?.realName || '张专员',
          operatorRole: zhuwuyuan?.role || UserRole.RENTAL_CLERK,
          action: '推进至房态确认',
          fromStatus: ProcessStage.TENANT_SIGNING,
          toStatus: ProcessStage.ROOM_STATUS_CONFIRM,
          stage: ProcessStage.ROOM_STATUS_CONFIRM,
          remark: '房态确认已完成',
        });
      }

      if (lease.currentStage === ProcessStage.CHECKIN_HANDOVER) {
        await this.processTraceService.create({
          leaseApplicationId: lease.id,
          operatorId: weixiu?.id,
          operatorName: weixiu?.realName || '李协调',
          operatorRole: weixiu?.role || UserRole.MAINTENANCE_COORDINATOR,
          action: '推进至入住交接',
          fromStatus: ProcessStage.ROOM_STATUS_CONFIRM,
          toStatus: ProcessStage.CHECKIN_HANDOVER,
          stage: ProcessStage.CHECKIN_HANDOVER,
          remark: '房间检查完成',
        });
      }

      if (lease.status === LeaseStatus.APPROVED || lease.status === LeaseStatus.SYNCED) {
        await this.processTraceService.create({
          leaseApplicationId: lease.id,
          operatorId: jingli?.id,
          operatorName: jingli?.realName || '王经理',
          operatorRole: jingli?.role || UserRole.STORE_MANAGER,
          action: '审核通过',
          fromStatus: LeaseStatus.PENDING,
          toStatus: LeaseStatus.APPROVED,
          stage: lease.currentStage,
          remark: '审核通过',
        });
      }

      if (lease.status === LeaseStatus.SYNCED) {
        await this.processTraceService.create({
          leaseApplicationId: lease.id,
          operatorId: jingli?.id,
          operatorName: jingli?.realName || '王经理',
          operatorRole: jingli?.role || UserRole.STORE_MANAGER,
          action: '同步归档',
          fromStatus: LeaseStatus.APPROVED,
          toStatus: LeaseStatus.SYNCED,
          stage: lease.currentStage,
          remark: '已同步归档',
        });
      }

      if (lease.leaseNo === 'LA2024000004') {
        await this.processTraceService.create({
          leaseApplicationId: lease.id,
          operatorId: jingli?.id,
          operatorName: jingli?.realName || '王经理',
          operatorRole: jingli?.role || UserRole.STORE_MANAGER,
          action: '退回补正',
          fromStatus: LeaseStatus.PENDING,
          toStatus: LeaseStatus.PENDING,
          stage: lease.currentStage,
          remark: '请补充收入证明后重新提交',
          failureReason: '收入证明金额不足，需补充近6个月银行流水',
          exceptionType: ExceptionType.MATERIAL,
        });
      }

      if (lease.leaseNo === 'LA2024000003') {
        await this.processTraceService.create({
          leaseApplicationId: lease.id,
          operatorId: admin?.id,
          operatorName: admin?.realName || '系统管理员',
          operatorRole: admin?.role || UserRole.ADMIN,
          action: '超时标记',
          fromStatus: lease.status,
          toStatus: lease.status,
          stage: lease.currentStage,
          remark: '超期未处理96小时',
          exceptionType: ExceptionType.TIMELIMIT,
          failureReason: '租约申请创建已超过72小时',
        });
      }

      if (lease.leaseNo === 'LA2024000008') {
        await this.processTraceService.create({
          leaseApplicationId: lease.id,
          operatorId: weixiu?.id,
          operatorName: weixiu?.realName || '李协调',
          operatorRole: weixiu?.role || UserRole.MAINTENANCE_COORDINATOR,
          action: '状态冲突拦截',
          fromStatus: lease.status,
          toStatus: lease.status,
          stage: lease.currentStage,
          remark: '用于演示乐观锁覆盖写入拦截',
          failureReason: '当前阶段不允许直接推进至下一环节',
          exceptionType: ExceptionType.STATUS,
        });
      }

      await this.attachmentService.create({
        leaseApplicationId: lease.id,
        fileName: `租赁合同_${lease.leaseNo}.pdf`,
        fileType: 'application/pdf',
        fileSize: 102400 + Math.floor(Math.random() * 100000),
        uploadedBy: zhuwuyuan?.realName || '张专员',
        operatorId: zhuwuyuan?.id,
        operatorName: zhuwuyuan?.realName || '张专员',
        operatorRole: zhuwuyuan?.role || UserRole.RENTAL_CLERK,
      });

      await this.attachmentService.create({
        leaseApplicationId: lease.id,
        fileName: `身份证照片_${lease.leaseNo}.jpg`,
        fileType: 'image/jpeg',
        fileSize: 512000 + Math.floor(Math.random() * 500000),
        uploadedBy: zhuwuyuan?.realName || '张专员',
        operatorId: zhuwuyuan?.id,
        operatorName: zhuwuyuan?.realName || '张专员',
        operatorRole: zhuwuyuan?.role || UserRole.RENTAL_CLERK,
      });
    }

    this.logger.log('租约申请数据初始化完成');
  }
}

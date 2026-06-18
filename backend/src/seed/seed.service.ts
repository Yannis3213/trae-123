import { Injectable, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User, UserRole } from '../entities/user.entity';
import { RentReturnApplication, ApplicationStatus, Priority, ExceptionType } from '../entities/rent-return-application.entity';
import { OperationLog } from '../entities/operation-log.entity';

@Injectable()
export class SeedService implements OnModuleInit {
  constructor(
    @InjectRepository(User)
    private userRepository: Repository<User>,
    @InjectRepository(RentReturnApplication)
    private appRepository: Repository<RentReturnApplication>,
    @InjectRepository(OperationLog)
    private logRepository: Repository<OperationLog>,
  ) {}

  async onModuleInit() {
    const userCount = await this.userRepository.count();
    if (userCount === 0) {
      await this.seedUsers();
    }
    const appCount = await this.appRepository.count();
    if (appCount === 0) {
      await this.seedApplications();
    }
  }

  private async seedUsers() {
    const users: Partial<User>[] = [
      { username: 'rental1', password: '123456', realName: '张租务', role: 'rental_staff' as UserRole },
      { username: 'rental2', password: '123456', realName: '李租务', role: 'rental_staff' as UserRole },
      { username: 'maint1', password: '123456', realName: '王维修', role: 'maintenance_staff' as UserRole },
      { username: 'maint2', password: '123456', realName: '赵维修', role: 'maintenance_staff' as UserRole },
      { username: 'manager1', password: '123456', realName: '陈经理', role: 'store_manager' as UserRole },
    ];
    for (const u of users) {
      await this.userRepository.save(this.userRepository.create(u));
    }
    console.log('Seed: users created');
  }

  private async seedApplications() {
    const rentalStaff = await this.userRepository.findOne({ where: { role: 'rental_staff' } });
    const maintStaff = await this.userRepository.findOne({ where: { role: 'maintenance_staff' } });
    const storeManager = await this.userRepository.findOne({ where: { role: 'store_manager' } });

    const today = new Date();
    const toISO = (d: Date) => d.toISOString().split('T')[0];
    const addDays = (d: Date, n: number) => { const nd = new Date(d); nd.setDate(nd.getDate() + n); return nd; };

    const sampleData: Partial<RentReturnApplication>[] = [
      {
        applicationNo: 'TZ20260601001', tenantName: '刘小明', tenantPhone: '13800138001',
        roomNo: 'A1-101', scheduledReturnDate: toISO(addDays(today, -2)), actualReturnDate: toISO(addDays(today, -1)),
        status: 'closed' as ApplicationStatus, priority: 'medium' as Priority,
        exceptionType: 'normal' as ExceptionType, exceptionReason: null,
        deadline: toISO(addDays(today, 3)),
        depositAmount: 3000, deductionAmount: 0, actualRefundAmount: 3000,
        deductionItems: null, roomInspectionNotes: '房屋状况良好，无损坏',
        evidenceFiles: '["inspection_photo_1.jpg","inspection_photo_2.jpg"]',
        correctionNotes: null, creatorId: rentalStaff?.id, handlerId: maintStaff?.id, reviewerId: storeManager?.id,
      },
      {
        applicationNo: 'TZ20260601002', tenantName: '陈小红', tenantPhone: '13800138002',
        roomNo: 'A2-203', scheduledReturnDate: toISO(addDays(today, 1)), actualReturnDate: null,
        status: 'pending_dispatch' as ApplicationStatus, priority: 'high' as Priority,
        exceptionType: 'normal' as ExceptionType, exceptionReason: null,
        deadline: toISO(addDays(today, 5)),
        depositAmount: 3500, deductionAmount: 0, actualRefundAmount: 0,
        deductionItems: null, roomInspectionNotes: null, evidenceFiles: null,
        correctionNotes: null, creatorId: rentalStaff?.id, handlerId: null, reviewerId: null,
      },
      {
        applicationNo: 'TZ20260601003', tenantName: '王大力', tenantPhone: '13800138003',
        roomNo: 'B1-305', scheduledReturnDate: toISO(addDays(today, 0)), actualReturnDate: null,
        status: 'processing' as ApplicationStatus, priority: 'urgent' as Priority,
        exceptionType: 'missing_evidence' as ExceptionType,
        exceptionReason: '缺少厨房墙面瓷砖损坏的照片证据',
        deadline: toISO(addDays(today, -1)),
        depositAmount: 4000, deductionAmount: 500, actualRefundAmount: 0,
        deductionItems: '[{"item":"墙面瓷砖修复","amount":500}]', roomInspectionNotes: '厨房墙面瓷砖破损2块',
        evidenceFiles: '["inspection_photo_1.jpg"]', correctionNotes: null,
        creatorId: rentalStaff?.id, handlerId: maintStaff?.id, reviewerId: null,
      },
      {
        applicationNo: 'TZ20260601004', tenantName: '赵丽华', tenantPhone: '13800138004',
        roomNo: 'A1-502', scheduledReturnDate: toISO(addDays(today, -3)), actualReturnDate: null,
        status: 'processing' as ApplicationStatus, priority: 'high' as Priority,
        exceptionType: 'returned_for_correction' as ExceptionType,
        exceptionReason: '扣款明细描述不清，请重新填写',
        deadline: toISO(addDays(today, -2)),
        depositAmount: 2800, deductionAmount: 300, actualRefundAmount: 0,
        deductionItems: '[{"item":"门锁损坏","amount":300}]',
        roomInspectionNotes: '入户门锁损坏',
        evidenceFiles: '["lock_photo.jpg"]',
        correctionNotes: '需要补充门锁型号和维修报价单',
        creatorId: rentalStaff?.id, handlerId: maintStaff?.id, reviewerId: null,
      },
      {
        applicationNo: 'TZ20260601005', tenantName: '孙志强', tenantPhone: '13800138005',
        roomNo: 'B2-110', scheduledReturnDate: toISO(addDays(today, 2)), actualReturnDate: null,
        status: 'pending_dispatch' as ApplicationStatus, priority: 'medium' as Priority,
        exceptionType: 'normal' as ExceptionType, exceptionReason: null,
        deadline: toISO(addDays(today, 7)),
        depositAmount: 3200, deductionAmount: 0, actualRefundAmount: 0,
        deductionItems: null, roomInspectionNotes: null, evidenceFiles: null,
        correctionNotes: null, creatorId: rentalStaff?.id, handlerId: null, reviewerId: null,
      },
      {
        applicationNo: 'TZ20260601006', tenantName: '周美琳', tenantPhone: '13800138006',
        roomNo: 'A3-408', scheduledReturnDate: toISO(addDays(today, -1)), actualReturnDate: null,
        status: 'processing' as ApplicationStatus, priority: 'urgent' as Priority,
        exceptionType: 'overdue' as ExceptionType,
        exceptionReason: '超过截止日期未完成复核',
        deadline: toISO(addDays(today, -5)),
        depositAmount: 3600, deductionAmount: 200, actualRefundAmount: 0,
        deductionItems: '[{"item":"窗帘清洁","amount":200}]',
        roomInspectionNotes: '客厅窗帘需要清洁',
        evidenceFiles: '["curtain_photo.jpg"]', correctionNotes: null,
        creatorId: rentalStaff?.id, handlerId: maintStaff?.id, reviewerId: null,
      },
      {
        applicationNo: 'TZ20260601007', tenantName: '吴建国', tenantPhone: '13800138007',
        roomNo: 'C1-202', scheduledReturnDate: toISO(addDays(today, 3)), actualReturnDate: null,
        status: 'pending_dispatch' as ApplicationStatus, priority: 'low' as Priority,
        exceptionType: 'normal' as ExceptionType, exceptionReason: null,
        deadline: toISO(addDays(today, 10)),
        depositAmount: 2500, deductionAmount: 0, actualRefundAmount: 0,
        deductionItems: null, roomInspectionNotes: null, evidenceFiles: null,
        correctionNotes: null, creatorId: rentalStaff?.id, handlerId: null, reviewerId: null,
      },
      {
        applicationNo: 'TZ20260601008', tenantName: '郑小燕', tenantPhone: '13800138008',
        roomNo: 'B3-601', scheduledReturnDate: toISO(addDays(today, 0)), actualReturnDate: null,
        status: 'processing' as ApplicationStatus, priority: 'high' as Priority,
        exceptionType: 'status_conflict' as ExceptionType,
        exceptionReason: '维修协调员标记已完成但门店经理未复核',
        deadline: toISO(addDays(today, 1)),
        depositAmount: 4500, deductionAmount: 800, actualRefundAmount: 0,
        deductionItems: '[{"item":"地板划痕修复","amount":500},{"item":"灯具更换","amount":300}]',
        roomInspectionNotes: '卧室地板有多处划痕，阳台灯具损坏',
        evidenceFiles: '["floor_photo.jpg","light_photo.jpg"]', correctionNotes: null,
        creatorId: rentalStaff?.id, handlerId: maintStaff?.id, reviewerId: null,
      },
    ];

    for (const data of sampleData) {
      await this.appRepository.save(this.appRepository.create(data));
    }
    console.log('Seed: applications created');
  }
}

import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { CertificateApplication } from '../entities/certificate-application.entity';
import { AuditTrail } from '../entities/audit-trail.entity';
import { User } from '../entities/user.entity';
import {
  CreateCertificateDto,
  ProcessCertificateDto,
  UpdateWarningDto,
} from '../dto/certificate.dto';
import { CertificateStatus, Role, WarningLevel } from '../types';

const STATUS_FLOW: Record<Role, CertificateStatus[]> = {
  招生顾问: ['待签收', '异常回传'],
  教务主管: ['签收完成', '缺料', '退回补正', '状态冲突'],
  校务负责人: ['顺利办结', '超时'],
};

@Injectable()
export class CertificateService {
  constructor(
    @InjectRepository(CertificateApplication)
    private readonly appRepo: Repository<CertificateApplication>,
    @InjectRepository(AuditTrail)
    private readonly auditRepo: Repository<AuditTrail>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
  ) {}

  generateApplicationNo(): string {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const rand = Math.floor(Math.random() * 9000 + 1000);
    return `ZSZS${y}${m}${rand}`;
  }

  calculateWarningLevel(deadline: string, status: CertificateStatus): WarningLevel {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const dl = new Date(deadline);
    const diffDays = Math.ceil((dl.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

    if (['顺利办结', '签收完成'].includes(status)) return '无';
    if (diffDays < 0) return '红色预警';
    if (diffDays <= 2) return '红色预警';
    if (diffDays <= 5) return '橙色预警';
    if (diffDays <= 10) return '黄色预警';
    return '无';
  }

  async create(dto: CreateCertificateDto): Promise<CertificateApplication> {
    const app = this.appRepo.create({
      applicationNo: this.generateApplicationNo(),
      studentName: dto.studentName,
      idCardNo: dto.idCardNo,
      certificateType: dto.certificateType,
      certificateLevel: dto.certificateLevel,
      applyDate: dto.applyDate,
      deadline: dto.deadline,
      status: '待签收',
      priority: dto.priority || '中',
      currentHandlerRole: '招生顾问',
      currentHandler: dto.responsiblePerson,
      responsiblePerson: dto.responsiblePerson,
      exceptionTag: dto.exceptionTag || '',
      attachments: dto.attachments || [],
      processingResult: null,
      processingNote: '',
      returnReason: '',
      version: 1,
      auditRemark: '新建证书申请单',
      isMonthEndQueue: dto.isMonthEndQueue !== false,
      warningLevel: this.calculateWarningLevel(dto.deadline, '待签收'),
    });

    const saved = await this.appRepo.save(app);

    await this.auditRepo.save({
      applicationId: saved.id,
      action: '新建证书申请单',
      operatorRole: '招生顾问',
      operator: dto.responsiblePerson,
      fromStatus: '',
      toStatus: '待签收',
      remark: '系统创建，申请单号：' + saved.applicationNo,
      version: 1,
    });

    return this.findOne(saved.id);
  }

  async findAll(params?: {
    status?: CertificateStatus;
    role?: Role;
    isMonthEndQueue?: boolean;
    warningLevel?: string;
  }): Promise<CertificateApplication[]> {
    const qb = this.appRepo
      .createQueryBuilder('app')
      .leftJoinAndSelect('app.auditTrails', 'audit')
      .orderBy('app.createdAt', 'DESC');

    if (params?.status) qb.andWhere('app.status = :status', { status: params.status });
    if (params?.role) {
      const allowed: CertificateStatus[] = STATUS_FLOW[params.role] || [];
      if (allowed.length > 0) qb.andWhere('app.status IN (:...allowed)', { allowed });
    }
    if (params?.isMonthEndQueue !== undefined) {
      qb.andWhere('app.isMonthEndQueue = :q', { q: params.isMonthEndQueue });
    }
    if (params?.warningLevel && params.warningLevel !== '全部') {
      qb.andWhere('app.warningLevel = :wl', { wl: params.warningLevel });
    }

    return qb.getMany();
  }

  async findOne(id: string): Promise<CertificateApplication> {
    const app = await this.appRepo
      .createQueryBuilder('app')
      .leftJoinAndSelect('app.auditTrails', 'audit')
      .where('app.id = :id', { id })
      .orderBy('audit.createdAt', 'ASC')
      .getOne();

    if (!app) throw new NotFoundException('证书申请单不存在');
    return app;
  }

  async process(id: string, dto: ProcessCertificateDto): Promise<CertificateApplication> {
    const app = await this.findOne(id);

    const allowedNext = STATUS_FLOW[dto.operatorRole] || [];
    if (!allowedNext.includes(dto.targetStatus)) {
      throw new BadRequestException(
        `${dto.operatorRole}无权流转到「${dto.targetStatus}」，允许状态：${allowedNext.join('、')}`,
      );
    }

    const fromStatus = app.status;
    const toStatus = dto.targetStatus;

    if (dto.newAttachments && dto.newAttachments.length > 0) {
      app.attachments = [...app.attachments, ...dto.newAttachments];
    }
    if (dto.processingResult) app.processingResult = dto.processingResult;
    if (dto.processingNote) app.processingNote = dto.processingNote;
    if (dto.returnReason) app.returnReason = dto.returnReason;
    if (dto.auditRemark) app.auditRemark = dto.auditRemark;
    if (dto.nextHandler) app.currentHandler = dto.nextHandler;
    if (dto.nextHandlerRole) app.currentHandlerRole = dto.nextHandlerRole;

    app.status = toStatus;
    app.version = app.version + 1;
    app.warningLevel = this.calculateWarningLevel(app.deadline, toStatus);

    const saved = await this.appRepo.save(app);

    await this.auditRepo.save({
      applicationId: id,
      action: this.getActionName(fromStatus, toStatus),
      operatorRole: dto.operatorRole,
      operator: dto.operator,
      fromStatus,
      toStatus,
      remark: dto.auditRemark || dto.returnReason || dto.processingNote || '',
      version: app.version,
    });

    return this.findOne(id);
  }

  getActionName(from: string, to: string): string {
    if (!from && to === '待签收') return '新建证书申请单';
    if (to === '异常回传') return '异常回传';
    if (to === '签收完成') return '签收完成';
    if (to === '顺利办结') return '顺利办结';
    if (to === '缺料') return '标记缺料';
    if (to === '超时') return '标记超时';
    if (to === '退回补正') return '退回补正';
    if (to === '状态冲突') return '标记状态冲突';
    if (to === '待签收') return '退回至待签收';
    return `状态变更：${from} → ${to}`;
  }

  async batchProcess(ids: string[], dto: ProcessCertificateDto): Promise<{
    success: string[];
    failed: { id: string; error: string }[];
  }> {
    const success: string[] = [];
    const failed: { id: string; error: string }[] = [];

    for (const id of ids) {
      try {
        await this.process(id, dto);
        success.push(id);
      } catch (e: any) {
        failed.push({ id, error: e.message });
      }
    }
    return { success, failed };
  }

  async updateWarning(id: string, dto: UpdateWarningDto): Promise<CertificateApplication> {
    const app = await this.findOne(id);
    app.warningLevel = dto.warningLevel;
    await this.appRepo.save(app);
    return this.findOne(id);
  }

  async refreshAllWarnings(): Promise<{ updated: number }> {
    const all = await this.appRepo.find();
    let count = 0;
    for (const app of all) {
      const newLevel = this.calculateWarningLevel(app.deadline, app.status);
      if (newLevel !== app.warningLevel) {
        app.warningLevel = newLevel;
        await this.appRepo.save(app);
        count++;
      }
    }
    return { updated: count };
  }

  async getAuditTrails(applicationId: string): Promise<AuditTrail[]> {
    return this.auditRepo.find({
      where: { applicationId },
      order: { createdAt: 'ASC' },
    });
  }

  async getUsers(): Promise<User[]> {
    return this.userRepo.find();
  }

  async login(username: string, password: string): Promise<User> {
    const user = await this.userRepo.findOne({ where: { username } });
    if (!user || user.password !== password) {
      throw new BadRequestException('账号或密码错误');
    }
    return user;
  }

  async getMonthEndQueue(): Promise<{
    items: CertificateApplication[];
    stats: {
      total: number;
      pending: number;
      warning: number;
      completed: number;
      byRole: Record<string, number>;
      byWarning: Record<string, number>;
    };
  }> {
    const items = await this.findAll({ isMonthEndQueue: true });

    const stats = {
      total: items.length,
      pending: items.filter((i) => ['待签收', '异常回传'].includes(i.status)).length,
      warning: items.filter((i) => i.warningLevel !== '无').length,
      completed: items.filter((i) => ['顺利办结', '签收完成'].includes(i.status)).length,
      byRole: {
        招生顾问: items.filter((i) => i.currentHandlerRole === '招生顾问').length,
        教务主管: items.filter((i) => i.currentHandlerRole === '教务主管').length,
        校务负责人: items.filter((i) => i.currentHandlerRole === '校务负责人').length,
      },
      byWarning: {
        红色预警: items.filter((i) => i.warningLevel === '红色预警').length,
        橙色预警: items.filter((i) => i.warningLevel === '橙色预警').length,
        黄色预警: items.filter((i) => i.warningLevel === '黄色预警').length,
        无: items.filter((i) => i.warningLevel === '无').length,
      },
    };

    return { items, stats };
  }
}

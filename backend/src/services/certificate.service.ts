import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CertificateApplication } from '../entities/certificate-application.entity';
import { AuditTrail } from '../entities/audit-trail.entity';
import { User } from '../entities/user.entity';
import {
  CreateCertificateDto,
  ProcessCertificateDto,
  UpdateWarningDto,
} from '../dto/certificate.dto';
import { CertificateStatus, Role, WarningLevel } from '../types';

type TransitionMap = Record<string, Partial<Record<Role, { target: CertificateStatus; label: string }[]>>>;

const TRANSITIONS: TransitionMap = {
  待签收: {
    招生顾问: [
      { target: '异常回传', label: '异常回传（材料/信息存在异常）' },
      { target: '签收完成', label: '签收完成，转交教务主管' },
    ],
  },
  异常回传: {
    招生顾问: [
      { target: '待签收', label: '重新签收' },
      { target: '签收完成', label: '异常已处理，签收完成转交教务主管' },
    ],
  },
  签收完成: {
    教务主管: [
      { target: '缺料', label: '标记缺料（申报材料不完整）' },
      { target: '退回补正', label: '退回补正（退回招生顾问修正）' },
      { target: '状态冲突', label: '标记状态冲突（数据源不一致）' },
      { target: '顺利办结', label: '建议顺利办结，转交校务负责人' },
    ],
  },
  退回补正: {
    招生顾问: [
      { target: '待签收', label: '补正完成，重新签收' },
      { target: '签收完成', label: '补正完成，签收转交教务主管' },
    ],
  },
  缺料: {
    教务主管: [
      { target: '签收完成', label: '材料已补齐，继续处理' },
      { target: '退回补正', label: '退回补正（退回招生顾问）' },
    ],
  },
  状态冲突: {
    教务主管: [
      { target: '签收完成', label: '冲突已解决，继续处理' },
      { target: '缺料', label: '冲突致材料缺失' },
    ],
  },
  顺利办结: {
    校务负责人: [
      { target: '顺利办结', label: '最终顺利办结（确认通过）' },
      { target: '缺料', label: '标记缺料' },
      { target: '退回补正', label: '退回补正（退回招生顾问修正）' },
      { target: '待签收', label: '退回至待签收（驳回）' },
    ],
  },
  超时: {
    校务负责人: [
      { target: '顺利办结', label: '最终顺利办结' },
      { target: '缺料', label: '标记缺料' },
      { target: '退回补正', label: '退回补正' },
      { target: '待签收', label: '退回至待签收' },
    ],
  },
};

function getNextRole(targetStatus: CertificateStatus): Role {
  if (['待签收', '异常回传', '退回补正'].includes(targetStatus)) return '招生顾问';
  if (['签收完成', '缺料', '状态冲突'].includes(targetStatus)) return '教务主管';
  return '校务负责人';
}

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

    if (['顺利办结'].includes(status)) return '无';
    if (diffDays < 0) return '红色预警';
    if (diffDays <= 2) return '红色预警';
    if (diffDays <= 5) return '橙色预警';
    if (diffDays <= 10) return '黄色预警';
    return '无';
  }

  getAvailableTransitions(currentStatus: CertificateStatus, role: Role, isFinalized?: boolean) {
    if (isFinalized) return [];
    return TRANSITIONS[currentStatus]?.[role] || [];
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
      finalOpinion: '',
      isFinalized: false,
      completedAt: '',
      finalHandler: '',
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
      processingResult: '',
      returnReason: '',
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
      const roleStatuses = new Set<CertificateStatus>();
      for (const statusKey of Object.keys(TRANSITIONS)) {
        if (TRANSITIONS[statusKey][params.role]) {
          roleStatuses.add(statusKey as CertificateStatus);
        }
      }
      if (roleStatuses.size > 0) {
        qb.andWhere('app.status IN (:...roleStatuses)', { roleStatuses: [...roleStatuses] });
      } else {
        qb.andWhere('1 = 0');
      }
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

  async process(id: string, dto: ProcessCertificateDto, isBatch = false): Promise<CertificateApplication> {
    const app = await this.findOne(id);

    if (app.isFinalized) {
      throw new BadRequestException(
        `[已最终办结] 证书申请单「${app.applicationNo}」已最终办结，不可再流转`,
      );
    }

    const allowed = this.getAvailableTransitions(app.status, dto.operatorRole, app.isFinalized);
    const matched = allowed.find((t) => t.target === dto.targetStatus);

    if (!matched) {
      const allowedLabels = allowed.map((t) => `「${t.target}」(${t.label})`).join('、');
      throw new BadRequestException(
        `[状态机不允许] 当前状态「${app.status}」下，${dto.operatorRole}无权流转到「${dto.targetStatus}」；` +
        (allowed.length > 0 ? `可执行操作：${allowedLabels}` : '当前岗位无可执行操作'),
      );
    }

    const fromStatus = app.status;
    const toStatus = dto.targetStatus;

    if (dto.newAttachments && dto.newAttachments.length > 0) {
      app.attachments = [...app.attachments, ...dto.newAttachments];
    }

    const isFinalConfirm =
      (fromStatus === '顺利办结' && toStatus === '顺利办结' && dto.operatorRole === '校务负责人') ||
      (fromStatus === '超时' && toStatus === '顺利办结' && dto.operatorRole === '校务负责人');

    if (dto.processingResult) app.processingResult = dto.processingResult;
    if (isFinalConfirm) app.processingResult = '顺利办结';
    if (dto.processingNote) app.processingNote = dto.processingNote;
    if (dto.returnReason) app.returnReason = dto.returnReason;
    if (dto.auditRemark) app.auditRemark = dto.auditRemark;

    if (isFinalConfirm) {
      app.isFinalized = true;
      app.finalOpinion = dto.auditRemark || '校务负责人最终顺利办结';
      app.completedAt = new Date().toISOString();
      app.finalHandler = dto.operator;
    } else if (dto.operatorRole === '教务主管' && toStatus === '顺利办结') {
      app.auditRemark = dto.auditRemark || '教务主管建议顺利办结';
    }

    const nextRole = getNextRole(toStatus);
    const defaultHandler = await this.userRepo.findOne({ where: { role: nextRole } });
    app.currentHandler = dto.nextHandler || defaultHandler?.realName || app.currentHandler;
    app.currentHandlerRole = nextRole;

    if (isFinalConfirm) {
      app.currentHandlerRole = '校务负责人';
      app.currentHandler = dto.operator;
    }

    app.status = toStatus;
    app.version = app.version + 1;
    app.warningLevel = this.calculateWarningLevel(app.deadline, toStatus);

    const isSelfLoop = fromStatus === toStatus;
    if (isSelfLoop && ['退回补正', '异常回传', '缺料'].includes(toStatus)) {
      if (dto.returnReason) app.exceptionTag = dto.returnReason;
    }

    await this.appRepo.save(app);

    const actionName = isFinalConfirm
      ? '校务负责人最终顺利办结'
      : this.getActionName(fromStatus, toStatus, dto.operatorRole);

    const remarkPieces: string[] = [];
    if (isBatch) remarkPieces.push('【批量处理】');
    if (dto.auditRemark) remarkPieces.push(dto.auditRemark);
    if (dto.returnReason) remarkPieces.push(`退回原因：${dto.returnReason}`);
    if (dto.processingNote) remarkPieces.push(dto.processingNote);

    await this.auditRepo.save({
      applicationId: id,
      action: actionName,
      operatorRole: dto.operatorRole,
      operator: dto.operator,
      fromStatus,
      toStatus,
      processingResult: dto.processingResult || (isFinalConfirm ? '顺利办结' : '') || '',
      returnReason: dto.returnReason || '',
      remark: remarkPieces.join('；') || actionName,
      batchResult: isBatch ? '成功' : '',
      batchError: '',
      failureType: '',
      currentStatus: fromStatus,
      version: app.version,
    });

    return this.findOne(id);
  }

  getActionName(from: string, to: string, role: Role): string {
    if (!from && to === '待签收') return '新建证书申请单';
    if (to === '异常回传') return '招生顾问异常回传';
    if (from === '异常回传' && to === '待签收') return '招生顾问重新签收';
    if (from === '异常回传' && to === '签收完成') return '招生顾问异常处理后签收完成';
    if (to === '签收完成' && role === '招生顾问') return '招生顾问签收完成';
    if (to === '缺料' && role === '教务主管') return '教务主管标记缺料';
    if (to === '缺料' && role === '校务负责人') return '校务负责人标记缺料';
    if (to === '退回补正' && role === '教务主管') return '教务主管退回补正';
    if (to === '退回补正' && role === '校务负责人') return '校务负责人退回补正';
    if (to === '状态冲突') return '教务主管标记状态冲突';
    if (to === '顺利办结' && role === '教务主管') return '教务主管建议顺利办结';
    if (to === '顺利办结' && role === '校务负责人') return '校务负责人最终顺利办结';
    if (to === '待签收' && role === '校务负责人') return '校务负责人退回至待签收';
    if (to === '超时') return '标记超时';
    if (to === '待签收') return '退回至待签收';
    if (from === '缺料' && to === '签收完成') return '教务主管确认材料补齐';
    if (from === '缺料' && to === '退回补正') return '教务主管缺料后退回补正';
    if (from === '状态冲突' && to === '签收完成') return '教务主管冲突已解决';
    if (from === '状态冲突' && to === '缺料') return '教务主管冲突致缺料';
    if (from === '退回补正' && to === '待签收') return '招生顾问补正后重新签收';
    if (from === '退回补正' && to === '签收完成') return '招生顾问补正后签收完成';
    return `${role}状态变更：${from} → ${to}`;
  }

  async batchProcess(ids: string[], dto: ProcessCertificateDto): Promise<{
    success: { id: string; applicationNo: string; currentStatus: string; toStatus: string }[];
    failed: {
      id: string;
      applicationNo: string;
      currentStatus: string;
      targetStatus: string;
      operator: string;
      operatorRole: Role;
      failureType: string;
      error: string;
    }[];
  }> {
    const success: { id: string; applicationNo: string; currentStatus: string; toStatus: string }[] = [];
    const failed: {
      id: string;
      applicationNo: string;
      currentStatus: string;
      targetStatus: string;
      operator: string;
      operatorRole: Role;
      failureType: string;
      error: string;
    }[] = [];

    for (const id of ids) {
      try {
        let applicationNo = id;
        let fromStatus = '';
        try {
          const app = await this.appRepo.findOne({ where: { id } });
          if (app) {
            applicationNo = app.applicationNo;
            fromStatus = app.status;
          }
        } catch (_) {}

        const result = await this.process(id, dto, true);
        success.push({
          id,
          applicationNo: result.applicationNo,
          currentStatus: fromStatus,
          toStatus: result.status,
        });
      } catch (e: any) {
        let applicationNo = id;
        let currentStatus = '';
        try {
          const app = await this.appRepo.findOne({ where: { id } });
          if (app) {
            applicationNo = app.applicationNo;
            currentStatus = app.status;
          }
        } catch (_) {}

        const rawMsg: string = e.message || '处理失败';
        let failureType = '未知错误';
        let cleanError = rawMsg;
        if (rawMsg.startsWith('[已最终办结]')) {
          failureType = '已最终办结';
          cleanError = rawMsg.replace('[已最终办结] ', '');
        } else if (rawMsg.startsWith('[状态机不允许]')) {
          failureType = '状态机不允许';
          cleanError = rawMsg.replace('[状态机不允许] ', '');
        }

        failed.push({
          id,
          applicationNo,
          currentStatus,
          targetStatus: dto.targetStatus,
          operator: dto.operator,
          operatorRole: dto.operatorRole,
          failureType,
          error: cleanError,
        });

        if (failureType === '已最终办结' || failureType === '状态机不允许') {
          try {
            const failRemarkPieces: string[] = ['【批量处理失败】'];
            if (dto.auditRemark) failRemarkPieces.push(dto.auditRemark);
            failRemarkPieces.push(`申请单号：${applicationNo}`);
            failRemarkPieces.push(`当前状态：${currentStatus}`);
            failRemarkPieces.push(`目标状态：${dto.targetStatus}`);
            failRemarkPieces.push(`失败类型：${failureType}`);
            failRemarkPieces.push(`操作者：${dto.operator}（${dto.operatorRole}）`);
            failRemarkPieces.push(`失败原因：${cleanError}`);

            await this.auditRepo.save({
              applicationId: id,
              action: '批量处理失败',
              operatorRole: dto.operatorRole,
              operator: dto.operator,
              fromStatus: currentStatus,
              toStatus: dto.targetStatus,
              processingResult: '',
              returnReason: dto.returnReason || '',
              remark: failRemarkPieces.join('；'),
              batchResult: '失败',
              batchError: cleanError,
              failureType,
              currentStatus,
              version: 0,
            } as any);
          } catch (_auditErr) {}
        }
      }
    }
    return { success, failed };
  }

  getBatchAvailableTransitions(statuses: CertificateStatus[], role: Role) {
    if (!statuses || statuses.length === 0) return [];
    const uniqueStatuses = [...new Set(statuses)];
    if (uniqueStatuses.length === 0) return [];

    const transitionGroups = uniqueStatuses.map((s) => this.getAvailableTransitions(s, role, false));

    if (transitionGroups.length === 0) return [];
    if (transitionGroups.length === 1) return transitionGroups[0];

    const first = transitionGroups[0];
    return first.filter((t) =>
      transitionGroups.every((g) => g.some((gt) => gt.target === t.target)),
    );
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
      completed: items.filter((i) => ['顺利办结'].includes(i.status)).length,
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

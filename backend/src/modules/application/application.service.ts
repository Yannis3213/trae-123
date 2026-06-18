import { Injectable, BadRequestException, NotFoundException, ConflictException, UnauthorizedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, QueryRunner, In, LessThan, Brackets } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { SlaughterApplication } from './application.entity';
import { ApplicationAttachment } from './attachment.entity';
import { ApplicationLog } from './log.entity';
import {
  ApplicationStatus,
  ListGroup,
  GroupStatusMap,
  AttachmentRequiredType,
  RequiredAttachmentsByStatus,
  ActionType,
  ActionTypeDisplayMap,
  AttachmentDisplayMap,
  StatusDisplayMap,
  RoleActionStatusMap,
  RoleAdvanceableStatuses,
  ExceptionType,
  AuditType,
} from '../../common/enums/application.enum';
import { UserRole, RoleDisplayMap } from '../../common/enums/role.enum';
import { AuditLog } from '../import/import.entity';

interface User {
  id: string;
  username: string;
  realName: string;
  role: UserRole;
}

interface ListParams {
  group?: ListGroup;
  keyword?: string;
  livestockType?: string;
  farmName?: string;
  statuses?: string | ApplicationStatus[];
  page?: number;
  pageSize?: number;
}

interface BatchAdvanceResult {
  successIds: string[];
  failedIds: { id: string; reason: string }[];
}

interface StatsResult {
  pendingCorrection: number;
  reviewing: number;
  completed: number;
}

@Injectable()
export class ApplicationService {
  constructor(
    @InjectRepository(SlaughterApplication)
    private readonly appRepo: Repository<SlaughterApplication>,
    @InjectRepository(ApplicationAttachment)
    private readonly attachmentRepo: Repository<ApplicationAttachment>,
    @InjectRepository(ApplicationLog)
    private readonly logRepo: Repository<ApplicationLog>,
    @InjectRepository(AuditLog)
    private readonly auditRepo: Repository<AuditLog>,
    private readonly dataSource: DataSource,
  ) {}

  // ============================================================
  // 按分组+筛选条件查询申请单列表，分页返回
  // ============================================================
  async list(params: ListParams, user: User) {
    const { group, keyword, livestockType, farmName, statuses, page = 1, pageSize = 20 } = params;

    const allowedStatuses = RoleAdvanceableStatuses[user.role] || [];

    let filterStatuses: ApplicationStatus[] = [];

    // 1. 解析传入的 statuses 参数
    if (statuses) {
      if (typeof statuses === 'string') {
        filterStatuses = statuses.split(',').map((s) => s.trim()).filter(Boolean) as ApplicationStatus[];
      } else {
        filterStatuses = statuses.filter(Boolean) as ApplicationStatus[];
      }
    }

    // 2. 越权检查：用户传入的状态必须全部在 allowedStatuses 范围内
    if (filterStatuses.length > 0) {
      const invalidStatuses = filterStatuses.filter((s) => !allowedStatuses.includes(s));
      if (invalidStatuses.length > 0) {
        throw new BadRequestException(
          `越权状态筛选：当前角色【${RoleDisplayMap[user.role]}】仅允许筛选状态: ${allowedStatuses.map((s) => StatusDisplayMap[s]).join('、')}，非法状态: ${invalidStatuses.join('、')}`,
        );
      }
    }

    // 3. 默认只查询当前角色可推进的状态（未指定 group 且未指定 statuses 时）
    const effectiveStatuses =
      filterStatuses.length > 0
        ? filterStatuses
        : group && GroupStatusMap[group]
          ? GroupStatusMap[group].filter((s) => allowedStatuses.includes(s))
          : allowedStatuses;

    // 4. 无交集直接返回空分页，避免查全表
    if (effectiveStatuses.length === 0) {
      return {
        list: [],
        total: 0,
        page,
        pageSize,
        advanceableStatuses: allowedStatuses,
        actionMap: RoleActionStatusMap[user.role] || [],
      };
    }

    const qb = this.appRepo.createQueryBuilder('app');

    // 按有效状态过滤
    qb.andWhere('app.status IN (:...statuses)', { statuses: effectiveStatuses });

    // 饲养员仅可查看自己创建的申请单
    if (user.role === UserRole.FEEDER) {
      qb.andWhere('app.createdBy = :createdBy', { createdBy: user.id });
    }

    // 关键词搜索（申请单号/场名/批次号）
    if (keyword) {
      qb.andWhere(
        new Brackets((sub) => {
          sub
            .where('app.applicationNo LIKE :keyword', { keyword: `%${keyword}%` })
            .orWhere('app.farmName LIKE :keyword', { keyword: `%${keyword}%` })
            .orWhere('app.batchNo LIKE :keyword', { keyword: `%${keyword}%` });
        }),
      );
    }

    if (livestockType) {
      qb.andWhere('app.livestockType = :livestockType', { livestockType });
    }

    if (farmName) {
      qb.andWhere('app.farmName LIKE :farmName', { farmName: `%${farmName}%` });
    }

    qb.orderBy('app.createdAt', 'DESC');
    qb.skip((page - 1) * pageSize).take(pageSize);

    const [items, total] = await qb.getManyAndCount();

    return {
      list: items,
      total,
      page,
      pageSize,
      advanceableStatuses: allowedStatuses,
      actionMap: RoleActionStatusMap[user.role] || [],
    };
  }

  // ============================================================
  // 按 ListGroup 分组统计各分组下申请单数量
  // ============================================================
  async stats(user: User): Promise<StatsResult> {
    const baseQb = this.appRepo.createQueryBuilder('app').select('app.status', 'status').addSelect('COUNT(*)', 'cnt');

    if (user.role === UserRole.FEEDER) {
      baseQb.andWhere('app.createdBy = :createdBy', { createdBy: user.id });
    }

    baseQb.groupBy('app.status');
    const rows = await baseQb.getRawMany<{ status: ApplicationStatus; cnt: string }>();

    const countMap = new Map<ApplicationStatus, number>();
    for (const row of rows) {
      countMap.set(row.status, parseInt(row.cnt, 10));
    }

    const sumStatuses = (statuses: ApplicationStatus[]) =>
      statuses.reduce((acc, s) => acc + (countMap.get(s) || 0), 0);

    return {
      pendingCorrection: sumStatuses(GroupStatusMap[ListGroup.PENDING_CORRECTION]),
      reviewing: sumStatuses(GroupStatusMap[ListGroup.REVIEWING]),
      completed: sumStatuses(GroupStatusMap[ListGroup.COMPLETED]),
      total: sumStatuses(GroupStatusMap[ListGroup.PENDING_CORRECTION]) + sumStatuses(GroupStatusMap[ListGroup.REVIEWING]) + sumStatuses(GroupStatusMap[ListGroup.COMPLETED]),
      advanceableStatuses: RoleAdvanceableStatuses[user.role] || [],
      actionMap: RoleActionStatusMap[user.role] || [],
    };
  }

  // ============================================================
  // 查询申请单详情（包含附件列表、操作日志）
  // ============================================================
  async detail(id: string, user: User) {
    const app = await this.appRepo.findOne({
      where: { id },
      relations: ['attachments', 'logs'],
      order: {
        attachments: { createdAt: 'ASC' },
        logs: { createdAt: 'ASC' },
      },
    });

    if (!app) {
      throw new NotFoundException('申请单不存在');
    }

    // 饲养员仅可查看自己创建的申请单
    if (user.role === UserRole.FEEDER && app.createdBy !== user.id) {
      throw new UnauthorizedException('无权查看该申请单');
    }

    return app;
  }

  // ============================================================
  // 责任链角色-状态合法性校验：非法则抛异常中断流程
  // ============================================================
  validateRoleAndStatus(app: SlaughterApplication, action: ActionType, user: User): void {
    const statusActionMap: Partial<Record<ActionType, { roles: UserRole[]; allowedFrom: ApplicationStatus[] }>> = {
      [ActionType.FEEDER_SUBMIT]: {
        roles: [UserRole.FEEDER],
        allowedFrom: [
          ApplicationStatus.PENDING_CORRECTION,
          ApplicationStatus.IMPORTED,
          ApplicationStatus.VET_RETURNED,
          ApplicationStatus.MANAGER_RETURNED,
        ],
      },
      [ActionType.VET_PICKUP]: {
        roles: [UserRole.VET_SUPERVISOR],
        allowedFrom: [ApplicationStatus.FEEDER_SUBMITTED],
      },
      [ActionType.VET_QUARANTINE_PASS]: {
        roles: [UserRole.VET_SUPERVISOR],
        allowedFrom: [ApplicationStatus.VET_REVIEWING],
      },
      [ActionType.VET_RETURN]: {
        roles: [UserRole.VET_SUPERVISOR],
        allowedFrom: [ApplicationStatus.VET_REVIEWING],
      },
      [ActionType.MANAGER_PICKUP]: {
        roles: [UserRole.FARM_MANAGER],
        allowedFrom: [ApplicationStatus.VET_QUARANTINE_PASS],
      },
      [ActionType.MANAGER_SALES_CONFIRM]: {
        roles: [UserRole.FARM_MANAGER],
        allowedFrom: [ApplicationStatus.MANAGER_REVIEWING],
      },
      [ActionType.MANAGER_COMPLETE]: {
        roles: [UserRole.FARM_MANAGER],
        allowedFrom: [ApplicationStatus.MANAGER_SALES_CONFIRMED],
      },
      [ActionType.MANAGER_RETURN]: {
        roles: [UserRole.FARM_MANAGER],
        allowedFrom: [ApplicationStatus.MANAGER_REVIEWING, ApplicationStatus.MANAGER_SALES_CONFIRMED],
      },
    };

    const rule = statusActionMap[action];
    if (!rule) {
      throw new BadRequestException(`不支持的操作类型: ${action}`);
    }

    // 角色合法性校验
    if (!rule.roles.includes(user.role)) {
      throw new UnauthorizedException(
        `当前角色【${RoleDisplayMap[user.role]}】无权执行该操作，仅允许: ${rule.roles.map((r) => RoleDisplayMap[r]).join('、')}`,
      );
    }

    // 状态流转合法性校验
    if (!rule.allowedFrom.includes(app.status)) {
      throw new BadRequestException(
        `当前申请单状态【${StatusDisplayMap[app.status]}】不支持该操作，允许状态: ${rule.allowedFrom.map((s) => StatusDisplayMap[s]).join('、')}`,
      );
    }

    // 领取操作额外校验：其他人已领取则不可重复领取
    if (
      (action === ActionType.VET_PICKUP || action === ActionType.MANAGER_PICKUP) &&
      app.currentHandler &&
      app.currentHandler !== user.id
    ) {
      throw new ConflictException('该申请单已被其他处理人领取');
    }
  }

  // ============================================================
  // 根据目标状态校验必填附件，缺失返回缺失附件名称列表
  // ============================================================
  async validateRequiredAttachments(
    appId: string,
    targetStatus: ApplicationStatus,
    queryRunner: QueryRunner,
  ): Promise<string[]> {
    const requiredTypes = RequiredAttachmentsByStatus[targetStatus] || [];
    if (requiredTypes.length === 0) {
      return [];
    }

    const existing = await queryRunner.manager.find(ApplicationAttachment, {
      where: {
        applicationId: appId,
        attachmentType: In(requiredTypes),
        isValid: true,
      },
      select: ['attachmentType'],
    });

    const existingTypes = new Set(existing.map((e) => e.attachmentType));
    const missing: string[] = [];

    for (const requiredType of requiredTypes) {
      if (!existingTypes.has(requiredType)) {
        missing.push(AttachmentDisplayMap[requiredType] || requiredType);
      }
    }

    return missing;
  }

  // ============================================================
  // 基于 version 字段做乐观锁并发冲突检测
  // ============================================================
  async detectConflict(appId: string, expectedVersion: number, queryRunner: QueryRunner): Promise<void> {
    const current = await queryRunner.manager.findOne(SlaughterApplication, {
      where: { id: appId },
      select: ['id', 'version'],
    });

    if (!current) {
      throw new NotFoundException('申请单不存在');
    }

    if (current.version !== expectedVersion) {
      throw new ConflictException('数据已被其他用户修改，请刷新后重试');
    }
  }

  // ============================================================
  // 写入操作日志
  // ============================================================
  async createLog(
    queryRunner: QueryRunner,
    appId: string,
    actionType: ActionType,
    from: ApplicationStatus | null,
    to: ApplicationStatus | null,
    user: User,
    remark?: string,
    extra?: Record<string, any>,
  ): Promise<void> {
    const log = new ApplicationLog();
    log.applicationId = appId;
    log.actionType = actionType;
    log.fromStatus = from;
    log.toStatus = to;
    log.operatorRole = user.role;
    log.operatorId = user.id;
    log.operatorName = user.realName;
    log.remark = remark;
    log.extraData = extra;
    await queryRunner.manager.save(ApplicationLog, log);
  }

  // ============================================================
  // 写入状态变更审计
  // ============================================================
  private async createStatusAudit(
    queryRunner: QueryRunner,
    app: SlaughterApplication,
    fromStatus: ApplicationStatus | null,
    toStatus: ApplicationStatus,
    actionType: ActionType,
    user: User,
    remark?: string,
  ): Promise<void> {
    const audit = new AuditLog();
    audit.id = uuidv4();
    audit.auditType = AuditType.STATUS_CHANGE;
    audit.relatedId = app.id;
    audit.relatedBatchId = app.importBatchId;
    audit.actionDetail = `申请单 ${app.applicationNo} 状态变更: ${fromStatus || 'NULL'} → ${toStatus}（${ActionTypeDisplayMap[actionType] || actionType}）${remark ? ' - ' + remark : ''}`;
    audit.changedData = {
      applicationNo: app.applicationNo,
      fromStatus,
      toStatus,
      actionType,
      remark: remark || null,
    };
    audit.operatorId = user.id;
    audit.operatorName = user.realName;
    audit.operatorRole = user.role;
    await queryRunner.manager.save(AuditLog, audit);
  }

  // ============================================================
  // 饲养员补正并提交 → FEEDER_SUBMITTED
  // ============================================================
  async feederSubmit(id: string, data: Partial<SlaughterApplication>, user: User) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const app = await queryRunner.manager.findOne(SlaughterApplication, { where: { id } });
      if (!app) {
        throw new NotFoundException('申请单不存在');
      }

      this.validateRoleAndStatus(app, ActionType.FEEDER_SUBMIT, user);

      // 并发冲突检测（独立事务持久化异常）
      try {
        await this.detectConflict(id, app.version, queryRunner);
      } catch (conflictErr) {
        const reason = conflictErr instanceof Error ? conflictErr.message : '并发冲突';
        await this.persistException(app, ActionType.FEEDER_SUBMIT, app.status, null, user, reason, ExceptionType.CONFLICT);
        throw conflictErr;
      }

      // 补正基础字段
      if (data.livestockType !== undefined) app.livestockType = data.livestockType;
      if (data.quantity !== undefined) app.quantity = data.quantity;
      if (data.totalWeight !== undefined) app.totalWeight = data.totalWeight;
      if (data.barnNo !== undefined) app.barnNo = data.barnNo;
      if (data.batchNo !== undefined) app.batchNo = data.batchNo;
      if (data.plannedDate !== undefined) app.plannedDate = data.plannedDate;
      if (data.remark !== undefined) app.remark = data.remark;
      if (data.farmName !== undefined) app.farmName = data.farmName;

      app.correctionCount = app.correctionCount + 1;
      app.rejectReason = null;
      app.exceptionReason = null;
      app.hasException = false;
      app.updatedBy = user.id;

      // 状态流转前校验必填附件
      const missing = await this.validateRequiredAttachments(id, ApplicationStatus.FEEDER_SUBMITTED, queryRunner);
      if (missing.length > 0) {
        const reason = `缺少必填附件: ${missing.join('、')}`;
        await this.persistException(app, ActionType.FEEDER_SUBMIT, app.status, null, user, reason, ExceptionType.ATTACHMENT_MISSING);
        throw new BadRequestException(reason);
      }

      const fromStatus = app.status;
      app.status = ApplicationStatus.FEEDER_SUBMITTED;
      app.currentHandler = null;
      await queryRunner.manager.save(app);

      await this.createLog(
        queryRunner,
        id,
        ActionType.FEEDER_SUBMIT,
        fromStatus,
        ApplicationStatus.FEEDER_SUBMITTED,
        user,
        `补正第 ${app.correctionCount} 次并提交`,
      );

      await this.createStatusAudit(
        queryRunner,
        app,
        fromStatus,
        ApplicationStatus.FEEDER_SUBMITTED,
        ActionType.FEEDER_SUBMIT,
        user,
        `补正第 ${app.correctionCount} 次并提交`,
      );

      await queryRunner.commitTransaction();
      return app;
    } catch (err) {
      await queryRunner.rollbackTransaction();
      throw err;
    } finally {
      await queryRunner.release();
    }
  }

  // ============================================================
  // 兽医领取 → VET_REVIEWING
  // ============================================================
  async vetPickup(id: string, user: User) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const app = await queryRunner.manager.findOne(SlaughterApplication, { where: { id } });
      if (!app) {
        throw new NotFoundException('申请单不存在');
      }

      this.validateRoleAndStatus(app, ActionType.VET_PICKUP, user);

      // 并发冲突检测
      try {
        await this.detectConflict(id, app.version, queryRunner);
      } catch (conflictErr) {
        const reason = conflictErr instanceof Error ? conflictErr.message : '并发冲突';
        await this.persistException(app, ActionType.VET_PICKUP, app.status, null, user, reason, ExceptionType.CONFLICT);
        throw conflictErr;
      }

      const fromStatus = app.status;
      app.status = ApplicationStatus.VET_REVIEWING;
      app.currentHandler = user.id;
      app.updatedBy = user.id;
      await queryRunner.manager.save(app);

      await this.createLog(
        queryRunner,
        id,
        ActionType.VET_PICKUP,
        fromStatus,
        ApplicationStatus.VET_REVIEWING,
        user,
        '兽医领取',
      );

      await this.createStatusAudit(
        queryRunner,
        app,
        fromStatus,
        ApplicationStatus.VET_REVIEWING,
        ActionType.VET_PICKUP,
        user,
        '兽医领取',
      );

      await queryRunner.commitTransaction();
      return app;
    } catch (err) {
      await queryRunner.rollbackTransaction();
      throw err;
    } finally {
      await queryRunner.release();
    }
  }

  // ============================================================
  // 兽医检疫通过 → VET_QUARANTINE_PASS，校验检疫报告+照片
  // ============================================================
  async vetQuarantinePass(id: string, data: Partial<SlaughterApplication>, user: User) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const app = await queryRunner.manager.findOne(SlaughterApplication, { where: { id } });
      if (!app) {
        throw new NotFoundException('申请单不存在');
      }

      this.validateRoleAndStatus(app, ActionType.VET_QUARANTINE_PASS, user);

      // 并发冲突检测
      try {
        await this.detectConflict(id, app.version, queryRunner);
      } catch (conflictErr) {
        const reason = conflictErr instanceof Error ? conflictErr.message : '并发冲突';
        await this.persistException(app, ActionType.VET_QUARANTINE_PASS, app.status, null, user, reason, ExceptionType.CONFLICT);
        throw conflictErr;
      }

      // 校验必填附件：检疫报告 + 现场照片
      const missing = await this.validateRequiredAttachments(
        id,
        ApplicationStatus.VET_QUARANTINE_PASS,
        queryRunner,
      );
      if (missing.length > 0) {
        const reason = `缺少必填附件: ${missing.join('、')}`;
        await this.persistException(app, ActionType.VET_QUARANTINE_PASS, app.status, null, user, reason, ExceptionType.ATTACHMENT_MISSING);
        throw new BadRequestException(reason);
      }

      if (data.remark !== undefined) app.remark = data.remark;
      app.updatedBy = user.id;

      const fromStatus = app.status;
      app.status = ApplicationStatus.VET_QUARANTINE_PASS;
      app.currentHandler = null;
      await queryRunner.manager.save(app);

      await this.createLog(
        queryRunner,
        id,
        ActionType.VET_QUARANTINE_PASS,
        fromStatus,
        ApplicationStatus.VET_QUARANTINE_PASS,
        user,
        '检疫通过',
      );

      await this.createStatusAudit(
        queryRunner,
        app,
        fromStatus,
        ApplicationStatus.VET_QUARANTINE_PASS,
        ActionType.VET_QUARANTINE_PASS,
        user,
        '检疫通过',
      );

      await queryRunner.commitTransaction();
      return app;
    } catch (err) {
      await queryRunner.rollbackTransaction();
      throw err;
    } finally {
      await queryRunner.release();
    }
  }

  // ============================================================
  // 兽医退回 → VET_RETURNED
  // ============================================================
  async vetReturn(id: string, reason: string, user: User) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const app = await queryRunner.manager.findOne(SlaughterApplication, { where: { id } });
      if (!app) {
        throw new NotFoundException('申请单不存在');
      }

      this.validateRoleAndStatus(app, ActionType.VET_RETURN, user);

      // 并发冲突检测
      try {
        await this.detectConflict(id, app.version, queryRunner);
      } catch (conflictErr) {
        const conflictReason = conflictErr instanceof Error ? conflictErr.message : '并发冲突';
        await this.persistException(app, ActionType.VET_RETURN, app.status, null, user, conflictReason, ExceptionType.CONFLICT);
        throw conflictErr;
      }

      if (!reason?.trim()) {
        throw new BadRequestException('退回原因不能为空');
      }

      const fromStatus = app.status;

      app.rejectReason = reason;
      app.currentHandler = null;
      app.updatedBy = user.id;
      app.status = ApplicationStatus.VET_RETURNED;
      await queryRunner.manager.save(app);

      await this.createLog(
        queryRunner,
        id,
        ActionType.VET_RETURN,
        fromStatus,
        ApplicationStatus.VET_RETURNED,
        user,
        `兽医退回: ${reason}`,
      );

      await this.createStatusAudit(
        queryRunner,
        app,
        fromStatus,
        ApplicationStatus.VET_RETURNED,
        ActionType.VET_RETURN,
        user,
        `兽医退回: ${reason}`,
      );

      await queryRunner.commitTransaction();

      // 退回原因独立持久化（独立事务，不受主事务影响）
      await this.persistException(
        app,
        ActionType.VET_RETURN,
        fromStatus,
        ApplicationStatus.VET_RETURNED,
        user,
        reason,
        ExceptionType.RETURN,
      );

      return app;
    } catch (err) {
      await queryRunner.rollbackTransaction();
      throw err;
    } finally {
      await queryRunner.release();
    }
  }

  // ============================================================
  // 场长领取 → MANAGER_REVIEWING
  // ============================================================
  async managerPickup(id: string, user: User) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const app = await queryRunner.manager.findOne(SlaughterApplication, { where: { id } });
      if (!app) {
        throw new NotFoundException('申请单不存在');
      }

      this.validateRoleAndStatus(app, ActionType.MANAGER_PICKUP, user);

      // 并发冲突检测
      try {
        await this.detectConflict(id, app.version, queryRunner);
      } catch (conflictErr) {
        const reason = conflictErr instanceof Error ? conflictErr.message : '并发冲突';
        await this.persistException(app, ActionType.MANAGER_PICKUP, app.status, null, user, reason, ExceptionType.CONFLICT);
        throw conflictErr;
      }

      const fromStatus = app.status;
      app.status = ApplicationStatus.MANAGER_REVIEWING;
      app.currentHandler = user.id;
      app.updatedBy = user.id;
      await queryRunner.manager.save(app);

      await this.createLog(
        queryRunner,
        id,
        ActionType.MANAGER_PICKUP,
        fromStatus,
        ApplicationStatus.MANAGER_REVIEWING,
        user,
        '场长领取',
      );

      await this.createStatusAudit(
        queryRunner,
        app,
        fromStatus,
        ApplicationStatus.MANAGER_REVIEWING,
        ActionType.MANAGER_PICKUP,
        user,
        '场长领取',
      );

      await queryRunner.commitTransaction();
      return app;
    } catch (err) {
      await queryRunner.rollbackTransaction();
      throw err;
    } finally {
      await queryRunner.release();
    }
  }

  // ============================================================
  // 场长销售确认 → MANAGER_SALES_CONFIRMED，校验销售合同附件
  // ============================================================
  async managerSalesConfirm(id: string, data: Partial<SlaughterApplication>, user: User) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const app = await queryRunner.manager.findOne(SlaughterApplication, { where: { id } });
      if (!app) {
        throw new NotFoundException('申请单不存在');
      }

      this.validateRoleAndStatus(app, ActionType.MANAGER_SALES_CONFIRM, user);

      // 并发冲突检测
      try {
        await this.detectConflict(id, app.version, queryRunner);
      } catch (conflictErr) {
        const reason = conflictErr instanceof Error ? conflictErr.message : '并发冲突';
        await this.persistException(app, ActionType.MANAGER_SALES_CONFIRM, app.status, null, user, reason, ExceptionType.CONFLICT);
        throw conflictErr;
      }

      // 校验销售合同附件
      const missing = await this.validateRequiredAttachments(
        id,
        ApplicationStatus.MANAGER_SALES_CONFIRMED,
        queryRunner,
      );
      if (missing.length > 0) {
        const reason = `缺少必填附件: ${missing.join('、')}`;
        await this.persistException(app, ActionType.MANAGER_SALES_CONFIRM, app.status, null, user, reason, ExceptionType.ATTACHMENT_MISSING);
        throw new BadRequestException(reason);
      }

      if (data.remark !== undefined) app.remark = data.remark;
      app.updatedBy = user.id;

      const fromStatus = app.status;
      app.status = ApplicationStatus.MANAGER_SALES_CONFIRMED;
      await queryRunner.manager.save(app);

      await this.createLog(
        queryRunner,
        id,
        ActionType.MANAGER_SALES_CONFIRM,
        fromStatus,
        ApplicationStatus.MANAGER_SALES_CONFIRMED,
        user,
        '销售确认完成',
      );

      await this.createStatusAudit(
        queryRunner,
        app,
        fromStatus,
        ApplicationStatus.MANAGER_SALES_CONFIRMED,
        ActionType.MANAGER_SALES_CONFIRM,
        user,
        '销售确认完成',
      );

      await queryRunner.commitTransaction();
      return app;
    } catch (err) {
      await queryRunner.rollbackTransaction();
      throw err;
    } finally {
      await queryRunner.release();
    }
  }

  // ============================================================
  // 场长办结 → COMPLETED，校验出库单附件
  // ============================================================
  async managerComplete(id: string, data: Partial<SlaughterApplication>, user: User) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const app = await queryRunner.manager.findOne(SlaughterApplication, { where: { id } });
      if (!app) {
        throw new NotFoundException('申请单不存在');
      }

      this.validateRoleAndStatus(app, ActionType.MANAGER_COMPLETE, user);

      // 并发冲突检测
      try {
        await this.detectConflict(id, app.version, queryRunner);
      } catch (conflictErr) {
        const reason = conflictErr instanceof Error ? conflictErr.message : '并发冲突';
        await this.persistException(app, ActionType.MANAGER_COMPLETE, app.status, null, user, reason, ExceptionType.CONFLICT);
        throw conflictErr;
      }

      // 校验出库单附件
      const missing = await this.validateRequiredAttachments(id, ApplicationStatus.COMPLETED, queryRunner);
      if (missing.length > 0) {
        const reason = `缺少必填附件: ${missing.join('、')}`;
        await this.persistException(app, ActionType.MANAGER_COMPLETE, app.status, null, user, reason, ExceptionType.ATTACHMENT_MISSING);
        throw new BadRequestException(reason);
      }

      if (data.remark !== undefined) app.remark = data.remark;
      app.updatedBy = user.id;

      const fromStatus = app.status;
      app.status = ApplicationStatus.COMPLETED;
      app.currentHandler = null;
      await queryRunner.manager.save(app);

      await this.createLog(
        queryRunner,
        id,
        ActionType.MANAGER_COMPLETE,
        fromStatus,
        ApplicationStatus.COMPLETED,
        user,
        '申请单办结',
      );

      await this.createStatusAudit(
        queryRunner,
        app,
        fromStatus,
        ApplicationStatus.COMPLETED,
        ActionType.MANAGER_COMPLETE,
        user,
        '申请单办结',
      );

      await queryRunner.commitTransaction();
      return app;
    } catch (err) {
      await queryRunner.rollbackTransaction();
      throw err;
    } finally {
      await queryRunner.release();
    }
  }

  // ============================================================
  // 场长退回 → MANAGER_RETURNED
  // ============================================================
  async managerReturn(id: string, reason: string, user: User) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const app = await queryRunner.manager.findOne(SlaughterApplication, { where: { id } });
      if (!app) {
        throw new NotFoundException('申请单不存在');
      }

      this.validateRoleAndStatus(app, ActionType.MANAGER_RETURN, user);

      // 并发冲突检测
      try {
        await this.detectConflict(id, app.version, queryRunner);
      } catch (conflictErr) {
        const conflictReason = conflictErr instanceof Error ? conflictErr.message : '并发冲突';
        await this.persistException(app, ActionType.MANAGER_RETURN, app.status, null, user, conflictReason, ExceptionType.CONFLICT);
        throw conflictErr;
      }

      if (!reason?.trim()) {
        throw new BadRequestException('退回原因不能为空');
      }

      const fromStatus = app.status;

      app.rejectReason = reason;
      app.currentHandler = null;
      app.updatedBy = user.id;
      app.status = ApplicationStatus.MANAGER_RETURNED;
      await queryRunner.manager.save(app);

      await this.createLog(
        queryRunner,
        id,
        ActionType.MANAGER_RETURN,
        fromStatus,
        ApplicationStatus.MANAGER_RETURNED,
        user,
        `场长退回: ${reason}`,
      );

      await this.createStatusAudit(
        queryRunner,
        app,
        fromStatus,
        ApplicationStatus.MANAGER_RETURNED,
        ActionType.MANAGER_RETURN,
        user,
        `场长退回: ${reason}`,
      );

      await queryRunner.commitTransaction();

      // 退回原因独立持久化（独立事务，不受主事务影响）
      await this.persistException(
        app,
        ActionType.MANAGER_RETURN,
        fromStatus,
        ApplicationStatus.MANAGER_RETURNED,
        user,
        reason,
        ExceptionType.RETURN,
      );

      return app;
    } catch (err) {
      await queryRunner.rollbackTransaction();
      throw err;
    } finally {
      await queryRunner.release();
    }
  }

  // ============================================================
  // 上传附件
  // ============================================================
  async uploadAttachment(
    appId: string,
    attachmentType: AttachmentRequiredType,
    fileData: { fileName: string; filePath: string; fileSize?: number; fileType?: string },
    user: User,
  ) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const app = await queryRunner.manager.findOne(SlaughterApplication, { where: { id: appId } });
      if (!app) {
        throw new NotFoundException('申请单不存在');
      }

      // 饲养员仅可操作自己的申请单
      if (user.role === UserRole.FEEDER && app.createdBy !== user.id) {
        throw new UnauthorizedException('无权操作该申请单');
      }

      // 同一类型的旧附件置为无效（历史版本可保留，isValid=false）
      await queryRunner.manager.update(
        ApplicationAttachment,
        { applicationId: appId, attachmentType, isValid: true },
        { isValid: false },
      );

      const attachment = new ApplicationAttachment();
      attachment.applicationId = appId;
      attachment.attachmentType = attachmentType;
      attachment.fileName = fileData.fileName;
      attachment.filePath = fileData.filePath;
      attachment.fileSize = fileData.fileSize;
      attachment.fileType = fileData.fileType;
      attachment.uploadedBy = user.id;
      attachment.isValid = true;
      const saved = await queryRunner.manager.save(attachment);

      await this.createLog(
        queryRunner,
        appId,
        ActionType.UPLOAD_ATTACHMENT,
        app.status,
        app.status,
        user,
        `上传附件: ${AttachmentDisplayMap[attachmentType] || attachmentType}`,
        { attachmentId: saved.id, attachmentType },
      );

      await queryRunner.commitTransaction();
      return saved;
    } catch (err) {
      await queryRunner.rollbackTransaction();
      throw err;
    } finally {
      await queryRunner.release();
    }
  }

  // ============================================================
  // 批量推进：逐个事务独立处理，单条失败不影响其他
  // ============================================================
  async batchAdvance(
    ids: string[],
    action: ActionType,
    data: any,
    user: User,
  ): Promise<BatchAdvanceResult> {
    if (!ids || ids.length === 0) {
      throw new BadRequestException('申请单ID列表不能为空');
    }

    const successIds: string[] = [];
    const failedIds: { id: string; reason: string }[] = [];

    const actionHandlers: Partial<Record<ActionType, (id: string, data: any, user: User) => Promise<any>>> = {
      [ActionType.FEEDER_SUBMIT]: this.feederSubmit.bind(this),
      [ActionType.VET_PICKUP]: (id, _d, u) => this.vetPickup(id, u),
      [ActionType.VET_QUARANTINE_PASS]: this.vetQuarantinePass.bind(this),
      [ActionType.VET_RETURN]: (id, d, u) => this.vetReturn(id, d?.reason || '', u),
      [ActionType.MANAGER_PICKUP]: (id, _d, u) => this.managerPickup(id, u),
      [ActionType.MANAGER_SALES_CONFIRM]: this.managerSalesConfirm.bind(this),
      [ActionType.MANAGER_COMPLETE]: this.managerComplete.bind(this),
      [ActionType.MANAGER_RETURN]: (id, d, u) => this.managerReturn(id, d?.reason || '', u),
    };

    const handler = actionHandlers[action];
    if (!handler) {
      throw new BadRequestException(`不支持的批量操作类型: ${action}`);
    }

    for (const id of ids) {
      try {
        // 每条记录独立事务，互不影响
        const innerRunner = this.dataSource.createQueryRunner();
        await innerRunner.connect();
        await innerRunner.startTransaction();

        try {
          await handler(id, data, user);
          await innerRunner.commitTransaction();
          successIds.push(id);
        } catch (innerErr) {
          await innerRunner.rollbackTransaction();
          const reason = innerErr instanceof Error ? innerErr.message : '未知错误';

          // 查询申请单用于持久化异常
          const app = await this.appRepo.findOne({ where: { id } });
          if (app) {
            // 判断异常类型
            let exceptionType: ExceptionType = ExceptionType.BATCH_FAIL;
            if (reason.includes('缺少必填附件')) exceptionType = ExceptionType.ATTACHMENT_MISSING;
            else if (reason.includes('并发冲突') || reason.includes('版本号')) exceptionType = ExceptionType.CONFLICT;
            else if (reason.includes('退回')) exceptionType = ExceptionType.RETURN;
            else if (reason.includes('逾期')) exceptionType = ExceptionType.OVERDUE;

            // 独立事务持久化异常（申请单+操作记录+审计三写）
            await this.persistException(
              app,
              action,
              app.status,
              null,
              user,
              reason,
              exceptionType,
              AuditType.BATCH_ADVANCE,
            );
          }

          failedIds.push({ id, reason });
        } finally {
          await innerRunner.release();
        }
      } catch (outerErr) {
        const reason = outerErr instanceof Error ? outerErr.message : '未知错误';
        failedIds.push({ id, reason });
      }
    }

    return { successIds, failedIds };
  }

  // ============================================================
  // 查询 deadline < now 且仍在途的申请单，标记 OVERDUE 并记录异常
  // ============================================================
  async markOverdueIfNeeded() {
    const overdueStatuses = GroupStatusMap[ListGroup.REVIEWING];
    const now = new Date();

    const apps = await this.appRepo.find({
      where: {
        status: In(overdueStatuses),
        deadline: LessThan(now),
        isOverdue: false,
      },
    });

    if (apps.length === 0) {
      return { marked: 0 };
    }

    let markedCount = 0;

    for (const app of apps) {
      const queryRunner = this.dataSource.createQueryRunner();
      await queryRunner.connect();
      await queryRunner.startTransaction();

      const systemUser: User = {
        id: 'system',
        username: 'system',
        realName: '系统',
        role: UserRole.FARM_MANAGER,
      };

      try {
        // 并发冲突检测
        try {
          await this.detectConflict(app.id, app.version, queryRunner);
        } catch (conflictErr) {
          const conflictReason = conflictErr instanceof Error ? conflictErr.message : '并发冲突';
          await this.persistException(app, ActionType.OVERDUE_MARK, app.status, null, systemUser, conflictReason, ExceptionType.CONFLICT);
          throw conflictErr;
        }

        const fromStatus = app.status;
        const reason = `申请单已逾期，原定截止时间: ${app.deadline?.toISOString() || '未知'}`;

        app.status = ApplicationStatus.OVERDUE;
        app.isOverdue = true;
        app.exceptionReason = reason;
        app.currentHandler = null;
        await queryRunner.manager.save(app);

        await this.createLog(
          queryRunner,
          app.id,
          ActionType.OVERDUE_MARK,
          fromStatus,
          ApplicationStatus.OVERDUE,
          systemUser,
          reason,
        );

        await queryRunner.commitTransaction();

        // 逾期原因独立持久化（独立事务）
        await this.persistException(
          app,
          ActionType.OVERDUE_MARK,
          fromStatus,
          ApplicationStatus.OVERDUE,
          systemUser,
          reason,
          ExceptionType.OVERDUE,
        );

        markedCount++;
      } catch (err) {
        await queryRunner.rollbackTransaction();
      } finally {
        await queryRunner.release();
      }
    }

    return { marked: markedCount };
  }

  // ============================================================
  // 获取当前角色的可推进状态集合与动作映射
  // ============================================================
  getRoleActionMap(user: User) {
    return {
      role: user.role,
      roleName: RoleDisplayMap[user.role],
      advanceableStatuses: RoleAdvanceableStatuses[user.role] || [],
      actionMap: RoleActionStatusMap[user.role] || [],
    };
  }

  // ============================================================
  // 异常三写辅助：申请单 exceptionReason + 操作日志 exceptionDetail + 审计日志
  // 使用独立事务，确保即使主事务回滚，异常记录仍然持久化
  // ============================================================
  private async persistException(
    app: SlaughterApplication,
    actionType: ActionType,
    fromStatus: ApplicationStatus | null,
    toStatus: ApplicationStatus | null,
    user: User,
    reason: string,
    exceptionType: ExceptionType = ExceptionType.OTHER,
    auditType: AuditType = AuditType.EXCEPTION,
  ): Promise<void> {
    const logRunner = this.dataSource.createQueryRunner();
    await logRunner.connect();
    await logRunner.startTransaction();

    try {
      app.exceptionReason = reason;
      app.hasException = true;
      await logRunner.manager.save(app);

      const log = new ApplicationLog();
      log.applicationId = app.id;
      log.actionType = actionType;
      log.fromStatus = fromStatus;
      log.toStatus = toStatus;
      log.operatorRole = user.role;
      log.operatorId = user.id;
      log.operatorName = user.realName;
      log.remark = reason;
      log.exceptionDetail = `[${exceptionType}] ${reason}`;
      await logRunner.manager.save(ApplicationLog, log);

      const audit = new AuditLog();
      audit.auditType = auditType;
      audit.relatedId = app.id;
      audit.actionDetail = `申请单 ${app.applicationNo} 异常: [${exceptionType}] ${reason}`;
      audit.changedData = { actionType, fromStatus, toStatus, exceptionType, reason, applicationNo: app.applicationNo };
      audit.operatorId = user.id;
      audit.operatorName = user.realName;
      audit.operatorRole = user.role;
      await logRunner.manager.save(AuditLog, audit);

      await logRunner.commitTransaction();
    } catch (err) {
      await logRunner.rollbackTransaction();
      throw err;
    } finally {
      await logRunner.release();
    }
  }
}

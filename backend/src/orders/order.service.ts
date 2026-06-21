import { Injectable, BadRequestException, ForbiddenException, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository, EntityManager } from 'typeorm';
import { KnowledgeOrder, OrderStatus, OrderStage, STATUS_CN, STAGE_CN, WarningLevel } from './order.entity';
import { EvidenceFile } from './evidence.entity';
import { MonthlyQueue, QueueStatus } from '../queue/queue.entity';
import { CreateOrderDto, UpdateOrderDto, AdvanceOrderDto, BatchAdvanceDto, BatchAdvanceItem, QueryOrderDto } from './order.dto';
import { AuthService } from '../auth/auth.service';
import { AuditService } from '../audit/audit.service';
import { JwtPayload } from '../auth/auth.dto';
import { UserRole, User } from '../auth/user.entity';

export type BatchFailureReason = 'MISSING_EVIDENCE' | 'UNAUTHORIZED' | 'OLD_VERSION' | 'STATUS_CONFLICT' | 'OTHER';

export interface BatchItemResult {
  id: string;
  success: boolean;
  reason?: BatchFailureReason;
  message?: string;
  status?: OrderStatus;
  stage?: OrderStage;
  nextHandlerId?: string | null;
}

const ROLE_ALLOWED_STAGE: Record<UserRole, OrderStage[]> = {
  CS_AGENT: ['REGISTER'],
  QC_SUPERVISOR: ['VERIFY'],
  CS_MANAGER: ['ARCHIVE'],
  ADMIN: ['REGISTER', 'VERIFY', 'ARCHIVE'],
};

const STAGE_TRANSITION: Record<OrderStage, { next?: OrderStage; targetStatus: OrderStatus; requireEvidence?: boolean; nextDefaultRole?: UserRole }> = {
  REGISTER: { next: 'VERIFY', targetStatus: 'PENDING_AUDIT', requireEvidence: true, nextDefaultRole: 'QC_SUPERVISOR' },
  VERIFY: { next: 'ARCHIVE', targetStatus: 'AUDIT_PASSED', requireEvidence: true, nextDefaultRole: 'CS_MANAGER' },
  ARCHIVE: { targetStatus: 'SYNCED', requireEvidence: true },
};

const QUEUE_STATUS_OF: Record<OrderStatus, QueueStatus> = {
  PENDING_AUDIT: 'OPEN',
  AUDIT_PASSED: 'IN_PROGRESS',
  SYNCED: 'DONE',
};

@Injectable()
export class OrdersService {
  constructor(
    @InjectRepository(KnowledgeOrder) private orderRepo: Repository<KnowledgeOrder>,
    @InjectRepository(EvidenceFile) private evidenceRepo: Repository<EvidenceFile>,
    @InjectRepository(MonthlyQueue) private queueRepo: Repository<MonthlyQueue>,
    private dataSource: DataSource,
    private authService: AuthService,
    private auditService: AuditService,
  ) {}

  private getEagerRelations() {
    return ['registeredBy', 'verifiedBy', 'archivedBy', 'nextHandler', 'owner', 'evidences', 'evidences.uploadedBy'];
  }

  private computeQueueStatus(order: KnowledgeOrder): QueueStatus {
    if (order.status === 'SYNCED') return 'DONE';
    if (order.deadline) {
      const d = new Date(order.deadline).getTime();
      const today = new Date(); today.setHours(0, 0, 0, 0);
      if (d < today.getTime()) return 'OVERDUE';
    }
    return QUEUE_STATUS_OF[order.status] ?? 'OPEN';
  }

  private monthTagOf(date?: Date): string {
    const d = date ?? new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  private async autoPickNextHandler(stage: OrderStage, explicit?: string): Promise<string | null> {
    if (explicit) {
      const u = await this.authService.findById(explicit);
      return u?.id ?? null;
    }
    const defaultRole = STAGE_TRANSITION[stage]?.nextDefaultRole;
    if (!defaultRole) return null;
    const users = await this.authService.listByRole(defaultRole);
    return users[0]?.id ?? null;
  }

  private async upsertQueueFor(trx: EntityManager, order: KnowledgeOrder) {
    const monthTag = this.monthTagOf(order.createdAt);
    const existing = await trx.findOne(MonthlyQueue, { where: { orderId: order.id, monthTag } });
    const ownerId = order.ownerId ?? order.nextHandlerId ?? order.registeredById;
    const queueStatus = this.computeQueueStatus(order);
    const payload: Partial<MonthlyQueue> = {
      orderId: order.id,
      monthTag,
      ownerId,
      deadline: order.deadline,
      warningLevel: (order.warningLevel as WarningLevel) || 'NORMAL',
      queueStatus,
    };
    if (existing) {
      Object.assign(existing, payload);
      await trx.save(existing);
    } else {
      const nq = trx.create(MonthlyQueue, payload);
      await trx.save(nq);
    }
  }

  async create(dto: CreateOrderDto, actor: JwtPayload): Promise<KnowledgeOrder> {
    if (!ROLE_ALLOWED_STAGE[actor.role as UserRole].includes('REGISTER')) {
      throw new ForbiddenException(`岗位【${actor.role}】无权登记知识修订单`);
    }
    const existing = await this.orderRepo.findOne({ where: { orderNo: dto.orderNo } });
    if (existing) throw new ConflictException(`修订单号 ${dto.orderNo} 已存在`);

    const defaultNext = await this.autoPickNextHandler('REGISTER', dto.nextHandlerId);

    return this.dataSource.transaction(async (trx) => {
      const order = trx.create(KnowledgeOrder, {
        ...dto,
        status: 'PENDING_AUDIT',
        stage: 'REGISTER',
        registeredById: actor.sub,
        registeredAt: new Date(),
        nextHandlerId: defaultNext,
        hasEvidence: !!dto.evidences?.length ? true : false,
        evidences: dto.evidences?.length
          ? dto.evidences.map((e) => trx.create(EvidenceFile, { ...e, uploadedById: actor.sub, verifyStatus: 'pending' }))
          : [],
      });
      const saved = await trx.save(order);
      await this.upsertQueueFor(trx, saved);
      await this.auditService.write(
        {
          orderId: saved.id,
          action: 'CREATE',
          before: null,
          after: { status: saved.status, stage: saved.stage, nextHandlerId: saved.nextHandlerId },
          note: `客服坐席【${actor.displayName}】登记知识修订单【${saved.orderNo}】，下一处理人已同步`,
          detail: { title: saved.title, warningLevel: saved.warningLevel, deadline: saved.deadline },
          trx,
        },
        actor,
      );
      return saved;
    });
  }

  async findAll(query: QueryOrderDto, actor: JwtPayload) {
    const qb = this.orderRepo.createQueryBuilder('o')
      .leftJoinAndSelect('o.registeredBy', 'reg')
      .leftJoinAndSelect('o.verifiedBy', 'ver')
      .leftJoinAndSelect('o.archivedBy', 'arc')
      .leftJoinAndSelect('o.nextHandler', 'nh')
      .leftJoinAndSelect('o.owner', 'ow')
      .leftJoinAndSelect('o.evidences', 'ev');

    if (query.mine) {
      qb.andWhere('(o.registeredById = :me OR o.verifiedById = :me OR o.archivedById = :me OR o.nextHandlerId = :me OR o.ownerId = :me)', { me: actor.sub });
    }
    if (query.keyword) {
      qb.andWhere('(o.title LIKE :kw OR o.content LIKE :kw OR o.orderNo LIKE :kw)', { kw: `%${query.keyword}%` });
    }
    if (query.status && query.status !== 'ALL') qb.andWhere('o.status = :st', { st: query.status });
    if (query.stage && query.stage !== 'ALL') qb.andWhere('o.stage = :st', { st: query.stage });
    if (query.warningLevel && query.warningLevel !== 'ALL') qb.andWhere('o.warningLevel = :wl', { wl: query.warningLevel });
    if (query.ownerId) qb.andWhere('o.ownerId = :oid', { oid: query.ownerId });
    if (query.nextHandlerId) qb.andWhere('o.nextHandlerId = :nhid', { nhid: query.nextHandlerId });

    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(200, Math.max(1, query.pageSize ?? 20));

    const [list, total] = await qb
      .orderBy('o.createdAt', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize)
      .getManyAndCount();

    return { list, total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
  }

  async findOne(id: string): Promise<KnowledgeOrder> {
    const order = await this.orderRepo.findOne({ where: { id }, relations: this.getEagerRelations() });
    if (!order) throw new BadRequestException(`知识修订单不存在：${id}`);
    return order;
  }

  async update(id: string, dto: UpdateOrderDto, actor: JwtPayload): Promise<KnowledgeOrder> {
    return this.dataSource.transaction(async (trx) => {
      const order = await trx.findOne(KnowledgeOrder, { where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!order) throw new BadRequestException('知识修订单不存在');
      if (dto.version !== undefined && dto.version !== order.version) {
        throw new ConflictException('版本冲突：该修订单已被他人修改，请刷新后重试');
      }
      const before = { status: order.status, stage: order.stage, title: order.title, warningLevel: order.warningLevel, deadline: order.deadline, ownerId: order.ownerId, nextHandlerId: order.nextHandlerId };
      if (dto.evidences?.length) {
        const newEvs = dto.evidences.map((e) => trx.create(EvidenceFile, { ...e, orderId: order.id, uploadedById: actor.sub, verifyStatus: 'pending' }));
        await trx.save(newEvs);
        order.hasEvidence = true;
      }
      const { evidences, ...rest } = dto;
      trx.merge(KnowledgeOrder, order, rest);
      if (dto.title || dto.content || dto.knowledgeCategory || dto.warningLevel || dto.deadline || dto.ownerId || dto.nextHandlerId || dto.anomalyNote) {
        order.updatedAt = new Date();
      }
      const saved = await trx.save(order);
      await this.upsertQueueFor(trx, saved);
      await this.auditService.write(
        { orderId: id, action: 'UPDATE', before, after: { status: saved.status, stage: saved.stage, warningLevel: saved.warningLevel, deadline: saved.deadline, ownerId: saved.ownerId, nextHandlerId: saved.nextHandlerId }, note: `【${actor.displayName}】更新修订单信息并同步月底队列`, detail: rest, trx },
        actor,
      );
      return saved;
    });
  }

  async advance(id: string, dto: AdvanceOrderDto, actor: JwtPayload): Promise<KnowledgeOrder> {
    return this.dataSource.transaction(async (trx) => {
      const order = await trx.findOne(KnowledgeOrder, { where: { id }, lock: { mode: 'pessimistic_write' }, relations: ['evidences'] });
      if (!order) throw new BadRequestException('知识修订单不存在');
      const allowList = ROLE_ALLOWED_STAGE[actor.role as UserRole];
      if (!allowList.includes(order.stage)) {
        await this.markFailure(trx, order, 'UNAUTHORIZED', `岗位【${actor.role}】无权在【${STAGE_CN[order.stage]}】环节推进状态`);
        throw new ForbiddenException(`岗位【${actor.role}】无权在【${STAGE_CN[order.stage]}】环节推进状态（UNAUTHORIZED）`);
      }
      if (dto.version !== order.version) {
        await this.markFailure(trx, order, 'OLD_VERSION', '旧版本冲突：该修订单已被修改，请刷新后重试');
        throw new ConflictException('旧版本冲突：该修订单已被修改，请刷新后重试（OLD_VERSION）');
      }
      if (order.status === 'SYNCED') {
        await this.markFailure(trx, order, 'STATUS_CONFLICT', '状态冲突：已同步的修订单不能再次推进');
        throw new ConflictException('状态冲突：已同步的修订单不能再次推进（STATUS_CONFLICT）');
      }

      const tran = STAGE_TRANSITION[order.stage];

      if (tran.requireEvidence && !order.hasEvidence && !(order.evidences?.length) && !(dto.evidences?.length)) {
        await this.markFailure(trx, order, 'MISSING_EVIDENCE', '缺少证据，推进前请先补充证据');
        throw new BadRequestException('缺少证据，推进前请先补充证据（MISSING_EVIDENCE）');
      }

      if (dto.evidences?.length) {
        const evs = dto.evidences.map((e) => trx.create(EvidenceFile, { ...e, orderId: order.id, uploadedById: actor.sub, verifyStatus: 'pending' }));
        await trx.save(evs);
        order.hasEvidence = true;
      }

      const before = { status: order.status, stage: order.stage, version: order.version, nextHandlerId: order.nextHandlerId, verifiedById: order.verifiedById, archivedById: order.archivedById };

      const nextHandlerId = await this.autoPickNextHandler(order.stage, dto.nextHandlerId);

      if (order.stage === 'REGISTER') {
        order.verifiedById = actor.sub;
        order.verifiedAt = new Date();
        order.stage = 'VERIFY';
        order.status = 'PENDING_AUDIT';
      } else if (order.stage === 'VERIFY') {
        if (!order.verifiedById) {
          order.verifiedById = actor.sub;
          order.verifiedAt = new Date();
        }
        order.stage = 'ARCHIVE';
        order.status = 'AUDIT_PASSED';
      } else if (order.stage === 'ARCHIVE') {
        order.archivedById = actor.sub;
        order.archivedAt = new Date();
        order.status = 'SYNCED';
      }

      order.nextHandlerId = tran.next ? nextHandlerId : null;
      order.version = (order.version ?? 1) + 1;
      if (dto.anomalyNote) order.anomalyNote = dto.anomalyNote;
      order.lastFailureReason = null;
      order.lastFailureMessage = null;
      order.updatedAt = new Date();

      const saved = await trx.save(order);
      await this.upsertQueueFor(trx, saved);
      await this.auditService.write(
        {
          orderId: saved.id,
          action: 'ADVANCE',
          before,
          after: { status: saved.status, stage: saved.stage, version: saved.version, nextHandlerId: saved.nextHandlerId, verifiedById: saved.verifiedById, archivedById: saved.archivedById },
          note: `【${actor.displayName}】将修订单【${saved.orderNo}】从【${STAGE_CN[before.stage as OrderStage]}】推进至【${STATUS_CN[saved.status]}】，下一处理人：${saved.nextHandlerId || '（已完成）'}`,
          detail: { note: dto.note, anomalyNote: dto.anomalyNote, warningLevel: saved.warningLevel, deadline: saved.deadline, queueStatus: this.computeQueueStatus(saved) },
          trx,
        },
        actor,
      );
      return saved;
    });
  }

  private async markFailure(trx: EntityManager, order: KnowledgeOrder, reason: BatchFailureReason, message: string) {
    order.lastFailureReason = reason;
    order.lastFailureMessage = message;
    order.updatedAt = new Date();
    await trx.save(order);
  }

  async batchAdvance(dto: BatchAdvanceDto, actor: JwtPayload): Promise<{ success: number; failed: number; results: BatchItemResult[]; updatedOrders: KnowledgeOrder[] }> {
    const results: BatchItemResult[] = [];
    const updatedOrders: KnowledgeOrder[] = [];

    for (const item of dto.items) {
      try {
        const order = await this.advance(item.id, {
          version: item.version,
          note: item.note ?? dto.unifiedNote,
          nextHandlerId: item.nextHandlerId,
          evidences: item.evidences,
        } as AdvanceOrderDto, actor);
        updatedOrders.push(order);
        results.push({ id: item.id, success: true, status: order.status, stage: order.stage, nextHandlerId: order.nextHandlerId });
      } catch (err) {
        let reason: BatchFailureReason = 'OTHER';
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('MISSING_EVIDENCE') || msg.includes('缺少证据')) reason = 'MISSING_EVIDENCE';
        else if (msg.includes('无权') || msg.includes('UNAUTHORIZED') || msg.includes('ForbiddenException')) reason = 'UNAUTHORIZED';
        else if (msg.includes('OLD_VERSION') || msg.includes('版本冲突') || msg.includes('旧版本')) reason = 'OLD_VERSION';
        else if (msg.includes('STATUS_CONFLICT') || msg.includes('状态冲突')) reason = 'STATUS_CONFLICT';
        results.push({ id: item.id, success: false, reason, message: msg });

        try {
          await this.dataSource.transaction(async (trx) => {
            const order = await trx.findOne(KnowledgeOrder, { where: { id: item.id } });
            if (order) {
              await this.markFailure(trx, order, reason, msg);
              await this.auditService.write({
                orderId: item.id,
                action: 'ADVANCE_FAILED',
                before: { stage: order.stage, status: order.status, version: order.version },
                after: { lastFailureReason: reason, lastFailureMessage: msg },
                note: `【${actor.displayName}】批量推进失败：${REASON_CN[reason] || reason}`,
                detail: { reason, message: msg, note: item.note ?? dto.unifiedNote, anomalyNote: (item as any).anomalyNote },
                trx,
              }, actor);
            }
          });
        } catch (_e) { /* 审计写入不阻塞主流程 */ }
      }
    }

    try {
      await this.auditService.write({
        orderId: 'BATCH',
        action: 'BATCH_ADVANCE',
        before: null,
        after: { success: results.filter(r => r.success).length, failed: results.filter(r => !r.success).length },
        note: `【${actor.displayName}】执行批量推进共 ${results.length} 条（成功 ${results.filter(r => r.success).length} / 失败 ${results.filter(r => !r.success).length}）`,
        detail: { results },
      }, actor);
    } catch (_e) { /* ignore */ }

    return {
      success: results.filter(r => r.success).length,
      failed: results.filter(r => !r.success).length,
      results,
      updatedOrders,
    };
  }
}

const REASON_CN: Record<string, string> = {
  MISSING_EVIDENCE: '缺少证据',
  UNAUTHORIZED: '岗位越权',
  OLD_VERSION: '旧版本冲突',
  STATUS_CONFLICT: '状态冲突',
  OTHER: '其他错误',
};

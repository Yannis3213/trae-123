import { Injectable, BadRequestException, ForbiddenException, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository, QueryFailedError } from 'typeorm';
import { KnowledgeOrder, OrderStatus, OrderStage, STATUS_CN, STAGE_CN } from './order.entity';
import { EvidenceFile } from './evidence.entity';
import { CreateOrderDto, UpdateOrderDto, AdvanceOrderDto, BatchAdvanceDto, BatchAdvanceItem, QueryOrderDto } from './order.dto';
import { AuthService } from '../auth/auth.service';
import { AuditService } from '../audit/audit.service';
import { JwtPayload } from '../auth/auth.dto';
import { UserRole } from '../auth/user.entity';

export type BatchFailureReason = 'MISSING_EVIDENCE' | 'UNAUTHORIZED' | 'OLD_VERSION' | 'STATUS_CONFLICT' | 'OTHER';

export interface BatchItemResult {
  id: string;
  success: boolean;
  reason?: BatchFailureReason;
  message?: string;
  status?: OrderStatus;
  stage?: OrderStage;
  nextHandlerId?: string;
}

const ROLE_ALLOWED_STAGE: Record<UserRole, OrderStage[]> = {
  CS_AGENT: ['REGISTER'],
  QC_SUPERVISOR: ['VERIFY'],
  CS_MANAGER: ['ARCHIVE'],
  ADMIN: ['REGISTER', 'VERIFY', 'ARCHIVE'],
};

const STAGE_TRANSITION: Record<OrderStage, { next?: OrderStage; targetStatus: OrderStatus; requireEvidence?: boolean }> = {
  REGISTER: { next: 'VERIFY', targetStatus: 'PENDING_AUDIT', requireEvidence: true },
  VERIFY: { next: 'ARCHIVE', targetStatus: 'AUDIT_PASSED', requireEvidence: true },
  ARCHIVE: { targetStatus: 'SYNCED', requireEvidence: true },
};

@Injectable()
export class OrdersService {
  constructor(
    @InjectRepository(KnowledgeOrder) private orderRepo: Repository<KnowledgeOrder>,
    @InjectRepository(EvidenceFile) private evidenceRepo: Repository<EvidenceFile>,
    private dataSource: DataSource,
    private authService: AuthService,
    private auditService: AuditService,
  ) {}

  private getEagerRelations() {
    return ['registeredBy', 'verifiedBy', 'archivedBy', 'nextHandler', 'owner', 'evidences', 'evidences.uploadedBy'];
  }

  async create(dto: CreateOrderDto, actor: JwtPayload): Promise<KnowledgeOrder> {
    if (!ROLE_ALLOWED_STAGE[actor.role as UserRole].includes('REGISTER')) {
      throw new ForbiddenException(`岗位【${actor.role}】无权登记知识修订单`);
    }
    const existing = await this.orderRepo.findOne({ where: { orderNo: dto.orderNo } });
    if (existing) throw new ConflictException(`修订单号 ${dto.orderNo} 已存在`);

    return this.dataSource.transaction(async (trx) => {
      const order = trx.create(KnowledgeOrder, {
        ...dto,
        status: 'PENDING_AUDIT',
        stage: 'REGISTER',
        registeredById: actor.sub,
        registeredAt: new Date(),
        hasEvidence: !!dto.evidences?.length ? true : false,
        evidences: dto.evidences?.length
          ? dto.evidences.map((e) => trx.create(EvidenceFile, { ...e, uploadedById: actor.sub, verifyStatus: 'pending' }))
          : [],
      });
      const saved = await trx.save(order);
      await this.auditService.write(
        {
          orderId: saved.id,
          action: 'CREATE',
          before: null,
          after: { status: saved.status, stage: saved.stage },
          note: `客服坐席【${actor.displayName}】登记知识修订单【${saved.orderNo}】`,
          detail: { title: saved.title },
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
      const before = { status: order.status, stage: order.stage, title: order.title };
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
      await this.auditService.write(
        { orderId: id, action: 'UPDATE', before, after: { status: saved.status, stage: saved.stage, title: saved.title }, note: `【${actor.displayName}】更新修订单信息`, detail: rest, trx },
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
        throw new ForbiddenException(`岗位【${actor.role}】无权在【${STAGE_CN[order.stage]}】环节推进状态`);
      }
      if (dto.version !== order.version) {
        throw new ConflictException('旧版本冲突：该修订单已被修改，请刷新后重试（OLD_VERSION）');
      }

      const tran = STAGE_TRANSITION[order.stage];

      if (tran.requireEvidence && !order.hasEvidence && !(order.evidences?.length) && !(dto.evidences?.length)) {
        throw new BadRequestException('缺少证据，推进前请先补充证据（MISSING_EVIDENCE）');
      }

      if (dto.evidences?.length) {
        const evs = dto.evidences.map((e) => trx.create(EvidenceFile, { ...e, orderId: order.id, uploadedById: actor.sub, verifyStatus: 'pending' }));
        await trx.save(evs);
        order.hasEvidence = true;
      }

      const before = { status: order.status, stage: order.stage, version: order.version };

      order.status = tran.targetStatus;
      if (tran.next) order.stage = tran.next;
      order.version = (order.version ?? 1) + 1;

      if (order.stage === 'REGISTER' && tran.next === 'VERIFY') {
        order.verifiedById = actor.sub;
        order.verifiedAt = new Date();
      } else if (order.stage === 'VERIFY' && actor.role === 'QC_SUPERVISOR') {
        order.verifiedAt = new Date();
      } else if (order.stage === 'ARCHIVE' || (!tran.next && order.status === 'SYNCED')) {
        order.archivedById = actor.sub;
        order.archivedAt = new Date();
      }
      if (dto.nextHandlerId) {
        const next = await this.authService.findById(dto.nextHandlerId);
        if (!next) throw new BadRequestException('下一处理人不存在');
        order.nextHandlerId = next.id;
      }
      if (dto.anomalyNote) order.anomalyNote = dto.anomalyNote;
      order.updatedAt = new Date();

      const saved = await trx.save(order);
      await this.auditService.write(
        {
          orderId: saved.id,
          action: 'ADVANCE',
          before,
          after: { status: saved.status, stage: saved.stage, version: saved.version },
          note: `【${actor.displayName}】将修订单【${saved.orderNo}】从【${STAGE_CN[before.stage as OrderStage]}】推进至【${STATUS_CN[saved.status]}】`,
          detail: { note: dto.note, anomalyNote: dto.anomalyNote },
          trx,
        },
        actor,
      );
      return saved;
    });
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
        else if (msg.includes('无权') || msg.includes('UNAUTHORIZED')) reason = 'UNAUTHORIZED';
        else if (msg.includes('OLD_VERSION') || msg.includes('版本冲突') || msg.includes('旧版本')) reason = 'OLD_VERSION';
        else if (msg.includes('STATUS_CONFLICT') || msg.includes('状态冲突')) reason = 'STATUS_CONFLICT';
        else if (msg.includes('无权在')) reason = 'STATUS_CONFLICT';
        results.push({ id: item.id, success: false, reason, message: msg });
      }
    }
    return {
      success: results.filter(r => r.success).length,
      failed: results.filter(r => !r.success).length,
      results,
      updatedOrders,
    };
  }
}

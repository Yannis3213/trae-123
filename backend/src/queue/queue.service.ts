import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { MonthlyQueue, QueueStatus } from './queue.entity';
import { KnowledgeOrder, OrderStage, WarningLevel, STAGE_TRANSITION } from '../orders/order.entity';

@Injectable()
export class QueueService {
  constructor(
    @InjectRepository(MonthlyQueue) private queueRepo: Repository<MonthlyQueue>,
    @InjectRepository(KnowledgeOrder) private orderRepo: Repository<KnowledgeOrder>,
  ) {}

  async syncFromOrders(monthTag: string) {
    const orders = await this.orderRepo
      .createQueryBuilder('o')
      .where("(o.status != 'SYNCED') OR strftime('%Y-%m', o.createdAt) = :m", { m: monthTag })
      .leftJoinAndSelect('o.owner', 'ow')
      .leftJoinAndSelect('o.nextHandler', 'nh')
      .getMany();

    const results: MonthlyQueue[] = [];
    for (const o of orders) {
      const existing = await this.queueRepo.findOne({ where: { orderId: o.id, monthTag } });
      let ownerId: string | null = null;
      if (o.ownerId) {
        ownerId = o.ownerId;
      } else if (o.nextHandlerId && o.nextHandler) {
        const expectedRole = STAGE_TRANSITION[o.stage as OrderStage]?.nextDefaultRole;
        if (!expectedRole || o.nextHandler.role === expectedRole || o.nextHandler.role === 'ADMIN') {
          ownerId = o.nextHandlerId;
        }
      }
      if (!ownerId && o.registeredById) {
        ownerId = o.registeredById;
      }
      const data: Partial<MonthlyQueue> = {
        orderId: o.id,
        monthTag,
        ownerId,
        deadline: o.deadline,
        warningLevel: (o.warningLevel as WarningLevel) || 'NORMAL',
        queueStatus: this.computeQueueStatus(o.status, o.deadline),
      };
      if (existing) {
        Object.assign(existing, data);
        results.push(await this.queueRepo.save(existing));
      } else {
        const nq = this.queueRepo.create(data);
        results.push(await this.queueRepo.save(nq));
      }
    }
    return { count: results.length, items: results };
  }

  private computeQueueStatus(orderStatus: string, deadline: string | null | undefined): QueueStatus {
    if (orderStatus === 'SYNCED') return 'DONE';
    if (deadline) {
      const d = new Date(deadline).getTime();
      const today = new Date(); today.setHours(0, 0, 0, 0);
      if (d < today.getTime()) return 'OVERDUE';
    }
    if (orderStatus === 'PENDING_AUDIT') return 'OPEN';
    if (orderStatus === 'AUDIT_PASSED') return 'IN_PROGRESS';
    return 'OPEN';
  }

  async list(query: {
    monthTag?: string;
    ownerId?: string;
    queueStatus?: QueueStatus;
    warningLevel?: WarningLevel | 'ALL';
    page?: number;
    pageSize?: number;
  }) {
    const qb = this.queueRepo.createQueryBuilder('mq')
      .leftJoinAndSelect('mq.order', 'o')
      .leftJoinAndSelect('mq.owner', 'u')
      .leftJoinAndSelect('o.nextHandler', 'nh')
      .orderBy('mq.warningLevel', 'DESC')
      .addOrderBy('mq.deadline', 'ASC');

    const now = new Date();
    const mt = query.monthTag || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    qb.andWhere('mq.monthTag = :mt', { mt });

    if (query.ownerId) qb.andWhere('mq.ownerId = :oid', { oid: query.ownerId });
    if (query.queueStatus) qb.andWhere('mq.queueStatus = :qs', { qs: query.queueStatus });
    if (query.warningLevel && query.warningLevel !== 'ALL') qb.andWhere('mq.warningLevel = :wl', { wl: query.warningLevel });

    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(200, Math.max(1, query.pageSize ?? 50));
    const [list, total] = await qb.skip((page - 1) * pageSize).take(pageSize).getManyAndCount();
    return { list, total, page, pageSize, monthTag: mt };
  }

  async overview(monthTag: string) {
    const rows = await this.queueRepo.find({ where: { monthTag } });
    const out: Record<string, number> = {
      total: rows.length,
      OPEN: 0, IN_PROGRESS: 0, DONE: 0, OVERDUE: 0,
      NORMAL: 0, WARNING: 0, DANGER: 0,
    };
    for (const r of rows) {
      out[r.queueStatus] = (out[r.queueStatus] ?? 0) + 1;
      out[r.warningLevel] = (out[r.warningLevel] ?? 0) + 1;
    }
    return out;
  }

  async incrementReminder(id: string) {
    const mq = await this.queueRepo.findOne({ where: { id } });
    if (!mq) throw new Error('队列项不存在');
    mq.reminderCount += 1;
    return this.queueRepo.save(mq);
  }
}

import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { KnowledgeOrder } from '../orders/order.entity';
import { MonthlyQueue } from '../queue/queue.entity';
import { AuditTrail } from '../audit/audit.entity';
import { User } from '../auth/user.entity';

@Injectable()
export class StatsService {
  constructor(
    @InjectRepository(KnowledgeOrder) private orderRepo: Repository<KnowledgeOrder>,
    @InjectRepository(MonthlyQueue) private queueRepo: Repository<MonthlyQueue>,
    @InjectRepository(AuditTrail) private auditRepo: Repository<AuditTrail>,
    @InjectRepository(User) private userRepo: Repository<User>,
  ) {}

  async dashboard(actorId?: string) {
    const all = await this.orderRepo.find();
    const byStatus: Record<string, number> = { PENDING_AUDIT: 0, AUDIT_PASSED: 0, SYNCED: 0 };
    const byStage: Record<string, number> = { REGISTER: 0, VERIFY: 0, ARCHIVE: 0 };
    const byLevel: Record<string, number> = { NORMAL: 0, WARNING: 0, DANGER: 0 };
    const byOwner: Record<string, { name: string; total: number; done: number; pending: number; overdue: number }> = {};

    const users = await this.userRepo.find();
    const userMap = new Map(users.map(u => [u.id, u.displayName]));

    const today = new Date(); today.setHours(0, 0, 0, 0);

    for (const o of all) {
      byStatus[o.status] = (byStatus[o.status] ?? 0) + 1;
      byStage[o.stage] = (byStage[o.stage] ?? 0) + 1;
      byLevel[o.warningLevel] = (byLevel[o.warningLevel] ?? 0) + 1;
      const own = o.ownerId ?? o.nextHandlerId ?? o.registeredById;
      if (own) {
        if (!byOwner[own]) byOwner[own] = { name: userMap.get(own) || own, total: 0, done: 0, pending: 0, overdue: 0 };
        byOwner[own].total++;
        if (o.status === 'SYNCED') byOwner[own].done++;
        else {
          byOwner[own].pending++;
          if (o.deadline && new Date(o.deadline).getTime() < today.getTime()) byOwner[own].overdue++;
        }
      }
    }

    let mine: Record<string, number> = {};
    if (actorId) {
      const m = await this.orderRepo
        .createQueryBuilder('o')
        .where('(o.registeredById = :me OR o.verifiedById = :me OR o.archivedById = :me OR o.nextHandlerId = :me OR o.ownerId = :me)', { me: actorId })
        .getMany();
      mine = { total: m.length, PENDING_AUDIT: 0, AUDIT_PASSED: 0, SYNCED: 0 };
      m.forEach(x => { mine[x.status] = (mine[x.status] ?? 0) + 1; });
    }

    const recentOps = await this.auditRepo.find({ order: { createdAt: 'DESC' }, take: 10 });

    const syncedLast7Days = await this.orderRepo
      .createQueryBuilder('o')
      .where("o.status = 'SYNCED' AND date(o.archivedAt) >= date('now', '-7 days')")
      .getCount();

    return {
      summary: {
        total: all.length,
        ...byStatus,
        completionRate: all.length ? Math.round((byStatus.SYNCED / all.length) * 100) : 0,
        syncedLast7Days,
      },
      byStage,
      byLevel,
      byOwner: Object.entries(byOwner).map(([k, v]) => ({ userId: k, ...v })),
      mine,
      recentOps,
    };
  }
}

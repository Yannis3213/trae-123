import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, EntityManager } from 'typeorm';
import { AuditTrail, AuditAction } from './audit.entity';
import { JwtPayload } from '../auth/auth.dto';

export interface AuditWritePayload {
  orderId: string;
  action: AuditAction;
  before: unknown;
  after: unknown;
  note?: string;
  detail?: unknown;
  trx?: EntityManager;
}

@Injectable()
export class AuditService {
  constructor(@InjectRepository(AuditTrail) private auditRepo: Repository<AuditTrail>) {}

  async write(payload: AuditWritePayload, actor: JwtPayload, em?: EntityManager): Promise<AuditTrail> {
    const trx = em ?? payload.trx;
    const repo = trx ? trx.getRepository(AuditTrail) : this.auditRepo;
    const trail = repo.create({
      orderId: payload.orderId,
      action: payload.action,
      before: payload.before,
      after: payload.after,
      note: payload.note,
      detail: payload.detail,
      actorId: actor.sub,
      actorName: actor.displayName,
      actorRole: actor.role,
    });
    return repo.save(trail);
  }

  async listByOrder(orderId: string): Promise<AuditTrail[]> {
    return this.auditRepo.find({ where: { orderId }, order: { createdAt: 'DESC' } });
  }

  async listAll(query: { page?: number; pageSize?: number; actorId?: string; action?: AuditAction; orderId?: string } = {}) {
    const qb = this.auditRepo.createQueryBuilder('a');
    if (query.actorId) qb.andWhere('a.actorId = :aid', { aid: query.actorId });
    if (query.action) qb.andWhere('a.action = :ac', { ac: query.action });
    if (query.orderId) qb.andWhere('a.orderId = :oid', { oid: query.orderId });
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(200, Math.max(1, query.pageSize ?? 50));
    const [list, total] = await qb.orderBy('a.createdAt', 'DESC')
      .skip((page - 1) * pageSize).take(pageSize).getManyAndCount();
    return { list, total, page, pageSize };
  }
}

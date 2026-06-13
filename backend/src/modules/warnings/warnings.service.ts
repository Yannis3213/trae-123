import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThan, MoreThan, Between, In } from 'typeorm';
import {
  MakeUpApplication,
  ApplicationStatus,
  ApplicationPriority,
} from '../../database/entities/makeup-application.entity';
import {
  ExceptionRecord,
  ExceptionCategory,
} from '../../database/entities/exception-record.entity';
import { QueryWarningDto } from './dto/query-warning.dto';

@Injectable()
export class WarningsService {
  constructor(
    @InjectRepository(MakeUpApplication)
    private applicationsRepository: Repository<MakeUpApplication>,
    @InjectRepository(ExceptionRecord)
    private exceptionRecordsRepository: Repository<ExceptionRecord>,
  ) {}

  async getOverdueApplications(query: QueryWarningDto) {
    const today = new Date().toISOString().slice(0, 10);

    const qb = this.applicationsRepository
      .createQueryBuilder('app')
      .where('app.deadline IS NOT NULL')
      .andWhere('app.deadline < :today', { today })
      .andWhere('app.status NOT IN (:...finalStatuses)', {
        finalStatuses: [
          ApplicationStatus.ARCHIVED,
          ApplicationStatus.REJECTED,
        ],
      });

    if (query.assigneeId) {
      qb.andWhere('app.assigneeId = :assigneeId', {
        assigneeId: query.assigneeId,
      });
    }
    if (query.creatorId) {
      qb.andWhere('app.creatorId = :creatorId', { creatorId: query.creatorId });
    }
    if (query.priority) {
      qb.andWhere('app.priority = :priority', { priority: query.priority });
    }

    qb.orderBy('app.deadline', 'ASC')
      .leftJoinAndSelect('app.assignee', 'assignee')
      .leftJoinAndSelect('app.creator', 'creator');

    const page = query.page || 1;
    const pageSize = query.pageSize || 20;
    const skip = (page - 1) * pageSize;

    const [list, total] = await qb.skip(skip).take(pageSize).getManyAndCount();

    return { list, total, page, pageSize };
  }

  async getApproachingDeadline(days: number = 3, query: QueryWarningDto) {
    const today = new Date();
    const future = new Date(today.getTime() + days * 24 * 60 * 60 * 1000);
    const todayStr = today.toISOString().slice(0, 10);
    const futureStr = future.toISOString().slice(0, 10);

    const qb = this.applicationsRepository
      .createQueryBuilder('app')
      .where('app.deadline IS NOT NULL')
      .andWhere('app.deadline BETWEEN :today AND :future', {
        today: todayStr,
        future: futureStr,
      })
      .andWhere('app.status NOT IN (:...finalStatuses)', {
        finalStatuses: [
          ApplicationStatus.ARCHIVED,
          ApplicationStatus.REJECTED,
        ],
      });

    if (query.assigneeId) {
      qb.andWhere('app.assigneeId = :assigneeId', {
        assigneeId: query.assigneeId,
      });
    }
    if (query.creatorId) {
      qb.andWhere('app.creatorId = :creatorId', { creatorId: query.creatorId });
    }
    if (query.priority) {
      qb.andWhere('app.priority = :priority', { priority: query.priority });
    }

    qb.orderBy('app.deadline', 'ASC')
      .leftJoinAndSelect('app.assignee', 'assignee')
      .leftJoinAndSelect('app.creator', 'creator');

    return qb.getMany();
  }

  async getHighPriorityPending(query: QueryWarningDto) {
    const where: any = {
      priority: ApplicationPriority.HIGH,
      status: In([
        ApplicationStatus.PENDING_SUBMIT,
        ApplicationStatus.PENDING_ACCEPT,
      ]),
    };

    if (query.assigneeId) {
      where.assigneeId = query.assigneeId;
    }
    if (query.creatorId) {
      where.creatorId = query.creatorId;
    }

    const page = query.page || 1;
    const pageSize = query.pageSize || 20;
    const skip = (page - 1) * pageSize;

    const [list, total] = await this.applicationsRepository.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      skip,
      take: pageSize,
      relations: ['assignee', 'creator'],
    });

    return { list, total, page, pageSize };
  }

  async getUnresolvedExceptions(query: QueryWarningDto) {
    const where: any = {
      resolved: false,
    };

    if (query.category) {
      where.category = query.category;
    }

    const page = query.page || 1;
    const pageSize = query.pageSize || 20;
    const skip = (page - 1) * pageSize;

    const [list, total] = await this.exceptionRecordsRepository.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      skip,
      take: pageSize,
      relations: ['operator', 'application'],
    });

    return { list, total, page, pageSize };
  }

  async getMissingAttachments(query: QueryWarningDto) {
    const qb = this.applicationsRepository
      .createQueryBuilder('app')
      .where('app.attachmentRequired = :required', { required: true })
      .andWhere('app.hasAttachment = :has', { has: false })
      .andWhere('app.status NOT IN (:...finalStatuses)', {
        finalStatuses: [
          ApplicationStatus.ARCHIVED,
          ApplicationStatus.REJECTED,
        ],
      });

    if (query.assigneeId) {
      qb.andWhere('app.assigneeId = :assigneeId', {
        assigneeId: query.assigneeId,
      });
    }
    if (query.creatorId) {
      qb.andWhere('app.creatorId = :creatorId', { creatorId: query.creatorId });
    }

    qb.orderBy('app.createdAt', 'DESC')
      .leftJoinAndSelect('app.assignee', 'assignee')
      .leftJoinAndSelect('app.creator', 'creator');

    const page = query.page || 1;
    const pageSize = query.pageSize || 20;
    const skip = (page - 1) * pageSize;

    const [list, total] = await qb.skip(skip).take(pageSize).getManyAndCount();

    return { list, total, page, pageSize };
  }

  async getIncompleteMaterials(query: QueryWarningDto) {
    const qb = this.applicationsRepository
      .createQueryBuilder('app')
      .where('app.materialComplete = :complete', { complete: false })
      .andWhere('app.status IN (:...statuses)', {
        statuses: [
          ApplicationStatus.PENDING_SUBMIT,
          ApplicationStatus.PENDING_ACCEPT,
        ],
      });

    if (query.assigneeId) {
      qb.andWhere('app.assigneeId = :assigneeId', {
        assigneeId: query.assigneeId,
      });
    }
    if (query.creatorId) {
      qb.andWhere('app.creatorId = :creatorId', { creatorId: query.creatorId });
    }

    qb.orderBy('app.createdAt', 'DESC')
      .leftJoinAndSelect('app.assignee', 'assignee')
      .leftJoinAndSelect('app.creator', 'creator');

    return qb.getMany();
  }

  async getWarningSummary() {
    const today = new Date().toISOString().slice(0, 10);

    const overdueCount = await this.applicationsRepository
      .createQueryBuilder('app')
      .where('app.deadline IS NOT NULL')
      .andWhere('app.deadline < :today', { today })
      .andWhere('app.status NOT IN (:...finalStatuses)', {
        finalStatuses: [
          ApplicationStatus.ARCHIVED,
          ApplicationStatus.REJECTED,
        ],
      })
      .getCount();

    const highPriorityCount = await this.applicationsRepository.count({
      where: {
        priority: ApplicationPriority.HIGH,
        status: In([
          ApplicationStatus.PENDING_SUBMIT,
          ApplicationStatus.PENDING_ACCEPT,
        ]),
      },
    });

    const unresolvedExceptions = await this.exceptionRecordsRepository.count({
      where: { resolved: false },
    });

    const missingAttachmentCount = await this.applicationsRepository
      .createQueryBuilder('app')
      .where('app.attachmentRequired = :required', { required: true })
      .andWhere('app.hasAttachment = :has', { has: false })
      .andWhere('app.status NOT IN (:...finalStatuses)', {
        finalStatuses: [
          ApplicationStatus.ARCHIVED,
          ApplicationStatus.REJECTED,
        ],
      })
      .getCount();

    const incompleteMaterialCount = await this.applicationsRepository
      .createQueryBuilder('app')
      .where('app.materialComplete = :complete', { complete: false })
      .andWhere('app.status IN (:...statuses)', {
        statuses: [
          ApplicationStatus.PENDING_SUBMIT,
          ApplicationStatus.PENDING_ACCEPT,
        ],
      })
      .getCount();

    return {
      overdueCount,
      highPriorityCount,
      unresolvedExceptions,
      missingAttachmentCount,
      incompleteMaterialCount,
    };
  }
}

import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ProcessRecord } from '../../database/entities/process-record.entity';
import { AuditLog } from '../../database/entities/audit-log.entity';
import { QueryProcessDto } from './dto/query-process.dto';

@Injectable()
export class ProcessService {
  constructor(
    @InjectRepository(ProcessRecord)
    private processRecordsRepository: Repository<ProcessRecord>,
    @InjectRepository(AuditLog)
    private auditLogsRepository: Repository<AuditLog>,
  ) {}

  async findAll(query: QueryProcessDto) {
    const where: any = {};

    if (query.applicationId) {
      where.applicationId = query.applicationId;
    }
    if (query.operatorId) {
      where.operatorId = query.operatorId;
    }
    if (query.action) {
      where.action = query.action;
    }

    const page = query.page || 1;
    const pageSize = query.pageSize || 50;
    const skip = (page - 1) * pageSize;

    const [list, total] = await this.processRecordsRepository.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      skip,
      take: pageSize,
      relations: ['operator', 'application'],
    });

    return { list, total, page, pageSize };
  }

  async findOne(id: number) {
    const record = await this.processRecordsRepository.findOne({
      where: { id },
      relations: ['operator', 'application'],
    });
    if (!record) {
      throw new NotFoundException('过程记录不存在');
    }
    return record;
  }

  async findByApplication(applicationId: number) {
    return this.processRecordsRepository.find({
      where: { applicationId },
      order: { createdAt: 'ASC' },
      relations: ['operator'],
    });
  }

  async findAuditLogs(query: any) {
    const where: any = {};

    if (query.applicationId) {
      where.applicationId = query.applicationId;
    }
    if (query.operatorId) {
      where.operatorId = query.operatorId;
    }
    if (query.action) {
      where.action = query.action;
    }

    const page = query.page || 1;
    const pageSize = query.pageSize || 50;
    const skip = (page - 1) * pageSize;

    const [list, total] = await this.auditLogsRepository.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      skip,
      take: pageSize,
      relations: ['operator', 'application'],
    });

    return { list, total, page, pageSize };
  }

  async findAuditLogsByApplication(applicationId: number) {
    return this.auditLogsRepository.find({
      where: { applicationId },
      order: { createdAt: 'DESC' },
      relations: ['operator'],
    });
  }
}

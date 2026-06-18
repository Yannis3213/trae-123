import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { OperationLog } from '../entities/operation-log.entity';

@Injectable()
export class LogsService {
  constructor(
    @InjectRepository(OperationLog)
    private logRepository: Repository<OperationLog>,
  ) {}

  async create(params: {
    action: string;
    description?: string;
    oldValue?: any;
    newValue?: any;
    operatorId: number;
    applicationId?: number;
  }) {
    const log = this.logRepository.create({
      action: params.action,
      description: params.description,
      oldValue: params.oldValue !== undefined ? JSON.stringify(params.oldValue) : null,
      newValue: params.newValue !== undefined ? JSON.stringify(params.newValue) : null,
      operatorId: params.operatorId,
      applicationId: params.applicationId,
    });
    return this.logRepository.save(log);
  }

  findByApplication(applicationId: number): Promise<OperationLog[]> {
    return this.logRepository.find({
      where: { applicationId },
      relations: ['operator'],
      order: { createdAt: 'DESC' },
    });
  }

  findAll(): Promise<OperationLog[]> {
    return this.logRepository.find({
      relations: ['operator', 'application'],
      order: { createdAt: 'DESC' },
      take: 200,
    });
  }
}

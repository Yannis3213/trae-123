import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ProcessTrace } from '../entities/process-trace.entity';
import { ProcessStage, ExceptionType } from '../constants/enums';

@Injectable()
export class ProcessTraceService {
  constructor(
    @InjectRepository(ProcessTrace)
    private processTraceRepository: Repository<ProcessTrace>,
  ) {}

  async create(traceData: {
    leaseApplicationId: string;
    operatorId?: string;
    operatorName: string;
    operatorRole: string;
    action: string;
    fromStatus?: string;
    toStatus?: string;
    stage?: ProcessStage;
    remark?: string;
    failureReason?: string;
    exceptionType?: ExceptionType;
  }): Promise<ProcessTrace> {
    const trace = this.processTraceRepository.create(traceData);
    return this.processTraceRepository.save(trace);
  }

  async findByLeaseId(leaseId: string): Promise<ProcessTrace[]> {
    return this.processTraceRepository.find({
      where: { leaseApplicationId: leaseId },
      order: { createdAt: 'ASC' },
    });
  }
}

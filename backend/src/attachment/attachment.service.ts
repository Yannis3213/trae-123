import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { Attachment } from '../entities/attachment.entity';
import { ProcessTraceService } from '../process-trace/process-trace.service';
import { LeaseApplication } from '../entities/lease-application.entity';
import { ExceptionType, UserRole } from '../constants/enums';

@Injectable()
export class AttachmentService {
  constructor(
    @InjectRepository(Attachment)
    private attachmentRepository: Repository<Attachment>,
    @InjectRepository(LeaseApplication)
    private leaseRepository: Repository<LeaseApplication>,
    private processTraceService: ProcessTraceService,
  ) {}

  async create(attachmentData: {
    leaseApplicationId: string;
    fileName: string;
    fileType: string;
    fileSize: number;
    uploadedBy: string;
    operatorId?: string;
    operatorName?: string;
    operatorRole?: UserRole;
  }): Promise<Attachment> {
    const attachment = this.attachmentRepository.create({
      id: uuidv4(),
      ...attachmentData,
    });
    const saved = await this.attachmentRepository.save(attachment);

    const lease = await this.leaseRepository.findOne({
      where: { id: attachmentData.leaseApplicationId },
    });
    if (lease && attachmentData.operatorId) {
      await this.processTraceService.create({
        leaseApplicationId: attachmentData.leaseApplicationId,
        operatorId: attachmentData.operatorId,
        operatorName: attachmentData.operatorName || attachmentData.uploadedBy,
        operatorRole: attachmentData.operatorRole || UserRole.RENTAL_CLERK,
        action: '附件提交',
        fromStatus: lease.status,
        toStatus: lease.status,
        stage: lease.currentStage,
        remark: `上传附件: ${attachmentData.fileName} (${Math.round(attachmentData.fileSize / 1024)} KB)`,
      });
    }

    return saved;
  }

  async findByLeaseId(leaseId: string): Promise<Attachment[]> {
    return this.attachmentRepository.find({
      where: { leaseApplicationId: leaseId },
      order: { uploadedAt: 'ASC' },
    });
  }

  async findByIds(ids: string[]): Promise<Attachment[]> {
    return this.attachmentRepository.findByIds(ids);
  }
}

import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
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

  async findLeaseById(leaseId: string): Promise<LeaseApplication | null> {
    return this.leaseRepository.findOne({ where: { id: leaseId } });
  }

  async create(attachmentData: {
    leaseApplicationId: string;
    fileName: string;
    fileType: string;
    fileSize: number;
    uploadedBy: string;
    operatorId?: string;
    operatorName?: string;
    operatorRole?: UserRole;
    remark?: string;
  }): Promise<Attachment> {
    const attachment = this.attachmentRepository.create({
      id: uuidv4(),
      leaseApplicationId: attachmentData.leaseApplicationId,
      fileName: attachmentData.fileName,
      fileType: attachmentData.fileType,
      fileSize: attachmentData.fileSize,
      uploadedBy: attachmentData.uploadedBy,
    });
    const saved = await this.attachmentRepository.save(attachment);

    const lease = await this.leaseRepository.findOne({
      where: { id: attachmentData.leaseApplicationId },
    });
    if (lease && attachmentData.operatorId) {
      const sizeKB = Math.round(attachmentData.fileSize / 1024);
      await this.processTraceService.create({
        leaseApplicationId: attachmentData.leaseApplicationId,
        operatorId: attachmentData.operatorId,
        operatorName: attachmentData.operatorName || attachmentData.uploadedBy,
        operatorRole: attachmentData.operatorRole || UserRole.RENTAL_CLERK,
        action: '附件提交',
        fromStatus: lease.status,
        toStatus: lease.status,
        stage: lease.currentStage,
        remark: `上传附件: ${attachmentData.fileName} (${sizeKB > 0 ? sizeKB + ' KB' : attachmentData.fileSize + ' B'})${attachmentData.remark ? ' - ' + attachmentData.remark : ''}`,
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
    if (!ids || ids.length === 0) return [];
    return this.attachmentRepository.findByIds(ids);
  }

  async remove(id: string, operatorId: string, operatorName: string, operatorRole: string): Promise<void> {
    const attachment = await this.attachmentRepository.findOne({ where: { id } });
    if (!attachment) {
      throw new HttpException(
        { code: 1, message: '附件不存在', exceptionType: ExceptionType.STATUS },
        HttpStatus.NOT_FOUND,
      );
    }

    const lease = await this.leaseRepository.findOne({
      where: { id: attachment.leaseApplicationId },
    });

    await this.attachmentRepository.remove(attachment);

    if (lease) {
      await this.processTraceService.create({
        leaseApplicationId: lease.id,
        operatorId,
        operatorName,
        operatorRole: operatorRole as UserRole,
        action: '附件删除',
        fromStatus: lease.status,
        toStatus: lease.status,
        stage: lease.currentStage,
        remark: `删除附件: ${attachment.fileName}`,
      });
    }
  }

  async batchCreateForLease(
    leaseId: string,
    files: Array<{ fileName: string; fileType: string; fileSize: number }>,
    operatorId: string,
    operatorName: string,
    operatorRole: UserRole,
  ): Promise<Attachment[]> {
    const results: Attachment[] = [];
    for (const file of files) {
      const saved = await this.create({
        leaseApplicationId: leaseId,
        fileName: file.fileName,
        fileType: file.fileType,
        fileSize: file.fileSize,
        uploadedBy: operatorName,
        operatorId,
        operatorName,
        operatorRole,
      });
      results.push(saved);
    }
    return results;
  }
}

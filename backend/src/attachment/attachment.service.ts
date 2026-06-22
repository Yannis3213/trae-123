import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { Attachment } from '../entities/attachment.entity';
import { ProcessTraceService } from '../process-trace/process-trace.service';
import { LeaseApplication } from '../entities/lease-application.entity';
import { ExceptionType, UserRole, LeaseStatus } from '../constants/enums';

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

  async uploadWithCheck(attachmentData: {
    leaseApplicationId: string;
    fileName: string;
    fileType: string;
    fileSize: number;
    uploadedBy: string;
    operatorId: string;
    operatorName: string;
    operatorRole: UserRole;
    remark?: string;
  }): Promise<Attachment> {
    const lease = await this.findLeaseById(attachmentData.leaseApplicationId);

    if (!lease) {
      await this.writeRejectTrace(
        attachmentData.leaseApplicationId,
        attachmentData.operatorId,
        attachmentData.operatorName,
        attachmentData.operatorRole,
        '拒绝上传附件',
        `租约申请不存在，无法上传附件: ${attachmentData.fileName}`,
        ExceptionType.STATUS,
      );
      throw new HttpException(
        { code: 1, message: '租约申请不存在，无法上传附件', exceptionType: ExceptionType.STATUS },
        HttpStatus.NOT_FOUND,
      );
    }

    if (lease.status === LeaseStatus.SYNCED) {
      await this.writeRejectTrace(
        lease.id,
        attachmentData.operatorId,
        attachmentData.operatorName,
        attachmentData.operatorRole,
        '拒绝上传附件',
        `已同步归档的租约不能再上传附件: ${attachmentData.fileName}`,
        ExceptionType.STATUS,
      );
      throw new HttpException(
        { code: 1, message: '已同步归档的租约不能再上传附件', exceptionType: ExceptionType.STATUS },
        HttpStatus.BAD_REQUEST,
      );
    }

    return this.create(attachmentData);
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

  async removeWithCheck(
    id: string,
    operatorId: string,
    operatorName: string,
    operatorRole: UserRole,
  ): Promise<void> {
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

    if (!lease) {
      await this.writeRejectTrace(
        attachment.leaseApplicationId,
        operatorId,
        operatorName,
        operatorRole,
        '拒绝删除附件',
        `租约申请不存在，无法删除附件: ${attachment.fileName}`,
        ExceptionType.STATUS,
      );
      throw new HttpException(
        { code: 1, message: '租约申请不存在，无法删除附件', exceptionType: ExceptionType.STATUS },
        HttpStatus.NOT_FOUND,
      );
    }

    if (operatorRole !== UserRole.STORE_MANAGER && operatorRole !== UserRole.ADMIN) {
      await this.writeRejectTrace(
        lease.id,
        operatorId,
        operatorName,
        operatorRole,
        '拒绝删除附件',
        `权限不足: 当前角色[${operatorRole}]无权删除附件: ${attachment.fileName}`,
        ExceptionType.PERMISSION,
      );
      throw new HttpException(
        { code: 1, message: '当前角色无权删除附件，仅门店经理和系统管理员可删除', exceptionType: ExceptionType.PERMISSION },
        HttpStatus.FORBIDDEN,
      );
    }

    if (lease.status === LeaseStatus.SYNCED) {
      await this.writeRejectTrace(
        lease.id,
        operatorId,
        operatorName,
        operatorRole,
        '拒绝删除附件',
        `已同步归档的租约不能删除附件: ${attachment.fileName}`,
        ExceptionType.STATUS,
      );
      throw new HttpException(
        { code: 1, message: '已同步归档的租约不能删除附件', exceptionType: ExceptionType.STATUS },
        HttpStatus.BAD_REQUEST,
      );
    }

    await this.remove(id, operatorId, operatorName, operatorRole);
  }

  private async writeRejectTrace(
    leaseApplicationId: string,
    operatorId: string,
    operatorName: string,
    operatorRole: UserRole,
    action: string,
    failureReason: string,
    exceptionType: ExceptionType,
  ): Promise<void> {
    const lease = await this.leaseRepository.findOne({ where: { id: leaseApplicationId } });
    if (lease) {
      await this.processTraceService.create({
        leaseApplicationId,
        operatorId,
        operatorName,
        operatorRole,
        action,
        fromStatus: lease.status,
        toStatus: lease.status,
        stage: lease.currentStage,
        failureReason,
        exceptionType,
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

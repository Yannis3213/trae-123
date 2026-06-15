import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import * as fs from 'fs';
import * as path from 'path';
import { Attachment, AttachmentType } from '../entities/attachment.entity';
import { AuditLog, AuditAction } from '../entities/audit-log.entity';
import { User } from '../entities/user.entity';
import {
  MediaInvitation,
  InvitationStatus,
} from '../entities/media-invitation.entity';

@Injectable()
export class AttachmentService {
  private uploadDir = path.join(process.cwd(), 'uploads');

  constructor(
    private dataSource: DataSource,
    @InjectRepository(Attachment)
    private attachmentRepo: Repository<Attachment>,
    @InjectRepository(MediaInvitation)
    private invitationRepo: Repository<MediaInvitation>,
    @InjectRepository(AuditLog)
    private auditLogRepo: Repository<AuditLog>,
  ) {
    if (!fs.existsSync(this.uploadDir)) {
      fs.mkdirSync(this.uploadDir, { recursive: true });
    }
  }

  async findOne(id: string) {
    const attachment = await this.attachmentRepo.findOne({ where: { id } });
    if (!attachment) {
      throw new NotFoundException('附件不存在');
    }
    return attachment;
  }

  async upload(
    invitationId: string,
    file: Express.Multer.File,
    attachmentType: AttachmentType,
    description: string,
    operator: User,
  ) {
    const invitation = await this.invitationRepo.findOne({
      where: { id: invitationId },
    });
    if (!invitation) {
      throw new NotFoundException('邀约单不存在');
    }

    const finalStatuses = [InvitationStatus.ARCHIVED, InvitationStatus.REJECTED];
    if (finalStatuses.includes(invitation.currentStatus)) {
      throw new ForbiddenException('已归档/已驳回的邀约单不可上传附件');
    }

    const ext = path.extname(file.originalname);
    const fileName = `${Date.now()}-${Math.random().toString(36).substring(2, 8)}${ext}`;
    const filePath = path.join(this.uploadDir, fileName);

    fs.writeFileSync(filePath, file.buffer);

    const attachment = this.attachmentRepo.create({
      fileName,
      originalName: file.originalname,
      mimeType: file.mimetype,
      fileSize: file.size,
      attachmentType,
      description,
      invitationId,
      uploadedById: operator.id,
    });

    await this.dataSource.transaction(async (manager) => {
      await manager.save(attachment);
      await manager.save(AuditLog, {
        action: AuditAction.ATTACHMENT_ADDED,
        invitationId,
        userId: operator.id,
        detail: `[${operator.role}]上传附件: ${file.originalname}`,
        newValue: JSON.stringify({
          fileName,
          attachmentType,
          size: file.size,
        }),
      } as any);
    });

    return attachment;
  }

  async findByInvitation(invitationId: string) {
    return this.attachmentRepo.find({
      where: { invitationId },
      order: { createdAt: 'DESC' },
    });
  }

  async remove(id: string, operator: User) {
    const attachment = await this.attachmentRepo.findOne({ where: { id } });
    if (!attachment) {
      throw new NotFoundException('附件不存在');
    }

    const invitation = await this.invitationRepo.findOne({
      where: { id: attachment.invitationId },
    });
    if (invitation) {
      const finalStatuses = [InvitationStatus.ARCHIVED, InvitationStatus.REJECTED];
      if (finalStatuses.includes(invitation.currentStatus)) {
        throw new ForbiddenException('已归档/已驳回的邀约单不可删除附件');
      }
    }

    const filePath = path.join(this.uploadDir, attachment.fileName);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    await this.dataSource.transaction(async (manager) => {
      await manager.delete(Attachment, { id });
      await manager.save(AuditLog, {
        action: AuditAction.ATTACHMENT_REMOVED,
        invitationId: attachment.invitationId,
        userId: operator.id,
        detail: `[${operator.role}]删除附件: ${attachment.originalName}`,
        oldValue: JSON.stringify(attachment),
      } as any);
    });

    return { success: true };
  }

  async getFile(id: string): Promise<{ path: string; attachment: Attachment }> {
    const attachment = await this.attachmentRepo.findOne({ where: { id } });
    if (!attachment) {
      throw new NotFoundException('附件不存在');
    }
    const filePath = path.join(this.uploadDir, attachment.fileName);
    if (!fs.existsSync(filePath)) {
      throw new NotFoundException('文件未找到');
    }
    return { path: filePath, attachment };
  }
}

import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InvitationController } from './invitation.controller';
import { AttachmentController } from './attachment.controller';
import { ImportController } from './import.controller';
import { InvitationService } from '../services/invitation.service';
import { AttachmentService } from '../services/attachment.service';
import { ImportService } from '../services/import.service';
import { AuthModule } from '../auth/auth.module';
import { MediaInvitation } from '../entities/media-invitation.entity';
import { ProcessingRecord } from '../entities/processing-record.entity';
import { AuditLog } from '../entities/audit-log.entity';
import { Attachment } from '../entities/attachment.entity';
import { ExceptionReason } from '../entities/exception-reason.entity';
import { User } from '../entities/user.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      MediaInvitation,
      ProcessingRecord,
      AuditLog,
      Attachment,
      ExceptionReason,
      User,
    ]),
    AuthModule,
  ],
  controllers: [
    InvitationController,
    AttachmentController,
    ImportController,
  ],
  providers: [
    InvitationService,
    AttachmentService,
    ImportService,
  ],
  exports: [InvitationService, AttachmentService, ImportService],
})
export class InvitationModule {}

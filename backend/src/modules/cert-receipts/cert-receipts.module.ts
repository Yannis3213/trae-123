import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CertReceipt } from '../../entities/cert-receipt.entity';
import { ProcessRecord } from '../../entities/process-record.entity';
import { AuditNote } from '../../entities/audit-note.entity';
import { Attachment } from '../../entities/attachment.entity';
import { ExceptionReason } from '../../entities/exception-reason.entity';
import { User } from '../../entities/user.entity';
import { ImportBatch } from '../../entities/import-batch.entity';
import { CertReceiptsController } from './cert-receipts.controller';
import { CertReceiptsService } from './cert-receipts.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      CertReceipt,
      ProcessRecord,
      AuditNote,
      Attachment,
      ExceptionReason,
      User,
      ImportBatch,
    ]),
  ],
  controllers: [CertReceiptsController],
  providers: [CertReceiptsService],
  exports: [CertReceiptsService],
})
export class CertReceiptsModule {}

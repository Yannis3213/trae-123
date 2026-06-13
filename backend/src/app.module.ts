import { Module } from '@nestjs/common';
import { DatabaseModule } from './database/database.module.js';
import { AuthModule } from './auth/auth.module.js';
import { ChecksModule } from './checks/checks.module.js';
import { BatchModule } from './batch/batch.module.js';
import { LedgerModule } from './ledger/ledger.module.js';
import { AttachmentsModule } from './attachments/attachments.module.js';
import { AuditModule } from './audit/audit.module.js';

@Module({
  imports: [
    DatabaseModule,
    AuthModule,
    ChecksModule,
    BatchModule,
    LedgerModule,
    AttachmentsModule,
    AuditModule,
  ],
})
export class AppModule {}

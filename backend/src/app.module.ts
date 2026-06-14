import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { databaseConfig } from './config/database.config';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { CertReceiptsModule } from './modules/cert-receipts/cert-receipts.module';
import { ImportModule } from './modules/import/import.module';
import { User } from './entities/user.entity';
import { CertReceipt } from './entities/cert-receipt.entity';
import { ProcessRecord } from './entities/process-record.entity';
import { AuditNote } from './entities/audit-note.entity';
import { Attachment } from './entities/attachment.entity';
import { ExceptionReason } from './entities/exception-reason.entity';
import { ImportBatch } from './entities/import-batch.entity';
import { ImportBatchItem } from './entities/import-batch-item.entity';
import { AuditInterceptor } from './interceptors/audit.interceptor';
import { SeedService } from './seeds/seed.service';

@Module({
  imports: [
    TypeOrmModule.forRoot(databaseConfig),
    TypeOrmModule.forFeature([
      User,
      CertReceipt,
      ProcessRecord,
      AuditNote,
      Attachment,
      ExceptionReason,
      ImportBatch,
      ImportBatchItem,
    ]),
    AuthModule,
    UsersModule,
    CertReceiptsModule,
    ImportModule,
  ],
  providers: [
    SeedService,
    {
      provide: APP_INTERCEPTOR,
      useClass: AuditInterceptor,
    },
  ],
})
export class AppModule {}

import { Module } from '@nestjs/common';
import { DatabaseModule } from './database/database.module';
import { AuthModule } from './auth/auth.module';
import { DeclarationsModule } from './declarations/declarations.module';
import { AttachmentsModule } from './attachments/attachments.module';
import { AuditModule } from './audit/audit.module';
import { StatsModule } from './stats/stats.module';

@Module({
  imports: [
    DatabaseModule,
    AuthModule,
    DeclarationsModule,
    AttachmentsModule,
    AuditModule,
    StatsModule,
  ],
})
export class AppModule {}

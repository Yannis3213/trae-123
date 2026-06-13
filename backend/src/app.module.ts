import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { DatabaseModule } from './database/database.module.js';
import { UsersModule } from './users/users.module.js';
import { ReportsModule } from './reports/reports.module.js';
import { BatchModule } from './batch/batch.module.js';
import { AuditModule } from './audit/audit.module.js';
import { ExportModule } from './export/export.module.js';

@Module({
  imports: [DatabaseModule, UsersModule, ReportsModule, BatchModule, AuditModule, ExportModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}

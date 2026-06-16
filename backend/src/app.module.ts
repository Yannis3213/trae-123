import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { DatabaseModule } from './common/database.module';
import { VisitorApplicationModule } from './modules/visitor-application/visitor-application.module';
import { AuditLogModule } from './modules/audit-log/audit-log.module';

@Module({
  imports: [DatabaseModule, VisitorApplicationModule, AuditLogModule],
  controllers: [AppController],
})
export class AppModule {}

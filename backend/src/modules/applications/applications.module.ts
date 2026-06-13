import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MakeUpApplication } from '../../database/entities/makeup-application.entity';
import { Attachment } from '../../database/entities/attachment.entity';
import { ProcessRecord } from '../../database/entities/process-record.entity';
import { AuditLog } from '../../database/entities/audit-log.entity';
import { ExceptionRecord } from '../../database/entities/exception-record.entity';
import { User } from '../../database/entities/user.entity';
import { ApplicationsController } from './applications.controller';
import { ApplicationsService } from './applications.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      MakeUpApplication,
      Attachment,
      ProcessRecord,
      AuditLog,
      ExceptionRecord,
      User,
    ]),
  ],
  controllers: [ApplicationsController],
  providers: [ApplicationsService],
  exports: [ApplicationsService],
})
export class ApplicationsModule {}

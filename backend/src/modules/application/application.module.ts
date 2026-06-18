import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ApplicationService } from './application.service';
import { ApplicationController } from './application.controller';
import { SlaughterApplication } from './application.entity';
import { ApplicationAttachment } from './attachment.entity';
import { ApplicationLog } from './log.entity';
import { AuditLog } from '../import/import.entity';

@Module({
  imports: [TypeOrmModule.forFeature([SlaughterApplication, ApplicationAttachment, ApplicationLog, AuditLog])],
  controllers: [ApplicationController],
  providers: [ApplicationService],
  exports: [ApplicationService, TypeOrmModule],
})
export class ApplicationModule {}

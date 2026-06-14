import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HarvestController } from './harvest.controller';
import { HarvestService } from './harvest.service';
import {
  HarvestRecord,
  Attachment,
  ProcessingLog,
  AuditNote,
  ExceptionReason,
  User,
} from '../../entities';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      HarvestRecord,
      Attachment,
      ProcessingLog,
      AuditNote,
      ExceptionReason,
      User,
    ]),
  ],
  controllers: [HarvestController],
  providers: [HarvestService],
  exports: [HarvestService],
})
export class HarvestModule {}

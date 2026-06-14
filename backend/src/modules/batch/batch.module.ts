import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BatchController } from './batch.controller';
import { BatchService } from './batch.service';
import {
  ImportBatch,
  ImportRecord,
  HarvestRecord,
  AuditNote,
  ProcessingLog,
  User,
} from '../../entities';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ImportBatch,
      ImportRecord,
      HarvestRecord,
      AuditNote,
      ProcessingLog,
      User,
    ]),
  ],
  controllers: [BatchController],
  providers: [BatchService],
  exports: [BatchService],
})
export class BatchModule {}

import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ImportBatch } from '../../entities/import-batch.entity';
import { ImportBatchItem } from '../../entities/import-batch-item.entity';
import { CertReceipt } from '../../entities/cert-receipt.entity';
import { ProcessRecord } from '../../entities/process-record.entity';
import { User } from '../../entities/user.entity';
import { ImportController } from './import.controller';
import { ImportService } from './import.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ImportBatch,
      ImportBatchItem,
      CertReceipt,
      ProcessRecord,
      User,
    ]),
  ],
  controllers: [ImportController],
  providers: [ImportService],
  exports: [ImportService],
})
export class ImportModule {}

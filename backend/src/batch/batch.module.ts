import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BatchService } from './batch.service';
import { BatchController } from './batch.controller';
import { BatchOperation } from '../entities/batch-operation.entity';
import { BatchOperationItem } from '../entities/batch-operation-item.entity';

@Module({
  imports: [TypeOrmModule.forFeature([BatchOperation, BatchOperationItem])],
  controllers: [BatchController],
  providers: [BatchService],
  exports: [BatchService],
})
export class BatchModule {}

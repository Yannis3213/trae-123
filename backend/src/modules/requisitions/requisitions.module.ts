import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  FeedRequisition,
  FeedStockIn,
  BatchRequisition,
  ConsumptionCheck,
  ProcessingTrace,
  ExceptionLog,
} from '../../entities';
import { RequisitionsService } from './requisitions.service';
import { RequisitionsController } from './requisitions.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      FeedRequisition,
      FeedStockIn,
      BatchRequisition,
      ConsumptionCheck,
      ProcessingTrace,
      ExceptionLog,
    ]),
  ],
  controllers: [RequisitionsController],
  providers: [RequisitionsService],
  exports: [RequisitionsService],
})
export class RequisitionsModule {}

import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { KnowledgeOrder } from './order.entity';
import { EvidenceFile } from './evidence.entity';
import { MonthlyQueue } from '../queue/queue.entity';
import { OrdersService } from './order.service';
import { OrdersController } from './order.controller';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [TypeOrmModule.forFeature([KnowledgeOrder, EvidenceFile, MonthlyQueue]), AuthModule],
  providers: [OrdersService],
  controllers: [OrdersController],
  exports: [OrdersService, TypeOrmModule],
})
export class OrdersModule {}

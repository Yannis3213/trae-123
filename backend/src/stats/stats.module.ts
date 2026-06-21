import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { KnowledgeOrder } from '../orders/order.entity';
import { MonthlyQueue } from '../queue/queue.entity';
import { AuditTrail } from '../audit/audit.entity';
import { User } from '../auth/user.entity';
import { StatsService } from './stats.service';
import { StatsController } from './stats.controller';

@Module({
  imports: [TypeOrmModule.forFeature([KnowledgeOrder, MonthlyQueue, AuditTrail, User])],
  providers: [StatsService],
  controllers: [StatsController],
  exports: [StatsService],
})
export class StatsModule {}

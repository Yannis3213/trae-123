import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { join } from 'path';
import { AuthModule } from './auth/auth.module';
import { OrdersModule } from './orders/orders.module';
import { AuditModule } from './audit/audit.module';
import { QueueModule } from './queue/queue.module';
import { StatsModule } from './stats/stats.module';
import { User } from './auth/user.entity';
import { KnowledgeOrder } from './orders/order.entity';
import { EvidenceFile } from './orders/evidence.entity';
import { AuditTrail } from './audit/audit.entity';
import { MonthlyQueue } from './queue/queue.entity';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'sqlite',
      database: join(__dirname, '..', 'data', 'krc.sqlite'),
      entities: [User, KnowledgeOrder, EvidenceFile, AuditTrail, MonthlyQueue],
      synchronize: true,
      logging: false,
      migrations: [],
    }),
    JwtModule.register({
      global: true,
      secret: 'krc-secret-change-me-in-prod-2026',
      signOptions: { expiresIn: '12h' },
    }),
    AuthModule,
    OrdersModule,
    AuditModule,
    QueueModule,
    StatsModule,
  ],
})
export class AppModule {}

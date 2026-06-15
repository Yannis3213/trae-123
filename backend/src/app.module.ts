import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { join } from 'path';
import {
  User,
  FeedRequisition,
  FeedStockIn,
  BatchRequisition,
  ConsumptionCheck,
  ProcessingTrace,
  ExceptionLog,
} from './entities';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { RequisitionsModule } from './modules/requisitions/requisitions.module';
import { SeedService } from './seed/seed.service';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'sqlite',
      database: join(__dirname, '..', 'feed-reconciliation.db'),
      entities: [
        User,
        FeedRequisition,
        FeedStockIn,
        BatchRequisition,
        ConsumptionCheck,
        ProcessingTrace,
        ExceptionLog,
      ],
      synchronize: true,
      logging: false,
    }),
    TypeOrmModule.forFeature([
      User,
      FeedRequisition,
      FeedStockIn,
      BatchRequisition,
      ConsumptionCheck,
      ProcessingTrace,
      ExceptionLog,
    ]),
    AuthModule,
    UsersModule,
    RequisitionsModule,
  ],
  providers: [SeedService],
})
export class AppModule {}

import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from './auth/auth.module';
import { ApplicationsModule } from './applications/applications.module';
import { UsersModule } from './users/users.module';
import { LogsModule } from './logs/logs.module';
import { BatchModule } from './batch/batch.module';
import { SeedService } from './seed/seed.service';
import { User } from './entities/user.entity';
import { RentReturnApplication } from './entities/rent-return-application.entity';
import { OperationLog } from './entities/operation-log.entity';
import { BatchOperation } from './entities/batch-operation.entity';
import { BatchOperationItem } from './entities/batch-operation-item.entity';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'better-sqlite3',
      database: './data/rent_return.db',
      entities: [User, RentReturnApplication, OperationLog, BatchOperation, BatchOperationItem],
      synchronize: true,
    }),
    TypeOrmModule.forFeature([User, RentReturnApplication, OperationLog, BatchOperation, BatchOperationItem]),
    AuthModule,
    ApplicationsModule,
    UsersModule,
    LogsModule,
    BatchModule,
  ],
  providers: [SeedService],
})
export class AppModule {}

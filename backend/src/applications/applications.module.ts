import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RentReturnApplication } from '../entities/rent-return-application.entity';
import { OperationLog } from '../entities/operation-log.entity';
import { User } from '../entities/user.entity';
import { ApplicationsService } from './applications.service';
import { ApplicationsController } from './applications.controller';
import { LogsModule } from '../logs/logs.module';
import { BatchModule } from '../batch/batch.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([RentReturnApplication, OperationLog, User]),
    LogsModule,
    BatchModule,
  ],
  providers: [ApplicationsService],
  controllers: [ApplicationsController],
})
export class ApplicationsModule {}

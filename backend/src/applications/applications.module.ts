import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RentReturnApplication } from '../entities/rent-return-application.entity';
import { OperationLog } from '../entities/operation-log.entity';
import { User } from '../entities/user.entity';
import { ApplicationsService } from './applications.service';
import { ApplicationsController } from './applications.controller';
import { LogsService } from '../logs/logs.service';

@Module({
  imports: [TypeOrmModule.forFeature([RentReturnApplication, OperationLog, User])],
  providers: [ApplicationsService, LogsService],
  controllers: [ApplicationsController],
})
export class ApplicationsModule {}

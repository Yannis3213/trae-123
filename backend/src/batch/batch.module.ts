import { Module } from '@nestjs/common';
import { BatchController } from './batch.controller.js';
import { BatchService } from './batch.service.js';
import { ChecksModule } from '../checks/checks.module.js';

@Module({
  imports: [ChecksModule],
  controllers: [BatchController],
  providers: [BatchService],
})
export class BatchModule {}

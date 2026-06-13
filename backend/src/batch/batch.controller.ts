import { Controller, Get, Param } from '@nestjs/common';
import { BatchService } from './batch.service.js';

@Controller('batch')
export class BatchController {
  constructor(private readonly batchService: BatchService) {}

  @Get()
  findAll() {
    return this.batchService.findAll();
  }

  @Get(':batchId')
  findById(@Param('batchId') batchId: string) {
    return this.batchService.findById(batchId);
  }
}

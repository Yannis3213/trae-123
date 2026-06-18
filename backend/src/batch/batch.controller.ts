import { Controller, Get, Param, UseGuards, Request } from '@nestjs/common';
import { BatchService } from './batch.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../common/roles.guard';
import { Roles } from '../common/roles.decorator';
import { BatchOperation } from '../entities/batch-operation.entity';
import { BatchOperationItem } from '../entities/batch-operation-item.entity';

@Controller('batch')
@UseGuards(JwtAuthGuard, RolesGuard)
export class BatchController {
  constructor(private readonly batchService: BatchService) {}

  @Get()
  @Roles('store_manager', 'rental_staff', 'maintenance_staff')
  findAll(@Request() req: any): Promise<BatchOperation[]> {
    return this.batchService.findAll(req.user);
  }

  @Get(':id')
  @Roles('store_manager', 'rental_staff', 'maintenance_staff')
  findOne(@Param('id') id: string, @Request() req: any): Promise<BatchOperation> {
    return this.batchService.findOne(Number(id), req.user);
  }

  @Get('no/:batchNo')
  @Roles('store_manager', 'rental_staff', 'maintenance_staff')
  findByBatchNo(@Param('batchNo') batchNo: string, @Request() req: any): Promise<BatchOperation> {
    return this.batchService.findByBatchNo(batchNo, req.user);
  }

  @Get(':id/items')
  @Roles('store_manager', 'rental_staff', 'maintenance_staff')
  getItems(@Param('id') id: string, @Request() req: any): Promise<BatchOperationItem[]> {
    return this.batchService.getItems(Number(id), req.user);
  }

  @Get(':id/items/:result')
  @Roles('store_manager', 'rental_staff', 'maintenance_staff')
  getItemsByResult(
    @Param('id') id: string,
    @Param('result') result: 'success' | 'failed' | 'skipped',
    @Request() req: any,
  ): Promise<BatchOperationItem[]> {
    return this.batchService.getItemsByResult(Number(id), result, req.user);
  }
}

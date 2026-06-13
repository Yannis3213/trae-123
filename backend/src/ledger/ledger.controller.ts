import { Controller, Get, Post, Param, Body, UseGuards } from '@nestjs/common';
import { LedgerService } from './ledger.service.js';
import { AuthGuard } from '../auth/auth.guard.js';
import { toCamelCase } from '../shared/transform.js';

@Controller('ledger')
@UseGuards(AuthGuard)
export class LedgerController {
  constructor(private ledgerService: LedgerService) {}

  @Get('batches')
  findAllBatches() {
    return toCamelCase(this.ledgerService.findAllBatches());
  }

  @Get('batches/:id')
  findBatchById(@Param('id') id: string) {
    return toCamelCase(this.ledgerService.findBatchById(id));
  }

  @Get('batches/:id/mappings')
  findMappingsByBatchId(@Param('id') id: string) {
    return toCamelCase(this.ledgerService.findMappingsByBatchId(id));
  }

  @Get('checks/:checkId/mappings')
  findMappingsByCheckId(@Param('checkId') checkId: string) {
    return toCamelCase(this.ledgerService.findMappingsByCheckId(checkId));
  }

  @Post('import')
  importBatch(@Body() body: {
    batch_no: string;
    source: string;
    records: Array<{
      check_id: string;
      offline_data: string;
      difference_note?: string;
    }>;
  }) {
    return toCamelCase(this.ledgerService.importBatch(body));
  }

  @Post('backfill')
  backfill(@Body() body: {
    batch_no: string;
    records: Array<{ check_id: string; offline_data: string }>;
  }) {
    return toCamelCase(this.ledgerService.backfill(body.batch_no, body.records));
  }
}

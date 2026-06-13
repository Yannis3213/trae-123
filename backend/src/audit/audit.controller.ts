import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { AuditService } from './audit.service.js';
import { AuthGuard } from '../auth/auth.guard.js';
import { toCamelCase } from '../shared/transform.js';

@Controller('audit')
@UseGuards(AuthGuard)
export class AuditController {
  constructor(private auditService: AuditService) {}

  @Get('records/:checkId')
  findProcessingRecords(@Param('checkId') checkId: string) {
    return toCamelCase(this.auditService.findProcessingRecordsByCheckId(checkId));
  }

  @Get('reasons')
  findAbnormalReasons(
    @Query('category') category?: string,
    @Query('checkId') checkId?: string,
  ) {
    return toCamelCase(this.auditService.findAllAbnormalReasons({ category, checkId }));
  }

  @Get('reasons/:checkId')
  findAbnormalReasonsByCheckId(@Param('checkId') checkId: string) {
    return toCamelCase(this.auditService.findAbnormalReasonsByCheckId(checkId));
  }
}

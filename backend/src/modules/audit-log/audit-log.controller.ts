import { Controller, Get, Param, Query, ParseIntPipe } from '@nestjs/common';
import { AuditLogService } from './audit-log.service';
import { QueryAuditLogDto } from './audit-log.dto';

@Controller('audit-logs')
export class AuditLogController {
  constructor(private readonly auditLogService: AuditLogService) {}

  @Get()
  findAll(@Query() query: QueryAuditLogDto) {
    return this.auditLogService.findAll(query);
  }

  @Get('application/:applicationId')
  findByApplicationId(@Param('applicationId', ParseIntPipe) applicationId: number) {
    return this.auditLogService.findByApplicationId(applicationId);
  }

  @Get('application/:applicationId/timeline')
  getTimeline(@Param('applicationId', ParseIntPipe) applicationId: number) {
    return this.auditLogService.getApplicationTimeline(applicationId);
  }
}

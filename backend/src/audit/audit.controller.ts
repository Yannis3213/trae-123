import { Controller, Get, Param, Query } from '@nestjs/common';
import { AuditService } from './audit.service.js';

@Controller('audit')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  findAll(@Query() query: { reportId?: string; operatorId?: string; startDate?: string; endDate?: string; page?: number; pageSize?: number }) {
    return this.auditService.findAll(query);
  }

  @Get(':reportId')
  findByReportId(@Param('reportId') reportId: string) {
    return this.auditService.findByReportId(reportId);
  }
}

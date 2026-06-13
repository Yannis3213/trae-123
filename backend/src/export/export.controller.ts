import { Controller, Get, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { ExportService } from './export.service.js';

@Controller('export')
export class ExportController {
  constructor(private readonly exportService: ExportService) {}

  @Get()
  async exportReports(@Query() query: { status?: string; module?: string; creatorId?: string; startDate?: string; endDate?: string; search?: string }, @Res() res: Response) {
    const result = this.exportService.exportReports(query);
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename=progress-reports-${new Date().toISOString().slice(0, 10)}.json`);
    res.json(result);
  }

  @Get('audit')
  async exportAudit(@Query() query: { reportId?: string; operatorId?: string; action?: string; startDate?: string; endDate?: string }, @Res() res: Response) {
    const result = this.exportService.exportAudit(query);
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename=audit-logs-${new Date().toISOString().slice(0, 10)}.json`);
    res.json(result);
  }
}

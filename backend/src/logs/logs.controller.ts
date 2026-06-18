import { Controller, Get, UseGuards, Query } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { LogsService } from './logs.service';

@Controller('logs')
@UseGuards(JwtAuthGuard)
export class LogsController {
  constructor(private logsService: LogsService) {}

  @Get()
  findAll(@Query('applicationId') applicationId?: number) {
    if (applicationId) {
      return this.logsService.findByApplication(applicationId);
    }
    return this.logsService.findAll();
  }
}

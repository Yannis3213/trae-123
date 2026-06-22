import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { ProcessTraceService } from './process-trace.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@Controller('process-traces')
@UseGuards(JwtAuthGuard)
export class ProcessTraceController {
  constructor(private readonly processTraceService: ProcessTraceService) {}

  @Get('lease/:id')
  async findByLeaseId(@Param('id') id: string) {
    const traces = await this.processTraceService.findByLeaseId(id);
    return {
      code: 0,
      message: 'success',
      data: traces,
    };
  }
}

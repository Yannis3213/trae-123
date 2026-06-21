import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { StatsService } from './stats.service';
import { JwtAuthGuard, GetUser } from '../auth/auth.guard';
import { JwtPayload } from '../auth/auth.dto';

@ApiTags('stats')
@Controller('stats')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class StatsController {
  constructor(private statsService: StatsService) {}

  @Get('dashboard')
  @ApiOperation({ summary: '统计概览：总览、按状态/环节/预警等级/责任人维度，与操作记录同口径' })
  dashboard(@GetUser() user: JwtPayload) {
    return this.statsService.dashboard(user?.sub);
  }
}

import {
  Controller,
  Get,
  Param,
  Body,
  Post,
  Query,
  Put,
} from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { StatisticsService } from './statistics.service';
import { QueryStatisticDto } from './dto/query-statistic.dto';

@ApiTags('statistics')
@Controller('statistics')
export class StatisticsController {
  constructor(private readonly statisticsService: StatisticsService) {}

  @Get('overview')
  @ApiOperation({ summary: '获取整体统计概览' })
  getOverview() {
    return this.statisticsService.getOverview();
  }

  @Get('range')
  @ApiOperation({ summary: '按日期范围获取历史统计数据' })
  getStatisticsByDateRange(@Query() query: QueryStatisticDto) {
    return this.statisticsService.getStatisticsByDateRange(query);
  }

  @Get('date/:date')
  @ApiOperation({ summary: '获取指定日期的统计数据' })
  getByDate(@Param('date') date: string) {
    return this.statisticsService.getByDate(date);
  }

  @Post('generate')
  @ApiOperation({ summary: '生成/更新指定日期的统计数据' })
  generateDailyStatistic(@Body('date') date?: string) {
    return this.statisticsService.generateDailyStatistic(date);
  }

  @Put('date/:date')
  @ApiOperation({ summary: '手动创建或更新指定日期的统计数据' })
  createOrUpdate(@Param('date') date: string, @Body() data: any) {
    return this.statisticsService.createOrUpdate(date, data);
  }

  @Get('distribution/status')
  @ApiOperation({ summary: '获取各状态申请数量分布' })
  getStatusDistribution() {
    return this.statisticsService.getStatusDistribution();
  }

  @Get('distribution/course-type')
  @ApiOperation({ summary: '获取课程类型分布' })
  getCourseTypeDistribution() {
    return this.statisticsService.getCourseTypeDistribution();
  }

  @Get('distribution/grade')
  @ApiOperation({ summary: '获取年级分布' })
  getGradeDistribution() {
    return this.statisticsService.getGradeDistribution();
  }

  @Get('distribution/priority')
  @ApiOperation({ summary: '获取优先级分布' })
  getPriorityDistribution() {
    return this.statisticsService.getPriorityDistribution();
  }

  @Get('trend')
  @ApiOperation({ summary: '获取 N 天处理趋势' })
  getTrend(@Query('days') days?: number) {
    return this.statisticsService.getTrend(days ? parseInt(String(days), 10) : 30);
  }

  @Get('handler-efficiency')
  @ApiOperation({ summary: '获取各处理人效率排行' })
  getHandlerEfficiencyRanking() {
    return this.statisticsService.getHandlerEfficiencyRanking();
  }
}

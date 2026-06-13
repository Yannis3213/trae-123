import {
  Controller,
  Get,
  Query,
  ParseIntPipe,
  Param,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { WarningsService } from './warnings.service';
import { QueryWarningDto } from './dto/query-warning.dto';
import { ApplicationPriority } from '../../database/entities/makeup-application.entity';
import { ExceptionCategory } from '../../database/entities/exception-record.entity';

@ApiTags('warnings')
@Controller('warnings')
export class WarningsController {
  constructor(private readonly warningsService: WarningsService) {}

  @Get('summary')
  @ApiOperation({ summary: '获取预警总览（各类预警数量汇总）' })
  getWarningSummary() {
    return this.warningsService.getWarningSummary();
  }

  @Get('overdue')
  @ApiOperation({ summary: '获取已逾期申请列表' })
  getOverdueApplications(@Query() query: QueryWarningDto) {
    return this.warningsService.getOverdueApplications(query);
  }

  @Get('approaching')
  @ApiOperation({ summary: '获取即将到期的申请列表' })
  @ApiQuery({
    name: 'days',
    required: false,
    description: '未来N天内到期（默认3天）',
  })
  getApproachingDeadline(
    @Query('days', ParseIntPipe) days: number = 3,
    @Query() query: QueryWarningDto,
  ) {
    return this.warningsService.getApproachingDeadline(days, query);
  }

  @Get('high-priority')
  @ApiOperation({ summary: '获取高优先级待处理申请' })
  getHighPriorityPending(@Query() query: QueryWarningDto) {
    return this.warningsService.getHighPriorityPending(query);
  }

  @Get('exceptions')
  @ApiOperation({ summary: '获取未解决的异常记录' })
  getUnresolvedExceptions(@Query() query: QueryWarningDto) {
    return this.warningsService.getUnresolvedExceptions(query);
  }

  @Get('missing-attachments')
  @ApiOperation({ summary: '获取缺少附件的申请列表' })
  getMissingAttachments(@Query() query: QueryWarningDto) {
    return this.warningsService.getMissingAttachments(query);
  }

  @Get('incomplete-materials')
  @ApiOperation({ summary: '获取材料不齐全的申请列表' })
  getIncompleteMaterials(@Query() query: QueryWarningDto) {
    return this.warningsService.getIncompleteMaterials(query);
  }
}

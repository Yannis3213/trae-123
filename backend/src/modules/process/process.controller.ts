import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Query,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { ProcessService } from './process.service';
import { QueryProcessDto } from './dto/query-process.dto';

@ApiTags('process')
@Controller('process')
export class ProcessController {
  constructor(private readonly processService: ProcessService) {}

  @Get('records')
  @ApiOperation({ summary: '获取过程记录列表（分页）' })
  findAll(@Query() query: QueryProcessDto) {
    return this.processService.findAll(query);
  }

  @Get('records/:id')
  @ApiOperation({ summary: '获取单个过程记录详情' })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.processService.findOne(id);
  }

  @Get('records/application/:applicationId')
  @ApiOperation({ summary: '获取指定申请的所有过程记录' })
  findByApplication(@Param('applicationId', ParseIntPipe) applicationId: number) {
    return this.processService.findByApplication(applicationId);
  }

  @Get('audit-logs')
  @ApiOperation({ summary: '获取审计日志列表（分页）' })
  findAuditLogs(@Query() query: any) {
    return this.processService.findAuditLogs(query);
  }

  @Get('audit-logs/application/:applicationId')
  @ApiOperation({ summary: '获取指定申请的审计日志' })
  findAuditLogsByApplication(@Param('applicationId', ParseIntPipe) applicationId: number) {
    return this.processService.findAuditLogsByApplication(applicationId);
  }
}

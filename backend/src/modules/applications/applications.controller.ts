import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  ParseIntPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery, ApiBody } from '@nestjs/swagger';
import { IsOptional, IsArray, IsInt, ValidateNested, IsString, IsObject, IsBoolean, IsNumber } from 'class-validator';
import { Type } from 'class-transformer';
import { ApplicationsService } from './applications.service';
import { CreateApplicationDto } from './dto/create-application.dto';
import { UpdateApplicationDto } from './dto/update-application.dto';
import { QueryApplicationsDto } from './dto/query-applications.dto';
import { ChangeStatusDto } from './dto/change-status.dto';
import { ApplicationStatus, ApplicationPriority } from '../../database/entities/makeup-application.entity';

class BatchProcessItemDto {
  @IsInt()
  id: number;

  @IsInt()
  version: number;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsString()
  leaveProof?: string;

  @IsOptional()
  @IsString()
  makeUpProof?: string;

  @IsOptional()
  @IsBoolean()
  parentConfirm?: boolean;

  @IsOptional()
  @IsNumber()
  hoursUsed?: number;

  @IsOptional()
  @IsString()
  remark?: string;

  @IsOptional()
  @IsString()
  exceptionType?: string;

  @IsOptional()
  @IsObject()
  evidence?: Record<string, any>;
}

class BatchProcessDto {
  @IsOptional()
  @IsArray()
  idList?: number[];

  @IsOptional()
  @IsArray()
  ids?: number[];

  @IsOptional()
  @ValidateNested()
  @Type(() => ChangeStatusDto)
  operatorData?: ChangeStatusDto;

  @IsOptional()
  @IsInt()
  operatorId?: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BatchProcessItemDto)
  items?: BatchProcessItemDto[];
}

@ApiTags('applications')
@Controller('applications')
export class ApplicationsController {
  constructor(private readonly applicationsService: ApplicationsService) {}

  @Post()
  @ApiOperation({ summary: '创建补课申请' })
  create(@Body() createApplicationDto: CreateApplicationDto) {
    return this.applicationsService.create(createApplicationDto);
  }

  @Get()
  @ApiOperation({ summary: '获取补课申请列表（分页）' })
  findAll(@Query() query: QueryApplicationsDto) {
    return this.applicationsService.findAll(query);
  }

  @Get(':id')
  @ApiOperation({ summary: '获取单个补课申请详情' })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.applicationsService.findOne(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: '更新补课申请' })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateApplicationDto: UpdateApplicationDto,
  ) {
    return this.applicationsService.update(id, updateApplicationDto);
  }

  @Delete(':id')
  @ApiOperation({ summary: '删除补课申请（软删除）' })
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Body('operatorId') operatorId: number,
  ) {
    return this.applicationsService.remove(id, operatorId);
  }

  @Post(':id/status')
  @ApiOperation({ summary: '变更申请状态' })
  changeStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() changeStatusDto: ChangeStatusDto,
  ) {
    return this.applicationsService.changeStatus(id, changeStatusDto);
  }

  @Post('batch-process')
  @ApiOperation({ summary: '批量处理申请状态变更' })
  @ApiBody({
    description: '批量处理请求',
    schema: {
      type: 'object',
      properties: {
        idList: { type: 'array', items: { type: 'number' }, description: '申请ID列表（与ids二选一）' },
        ids: { type: 'array', items: { type: 'number' }, description: '申请ID列表（与idList二选一）' },
        operatorData: { $ref: '#/components/schemas/ChangeStatusDto', description: '操作数据' },
        operatorId: { type: 'number', description: '操作人ID（可替代operatorData中的operatorId）' },
        items: { type: 'array', items: { type: 'object', properties: { id: { type: 'number' }, version: { type: 'number' }, status: { type: 'string' }, leaveProof: { type: 'string' }, makeUpProof: { type: 'string' }, parentConfirm: { type: 'boolean' }, hoursUsed: { type: 'number' }, remark: { type: 'string' }, exceptionType: { type: 'string' }, evidence: { type: 'object' } } }, description: '逐条处理数据（可覆盖operatorData' },
      },
    },
  })
  batchProcess(@Body() body: BatchProcessDto) {
    const idList = body.idList || body.ids || [];
    let operatorData = body.operatorData || new ChangeStatusDto();
    if (body.operatorId && !operatorData.operatorId) {
      operatorData.operatorId = body.operatorId;
    }
    return this.applicationsService.batchProcess(idList, operatorData, body.items);
  }

  @Post('batch-advance-overdue')
  @ApiOperation({ summary: '逾期批量推进（仅扫描拦截，不实际改状态）' })
  @ApiBody({
    description: '操作人ID',
    schema: {
      type: 'object',
      properties: {
        operatorId: { type: 'number' },
      },
      required: ['operatorId'],
    },
  })
  batchAdvanceOverdue(@Body('operatorId', ParseIntPipe) operatorId: number) {
    return this.applicationsService.batchAdvanceOverdue(operatorId);
  }

  @Get('todo/count/:operatorId')
  @ApiOperation({ summary: '按处理人统计各状态待办数' })
  getTodoCount(@Param('operatorId', ParseIntPipe) operatorId: number) {
    return this.applicationsService.getTodoCount(operatorId);
  }

  @Post(':id/resubmit')
  @ApiOperation({ summary: '退回后重新提交' })
  resubmit(
    @Param('id', ParseIntPipe) id: number,
    @Body() changeStatusDto: ChangeStatusDto,
  ) {
    return this.applicationsService.resubmit(id, changeStatusDto);
  }

  @Get(':id/attachments')
  @ApiOperation({ summary: '获取申请的附件列表' })
  getAttachments(@Param('id', ParseIntPipe) id: number) {
    return this.applicationsService.getAttachments(id);
  }

  @Post(':id/attachments')
  @ApiOperation({ summary: '上传附件信息' })
  addAttachment(
    @Param('id', ParseIntPipe) id: number,
    @Body() attachmentData: any,
  ) {
    return this.applicationsService.addAttachment(id, attachmentData);
  }

  @Delete(':id/attachments/:attachmentId')
  @ApiOperation({ summary: '删除附件' })
  removeAttachment(
    @Param('id', ParseIntPipe) id: number,
    @Param('attachmentId', ParseIntPipe) attachmentId: number,
  ) {
    return this.applicationsService.removeAttachment(id, attachmentId);
  }

  @Get(':id/exceptions')
  @ApiOperation({ summary: '获取申请的异常记录' })
  getExceptions(@Param('id', ParseIntPipe) id: number) {
    return this.applicationsService.getExceptions(id);
  }

  @Post(':id/exceptions')
  @ApiOperation({ summary: '添加异常记录' })
  addExceptionRecord(
    @Param('id', ParseIntPipe) id: number,
    @Body() data: any,
  ) {
    return this.applicationsService.addExceptionRecord(id, data);
  }

  @Patch('exceptions/:id/resolve')
  @ApiOperation({ summary: '标记异常记录为已解决' })
  resolveException(
    @Param('id', ParseIntPipe) id: number,
    @Body('operatorId') operatorId: number,
  ) {
    return this.applicationsService.resolveException(id, operatorId);
  }
}

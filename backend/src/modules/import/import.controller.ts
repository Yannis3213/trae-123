import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  Req,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiTags,
  ApiOperation,
  ApiConsumes,
  ApiBody,
  ApiQuery,
} from '@nestjs/swagger';
import { ImportService } from './import.service';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums/role.enum';
import { ImportRecordStatus } from '../../common/enums/application.enum';

@ApiTags('批量导入与审计')
@Controller('imports')
export class ImportController {
  constructor(private readonly importService: ImportService) {}

  private transformUser(req: any) {
    const { userId, username, role, realName } = req.user || {};
    return { id: userId, username, role, realName };
  }

  @Post('upload')
  @Roles()
  @UseInterceptors(FileInterceptor('file'))
  @ApiOperation({ summary: '批量导入出栏申请单 Excel 文件' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: {
          type: 'string',
          format: 'binary',
          description: 'Excel 文件 (.xlsx / .xls)',
        },
      },
      required: ['file'],
    },
  })
  async upload(
    @UploadedFile() file: any,
    @Req() req: any,
  ) {
    if (!file) {
      throw new BadRequestException('请上传文件');
    }

    const originalName = file.originalname || '';
    const ext = originalName.substring(originalName.lastIndexOf('.')).toLowerCase();
    if (!['.xlsx', '.xls'].includes(ext)) {
      throw new BadRequestException('仅支持 .xlsx 或 .xls 格式的 Excel 文件');
    }

    const user = this.transformUser(req);
    return this.importService.importFromFile(file.buffer, originalName, user);
  }

  @Get('batches')
  @ApiOperation({ summary: '导入批次列表查询' })
  @ApiQuery({ name: 'keyword', required: false, description: '关键词（批次号/文件名/导入人）' })
  @ApiQuery({ name: 'status', enum: ImportRecordStatus, required: false, description: '导入状态' })
  @ApiQuery({ name: 'page', required: false, description: '页码', type: 'number' })
  @ApiQuery({ name: 'pageSize', required: false, description: '每页数量', type: 'number' })
  async getBatchList(
    @Query('keyword') keyword?: string,
    @Query('status') status?: ImportRecordStatus,
    @Query('page') page?: number,
    @Query('pageSize') pageSize?: number,
    @Req() req?: any,
  ) {
    const user = this.transformUser(req);
    return this.importService.getBatchList(
      { keyword, status, page, pageSize },
      user,
    );
  }

  @Get('batches/:batchId')
  @ApiOperation({ summary: '导入批次详情（含成功/失败统计和失败列表）' })
  async getBatchDetail(
    @Param('batchId') batchId: string,
    @Req() req: any,
  ) {
    const user = this.transformUser(req);
    return this.importService.getBatchDetail(batchId, user);
  }

  @Get('batches/:batchId/records')
  @ApiOperation({ summary: '批次行记录分页查询' })
  @ApiQuery({ name: 'isSuccess', required: false, description: '是否成功', type: 'boolean' })
  @ApiQuery({ name: 'page', required: false, description: '页码', type: 'number' })
  @ApiQuery({ name: 'pageSize', required: false, description: '每页数量', type: 'number' })
  async getBatchRecords(
    @Param('batchId') batchId: string,
    @Query('isSuccess') isSuccess?: string,
    @Query('page') page?: number,
    @Query('pageSize') pageSize?: number,
  ) {
    const isSuccessBool = isSuccess !== undefined && isSuccess !== null
      ? isSuccess === 'true' || isSuccess === '1'
      : undefined;
    return this.importService.getBatchRecords(
      batchId,
      { isSuccess: isSuccessBool, page, pageSize },
    );
  }

  @Get('audits')
  @Roles(UserRole.FARM_MANAGER, UserRole.VET_SUPERVISOR)
  @ApiOperation({ summary: '审计日志查询（批量审计入口）' })
  @ApiQuery({ name: 'auditType', required: false, description: '审计类型' })
  @ApiQuery({ name: 'operatorId', required: false, description: '操作人ID' })
  @ApiQuery({ name: 'startDate', required: false, description: '开始日期 (YYYY-MM-DD)' })
  @ApiQuery({ name: 'endDate', required: false, description: '结束日期 (YYYY-MM-DD)' })
  @ApiQuery({ name: 'page', required: false, description: '页码', type: 'number' })
  @ApiQuery({ name: 'pageSize', required: false, description: '每页数量', type: 'number' })
  async getAuditList(
    @Query('auditType') auditType?: string,
    @Query('operatorId') operatorId?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('page') page?: number,
    @Query('pageSize') pageSize?: number,
  ) {
    return this.importService.getAuditList({
      auditType,
      operatorId,
      startDate,
      endDate,
      page,
      pageSize,
    });
  }
}

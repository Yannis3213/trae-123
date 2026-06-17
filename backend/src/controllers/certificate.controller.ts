import {
  Controller,
  Get,
  Post,
  Put,
  Param,
  Body,
  Query,
  HttpStatus,
  HttpException,
} from '@nestjs/common';
import { CertificateService } from '../services/certificate.service';
import {
  CreateCertificateDto,
  ProcessCertificateDto,
  UpdateWarningDto,
} from '../dto/certificate.dto';
import { CertificateStatus, Role } from '../types';

interface ApiResponse<T> {
  code: number;
  message: string;
  data: T;
}

@Controller('certificates')
export class CertificateController {
  constructor(private readonly service: CertificateService) {}

  private ok<T>(data: T, message = '操作成功'): ApiResponse<T> {
    return { code: 200, message, data };
  }

  @Get()
  async findAll(
    @Query('status') status?: CertificateStatus,
    @Query('role') role?: Role,
    @Query('isMonthEndQueue') isMonthEndQueue?: string,
    @Query('warningLevel') warningLevel?: string,
  ) {
    const data = await this.service.findAll({
      status,
      role,
      isMonthEndQueue: isMonthEndQueue === undefined ? undefined : isMonthEndQueue === 'true',
      warningLevel,
    });
    return this.ok(data, '证书申请单列表获取成功');
  }

  @Get('month-end-queue')
  async getMonthEndQueue() {
    const data = await this.service.getMonthEndQueue();
    return this.ok(data, '月底队列获取成功');
  }

  @Get('refresh-warnings')
  async refreshWarnings() {
    const data = await this.service.refreshAllWarnings();
    return this.ok(data, '预警等级刷新成功');
  }

  @Get('batch-transitions')
  async getBatchTransitions(
    @Query('ids') ids: string,
    @Query('role') role: Role,
  ) {
    const idList = ids?.split(',').filter(Boolean) || [];
    if (idList.length === 0) {
      return this.ok([], '请选择证书申请单');
    }
    const statuses: CertificateStatus[] = [];
    for (const id of idList) {
      try {
        const app = await this.service.findOne(id);
        if (app.isFinalized) continue;
        statuses.push(app.status);
      } catch (_) {}
    }
    const data = this.service.getBatchAvailableTransitions(statuses, role);
    return this.ok(data, statuses.length > 0 ? '可用流转操作获取成功' : '已选证书申请单均已最终办结，无可操作项');
  }

  @Get(':id/transitions')
  async getTransitions(
    @Param('id') id: string,
    @Query('role') role: Role,
  ) {
    const app = await this.service.findOne(id);
    const data = this.service.getAvailableTransitions(app.status, role, app.isFinalized);
    return this.ok(data, app.isFinalized ? '该证书申请单已最终办结，无可操作项' : '可用流转操作获取成功');
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    const data = await this.service.findOne(id);
    return this.ok(data, '证书申请单详情获取成功');
  }

  @Post()
  async create(@Body() dto: CreateCertificateDto) {
    const data = await this.service.create(dto);
    return this.ok(data, '证书申请单新建成功');
  }

  @Post(':id/process')
  async process(@Param('id') id: string, @Body() dto: ProcessCertificateDto) {
    const data = await this.service.process(id, dto);
    return this.ok(data, `证书申请单处理成功：${dto.targetStatus}`);
  }

  @Post('batch-process')
  async batchProcess(@Body() body: { ids: string[]; dto: ProcessCertificateDto }) {
    if (!body.ids || body.ids.length === 0) {
      throw new HttpException('请选择要处理的证书申请单', HttpStatus.BAD_REQUEST);
    }
    const data = await this.service.batchProcess(body.ids, body.dto);
    return this.ok(data, `批量处理完成：成功 ${data.success.length}，失败 ${data.failed.length}`);
  }

  @Put(':id/warning')
  async updateWarning(@Param('id') id: string, @Body() dto: UpdateWarningDto) {
    const data = await this.service.updateWarning(id, dto);
    return this.ok(data, '预警等级更新成功');
  }

  @Get(':id/audit-trails')
  async getAuditTrails(@Param('id') id: string) {
    const data = await this.service.getAuditTrails(id);
    return this.ok(data, '审计轨迹获取成功');
  }
}

import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { AuditService } from './audit.service';
import { JwtAuthGuard } from '../auth/auth.guard';
import { AuditAction } from './audit.entity';

@ApiTags('audit')
@Controller('audit')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class AuditController {
  constructor(private auditService: AuditService) {}

  @Get('')
  @ApiOperation({ summary: '审计轨迹列表（可按订单、操作人、动作筛选）' })
  list(
    @Query('page') page?: number,
    @Query('pageSize') pageSize?: number,
    @Query('actorId') actorId?: string,
    @Query('action') action?: AuditAction,
    @Query('orderId') orderId?: string,
  ) {
    return this.auditService.listAll({ page: Number(page), pageSize: Number(pageSize), actorId, action, orderId });
  }

  @Get('order/:orderId')
  @ApiOperation({ summary: '指定知识修订单的审计轨迹' })
  byOrder(@Query('orderId') orderId: string) {
    return this.auditService.listByOrder(orderId);
  }
}

import { Controller, Get, Query, Param, Post, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { QueueService } from './queue.service';
import { JwtAuthGuard } from '../auth/auth.guard';
import { QueueStatus } from './queue.entity';
import { WarningLevel } from '../orders/order.entity';

@ApiTags('queue')
@Controller('queue')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class QueueController {
  constructor(private queueService: QueueService) {}

  @Get('')
  @ApiOperation({ summary: '月底队列：责任人、截止时间、预警等级与修订单状态串起来' })
  list(
    @Query('monthTag') monthTag?: string,
    @Query('ownerId') ownerId?: string,
    @Query('queueStatus') queueStatus?: QueueStatus,
    @Query('warningLevel') warningLevel?: WarningLevel | 'ALL',
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.queueService.list({
      monthTag, ownerId, queueStatus, warningLevel,
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
    });
  }

  @Get('overview')
  @ApiOperation({ summary: '月底队列概览统计' })
  overview(@Query('monthTag') monthTag?: string) {
    const now = new Date();
    const mt = monthTag || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    return this.queueService.overview(mt);
  }

  @Post('sync')
  @ApiOperation({ summary: '从修订单同步生成月底队列' })
  sync(@Query('monthTag') monthTag?: string) {
    const now = new Date();
    const mt = monthTag || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    return this.queueService.syncFromOrders(mt);
  }

  @Post(':id/remind')
  @ApiOperation({ summary: '提醒责任人（计数+1）' })
  remind(@Param('id') id: string) {
    return this.queueService.incrementReminder(id);
  }
}

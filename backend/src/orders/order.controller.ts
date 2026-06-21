import { Controller, Get, Post, Put, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiOkResponse } from '@nestjs/swagger';
import { OrdersService } from './order.service';
import { CreateOrderDto, UpdateOrderDto, AdvanceOrderDto, BatchAdvanceDto, QueryOrderDto } from './order.dto';
import { JwtAuthGuard, GetUser } from '../auth/auth.guard';
import { JwtPayload } from '../auth/auth.dto';
import { AuditService } from '../audit/audit.service';

@ApiTags('orders')
@Controller('orders')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class OrdersController {
  constructor(private ordersService: OrdersService, private auditService: AuditService) {}

  @Post('')
  @ApiOperation({ summary: '登记知识修订单（客服坐席）' })
  create(@Body() dto: CreateOrderDto, @GetUser() user: JwtPayload) {
    return this.ordersService.create(dto, user);
  }

  @Get('')
  @ApiOperation({ summary: '知识修订单列表（分页+筛选，与详情同口径）' })
  list(
    @Query() query: QueryOrderDto,
    @GetUser() user: JwtPayload,
  ) {
    const mine = query.mine === true || (query as any).mine === 'true' || (query as any).mine === '1';
    return this.ordersService.findAll({
      ...query,
      mine,
      page: Number(query.page) || 1,
      pageSize: Number(query.pageSize) || 20,
    }, user);
  }

  @Get(':id')
  @ApiOperation({ summary: '知识修订单详情（含证据、关联人员，与列表同口径）' })
  detail(@Param('id') id: string) {
    return this.ordersService.findOne(id);
  }

  @Put(':id')
  @ApiOperation({ summary: '更新知识修订单（标题/内容/下一处理人/证据/异常说明）' })
  update(@Param('id') id: string, @Body() dto: UpdateOrderDto, @GetUser() user: JwtPayload) {
    return this.ordersService.update(id, dto, user);
  }

  @Post(':id/advance')
  @ApiOperation({ summary: '推进知识修订单状态（按岗位权限，三段：待审核/审核通过/已同步）' })
  advance(@Param('id') id: string, @Body() dto: AdvanceOrderDto, @GetUser() user: JwtPayload) {
    return this.ordersService.advance(id, dto, user);
  }

  @Post('batch-advance')
  @ApiOperation({ summary: '批量推进知识修订单：允许部分成功，失败项返回 MISSING_EVIDENCE / UNAUTHORIZED / OLD_VERSION / STATUS_CONFLICT' })
  @ApiOkResponse({ description: '返回成功数、失败数、每条结果以及更新后的修订单（供列表/详情/批量结果回写）' })
  batchAdvance(@Body() dto: BatchAdvanceDto, @GetUser() user: JwtPayload) {
    return this.ordersService.batchAdvance(dto, user);
  }

  @Get(':id/audit')
  @ApiOperation({ summary: '单条知识修订单审计轨迹' })
  audit(@Param('id') id: string) {
    return this.auditService.listByOrder(id);
  }
}

import { Controller, Get, Post, Patch, Body, Param, Query, Req, UseGuards, ForbiddenException } from '@nestjs/common';
import { DeclarationsService } from './declarations.service';
import { AuthGuard } from '../auth/auth.guard';

@Controller('declarations')
@UseGuards(AuthGuard)
export class DeclarationsController {
  constructor(private readonly declarationsService: DeclarationsService) {}

  @Get()
  findAll(
    @Query('status') status?: string,
    @Query('overdue') overdue?: string,
    @Query('keyword') keyword?: string,
    @Query('role') role?: string,
    @Req() req?: any
  ) {
    return this.declarationsService.findAll({
      status,
      overdue,
      keyword,
      role,
      userId: req.user.id,
    });
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.declarationsService.findOne(id);
  }

  @Post()
  create(
    @Body()
    body: {
      serial_no: string;
      title: string;
      type: string;
      deadline: string;
      required_attachments?: string[];
    },
    @Req() req: any
  ) {
    if (req.user.role !== 'customer_manager') {
      throw new ForbiddenException('只有客户经理可以创建申报单');
    }
    return this.declarationsService.create({
      ...body,
      creator_id: req.user.id,
    });
  }

  @Patch(':id/status')
  changeStatus(
    @Param('id') id: string,
    @Body() body: { toStatus: string; version: number; remark?: string; reason?: string },
    @Req() req: any
  ) {
    return this.declarationsService.changeStatus({
      declarationId: id,
      toStatus: body.toStatus,
      version: body.version,
      remark: body.remark,
      reason: body.reason,
      user: { id: req.user.id, role: req.user.role },
    });
  }

  @Post('batch')
  batchProcess(
    @Body()
    body: {
      items: Array<{
        declarationId: string;
        toStatus: string;
        version: number;
        remark?: string;
        reason?: string;
      }>;
    },
    @Req() req: any
  ) {
    return this.declarationsService.batchProcess(body.items, {
      id: req.user.id,
      role: req.user.role,
    });
  }
}

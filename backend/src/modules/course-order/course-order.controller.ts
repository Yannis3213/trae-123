import { Controller, Get, Post, Param, Body, Query } from '@nestjs/common';
import { CourseOrderService } from './course-order.service';
import { OrderStatus } from '../../entities/course-order.entity';

@Controller('course-orders')
export class CourseOrderController {
  constructor(private readonly courseOrderService: CourseOrderService) {}

  @Get()
  findAll(
    @Query('status') status?: OrderStatus,
    @Query('role') role?: string,
    @Query('userId') userId?: string,
  ) {
    return this.courseOrderService.findAll(status, role, userId);
  }

  @Get('dashboard/stats')
  getDashboardStats() {
    return this.courseOrderService.getDashboardStats();
  }

  @Get('users')
  getUsers() {
    return this.courseOrderService.getUsers();
  }

  @Get(':id')
  findOne(
    @Param('id') id: string,
    @Query('operatorId') operatorId?: string,
  ) {
    return this.courseOrderService.findOne(id, operatorId);
  }

  @Get(':id/audit-logs')
  getAuditLogs(@Param('id') id: string) {
    return this.courseOrderService.getAuditLogs(id);
  }

  @Post(':id/submit-review')
  submitForReview(
    @Param('id') id: string,
    @Body('operatorId') operatorId: string,
  ) {
    return this.courseOrderService.submitForReview(id, operatorId);
  }

  @Post(':id/return-fix')
  returnForFix(
    @Param('id') id: string,
    @Body('operatorId') operatorId: string,
    @Body('reason') reason: string,
  ) {
    return this.courseOrderService.returnForFix(id, operatorId, reason);
  }

  @Post(':id/complete')
  completeOrder(
    @Param('id') id: string,
    @Body('operatorId') operatorId: string,
  ) {
    return this.courseOrderService.completeOrder(id, operatorId);
  }

  @Post(':id/supervisor-review')
  reviewBySupervisor(
    @Param('id') id: string,
    @Body('operatorId') operatorId: string,
  ) {
    return this.courseOrderService.reviewBySupervisor(id, operatorId);
  }

  @Post(':id/fix')
  fixOrder(
    @Param('id') id: string,
    @Body('operatorId') operatorId: string,
    @Body('fixData') fixData: any,
  ) {
    return this.courseOrderService.fixOrder(id, operatorId, fixData);
  }

  @Post(':id/save-verification')
  saveVerification(
    @Param('id') id: string,
    @Body('operatorId') operatorId: string,
    @Body('data') data: any,
  ) {
    return this.courseOrderService.saveVerification(id, operatorId, data);
  }

  @Post(':id/save-feedback')
  saveFeedback(
    @Param('id') id: string,
    @Body('operatorId') operatorId: string,
    @Body('data') data: any,
  ) {
    return this.courseOrderService.saveFeedback(id, operatorId, data);
  }

  @Post(':id/handle-timeout')
  handleTimeout(
    @Param('id') id: string,
    @Body('operatorId') operatorId: string,
    @Body('disposal') disposal: string,
  ) {
    return this.courseOrderService.handleTimeout(id, operatorId, disposal);
  }

  @Post(':id/resolve-conflict')
  resolveConflict(
    @Param('id') id: string,
    @Body('operatorId') operatorId: string,
    @Body('action') action: 'reset_to_booking' | 'fix_records' | 'void_order',
    @Body('remark') remark: string,
  ) {
    return this.courseOrderService.resolveConflict(id, operatorId, action, remark);
  }
}

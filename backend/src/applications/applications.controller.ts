import { Controller, Get, Post, Put, Body, Param, UseGuards, Request, Query, Delete } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../common/roles.guard';
import { Roles } from '../common/roles.decorator';
import { ApplicationsService, CreateApplicationDto, UpdateApplicationDto, QueryFilter } from './applications.service';
import { UserRole } from '../entities/user.entity';

@Controller('applications')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ApplicationsController {
  constructor(private applicationsService: ApplicationsService) {}

  @Get('stats')
  getStats(@Request() req) {
    return this.applicationsService.getStats(req.user);
  }

  @Get()
  findAll(@Request() req, @Query() query: QueryFilter) {
    return this.applicationsService.findAll(query, req.user);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.applicationsService.findOne(Number(id));
  }

  @Post()
  @Roles('rental_staff' as UserRole)
  create(@Body() dto: CreateApplicationDto, @Request() req) {
    return this.applicationsService.create(dto, req.user.id);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() dto: UpdateApplicationDto, @Request() req) {
    return this.applicationsService.update(Number(id), dto, req.user);
  }

  @Post(':id/dispatch')
  dispatch(@Param('id') id: string, @Body() body: { handlerId: number }, @Request() req) {
    return this.applicationsService.dispatch(Number(id), body.handlerId, req.user);
  }

  @Post(':id/return')
  returnForCorrection(@Param('id') id: string, @Body() body: { reason: string }, @Request() req) {
    return this.applicationsService.returnForCorrection(Number(id), body.reason, req.user);
  }

  @Post(':id/overdue')
  markOverdue(@Param('id') id: string, @Body() body: { reason?: string }, @Request() req) {
    return this.applicationsService.markOverdue(Number(id), body.reason || '', req.user);
  }

  @Post(':id/close')
  @Roles('store_manager' as UserRole)
  close(@Param('id') id: string, @Request() req) {
    return this.applicationsService.close(Number(id), req.user);
  }

  @Post('batch-close')
  @Roles('store_manager' as UserRole)
  batchClose(@Body() body: { ids: number[] }, @Request() req) {
    return this.applicationsService.batchClose(body.ids, req.user);
  }
}

import { Controller, Get, Post, Patch, Body, Param, UseGuards, Request } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { InspectionService } from './inspection.service';
import { CreateInspectionDto } from './dto/create-inspection.dto';
import { UpdateStatusDto } from './dto/update-status.dto';
import { UpdateMatchingDto } from './dto/update-matching.dto';
import { CorrectionDto } from './dto/correction.dto';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { UserRole } from '../entities/user.entity';

@Controller('inspection')
@UseGuards(AuthGuard('jwt'), RolesGuard)
export class InspectionController {
  constructor(private readonly inspectionService: InspectionService) {}

  @Get()
  @Roles(UserRole.WAREHOUSE_KEEPER, UserRole.TEMPERATURE_SUPERVISOR, UserRole.WAREHOUSE_MANAGER)
  findAll(@Request() req) {
    return this.inspectionService.findAll(req.user.role, req.user.id);
  }

  @Get('queue/my')
  @Roles(UserRole.WAREHOUSE_KEEPER, UserRole.TEMPERATURE_SUPERVISOR, UserRole.WAREHOUSE_MANAGER)
  getMyQueue(@Request() req) {
    return this.inspectionService.getMyQueue(req.user.role, req.user.id);
  }

  @Get(':id')
  @Roles(UserRole.WAREHOUSE_KEEPER, UserRole.TEMPERATURE_SUPERVISOR, UserRole.WAREHOUSE_MANAGER)
  findOne(@Param('id') id: string, @Request() req) {
    return this.inspectionService.findOne(id, req.user.role, req.user.id);
  }

  @Post()
  @Roles(UserRole.WAREHOUSE_KEEPER)
  create(@Body() dto: CreateInspectionDto, @Request() req) {
    return this.inspectionService.create(dto, req.user);
  }

  @Patch(':id/status')
  @Roles(UserRole.WAREHOUSE_KEEPER, UserRole.TEMPERATURE_SUPERVISOR, UserRole.WAREHOUSE_MANAGER)
  updateStatus(@Param('id') id: string, @Body() dto: UpdateStatusDto, @Request() req) {
    return this.inspectionService.updateStatus(id, dto, req.user);
  }

  @Patch(':id/matching')
  @Roles(UserRole.WAREHOUSE_KEEPER, UserRole.TEMPERATURE_SUPERVISOR, UserRole.WAREHOUSE_MANAGER)
  updateMatching(@Param('id') id: string, @Body() dto: UpdateMatchingDto, @Request() req) {
    return this.inspectionService.updateMatching(id, dto, req.user);
  }

  @Patch(':id/correction')
  @Roles(UserRole.WAREHOUSE_KEEPER)
  submitCorrection(@Param('id') id: string, @Body() dto: CorrectionDto, @Request() req) {
    return this.inspectionService.submitCorrection(id, dto, req.user);
  }
}

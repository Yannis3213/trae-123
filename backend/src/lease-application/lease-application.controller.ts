import {
  Controller,
  Post,
  Get,
  Patch,
  Param,
  Body,
  Query,
  UseGuards,
  Req,
} from '@nestjs/common';
import { LeaseApplicationService } from './lease-application.service';
import { CreateLeaseDto } from '../dto/create-lease.dto';
import { LeaseFilterDto } from '../dto/lease-filter.dto';
import { ProcessStageDto } from '../dto/process-stage.dto';
import { BatchProcessDto } from '../dto/batch-process.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { UserRole } from '../constants/enums';

@Controller('lease-applications')
@UseGuards(JwtAuthGuard)
export class LeaseApplicationController {
  constructor(private readonly leaseApplicationService: LeaseApplicationService) {}

  @Post()
  @Roles(UserRole.RENTAL_CLERK, UserRole.ADMIN)
  async create(@Body() createLeaseDto: CreateLeaseDto, @Req() req: any) {
    const data = await this.leaseApplicationService.create(
      createLeaseDto,
      req.user.userId,
    );
    return {
      code: 0,
      message: 'success',
      data,
    };
  }

  @Get()
  async findAll(@Query() filter: LeaseFilterDto) {
    const data = await this.leaseApplicationService.findAll(filter);
    return {
      code: 0,
      message: 'success',
      data,
    };
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    const data = await this.leaseApplicationService.findOne(id);
    return {
      code: 0,
      message: 'success',
      data,
    };
  }

  @Patch(':id/advance-stage')
  async advanceStage(
    @Param('id') _id: string,
    @Body() stageDto: ProcessStageDto,
    @Req() req: any,
  ) {
    const data = await this.leaseApplicationService.advanceStage(
      stageDto,
      req.user.userId,
    );
    return {
      code: 0,
      message: 'success',
      data,
    };
  }

  @Patch(':id/approve')
  @Roles(UserRole.STORE_MANAGER, UserRole.ADMIN)
  async approve(
    @Param('id') id: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    const data = await this.leaseApplicationService.approve(
      id,
      req.user.userId,
      body?.remark,
      body?.version,
    );
    return {
      code: 0,
      message: 'success',
      data,
    };
  }

  @Patch(':id/reject')
  @Roles(UserRole.STORE_MANAGER, UserRole.ADMIN)
  async reject(
    @Param('id') id: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    const data = await this.leaseApplicationService.reject(
      id,
      req.user.userId,
      body?.rejectionReason || '退回补正',
      body?.missingDocList,
      body?.remark,
      body?.version,
    );
    return {
      code: 0,
      message: 'success',
      data,
    };
  }

  @Patch(':id/sync')
  @Roles(UserRole.STORE_MANAGER, UserRole.ADMIN)
  async sync(
    @Param('id') id: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    const data = await this.leaseApplicationService.sync(
      id,
      req.user.userId,
      body?.remark,
      body?.version,
    );
    return {
      code: 0,
      message: 'success',
      data,
    };
  }

  @Post('batch-process')
  async batchProcess(@Body() batchDto: BatchProcessDto, @Req() req: any) {
    const data = await this.leaseApplicationService.batchProcess(
      batchDto,
      req.user.userId,
    );
    return {
      code: 0,
      message: 'success',
      data,
    };
  }

  @Get(':id/traces')
  async getTraces(@Param('id') id: string) {
    const data = await this.leaseApplicationService.getTraces(id);
    return {
      code: 0,
      message: 'success',
      data,
    };
  }
}

import {
  Controller,
  Get,
  Post,
  Put,
  Param,
  Body,
  Query,
  UseGuards,
  ParseIntPipe,
} from '@nestjs/common';
import { RequisitionsService } from './requisitions.service';
import { AuthGuard } from '../../common/guards/auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser, CurrentUserInfo } from '../../common/decorators/current-user.decorator';
import { UserRole } from '../../entities/user.entity';
import { CreateRequisitionDto } from './dto/create-requisition.dto';
import { UpdateRequisitionDto } from './dto/update-requisition.dto';
import { QueryRequisitionDto } from './dto/query-requisition.dto';
import { StockInDto } from './dto/stock-in.dto';
import { BatchRequisitionDto } from './dto/batch-requisition.dto';
import { ConsumptionCheckDto } from './dto/consumption-check.dto';
import { VerifyDto } from './dto/verify.dto';
import { ArchiveDto } from './dto/archive.dto';
import { BatchOperateDto } from './dto/batch-operate.dto';

@Controller('api/requisitions')
@UseGuards(AuthGuard, RolesGuard)
export class RequisitionsController {
  constructor(private readonly requisitionsService: RequisitionsService) {}

  @Get()
  findAll(@Query() query: QueryRequisitionDto) {
    return this.requisitionsService.findAll(query);
  }

  @Get('stats/summary')
  getStatsSummary() {
    return this.requisitionsService.getStatsSummary();
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.requisitionsService.findOne(id);
  }

  @Post()
  @Roles(UserRole.CARER, UserRole.FARM_MANAGER)
  create(@Body() createDto: CreateRequisitionDto, @CurrentUser() user: CurrentUserInfo) {
    return this.requisitionsService.create(createDto, user);
  }

  @Put(':id')
  @Roles(UserRole.CARER, UserRole.FARM_MANAGER)
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateDto: UpdateRequisitionDto,
    @CurrentUser() user: CurrentUserInfo,
  ) {
    return this.requisitionsService.update(id, updateDto, user);
  }

  @Get(':id/stock-in')
  getStockIn(@Param('id', ParseIntPipe) id: number) {
    return this.requisitionsService.getStockIn(id);
  }

  @Post(':id/stock-in')
  @Roles(UserRole.CARER, UserRole.FARM_MANAGER)
  saveStockIn(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: StockInDto,
    @CurrentUser() user: CurrentUserInfo,
  ) {
    return this.requisitionsService.saveStockIn(id, dto, user);
  }

  @Get(':id/batch-requisition')
  getBatchRequisition(@Param('id', ParseIntPipe) id: number) {
    return this.requisitionsService.getBatchRequisition(id);
  }

  @Post(':id/batch-requisition')
  @Roles(UserRole.CARER, UserRole.FARM_MANAGER)
  saveBatchRequisition(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: BatchRequisitionDto,
    @CurrentUser() user: CurrentUserInfo,
  ) {
    return this.requisitionsService.saveBatchRequisition(id, dto, user);
  }

  @Get(':id/consumption-check')
  getConsumptionCheck(@Param('id', ParseIntPipe) id: number) {
    return this.requisitionsService.getConsumptionCheck(id);
  }

  @Post(':id/consumption-check')
  @Roles(UserRole.CARER, UserRole.VET_MANAGER, UserRole.FARM_MANAGER)
  saveConsumptionCheck(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ConsumptionCheckDto,
    @CurrentUser() user: CurrentUserInfo,
  ) {
    return this.requisitionsService.saveConsumptionCheck(id, dto, user);
  }

  @Post(':id/verify')
  @Roles(UserRole.VET_MANAGER, UserRole.FARM_MANAGER)
  verify(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: VerifyDto,
    @CurrentUser() user: CurrentUserInfo,
  ) {
    return this.requisitionsService.verify(id, dto, user);
  }

  @Post(':id/archive')
  @Roles(UserRole.FARM_MANAGER)
  archive(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ArchiveDto,
    @CurrentUser() user: CurrentUserInfo,
  ) {
    return this.requisitionsService.archive(id, dto, user);
  }

  @Post('batch-verify')
  @Roles(UserRole.VET_MANAGER, UserRole.FARM_MANAGER)
  batchVerify(@Body() dto: BatchOperateDto, @CurrentUser() user: CurrentUserInfo) {
    return this.requisitionsService.batchVerify(dto, user);
  }

  @Post('batch-archive')
  @Roles(UserRole.FARM_MANAGER)
  batchArchive(@Body() dto: BatchOperateDto, @CurrentUser() user: CurrentUserInfo) {
    return this.requisitionsService.batchArchive(dto, user);
  }

  @Get(':id/traces')
  getTraces(@Param('id', ParseIntPipe) id: number) {
    return this.requisitionsService.getTraces(id);
  }

  @Get(':id/exceptions')
  getExceptions(@Param('id', ParseIntPipe) id: number) {
    return this.requisitionsService.getExceptions(id);
  }
}

import { Controller, Get, Post, Put, Param, Body, Query, ParseIntPipe } from '@nestjs/common';
import { HarvestService } from './harvest.service';
import { CreateHarvestDto } from './dto/create-harvest.dto';
import { UpdateHarvestDto } from './dto/update-harvest.dto';
import { QueryHarvestDto } from './dto/query-harvest.dto';
import { PassHarvestDto } from './dto/pass-harvest.dto';
import { RejectHarvestDto } from './dto/reject-harvest.dto';
import { ResubmitHarvestDto } from './dto/resubmit-harvest.dto';
import { ReviewHarvestDto } from './dto/review-harvest.dto';
import { CreateAuditNoteDto } from './dto/create-audit-note.dto';
import { CurrentUser, Roles } from '../../common';
import { User, UserRole } from '../../entities';

@Controller('harvest')
export class HarvestController {
  constructor(private readonly harvestService: HarvestService) {}

  @Get()
  findAll(@Query() query: QueryHarvestDto, @CurrentUser() user: User) {
    return this.harvestService.findAll(query, user);
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.harvestService.findOne(id);
  }

  @Post()
  @Roles(UserRole.FIELD_ADMIN)
  create(@Body() dto: CreateHarvestDto, @CurrentUser() user: User) {
    return this.harvestService.create(dto, user);
  }

  @Put(':id')
  @Roles(UserRole.FIELD_ADMIN)
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateHarvestDto,
    @CurrentUser() user: User,
  ) {
    return this.harvestService.update(id, dto, user);
  }

  @Post(':id/accept')
  @Roles(UserRole.AGRONOMIST)
  accept(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: User) {
    return this.harvestService.accept(id, user);
  }

  @Post(':id/pass')
  @Roles(UserRole.AGRONOMIST)
  pass(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: PassHarvestDto,
    @CurrentUser() user: User,
  ) {
    return this.harvestService.pass(id, dto, user);
  }

  @Post(':id/reject')
  @Roles(UserRole.AGRONOMIST)
  reject(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RejectHarvestDto,
    @CurrentUser() user: User,
  ) {
    return this.harvestService.reject(id, dto, user);
  }

  @Post(':id/review')
  @Roles(UserRole.DIRECTOR)
  review(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReviewHarvestDto,
    @CurrentUser() user: User,
  ) {
    return this.harvestService.review(id, dto, user);
  }

  @Post(':id/resubmit')
  @Roles(UserRole.FIELD_ADMIN)
  resubmit(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ResubmitHarvestDto,
    @CurrentUser() user: User,
  ) {
    return this.harvestService.resubmit(id, dto, user);
  }

  @Get(':id/logs')
  getLogs(@Param('id', ParseIntPipe) id: number) {
    return this.harvestService.getLogs(id);
  }

  @Get(':id/audit-notes')
  getAuditNotes(@Param('id', ParseIntPipe) id: number) {
    return this.harvestService.getAuditNotes(id);
  }

  @Post(':id/audit-notes')
  addAuditNote(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateAuditNoteDto,
    @CurrentUser() user: User,
  ) {
    return this.harvestService.addAuditNote(id, dto, user);
  }

  @Get('statistics')
  getStatistics(@CurrentUser() user: User) {
    return this.harvestService.getStatistics(user);
  }
}

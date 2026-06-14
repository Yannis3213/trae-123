import { Controller, Get, Post, Put, Delete, Param, Body, Query, ParseIntPipe } from '@nestjs/common';
import { HarvestService } from './harvest.service';
import { CreateHarvestDto } from './dto/create-harvest.dto';
import { UpdateHarvestDto } from './dto/update-harvest.dto';
import { QueryHarvestDto } from './dto/query-harvest.dto';
import { AcceptHarvestDto } from './dto/accept-harvest.dto';
import { PassHarvestDto } from './dto/pass-harvest.dto';
import { RejectHarvestDto } from './dto/reject-harvest.dto';
import { ResubmitHarvestDto } from './dto/resubmit-harvest.dto';
import { ReviewHarvestDto } from './dto/review-harvest.dto';
import { CreateAuditNoteDto } from './dto/create-audit-note.dto';
import { CreateAttachmentDto } from './dto/create-attachment.dto';
import { MarkAbnormalDto } from './dto/mark-abnormal.dto';
import { BatchAcceptDto } from './dto/batch-accept.dto';
import { BatchPassDto } from './dto/batch-pass.dto';
import { BatchRejectDto } from './dto/batch-reject.dto';
import { BatchReviewDto } from './dto/batch-review.dto';
import { CurrentUser, Roles, Public } from '../../common';
import { User, UserRole } from '../../entities';

@Controller('harvest')
export class HarvestController {
  constructor(private readonly harvestService: HarvestService) {}

  @Get('statistics')
  getStatistics(@CurrentUser() user: User) {
    return this.harvestService.getStatistics(user);
  }

  @Get('exception-types')
  @Public()
  getExceptionTypes() {
    return this.harvestService.getExceptionTypes();
  }

  @Post('batch-accept')
  @Roles(UserRole.AGRONOMIST)
  batchAccept(@Body() dto: BatchAcceptDto, @CurrentUser() user: User) {
    return this.harvestService.batchAccept(dto, user);
  }

  @Post('batch-pass')
  @Roles(UserRole.AGRONOMIST)
  batchPass(@Body() dto: BatchPassDto, @CurrentUser() user: User) {
    return this.harvestService.batchPass(dto, user);
  }

  @Post('batch-reject')
  @Roles(UserRole.AGRONOMIST)
  batchReject(@Body() dto: BatchRejectDto, @CurrentUser() user: User) {
    return this.harvestService.batchReject(dto, user);
  }

  @Post('batch-review')
  @Roles(UserRole.DIRECTOR)
  batchReview(@Body() dto: BatchReviewDto, @CurrentUser() user: User) {
    return this.harvestService.batchReview(dto, user);
  }

  @Post('batch-review-reject')
  @Roles(UserRole.DIRECTOR)
  batchReviewReject(@Body() dto: BatchRejectDto, @CurrentUser() user: User) {
    return this.harvestService.batchReviewReject(dto, user);
  }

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
  accept(@Param('id', ParseIntPipe) id: number, @Body() dto: AcceptHarvestDto, @CurrentUser() user: User) {
    return this.harvestService.accept(id, dto, user);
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

  @Post(':id/review-reject')
  @Roles(UserRole.DIRECTOR)
  reviewReject(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RejectHarvestDto,
    @CurrentUser() user: User,
  ) {
    return this.harvestService.reviewReject(id, dto, user);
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

  @Get(':id/attachments')
  getAttachments(@Param('id', ParseIntPipe) id: number) {
    return this.harvestService.getAttachments(id);
  }

  @Post(':id/attachments')
  @Roles(UserRole.FIELD_ADMIN, UserRole.AGRONOMIST, UserRole.DIRECTOR)
  addAttachment(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateAttachmentDto,
    @CurrentUser() user: User,
  ) {
    return this.harvestService.addAttachment(id, dto, user);
  }

  @Delete(':id/attachments/:attachmentId')
  deleteAttachment(
    @Param('id', ParseIntPipe) id: number,
    @Param('attachmentId', ParseIntPipe) attachmentId: number,
    @CurrentUser() user: User,
  ) {
    return this.harvestService.deleteAttachment(id, attachmentId, user);
  }

  @Get(':id/exception-reasons')
  getExceptionReasons(@Param('id', ParseIntPipe) id: number) {
    return this.harvestService.getExceptionReasons(id);
  }

  @Post(':id/mark-abnormal')
  @Roles(UserRole.AGRONOMIST)
  markAbnormal(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: MarkAbnormalDto,
    @CurrentUser() user: User,
  ) {
    return this.harvestService.markAbnormal(id, dto, user);
  }
}

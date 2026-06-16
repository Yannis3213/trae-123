import {
  Controller,
  Get,
  Post,
  Query,
  Param,
  Body,
  Header,
  Res,
} from '@nestjs/common';
import { Response } from 'express';
import { VisitorApplicationService } from './visitor-application.service';
import {
  CreateVisitorApplicationDto,
  TransitionStatusDto,
  BatchTransitionDto,
  ReturnForCorrectionDto,
  QueryVisitorApplicationDto,
  SupplementMaterialsDto,
  ReviewConflictDto,
  ReleaseOverdueDto,
} from './visitor-application.dto';

@Controller('visitor-applications')
export class VisitorApplicationController {
  constructor(private readonly service: VisitorApplicationService) {}

  @Get()
  findAll(@Query() query: QueryVisitorApplicationDto) {
    return this.service.findAll(query);
  }

  @Get('statistics')
  getStatistics() {
    return this.service.getStatistics();
  }

  @Get('export')
  async exportCsv(
    @Query() query: QueryVisitorApplicationDto,
    @Res() res: Response,
  ) {
    const csv = await this.service.exportCsv(query);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename=visitor-applications.csv',
    );
    res.send('\ufeff' + csv);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(Number(id));
  }

  @Post()
  create(@Body() dto: CreateVisitorApplicationDto) {
    return this.service.create(dto);
  }

  @Post('batch-transition')
  batchTransition(@Body() dto: BatchTransitionDto) {
    return this.service.batchTransition(dto);
  }

  @Post(':id/transition')
  transitionStatus(
    @Param('id') id: string,
    @Body() dto: TransitionStatusDto,
  ) {
    return this.service.transitionStatus(Number(id), dto);
  }

  @Post(':id/return-for-correction')
  returnForCorrection(
    @Param('id') id: string,
    @Body() dto: ReturnForCorrectionDto,
  ) {
    return this.service.returnForCorrection(Number(id), dto);
  }

  @Post(':id/supplement-materials')
  supplementMaterials(
    @Param('id') id: string,
    @Body() dto: SupplementMaterialsDto,
  ) {
    return this.service.supplementMaterials(Number(id), dto);
  }

  @Post(':id/review-conflict')
  reviewConflict(
    @Param('id') id: string,
    @Body() dto: ReviewConflictDto,
  ) {
    return this.service.reviewConflict(Number(id), dto);
  }

  @Post(':id/release-overdue')
  releaseOverdue(
    @Param('id') id: string,
    @Body() dto: ReleaseOverdueDto,
  ) {
    return this.service.releaseOverdue(Number(id), dto);
  }
}

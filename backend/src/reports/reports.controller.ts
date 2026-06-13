import { Controller, Get, Post, Put, Body, Param, Query, Res, HttpException, HttpStatus } from '@nestjs/common';
import { Response } from 'express';
import { ReportsService } from './reports.service.js';
import { CreateReportDto, UpdateReportDto, ActionDto, CorrectDto, BatchImportDto, QueryReportDto } from './reports.dto.js';

@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get()
  findAll(@Query() query: QueryReportDto) {
    return this.reportsService.findAll(query);
  }

  @Get('batch')
  batch() {
    return { message: 'Use POST /reports/batch for batch import' };
  }

  @Get(':id')
  findById(@Param('id') id: string) {
    return this.reportsService.findById(id);
  }

  @Post()
  create(@Body() dto: CreateReportDto) {
    try {
      return this.reportsService.create(dto);
    } catch (e) {
      if (e instanceof HttpException) throw e;
      throw new HttpException((e as Error).message, HttpStatus.BAD_REQUEST);
    }
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() dto: UpdateReportDto) {
    try {
      return this.reportsService.update(id, dto);
    } catch (e) {
      if (e instanceof HttpException) throw e;
      throw new HttpException((e as Error).message, HttpStatus.BAD_REQUEST);
    }
  }

  @Post(':id/submit')
  submit(@Param('id') id: string, @Body() dto: ActionDto) {
    try {
      return this.reportsService.performAction(id, 'submit', dto);
    } catch (e) {
      if (e instanceof HttpException) throw e;
      throw new HttpException((e as Error).message, HttpStatus.BAD_REQUEST);
    }
  }

  @Post(':id/review')
  review(@Param('id') id: string, @Body() dto: ActionDto) {
    try {
      return this.reportsService.performAction(id, 'review', dto);
    } catch (e) {
      if (e instanceof HttpException) throw e;
      throw new HttpException((e as Error).message, HttpStatus.BAD_REQUEST);
    }
  }

  @Post(':id/approve')
  approve(@Param('id') id: string, @Body() dto: ActionDto) {
    try {
      return this.reportsService.performAction(id, 'approve', dto);
    } catch (e) {
      if (e instanceof HttpException) throw e;
      throw new HttpException((e as Error).message, HttpStatus.BAD_REQUEST);
    }
  }

  @Post(':id/return')
  returnReport(@Param('id') id: string, @Body() dto: ActionDto) {
    try {
      return this.reportsService.performAction(id, 'return', dto);
    } catch (e) {
      if (e instanceof HttpException) throw e;
      throw new HttpException((e as Error).message, HttpStatus.BAD_REQUEST);
    }
  }

  @Post(':id/correct')
  correct(@Param('id') id: string, @Body() dto: ActionDto) {
    try {
      return this.reportsService.performAction(id, 'correct', dto);
    } catch (e) {
      if (e instanceof HttpException) throw e;
      throw new HttpException((e as Error).message, HttpStatus.BAD_REQUEST);
    }
  }

  @Post(':id/correct-submit')
  correctWithUpdate(@Param('id') id: string, @Body() dto: CorrectDto) {
    try {
      return this.reportsService.correctWithUpdate(id, dto);
    } catch (e) {
      if (e instanceof HttpException) throw e;
      throw new HttpException((e as Error).message, HttpStatus.BAD_REQUEST);
    }
  }

  @Post('batch')
  batchImport(@Body() dto: BatchImportDto) {
    try {
      return this.reportsService.batchImport(dto);
    } catch (e) {
      if (e instanceof HttpException) throw e;
      throw new HttpException((e as Error).message, HttpStatus.BAD_REQUEST);
    }
  }
}

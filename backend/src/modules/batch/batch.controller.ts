import { Controller, Get, Post, Param, Body, Query, ParseIntPipe } from '@nestjs/common';
import { BatchService } from './batch.service';
import { BatchImportDto } from './dto/batch-import.dto';
import { BatchChangeStatusDto } from './dto/batch-change-status.dto';
import { BatchAuditDto } from './dto/batch-audit.dto';
import { QueryBatchDto } from './dto/query-batch.dto';
import { CurrentUser, Roles } from '../../common';
import { User, UserRole } from '../../entities';

@Controller('batch')
export class BatchController {
  constructor(private readonly batchService: BatchService) {}

  @Post('import')
  @Roles(UserRole.FIELD_ADMIN)
  import(@Body() dto: BatchImportDto, @CurrentUser() user: User) {
    return this.batchService.import(dto, user);
  }

  @Get()
  findAll(@Query() query: QueryBatchDto) {
    return this.batchService.findAll(query);
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.batchService.findOne(id);
  }

  @Get(':id/diff')
  getDiff(@Param('id', ParseIntPipe) id: number) {
    return this.batchService.getDiff(id);
  }

  @Post(':id/retry')
  @Roles(UserRole.FIELD_ADMIN)
  retry(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: User) {
    return this.batchService.retry(id, user);
  }

  @Post('audit')
  @Roles(UserRole.DIRECTOR)
  batchAudit(@Body() dto: BatchAuditDto, @CurrentUser() user: User) {
    return this.batchService.batchAudit(dto, user);
  }

  @Post('change-status')
  @Roles(UserRole.DIRECTOR)
  batchChangeStatus(@Body() dto: BatchChangeStatusDto, @CurrentUser() user: User) {
    return this.batchService.batchChangeStatus(dto, user);
  }
}

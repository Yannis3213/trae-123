import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  UseGuards,
  ParseIntPipe,
} from '@nestjs/common';
import { CertReceiptsService } from './cert-receipts.service';
import {
  QueryCertReceiptsDto,
  CreateCertReceiptDto,
  UpdateStatusDto,
  BatchStatusDto,
  CreateAuditNoteDto,
} from './cert-receipts.dto';
import { JwtAuthGuard } from '../../guards/jwt-auth.guard';
import { CurrentUser, CurrentUserPayload } from '../../common/decorators/current-user.decorator';

@Controller('cert-receipts')
@UseGuards(JwtAuthGuard)
export class CertReceiptsController {
  constructor(private readonly certReceiptsService: CertReceiptsService) {}

  @Get()
  async findAll(
    @Query() query: QueryCertReceiptsDto,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.certReceiptsService.findAll(query, user);
  }

  @Get('stats')
  async getStats(@CurrentUser() user: CurrentUserPayload) {
    return this.certReceiptsService.getStats(user);
  }

  @Get(':id')
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.certReceiptsService.findOne(id, user);
  }

  @Post()
  async create(
    @Body() dto: CreateCertReceiptDto,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.certReceiptsService.create(dto, user);
  }

  @Patch(':id/status')
  async updateStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateStatusDto,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.certReceiptsService.updateStatus(id, dto, user);
  }

  @Post('batch-status')
  async batchUpdateStatus(
    @Body() dto: BatchStatusDto,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.certReceiptsService.batchUpdateStatus(dto, user);
  }

  @Post(':id/audit-note')
  async addAuditNote(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateAuditNoteDto,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.certReceiptsService.addAuditNote(id, dto, user);
  }
}

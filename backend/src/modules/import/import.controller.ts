import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  UseGuards,
  ParseIntPipe,
} from '@nestjs/common';
import { ImportService } from './import.service';
import { CreateImportBatchDto, ConfirmImportDto, RetryBatchDto } from './import.dto';
import { JwtAuthGuard } from '../../guards/jwt-auth.guard';
import { CurrentUser, CurrentUserPayload } from '../../common/decorators/current-user.decorator';

@Controller('import/batches')
@UseGuards(JwtAuthGuard)
export class ImportController {
  constructor(private readonly importService: ImportService) {}

  @Post()
  async createBatch(
    @Body() dto: CreateImportBatchDto,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.importService.createBatch(dto, user);
  }

  @Get()
  async findAll() {
    return this.importService.findAll();
  }

  @Get(':id')
  async findOne(@Param('id', ParseIntPipe) id: number) {
    return this.importService.findOne(id);
  }

  @Post(':id/retry')
  async retry(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RetryBatchDto,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.importService.retry(id, user, dto.itemIds);
  }

  @Post(':id/confirm-import')
  async confirmImport(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ConfirmImportDto,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.importService.confirmImport(id, dto, user);
  }
}

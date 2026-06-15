import {
  Controller,
  Post,
  Body,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  Request,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { ImportService, ImportRow } from '../services/import.service';
import { UserRole } from '../entities/user.entity';

@Controller('api/import')
@UseGuards(AuthGuard('jwt'), RolesGuard)
export class ImportController {
  constructor(private readonly service: ImportService) {}

  @Post('validate')
  @Roles(UserRole.INVITATION_REGISTRAR, UserRole.ACCOUNT_MANAGER)
  async validateData(@Body() body: { rows: ImportRow[] }) {
    return this.service.validateBatch(body.rows || []);
  }

  @Post('execute')
  @Roles(UserRole.INVITATION_REGISTRAR)
  async executeImport(
    @Body()
    body: {
      validations: any[];
      batchNo?: string;
    },
    @Request() req: any,
  ) {
    return this.service.executeImport(body.validations, req.user, body.batchNo);
  }

  @Post('upload')
  @Roles(UserRole.INVITATION_REGISTRAR, UserRole.ACCOUNT_MANAGER)
  @UseInterceptors(FileInterceptor('file'))
  async uploadAndParse(@UploadedFile() file: Express.Multer.File) {
    if (!file) {
      return { rows: [] };
    }
    const rows = this.service.parseExcel(file.buffer);
    const validations = await this.service.validateBatch(rows);
    return {
      rows,
      validations,
    };
  }
}

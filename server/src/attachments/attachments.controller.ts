import { Controller, Post, Delete, Param, Body, Req, UseGuards } from '@nestjs/common';
import { AttachmentsService } from './attachments.service';
import { AuthGuard } from '../auth/auth.guard';

@Controller('attachments')
@UseGuards(AuthGuard)
export class AttachmentsController {
  constructor(private readonly attachmentsService: AttachmentsService) {}

  @Post()
  create(
    @Body()
    body: {
      declaration_id: string;
      file_name: string;
      file_type: string;
      file_size: number;
      category: string;
    },
    @Req() req: any
  ) {
    return this.attachmentsService.create({
      ...body,
      uploaded_by: req.user.id,
    });
  }

  @Delete(':id')
  remove(@Param('id') id: string, @Req() req: any) {
    return this.attachmentsService.remove(id, req.user.id);
  }
}

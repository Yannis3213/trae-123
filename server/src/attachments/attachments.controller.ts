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
      user: { id: req.user.id, role: req.user.role },
    });
  }

  @Delete(':id')
  remove(@Param('id') id: string, @Req() req: any) {
    return this.attachmentsService.remove(id, {
      id: req.user.id,
      role: req.user.role,
    });
  }
}

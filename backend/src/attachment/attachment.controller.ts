import {
  Controller,
  Post,
  Get,
  Param,
  Body,
  UseGuards,
  Req,
} from '@nestjs/common';
import { AttachmentService } from './attachment.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@Controller('attachments')
@UseGuards(JwtAuthGuard)
export class AttachmentController {
  constructor(private readonly attachmentService: AttachmentService) {}

  @Post()
  async upload(@Body() body: any, @Req() req: any) {
    const attachment = await this.attachmentService.create({
      leaseApplicationId: body.leaseApplicationId,
      fileName: body.fileName,
      fileType: body.fileType,
      fileSize: body.fileSize,
      uploadedBy: req.user.realName || req.user.username,
      operatorId: req.user.userId,
      operatorName: req.user.realName || req.user.username,
      operatorRole: req.user.role,
    });
    return {
      code: 0,
      message: 'success',
      data: attachment,
    };
  }

  @Get('lease/:id')
  async findByLeaseId(@Param('id') id: string) {
    const attachments = await this.attachmentService.findByLeaseId(id);
    return {
      code: 0,
      message: 'success',
      data: attachments,
    };
  }
}

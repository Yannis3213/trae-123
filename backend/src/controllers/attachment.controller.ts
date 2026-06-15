import {
  Controller,
  Post,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  Request,
  Body,
  Param,
  Get,
  Delete,
  Res,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { AttachmentService } from '../services/attachment.service';
import { AttachmentType } from '../entities/attachment.entity';
import { UserRole } from '../entities/user.entity';
import { Response } from 'express';
import { createReadStream } from 'fs';
import { InvitationService } from '../services/invitation.service';

@Controller('api/attachments')
@UseGuards(AuthGuard('jwt'), RolesGuard)
export class AttachmentController {
  constructor(
    private readonly service: AttachmentService,
    private readonly invitationService: InvitationService,
  ) {}

  @Post('invitation/:invitationId')
  @Roles(
    UserRole.INVITATION_REGISTRAR,
    UserRole.INVITATION_SUPERVISOR,
    UserRole.REVIEW_LEADER,
  )
  @UseInterceptors(FileInterceptor('file'))
  async upload(
    @Param('invitationId') invitationId: string,
    @UploadedFile() file: Express.Multer.File,
    @Body('attachmentType') attachmentType: AttachmentType,
    @Body('description') description: string,
    @Request() req: any,
  ) {
    if (!file) {
      throw new HttpException('请上传文件', HttpStatus.BAD_REQUEST);
    }
    await this.invitationService.findOne(invitationId, req.user);
    return this.service.upload(
      invitationId,
      file,
      attachmentType || AttachmentType.OTHER,
      description || '',
      req.user,
    );
  }

  @Get('invitation/:invitationId')
  async findByInvitation(
    @Param('invitationId') invitationId: string,
    @Request() req: any,
  ) {
    await this.invitationService.findOne(invitationId, req.user);
    return this.service.findByInvitation(invitationId);
  }

  @Delete(':id')
  @Roles(
    UserRole.INVITATION_REGISTRAR,
    UserRole.INVITATION_SUPERVISOR,
  )
  async remove(@Param('id') id: string, @Request() req: any) {
    const attachment = await this.service.findOne(id);
    await this.invitationService.findOne(attachment.invitationId, req.user);
    return this.service.remove(id, req.user);
  }

  @Get(':id/download')
  async download(
    @Param('id') id: string,
    @Request() req: any,
    @Res() res: Response,
  ) {
    const { path, attachment } = await this.service.getFile(id);
    await this.invitationService.findOne(attachment.invitationId, req.user);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${encodeURIComponent(attachment.originalName)}"`,
    );
    res.setHeader('Content-Type', attachment.mimeType);
    createReadStream(path).pipe(res);
  }
}

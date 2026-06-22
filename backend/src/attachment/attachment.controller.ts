import {
  Controller,
  Post,
  Get,
  Delete,
  Param,
  Body,
  UseGuards,
  Req,
} from '@nestjs/common';
import { AttachmentService } from './attachment.service';
import { CreateAttachmentDto } from '../dto/create-attachment.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { UserRole } from '../constants/enums';

@Controller('attachments')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AttachmentController {
  constructor(private readonly attachmentService: AttachmentService) {}

  @Post()
  @Roles(UserRole.RENTAL_CLERK, UserRole.MAINTENANCE_COORDINATOR, UserRole.STORE_MANAGER, UserRole.ADMIN)
  async upload(@Body() dto: CreateAttachmentDto, @Req() req: any) {
    const userId = req.user.userId;
    const userRole = req.user.role as UserRole;
    const attachment = await this.attachmentService.uploadWithCheck({
      leaseApplicationId: dto.leaseApplicationId,
      fileName: dto.fileName,
      fileType: dto.fileType,
      fileSize: dto.fileSize,
      uploadedBy: req.user.realName || req.user.username,
      operatorId: userId,
      operatorName: req.user.realName || req.user.username,
      operatorRole: userRole,
      remark: dto.remark,
    });
    return {
      code: 0,
      message: 'success',
      data: attachment,
    };
  }

  @Get('lease/:id')
  @Roles(UserRole.RENTAL_CLERK, UserRole.MAINTENANCE_COORDINATOR, UserRole.STORE_MANAGER, UserRole.ADMIN)
  async findByLeaseId(@Param('id') id: string) {
    const attachments = await this.attachmentService.findByLeaseId(id);
    return {
      code: 0,
      message: 'success',
      data: attachments,
    };
  }

  @Delete(':id')
  async remove(@Param('id') id: string, @Req() req: any) {
    await this.attachmentService.removeWithCheck(
      id,
      req.user.userId,
      req.user.realName || req.user.username,
      req.user.role as UserRole,
    );
    return {
      code: 0,
      message: 'success',
      data: null,
    };
  }
}

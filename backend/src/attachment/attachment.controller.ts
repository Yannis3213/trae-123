import {
  Controller,
  Post,
  Get,
  Delete,
  Param,
  Body,
  UseGuards,
  Req,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { AttachmentService } from './attachment.service';
import { CreateAttachmentDto } from '../dto/create-attachment.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { UserRole, ExceptionType } from '../constants/enums';

@Controller('attachments')
@UseGuards(JwtAuthGuard)
export class AttachmentController {
  constructor(private readonly attachmentService: AttachmentService) {}

  @Post()
  async upload(@Body() dto: CreateAttachmentDto, @Req() req: any) {
    const userId = req.user.userId;
    const userRole = req.user.role as UserRole;

    if (
      userRole !== UserRole.RENTAL_CLERK &&
      userRole !== UserRole.MAINTENANCE_COORDINATOR &&
      userRole !== UserRole.STORE_MANAGER &&
      userRole !== UserRole.ADMIN
    ) {
      throw new HttpException(
        { code: 1, message: '当前角色无权上传附件', exceptionType: ExceptionType.PERMISSION },
        HttpStatus.FORBIDDEN,
      );
    }

    const lease = await this.attachmentService.findLeaseById(dto.leaseApplicationId);
    if (!lease) {
      throw new HttpException(
        { code: 1, message: '租约申请不存在，无法上传附件', exceptionType: ExceptionType.STATUS },
        HttpStatus.NOT_FOUND,
      );
    }

    if (lease.status === '已同步') {
      throw new HttpException(
        { code: 1, message: '已同步归档的租约不能再上传附件', exceptionType: ExceptionType.STATUS },
        HttpStatus.BAD_REQUEST,
      );
    }

    const attachment = await this.attachmentService.create({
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
  async findByLeaseId(@Param('id') id: string) {
    const attachments = await this.attachmentService.findByLeaseId(id);
    return {
      code: 0,
      message: 'success',
      data: attachments,
    };
  }

  @Delete(':id')
  @Roles(UserRole.STORE_MANAGER, UserRole.ADMIN)
  async remove(@Param('id') id: string, @Req() req: any) {
    await this.attachmentService.remove(id, req.user.userId, req.user.realName || req.user.username, req.user.role);
    return {
      code: 0,
      message: 'success',
      data: null,
    };
  }
}

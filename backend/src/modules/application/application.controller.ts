import {
  Controller,
  Get,
  Post,
  Put,
  Body,
  Param,
  Query,
  Req,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiOperation, ApiQuery, ApiBody, ApiConsumes } from '@nestjs/swagger';
import { ApplicationService } from './application.service';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums/role.enum';
import { ListGroup, AttachmentRequiredType, ActionType } from '../../common/enums/application.enum';

@ApiTags('出栏申请单')
@Controller('applications')
export class ApplicationController {
  constructor(private readonly applicationService: ApplicationService) {}

  private transformUser(req: any) {
    const { userId, username, role, realName } = req.user || {};
    return { id: userId, username, role, realName };
  }

  @Get()
  @ApiOperation({ summary: '出栏申请单列表查询（statuses多状态筛选，逗号分隔）' })
  @ApiQuery({ name: 'group', enum: ListGroup, required: false })
  @ApiQuery({ name: 'keyword', required: false, description: '关键词（申请单号/场名/批次号）' })
  @ApiQuery({ name: 'livestockType', required: false, description: '畜禽类型' })
  @ApiQuery({ name: 'farmName', required: false, description: '场名' })
  @ApiQuery({ name: 'statuses', required: false, description: '状态筛选，逗号分隔多值（仅允许当前角色可推进状态）' })
  @ApiQuery({ name: 'page', required: false, description: '页码', type: 'number' })
  @ApiQuery({ name: 'pageSize', required: false, description: '每页数量', type: 'number' })
  async list(
    @Query('group') group?: ListGroup,
    @Query('keyword') keyword?: string,
    @Query('livestockType') livestockType?: string,
    @Query('farmName') farmName?: string,
    @Query('statuses') statuses?: string,
    @Query('page') page?: number,
    @Query('pageSize') pageSize?: number,
    @Req() req?: any,
  ) {
    const user = this.transformUser(req);
    return this.applicationService.list(
      { group, keyword, livestockType, farmName, statuses, page, pageSize },
      user,
    );
  }

  @Get('stats')
  @ApiOperation({ summary: '三个分组统计数量 + 当前角色可推进状态集合与动作映射' })
  async stats(@Req() req: any) {
    const user = this.transformUser(req);
    return this.applicationService.stats(user);
  }

  @Get('role-actions')
  @ApiOperation({ summary: '获取当前角色的可推进状态集合与批量推进动作映射' })
  async roleActions(@Req() req: any) {
    const user = this.transformUser(req);
    return this.applicationService.getRoleActionMap(user);
  }

  @Get(':id')
  @ApiOperation({ summary: '出栏申请单详情' })
  async detail(@Param('id') id: string, @Req() req: any) {
    const user = this.transformUser(req);
    return this.applicationService.detail(id, user);
  }

  @Post(':id/feeder-submit')
  @Roles(UserRole.FEEDER)
  @ApiOperation({ summary: '饲养员提交' })
  @ApiBody({
    schema: {
      example: {
        barnNo: 'A-01',
        batchNo: 'BATCH2024001',
        plannedDate: '2024-06-20',
        remark: '备注信息',
      },
    },
  })
  async feederSubmit(
    @Param('id') id: string,
    @Body() body: { barnNo?: string; batchNo?: string; plannedDate?: string; remark?: string },
    @Req() req: any,
  ) {
    const user = this.transformUser(req);
    return this.applicationService.feederSubmit(id, body, user);
  }

  @Post(':id/vet-pickup')
  @Roles(UserRole.VET_SUPERVISOR)
  @ApiOperation({ summary: '兽医领取' })
  async vetPickup(@Param('id') id: string, @Req() req: any) {
    const user = this.transformUser(req);
    return this.applicationService.vetPickup(id, user);
  }

  @Post(':id/vet-quarantine-pass')
  @Roles(UserRole.VET_SUPERVISOR)
  @ApiOperation({ summary: '兽医检疫通过' })
  @ApiBody({
    schema: {
      example: { remark: '检疫合格' },
    },
  })
  async vetQuarantinePass(
    @Param('id') id: string,
    @Body() body: { remark?: string },
    @Req() req: any,
  ) {
    const user = this.transformUser(req);
    return this.applicationService.vetQuarantinePass(id, body, user);
  }

  @Post(':id/vet-return')
  @Roles(UserRole.VET_SUPERVISOR)
  @ApiOperation({ summary: '兽医退回' })
  @ApiBody({
    schema: {
      example: { reason: '材料不完整，请补充' },
    },
  })
  async vetReturn(
    @Param('id') id: string,
    @Body() body: { reason: string },
    @Req() req: any,
  ) {
    const user = this.transformUser(req);
    return this.applicationService.vetReturn(id, body.reason, user);
  }

  @Post(':id/manager-pickup')
  @Roles(UserRole.FARM_MANAGER)
  @ApiOperation({ summary: '场长领取' })
  async managerPickup(@Param('id') id: string, @Req() req: any) {
    const user = this.transformUser(req);
    return this.applicationService.managerPickup(id, user);
  }

  @Post(':id/manager-sales-confirm')
  @Roles(UserRole.FARM_MANAGER)
  @ApiOperation({ summary: '销售确认' })
  @ApiBody({
    schema: {
      example: { remark: '销售合同已确认' },
    },
  })
  async managerSalesConfirm(
    @Param('id') id: string,
    @Body() body: { remark?: string },
    @Req() req: any,
  ) {
    const user = this.transformUser(req);
    return this.applicationService.managerSalesConfirm(id, body, user);
  }

  @Post(':id/manager-complete')
  @Roles(UserRole.FARM_MANAGER)
  @ApiOperation({ summary: '办结' })
  @ApiBody({
    schema: {
      example: { remark: '已完成所有流程' },
    },
  })
  async managerComplete(
    @Param('id') id: string,
    @Body() body: { remark?: string },
    @Req() req: any,
  ) {
    const user = this.transformUser(req);
    return this.applicationService.managerComplete(id, body, user);
  }

  @Post(':id/manager-return')
  @Roles(UserRole.FARM_MANAGER)
  @ApiOperation({ summary: '场长退回' })
  @ApiBody({
    schema: {
      example: { reason: '销售信息有误，请核实' },
    },
  })
  async managerReturn(
    @Param('id') id: string,
    @Body() body: { reason: string },
    @Req() req: any,
  ) {
    const user = this.transformUser(req);
    return this.applicationService.managerReturn(id, body.reason, user);
  }

  @Post(':id/attachments')
  @Roles()
  @UseInterceptors(FileInterceptor('file'))
  @ApiOperation({ summary: '上传附件' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        attachmentType: {
          type: 'string',
          enum: Object.values(AttachmentRequiredType),
          description: '附件类型',
        },
        file: {
          type: 'string',
          format: 'binary',
          description: '附件文件',
        },
      },
      required: ['attachmentType', 'file'],
    },
  })
  async uploadAttachment(
    @Param('id') id: string,
    @Body('attachmentType') attachmentType: AttachmentRequiredType,
    @UploadedFile() file: any,
    @Req() req: any,
  ) {
    if (!file) {
      throw new BadRequestException('请上传文件');
    }
    if (!attachmentType) {
      throw new BadRequestException('请指定附件类型');
    }
    const user = this.transformUser(req);
    return this.applicationService.uploadAttachment(
      id,
      attachmentType,
      {
        fileName: file.originalname,
        filePath: file.path || file.filename,
        fileSize: file.size,
        fileType: file.mimetype,
      },
      user,
    );
  }

  @Post('batch-advance')
  @ApiOperation({ summary: '批量推进' })
  @ApiBody({
    schema: {
      example: {
        ids: ['id1', 'id2'],
        action: ActionType.VET_PICKUP,
        data: {},
        remark: '批量处理',
      },
    },
  })
  async batchAdvance(
    @Body()
    body: { ids: string[]; action: string; data?: any; remark?: string },
    @Req() req: any,
  ) {
    const user = this.transformUser(req);
    const { ids, action, data, remark } = body;
    const result = await this.applicationService.batchAdvance(
      ids, action as ActionType, { ...data, remark }, user,
    );
    return {
      ...result,
      totalSuccess: result.successIds.length,
      totalFailed: result.failedIds.length,
    };
  }

  @Get(':id/logs')
  @ApiOperation({ summary: '操作日志列表' })
  async logs(@Param('id') id: string, @Req() req: any) {
    const user = this.transformUser(req);
    const app = await this.applicationService.detail(id, user);
    return (app as any).logs || [];
  }
}

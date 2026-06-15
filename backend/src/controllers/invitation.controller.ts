import {
  Controller,
  Get,
  Post,
  Put,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
  HttpCode,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import {
  InvitationService,
  CreateInvitationDto,
  UpdateInvitationDto,
  QueryInvitationDto,
} from '../services/invitation.service';
import { UserRole } from '../entities/user.entity';

@Controller('api/invitations')
@UseGuards(AuthGuard('jwt'), RolesGuard)
export class InvitationController {
  constructor(private readonly service: InvitationService) {}

  @Post()
  @Roles(UserRole.INVITATION_REGISTRAR, UserRole.ACCOUNT_MANAGER)
  async create(@Body() dto: CreateInvitationDto, @Request() req: any) {
    return this.service.create(dto, req.user);
  }

  @Get()
  async findAll(@Query() query: QueryInvitationDto, @Request() req: any) {
    return this.service.findAll(query, req.user);
  }

  @Get('check/duplicates')
  async checkDuplicates(
    @Query('mediaName') mediaName: string,
    @Query('reporterName') reporterName: string,
    @Query('interviewDate') interviewDate: string,
    @Request() req: any,
  ) {
    return this.service.findDuplicates(mediaName, reporterName, interviewDate);
  }

  @Get(':id')
  async findOne(@Param('id') id: string, @Request() req: any) {
    return this.service.findOne(id, req.user);
  }

  @Put(':id')
  @Roles(
    UserRole.INVITATION_REGISTRAR,
    UserRole.INVITATION_SUPERVISOR,
    UserRole.REVIEW_LEADER,
    UserRole.ACCOUNT_MANAGER,
  )
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateInvitationDto,
    @Request() req: any,
  ) {
    return this.service.update(id, dto, req.user);
  }

  @Post(':id/submit')
  @Roles(UserRole.INVITATION_REGISTRAR)
  @HttpCode(200)
  async submitForReview(
    @Param('id') id: string,
    @Body() body: { remark?: string },
    @Request() req: any,
  ) {
    return this.service.submitForReview(id, req.user, body?.remark);
  }

  @Post(':id/process')
  @Roles(UserRole.INVITATION_SUPERVISOR)
  @HttpCode(200)
  async processInvitation(
    @Param('id') id: string,
    @Body()
    body: {
      action:
        | 'approve'
        | 'return'
        | 'progress'
        | 'finalize'
        | 'mark_missing'
        | 'mark_timeout'
        | 'mark_conflict';
      remark?: string;
    },
    @Request() req: any,
  ) {
    return this.service.processInvitation(
      id,
      req.user,
      body.action,
      body.remark,
    );
  }

  @Post(':id/review')
  @Roles(UserRole.REVIEW_LEADER)
  @HttpCode(200)
  async reviewArchive(
    @Param('id') id: string,
    @Body()
    body: {
      action: 'archive' | 'reject' | 'return';
      remark?: string;
    },
    @Request() req: any,
  ) {
    return this.service.reviewArchive(id, req.user, body.action, body.remark);
  }

  @Post(':id/evidence')
  @HttpCode(200)
  async supplementEvidence(
    @Param('id') id: string,
    @Body() body: { evidence: string; exception?: string },
    @Request() req: any,
  ) {
    return this.service.supplementEvidence(
      id,
      req.user,
      body.evidence,
      body.exception,
    );
  }

  @Get(':id/audit')
  async getAuditTrail(@Param('id') id: string, @Request() req: any) {
    await this.service.findOne(id, req.user);
    return this.service.getAuditTrail(id);
  }
}

import {
  Controller, Get, Post, Patch, Param, Body, UseGuards, Query,
} from '@nestjs/common';
import { ChecksService } from './checks.service.js';
import { AuthGuard } from '../auth/auth.guard.js';
import { User } from '../auth/user.decorator.js';
import { type AuthUser, type CheckStatus, type UserRole } from '../shared/types.js';
import { toCamelCase } from '../shared/transform.js';

@Controller('checks')
@UseGuards(AuthGuard)
export class ChecksController {
  constructor(private checksService: ChecksService) {}

  @Get()
  findAll(
    @Query('status') status?: CheckStatus,
    @Query('handlerId') handlerId?: string,
    @Query('keyword') keyword?: string,
    @Query('role') role?: UserRole,
    @User() user?: AuthUser,
  ) {
    const checks = this.checksService.findAll({ status, handlerId, keyword, role }, user!);
    const groups = this.checksService.findGroups(user!);
    return {
      data: toCamelCase(checks),
      total: checks.length,
      groups: toCamelCase(groups),
    };
  }

  @Get('groups')
  findGroups(@User() user: AuthUser) {
    return toCamelCase(this.checksService.findGroups(user));
  }

  @Get(':id')
  findById(@Param('id') id: string) {
    return toCamelCase(this.checksService.findDetailById(id));
  }

  @Get(':id/detail')
  findDetailById(@Param('id') id: string) {
    return toCamelCase(this.checksService.findDetailById(id));
  }

  @Post()
  create(@Body() body: any, @User() user: AuthUser) {
    return toCamelCase(this.checksService.create(body, user));
  }

  @Patch(':id/submit')
  submit(
    @Param('id') id: string,
    @Body() body: { version: number; check_conclusion: string; supplementary_materials?: string },
    @User() user: AuthUser,
  ) {
    return toCamelCase(this.checksService.submit(id, user, body.version, body));
  }

  @Patch(':id/review')
  review(
    @Param('id') id: string,
    @Body() body: { version: number; review_opinion: string; passed: boolean },
    @User() user: AuthUser,
  ) {
    if (body.passed) {
      return toCamelCase(this.checksService.reviewPass(id, user, body.version, { review_opinion: body.review_opinion }));
    } else {
      return toCamelCase(this.checksService.reviewReject(id, user, body.version, { review_opinion: body.review_opinion }));
    }
  }

  @Patch(':id/confirm')
  confirm(
    @Param('id') id: string,
    @Body() body: { version: number; confirm_opinion: string; passed: boolean },
    @User() user: AuthUser,
  ) {
    if (body.passed) {
      return toCamelCase(this.checksService.confirmPass(id, user, body.version, { confirm_opinion: body.confirm_opinion }));
    } else {
      return toCamelCase(this.checksService.confirmReject(id, user, body.version, { confirm_opinion: body.confirm_opinion }));
    }
  }

  @Patch(':id/return')
  returnToAdvisor(
    @Param('id') id: string,
    @Body() body: { version: number; remark: string },
    @User() user: AuthUser,
  ) {
    return toCamelCase(this.checksService.returnToAdvisor(id, user, body.version, body));
  }
}

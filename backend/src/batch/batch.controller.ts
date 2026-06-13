import { Controller, Post, Body, UseGuards } from '@nestjs/common';
import { BatchService } from './batch.service.js';
import { AuthGuard } from '../auth/auth.guard.js';
import { User } from '../auth/user.decorator.js';
import { type AuthUser } from '../shared/types.js';
import { toCamelCase } from '../shared/transform.js';

@Controller('batch')
@UseGuards(AuthGuard)
export class BatchController {
  constructor(private batchService: BatchService) {}

  @Post('submit')
  batchSubmit(
    @Body() body: { checkIds: string[] },
    @User() user: AuthUser,
  ) {
    const result = this.batchService.batchSubmit(body.checkIds, user);
    return toCamelCase(result);
  }

  @Post('review')
  batchReview(
    @Body() body: { checkIds: string[]; opinion: string; passed: boolean },
    @User() user: AuthUser,
  ) {
    const result = this.batchService.batchReview(body.checkIds, body.opinion, body.passed, user);
    return toCamelCase(result);
  }

  @Post('confirm')
  batchConfirm(
    @Body() body: { checkIds: string[]; opinion: string; passed: boolean },
    @User() user: AuthUser,
  ) {
    const result = this.batchService.batchConfirm(body.checkIds, body.opinion, body.passed, user);
    return toCamelCase(result);
  }
}

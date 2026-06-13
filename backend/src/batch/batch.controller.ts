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
    @Body() body: { items: Array<{ check_id: string; version: number; check_conclusion: string; supplementary_materials?: string }> },
    @User() user: AuthUser,
  ) {
    const result = this.batchService.batchSubmit(body.items, user);
    return toCamelCase(result);
  }

  @Post('review')
  batchReview(
    @Body() body: { items: Array<{ check_id: string; version: number; review_opinion: string; passed: boolean }> },
    @User() user: AuthUser,
  ) {
    const result = this.batchService.batchReview(body.items, user);
    return toCamelCase(result);
  }

  @Post('confirm')
  batchConfirm(
    @Body() body: { items: Array<{ check_id: string; version: number; confirm_opinion: string; passed: boolean }> },
    @User() user: AuthUser,
  ) {
    const result = this.batchService.batchConfirm(body.items, user);
    return toCamelCase(result);
  }
}

import { Injectable } from '@nestjs/common';
import { ChecksService } from '../checks/checks.service.js';
import { type AuthUser, type AbnormalReasonCategory } from '../shared/types.js';

export interface BatchResult {
  total: number;
  success: number;
  failed: number;
  errors: Array<{ check_id: string; reason: string; category: AbnormalReasonCategory }>;
}

@Injectable()
export class BatchService {
  constructor(private checksService: ChecksService) {}

  batchSubmit(
    items: Array<{ check_id: string; version: number; check_conclusion: string; supplementary_materials?: string }>,
    user: AuthUser,
  ): BatchResult {
    const result: BatchResult = { total: items.length, success: 0, failed: 0, errors: [] };

    for (const item of items) {
      try {
        this.checksService.submit(item.check_id, user, item.version, {
          check_conclusion: item.check_conclusion,
          supplementary_materials: item.supplementary_materials,
        });
        result.success++;
      } catch (e: any) {
        result.failed++;
        let category: AbnormalReasonCategory = 'status_conflict';
        if (e.message?.includes('版本冲突') || e.message?.includes('版本')) category = 'version_conflict';
        else if (e.message?.includes('越权') || e.message?.includes('角色')) category = 'wrong_role';
        else if (e.message?.includes('处理人')) category = 'wrong_handler';
        else if (e.message?.includes('材料')) category = 'missing_material';
        else if (e.message?.includes('证据')) category = 'missing_evidence';
        result.errors.push({ check_id: item.check_id, reason: e.message, category });
      }
    }

    return result;
  }

  batchReview(
    items: Array<{ check_id: string; version: number; review_opinion: string; passed: boolean }>,
    user: AuthUser,
  ): BatchResult {
    const result: BatchResult = { total: items.length, success: 0, failed: 0, errors: [] };

    for (const item of items) {
      try {
        if (item.passed) {
          this.checksService.reviewPass(item.check_id, user, item.version, { review_opinion: item.review_opinion });
        } else {
          this.checksService.reviewReject(item.check_id, user, item.version, { review_opinion: item.review_opinion });
        }
        result.success++;
      } catch (e: any) {
        result.failed++;
        let category: AbnormalReasonCategory = 'status_conflict';
        if (e.message?.includes('版本冲突') || e.message?.includes('版本')) category = 'version_conflict';
        else if (e.message?.includes('越权') || e.message?.includes('角色')) category = 'wrong_role';
        else if (e.message?.includes('处理人')) category = 'wrong_handler';
        else if (e.message?.includes('证据')) category = 'missing_evidence';
        else if (e.message?.includes('截止') || e.message?.includes('超时')) category = 'timeout';
        result.errors.push({ check_id: item.check_id, reason: e.message, category });
      }
    }

    return result;
  }

  batchConfirm(
    items: Array<{ check_id: string; version: number; confirm_opinion: string; passed: boolean }>,
    user: AuthUser,
  ): BatchResult {
    const result: BatchResult = { total: items.length, success: 0, failed: 0, errors: [] };

    for (const item of items) {
      try {
        if (item.passed) {
          this.checksService.confirmPass(item.check_id, user, item.version, { confirm_opinion: item.confirm_opinion });
        } else {
          this.checksService.confirmReject(item.check_id, user, item.version, { confirm_opinion: item.confirm_opinion });
        }
        result.success++;
      } catch (e: any) {
        result.failed++;
        let category: AbnormalReasonCategory = 'status_conflict';
        if (e.message?.includes('版本冲突') || e.message?.includes('版本')) category = 'version_conflict';
        else if (e.message?.includes('越权') || e.message?.includes('角色')) category = 'wrong_role';
        else if (e.message?.includes('处理人')) category = 'wrong_handler';
        else if (e.message?.includes('证据')) category = 'missing_evidence';
        else if (e.message?.includes('截止') || e.message?.includes('超时')) category = 'timeout';
        result.errors.push({ check_id: item.check_id, reason: e.message, category });
      }
    }

    return result;
  }
}

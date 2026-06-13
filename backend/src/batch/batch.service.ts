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

  batchSubmit(checkIds: string[], user: AuthUser): BatchResult {
    const result: BatchResult = { total: checkIds.length, success: 0, failed: 0, errors: [] };

    for (const checkId of checkIds) {
      try {
        const check = this.checksService.findById(checkId);
        if (!check) {
          result.failed++;
          result.errors.push({ check_id: checkId, reason: '核查单不存在', category: 'status_conflict' });
          continue;
        }
        this.checksService.submit(checkId, user, check.version, {
          check_conclusion: '批量提交',
          supplementary_materials: '',
        });
        result.success++;
      } catch (e: any) {
        result.failed++;
        let category: AbnormalReasonCategory = 'status_conflict';
        if (e.message?.includes('版本')) category = 'version_conflict';
        else if (e.message?.includes('材料')) category = 'missing_material';
        else if (e.message?.includes('证据')) category = 'missing_evidence';
        result.errors.push({ check_id: checkId, reason: e.message, category });
      }
    }

    return result;
  }

  batchReview(checkIds: string[], opinion: string, passed: boolean, user: AuthUser): BatchResult {
    const result: BatchResult = { total: checkIds.length, success: 0, failed: 0, errors: [] };

    for (const checkId of checkIds) {
      try {
        const check = this.checksService.findById(checkId);
        if (!check) {
          result.failed++;
          result.errors.push({ check_id: checkId, reason: '核查单不存在', category: 'status_conflict' });
          continue;
        }
        if (passed) {
          this.checksService.reviewPass(checkId, user, check.version, { review_opinion: opinion });
        } else {
          this.checksService.reviewReject(checkId, user, check.version, { review_opinion: opinion });
        }
        result.success++;
      } catch (e: any) {
        result.failed++;
        let category: AbnormalReasonCategory = 'status_conflict';
        if (e.message?.includes('版本')) category = 'version_conflict';
        else if (e.message?.includes('证据')) category = 'missing_evidence';
        else if (e.message?.includes('截止')) category = 'timeout';
        result.errors.push({ check_id: checkId, reason: e.message, category });
      }
    }

    return result;
  }

  batchConfirm(checkIds: string[], opinion: string, passed: boolean, user: AuthUser): BatchResult {
    const result: BatchResult = { total: checkIds.length, success: 0, failed: 0, errors: [] };

    for (const checkId of checkIds) {
      try {
        const check = this.checksService.findById(checkId);
        if (!check) {
          result.failed++;
          result.errors.push({ check_id: checkId, reason: '核查单不存在', category: 'status_conflict' });
          continue;
        }
        if (passed) {
          this.checksService.confirmPass(checkId, user, check.version, { confirm_opinion: opinion });
        } else {
          this.checksService.confirmReject(checkId, user, check.version, { confirm_opinion: opinion });
        }
        result.success++;
      } catch (e: any) {
        result.failed++;
        let category: AbnormalReasonCategory = 'status_conflict';
        if (e.message?.includes('版本')) category = 'version_conflict';
        else if (e.message?.includes('证据')) category = 'missing_evidence';
        else if (e.message?.includes('截止')) category = 'timeout';
        result.errors.push({ check_id: checkId, reason: e.message, category });
      }
    }

    return result;
  }
}

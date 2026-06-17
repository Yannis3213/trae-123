import { Injectable } from '@angular/core';
import { AuthService } from './auth.service';
import { ApplicationStatus, Role } from '../models';

@Injectable({ providedIn: 'root' })
export class PermissionService {
  constructor(private authService: AuthService) {}

  canSubmitForReview(status: ApplicationStatus): boolean {
    return status === 'draft' && this.authService.hasRole(['registrar']);
  }

  canHandleAudit(status: ApplicationStatus): boolean {
    return status === 'pending_review' && this.authService.hasRole(['auditor']);
  }

  canReturnForCorrection(status: ApplicationStatus): boolean {
    return status === 'pending_review' && this.authService.hasRole(['auditor']);
  }

  canArchive(status: ApplicationStatus): boolean {
    return status === 'pending_review' && this.authService.hasRole(['review_director']);
  }

  canEdit(status: ApplicationStatus): boolean {
    return status === 'draft' && this.authService.hasRole(['registrar']);
  }

  canCreate(): boolean {
    return this.authService.hasRole(['registrar']);
  }

  getAllowedActions(status: ApplicationStatus): string[] {
    const actions: string[] = [];
    if (this.canSubmitForReview(status)) actions.push('submit');
    if (this.canHandleAudit(status)) actions.push('handle');
    if (this.canReturnForCorrection(status)) actions.push('return');
    if (this.canArchive(status)) actions.push('archive');
    if (this.canEdit(status)) actions.push('edit');
    return actions;
  }

  isValidTransition(currentStatus: ApplicationStatus, newStatus: ApplicationStatus, role: Role): boolean {
    const transitions: Record<ApplicationStatus, Partial<Record<ApplicationStatus, Role[]>>> = {
      'draft': {
        'pending_review': ['registrar'],
        'draft': ['registrar', 'auditor']
      },
      'pending_review': {
        'draft': ['auditor'],
        'pending_review': ['auditor'],
        'archived': ['review_director']
      },
      'archived': {}
    };

    const allowedRoles = transitions[currentStatus]?.[newStatus];
    return allowedRoles?.includes(role) ?? false;
  }
}

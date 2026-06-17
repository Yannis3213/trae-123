import { Injectable } from '@angular/core';
import { AuthService } from './auth.service';
import { ApplicationStatus, Role } from '../models';

@Injectable({ providedIn: 'root' })
export class PermissionService {
  constructor(private authService: AuthService) {}

  canSubmitForReview(status: ApplicationStatus): boolean {
    return status === 'draft' && this.authService.hasRole(['registrar']);
  }

  canHandleAudit(status: ApplicationStatus, handledCompleted: boolean = false): boolean {
    return status === 'pending_review' && !handledCompleted && this.authService.hasRole(['auditor']);
  }

  canReturnForCorrection(status: ApplicationStatus, handledCompleted: boolean = false): boolean {
    return status === 'pending_review' && this.authService.hasRole(['auditor']);
  }

  canArchive(status: ApplicationStatus, handledCompleted: boolean = false): boolean {
    return status === 'pending_review' && handledCompleted === true && this.authService.hasRole(['review_director']);
  }

  canEdit(status: ApplicationStatus): boolean {
    return status === 'draft' && this.authService.hasRole(['registrar']);
  }

  canCreate(): boolean {
    return this.authService.hasRole(['registrar']);
  }

  getCurrentBusinessLine(status: ApplicationStatus, handledCompleted: boolean): string {
    if (status === 'draft') return 'registration';
    if (status === 'pending_review' && !handledCompleted) return 'verification';
    if (status === 'pending_review' && handledCompleted) return 'review';
    return 'review';
  }

  getProcessNode(status: ApplicationStatus, handledCompleted: boolean): { key: string; label: string; role: Role; done: boolean }[] {
    return [
      {
        key: 'registration',
        label: '探视申请登记',
        role: 'registrar',
        done: true
      },
      {
        key: 'verification',
        label: '过程核验（待办理）',
        role: 'auditor',
        done: status !== 'draft' && handledCompleted === true
      },
      {
        key: 'review',
        label: '复核归档（待归档）',
        role: 'review_director',
        done: status === 'archived'
      }
    ];
  }

  getResponsiblePerson(status: ApplicationStatus, handledCompleted: boolean, app: {
    created_by_name?: string;
    handler_name?: string;
    reviewer_name?: string;
  }): { name: string; role: Role } {
    if (status === 'draft') {
      return { name: app.created_by_name || '待分配', role: 'registrar' };
    }
    if (status === 'pending_review' && !handledCompleted) {
      return { name: app.handler_name || '待分配审核主管', role: 'auditor' };
    }
    if (status === 'pending_review' && handledCompleted) {
      return { name: '待复核负责人归档', role: 'review_director' };
    }
    return { name: app.reviewer_name || '已完成', role: 'review_director' };
  }

  getAllowedActions(status: ApplicationStatus, handledCompleted: boolean = false): string[] {
    const actions: string[] = [];
    if (this.canSubmitForReview(status)) actions.push('submit');
    if (this.canHandleAudit(status, handledCompleted)) actions.push('handle');
    if (this.canReturnForCorrection(status, handledCompleted)) actions.push('return');
    if (this.canArchive(status, handledCompleted)) actions.push('archive');
    if (this.canEdit(status)) actions.push('edit');
    return actions;
  }

  isValidTransition(currentStatus: ApplicationStatus, newStatus: ApplicationStatus, role: Role, handledCompleted: boolean = false): boolean {
    if (newStatus === 'archived' && !handledCompleted) return false;

    const transitions: Record<ApplicationStatus, Partial<Record<ApplicationStatus, Role[]>>> = {
      'draft': {
        'pending_review': ['registrar']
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

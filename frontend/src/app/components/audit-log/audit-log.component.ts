import { Component, Input } from '@angular/core';
import { ProcessingRecord, STATUS_LABELS, ROLE_LABELS } from '../../interfaces/task.interface';

@Component({
  selector: 'app-audit-log',
  templateUrl: './audit-log.component.html',
  styleUrls: ['./audit-log.component.css'],
})
export class AuditLogComponent {
  @Input() records: ProcessingRecord[] = [];

  getStatusLabel(status: string): string {
    return (STATUS_LABELS as any)[status] || status;
  }

  getRoleLabel(role: string): string {
    return (ROLE_LABELS as any)[role] || role;
  }

  getActionLabel(action: string): string {
    const labels: Record<string, string> = {
      create: '创建任务',
      submit: '提交核验',
      verify_pass: '核验通过',
      verify_reject: '退回补正',
      archive_approve: '通过归档',
      archive_reject: '退回补正',
      resubmit: '再次提交',
      archive: '归档',
      reject: '驳回',
      update: '修改信息',
      assign: '分配责任人',
      note: '添加备注',
    };
    return labels[action] || action;
  }

  getActionClass(action: string): string {
    if (action.includes('pass') || action.includes('approve') || action === 'archive') return 'pass';
    if (action.includes('reject')) return 'reject';
    if (action === 'submit' || action === 'resubmit') return 'submit';
    return 'normal';
  }

  formatDateTime(date: string | undefined | null): string {
    if (!date) return '-';
    const d = new Date(date);
    if (isNaN(d.getTime())) return date;
    return d.toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  }
}
